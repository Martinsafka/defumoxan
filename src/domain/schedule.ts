/**
 * Turns a plan into the full list of planned tablets. Pure: no clock, no storage —
 * everything comes in as arguments.
 *
 * Day model (see agent_docs/dosing.md):
 * - Treatment day N is the calendar date of the first tablet plus N − 1 days.
 * - Day 1 starts at the first tablet's time. Later days start at the same clock time,
 *   unless a `StartChange` moves the start from some day on.
 * - Within a day, tablets follow at the phase's interval.
 * - No 24 hours ever hold more tablets than the daily maximum, and two tablets are never
 *   closer than the dosing interval. Where a day starts less than 24 hours after the one
 *   before, tablets are left out — `retime` decides which of the earlier day's, `admitRun`
 *   which of the later day's.
 */

import {
  BASE_COURSE_DAYS,
  BASE_PHASES,
  EXTENSION_TABLETS_PER_DAY,
  QUIT_SMOKING_BY_DAY,
  TWICE_DAILY_GAP_MINUTES,
  type ExtensionMonths,
} from './regimen'
import {
  addDays,
  addMonths,
  dateOf,
  diffDays,
  localDateOf,
  localTimeOf,
  timeOf,
  toEpoch,
  type LocalDate,
  type LocalDateTime,
  type LocalTime,
} from './local-time'

export interface Extension {
  months: ExtensionMonths
  /** First calendar day of the extension. */
  startDate: LocalDate
  /** When the user chose it (epoch ms). Tablets planned before this moment are not scheduled. */
  createdAt: number
}

/** From some day on, the days start at another clock time. Made by `retime`. */
export interface StartChange {
  /** First treatment day that starts at `time` (2 or later). */
  fromDay: number
  time: LocalTime
  /**
   * How many of its tablets the day before keeps. Its later ones gave way, so that the
   * first day at the new time fits. `null` when it keeps them all.
   */
  keepBefore: number | null
}

export interface Plan {
  /** Date and time of the very first tablet. */
  firstDoseAt: LocalDateTime
  /**
   * Changes of the clock time at which the days start, oldest first. Without any, every
   * day starts at the clock time of the first tablet.
   */
  startChanges: StartChange[]
  /** Extended dosing after the base course, if the user chose it. */
  extension: Extension | null
}

export type Stage = 'base' | 'extension'

export interface Dose {
  /** `${day}-${n}` — stable once the tablet's time has come. */
  id: string
  /** Treatment day, 1-based. */
  day: number
  /** Order within the day, 1-based. */
  n: number
  /** Number of tablets planned for that day. */
  ofDay: number
  /** Planned time, epoch ms. */
  at: number
  stage: Stage
  /** The leaflet leaves this tablet optional ("1–2 tablety denně"). */
  optional: boolean
  /** Dosing interval that applies to this tablet. */
  intervalMinutes: number
}

const MINUTE_MS = 60_000

export const doseId = (day: number, n: number): string => `${day}-${n}`

/** Clock time at which a treatment day starts. */
export function startTimeOfDay(plan: Plan, day: number): LocalTime {
  let time = timeOf(plan.firstDoseAt)
  for (const change of plan.startChanges) {
    if (change.fromDay <= day) time = change.time
  }
  return time
}

/** The daily start that applies once every change has taken effect. */
export const latestDailyStart = (plan: Plan): LocalTime =>
  startTimeOfDay(plan, Number.MAX_SAFE_INTEGER)

/** Moment of the very first tablet (epoch ms). */
export function firstTabletAt(plan: Plan): number {
  return toEpoch(dateOf(plan.firstDoseAt), timeOf(plan.firstDoseAt))
}

/** Calendar date of a treatment day (day 1 = the date of the first tablet). */
export function dateOfDay(plan: Plan, day: number): LocalDate {
  return addDays(dateOf(plan.firstDoseAt), day - 1)
}

/** Treatment day number of a calendar date (0 or negative before the plan starts). */
export function dayOfDate(plan: Plan, date: LocalDate): number {
  return diffDays(dateOf(plan.firstDoseAt), date) + 1
}

/** Moment at which a treatment day starts (epoch ms). */
export function startOfDay(plan: Plan, day: number): number {
  return toEpoch(dateOfDay(plan, day), startTimeOfDay(plan, day))
}

/** First and last calendar day of an extension, both inclusive. */
export function extensionRange(extension: Extension): { first: LocalDate; last: LocalDate } {
  return {
    first: extension.startDate,
    last: addDays(addMonths(extension.startDate, extension.months), -1),
  }
}

/** A treatment day as its dosing gives it, before the daily-maximum rule. */
interface DaySpec {
  day: number
  stage: Stage
  /** Daily maximum. */
  limit: number
  intervalMinutes: number
  /** How many of the day's tablets the leaflet asks for; the ones after them are optional. */
  required: number
  /** Every interval from the day's start. */
  times: number[]
}

function evenly(first: number, count: number, intervalMinutes: number): number[] {
  return Array.from({ length: count }, (_, k) => first + k * intervalMinutes * MINUTE_MS)
}

function daySpecs(plan: Plan): DaySpec[] {
  const specs: DaySpec[] = []
  for (const phase of BASE_PHASES) {
    for (let day = phase.fromDay; day <= phase.toDay; day++) {
      specs.push({
        day,
        stage: 'base',
        limit: phase.tabletsPerDay,
        intervalMinutes: phase.intervalMinutes,
        required: phase.tabletsPerDay - phase.optionalTablets,
        times: evenly(startOfDay(plan, day), phase.tabletsPerDay, phase.intervalMinutes),
      })
    }
  }

  const { extension } = plan
  if (extension) {
    const { first, last } = extensionRange(extension)
    const dayCount = diffDays(first, last) + 1
    for (let i = 0; i < dayCount; i++) {
      const day = dayOfDate(plan, addDays(first, i))
      specs.push({
        day,
        stage: 'extension',
        limit: EXTENSION_TABLETS_PER_DAY,
        intervalMinutes: TWICE_DAILY_GAP_MINUTES,
        required: EXTENSION_TABLETS_PER_DAY,
        // Chosen in the middle of a day: what was already behind at that moment is not planned.
        times: evenly(
          startOfDay(plan, day),
          EXTENSION_TABLETS_PER_DAY,
          TWICE_DAILY_GAP_MINUTES,
        ).filter((at) => at >= extension.createdAt),
      })
    }
  }
  return specs
}

/** A tablet already in the timetable, as the daily-maximum rule sees it. */
interface Slot {
  at: number
  /** End of "its" 24 hours — see `slotOf`. */
  until: number
  /** Daily maximum of the tablet's day. */
  limit: number
  /** Dosing interval of the tablet's day, in ms. */
  gap: number
}

const DAY_MS = 24 * 60 * MINUTE_MS

function slotOf(at: number, spec: DaySpec): Slot {
  // 24 hours — or the same clock time on the next calendar day, when that comes sooner:
  // the night the clocks go forward must not cost a plan that keeps its clock times a tablet.
  const sameTimeNextDay = toEpoch(addDays(localDateOf(at), 1), localTimeOf(at))
  return {
    at,
    until: Math.min(at + DAY_MS, sameTimeNextDay),
    limit: spec.limit,
    gap: spec.intervalMinutes * MINUTE_MS,
  }
}

/**
 * Whether one more tablet at `at` can follow the timetable so far: it comes at least one
 * dosing interval after the last tablet, and none of the 24 hours that begin with an
 * earlier tablet would hold more tablets than that tablet's daily maximum.
 */
function fits(kept: readonly Slot[], at: number): boolean {
  const last = kept[kept.length - 1]
  if (last && at - last.at < last.gap) return false
  for (let i = kept.length - 1; i >= 0; i--) {
    const slot = kept[i]
    if (!slot || at - slot.at >= DAY_MS) break
    const tabletsFromSlot = kept.length - i + 1
    if (at < slot.until && tabletsFromSlot > slot.limit) return false
  }
  return true
}

/**
 * Adds a day's tablets to the timetable and returns the ones that made it.
 *
 * A day that starts at least 24 hours after the one before always fits whole. One that
 * starts sooner — the daily start moved to an earlier clock time — may not: then it keeps
 * the longest uninterrupted run of its tablets that fits (see `fits`), and of several
 * equally long runs the earliest. An uninterrupted run keeps the day's even rhythm, and
 * no other choice of tablets would save more of them.
 */
function admitRun(kept: Slot[], spec: DaySpec): number[] {
  const { times } = spec
  for (let length = times.length; length > 0; length--) {
    for (let first = 0; first + length <= times.length; first++) {
      const run = times.slice(first, first + length)
      const before = kept.length
      let allFit = true
      for (const at of run) {
        if (!fits(kept, at)) {
          allFit = false
          break
        }
        kept.push(slotOf(at, spec))
      }
      if (allFit) return run
      kept.length = before // take the attempt back
    }
  }
  return []
}

/** A day with fewer tablets than its dosing gives, because of the daily-maximum rule. */
export interface ShortenedDay {
  day: number
  /** Tablets the day has in the plan. */
  planned: number
  /** Tablets it would have without the rule. */
  full: number
}

interface Timetable {
  doses: Dose[]
  shortened: ShortenedDay[]
}

function buildTimetable(plan: Plan): Timetable {
  const kept: Slot[] = []
  const doses: Dose[] = []
  const shortened: ShortenedDay[] = []

  for (const spec of daySpecs(plan)) {
    const admitted = admitRun(kept, spec)
    // A change of the daily start may have taken this day's last tablets — see `retime`.
    const next = plan.startChanges.find((change) => change.fromDay === spec.day + 1)
    const keep = next?.keepBefore ?? null
    const times = keep === null ? admitted : admitted.slice(0, Math.max(0, keep))
    kept.length -= admitted.length - times.length

    if (times.length < spec.times.length) {
      shortened.push({ day: spec.day, planned: times.length, full: spec.times.length })
    }
    times.forEach((at, k) => {
      doses.push({
        id: doseId(spec.day, k + 1),
        day: spec.day,
        n: k + 1,
        ofDay: times.length,
        at,
        stage: spec.stage,
        // A "1–2 tablets" day cut down to one keeps it as the tablet the leaflet asks for.
        optional: k >= spec.required,
        intervalMinutes: spec.intervalMinutes,
      })
    })
  }
  return { doses, shortened }
}

/** Every planned tablet of the plan, in chronological order. */
export function buildSchedule(plan: Plan): Dose[] {
  return buildTimetable(plan).doses
}

/**
 * Days on which the daily-maximum rule left tablets out, in order. The views explain
 * them to the user.
 */
export function shortenedDays(plan: Plan): ShortenedDay[] {
  return buildTimetable(plan).shortened
}

function timesOfDay(plan: Plan, day: number): number[] {
  return buildSchedule(plan)
    .filter((dose) => dose.day === day)
    .map((dose) => dose.at)
}

/**
 * The plan with its days starting at `time` from `fromDay` on.
 *
 * Moving the start to an earlier clock time brings two days closer than 24 hours, and
 * together they could exceed the daily maximum. The day at the new time comes first: it
 * is planned next to what is already behind and cannot be undone — the first `settled`
 * tablets of the day before. That day's remaining tablets stay only as far as they leave
 * the new day untouched, earliest first; `now` tells which of them are still ahead at all.
 * Only when the settled tablets alone stand in the way does the new day give up tablets
 * (see `admitRun`).
 *
 * A change from the same day on, or from a later one, is replaced.
 */
export function retime(
  plan: Plan,
  fromDay: number,
  time: LocalTime,
  settled: number,
  now: number,
): Plan {
  const earlier = plan.startChanges.filter((change) => change.fromDay < fromDay)
  const unchanged: Plan = { ...plan, startChanges: earlier }
  const dayBefore = timesOfDay(unchanged, fromDay - 1)
  const withKept = (keepBefore: number): Plan => ({
    ...plan,
    startChanges: [...earlier, { fromDay, time, keepBefore }],
  })

  const least = Math.min(Math.max(0, settled), dayBefore.length)
  let most = least
  while (most < dayBefore.length && (dayBefore[most] ?? 0) > now) most++

  const newDay = timesOfDay(withKept(least), fromDay)
  const leavesNewDayAlone = (keepBefore: number): boolean => {
    const times = timesOfDay(withKept(keepBefore), fromDay)
    return times.length === newDay.length && times.every((at, i) => at === newDay[i])
  }
  let keep = most
  while (keep > least && !leavesNewDayAlone(keep)) keep--

  if (keep < dayBefore.length) return withKept(keep)
  // Nothing gives way; a "change" to the time that applies anyway is none at all.
  if (startTimeOfDay(unchanged, fromDay) === time) return unchanged
  return { ...plan, startChanges: [...earlier, { fromDay, time, keepBefore: null }] }
}

/**
 * A new plan from the first tablet. `dailyStart` is the clock time at which day 2 and
 * the later days start; `null` or the first tablet's own time keeps them at that time.
 */
export function createPlan(firstDoseAt: LocalDateTime, dailyStart: LocalTime | null): Plan {
  const plan: Plan = { firstDoseAt, startChanges: [], extension: null }
  if (dailyStart === null || dailyStart === timeOf(firstDoseAt)) return plan
  // The first tablet is a fact, the rest of day 1 gives way to the mornings asked for.
  return retime(plan, 2, dailyStart, 1, firstTabletAt(plan))
}

/**
 * Starts an extension: it follows the base course directly, or begins today when the
 * user decides later than that.
 */
export function createExtension(plan: Plan, months: ExtensionMonths, now: number): Extension {
  const dayAfterBase = dateOfDay(plan, BASE_COURSE_DAYS + 1)
  const today = localDateOf(now)
  return { months, startDate: today > dayAfterBase ? today : dayAfterBase, createdAt: now }
}

export interface CourseDates {
  /** Day 1. */
  start: LocalDate
  /** Day 5 — the leaflet's deadline for stopping smoking. */
  quitBy: LocalDate
  /** Day 25 — last day of the base course. */
  baseEnd: LocalDate
  extension: { first: LocalDate; last: LocalDate } | null
}

export function courseDates(plan: Plan): CourseDates {
  return {
    start: dateOfDay(plan, 1),
    quitBy: dateOfDay(plan, QUIT_SMOKING_BY_DAY),
    baseEnd: dateOfDay(plan, BASE_COURSE_DAYS),
    extension: plan.extension ? extensionRange(plan.extension) : null,
  }
}

export interface DayGroup {
  stage: Stage
  fromDay: number
  toDay: number
  /** Tablets of the group's first day — every day in the group has the same clock times. */
  sample: Dose[]
}

/**
 * Collapses the schedule into runs of consecutive days that share stage, dosing interval
 * and clock times — the compact overview ("days 4–12: 8:00, 10:30, …").
 */
export function groupDays(schedule: readonly Dose[]): DayGroup[] {
  const byDay = new Map<number, Dose[]>()
  for (const dose of schedule) {
    const list = byDay.get(dose.day)
    if (list) list.push(dose)
    else byDay.set(dose.day, [dose])
  }

  const groups: DayGroup[] = []
  let previousKey: string | null = null
  for (const [day, doses] of byDay) {
    const head = doses[0]
    if (!head) continue
    const headDate = localDateOf(head.at)
    // Clock time plus the day offset: a tablet after midnight is a different slot.
    const slots = doses.map(
      (dose) =>
        `${localTimeOf(dose.at)}+${diffDays(headDate, localDateOf(dose.at))}${dose.optional ? '?' : ''}`,
    )
    const key = `${head.stage}|${head.intervalMinutes}|${slots.join(',')}`
    const last = groups[groups.length - 1]
    if (last && key === previousKey && last.toDay === day - 1) {
      last.toDay = day
    } else {
      groups.push({ stage: head.stage, fromDay: day, toDay: day, sample: doses })
    }
    previousKey = key
  }
  return groups
}
