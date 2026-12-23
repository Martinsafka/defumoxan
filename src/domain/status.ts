/**
 * Where the user stands right now: which tablet is due, which comes next, what "today"
 * looks like. Pure — the current time is always passed in as `now`.
 */

import { BASE_COURSE_DAYS } from './regimen'
import { localDateOf } from './local-time'
import { dayOfDate, extensionRange, type Dose, type Plan } from './schedule'

/** Dose id → when the user marked it as taken (epoch ms). */
export type TakenLog = Readonly<Record<string, number>>

/**
 * - `upcoming` — planned time is still ahead
 * - `due`      — its time has come and the tablet is still waiting
 * - `missed`   — the window passed without the tablet being marked
 * - `taken`    — marked by the user
 */
export type DoseStatus = 'taken' | 'upcoming' | 'due' | 'missed'

export interface DoseView extends Dose {
  status: DoseStatus
  /** End of the window in which the tablet is still offered (epoch ms). */
  dueUntil: number
}

export type CoursePosition =
  /** The first tablet is still ahead and it is not its day yet. */
  | { kind: 'before' }
  | { kind: 'base'; day: number; of: number }
  /** The base course is over and no extension is running (yet). */
  | { kind: 'between' }
  | { kind: 'extension'; day: number; of: number }
  /** The extension is over. */
  | { kind: 'done' }

export interface Snapshot {
  doses: DoseView[]
  /** The tablet to take right now, if any. At most one tablet is ever due. */
  current: DoseView | null
  /** The nearest tablet that is still ahead. */
  next: DoseView | null
  /** Treatment day of today's calendar date. */
  calendarDay: number
  /** Treatment day the "today" view shows — see `activeDayOf`. */
  activeDay: number
  /** Tablets of the active day. */
  today: DoseView[]
  position: CoursePosition
  /** The 25-day base course has reached its last tablet. */
  baseFinished: boolean
  /** Nothing is due and nothing is planned any more. */
  finished: boolean
}

const MINUTE_MS = 60_000

export const isTaken = (taken: TakenLog, doseId: string): boolean => Object.hasOwn(taken, doseId)

/**
 * Adds a status to every planned tablet.
 *
 * A tablet stays `due` until the next one is planned, but never longer than its own
 * dosing interval. After that it is `missed` — the leaflet says a forgotten tablet must
 * not be made up for by doubling the next one, so the app stops offering it.
 */
export function viewSchedule(schedule: readonly Dose[], taken: TakenLog, now: number): DoseView[] {
  return schedule.map((dose, index) => {
    const next = schedule[index + 1]
    const byInterval = dose.at + dose.intervalMinutes * MINUTE_MS
    const dueUntil = next ? Math.min(next.at, byInterval) : byInterval
    let status: DoseStatus
    if (isTaken(taken, dose.id)) status = 'taken'
    else if (now < dose.at) status = 'upcoming'
    else status = now < dueUntil ? 'due' : 'missed'
    return { ...dose, status, dueUntil }
  })
}

/**
 * The treatment day to show as "today".
 *
 * Normally the calendar day. A plan that runs past midnight (late first tablet) still has
 * tablets of the previous treatment day in play after 00:00 — then that day stays active
 * until they are settled.
 */
function activeDayOf(calendarDay: number, current: DoseView | null, next: DoseView | null): number {
  if (current) return current.day
  if (next && next.day < calendarDay) return next.day
  return calendarDay
}

function positionOf(plan: Plan, activeDay: number): CoursePosition {
  if (activeDay < 1) return { kind: 'before' }
  if (activeDay <= BASE_COURSE_DAYS) return { kind: 'base', day: activeDay, of: BASE_COURSE_DAYS }
  if (!plan.extension) return { kind: 'between' }
  const range = extensionRange(plan.extension)
  const firstDay = dayOfDate(plan, range.first)
  const lastDay = dayOfDate(plan, range.last)
  if (activeDay < firstDay) return { kind: 'between' }
  if (activeDay > lastDay) return { kind: 'done' }
  return { kind: 'extension', day: activeDay - firstDay + 1, of: lastDay - firstDay + 1 }
}

export function snapshot(
  plan: Plan,
  schedule: readonly Dose[],
  taken: TakenLog,
  now: number,
): Snapshot {
  const doses = viewSchedule(schedule, taken, now)
  const current = doses.find((dose) => dose.status === 'due') ?? null
  const next = doses.find((dose) => dose.status === 'upcoming') ?? null
  const calendarDay = dayOfDate(plan, localDateOf(now))
  const activeDay = activeDayOf(calendarDay, current, next)

  let lastBase: DoseView | null = null
  for (const dose of doses) if (dose.stage === 'base') lastBase = dose
  const baseFinished = lastBase !== null && (now >= lastBase.at || lastBase.status === 'taken')

  return {
    doses,
    current,
    next,
    calendarDay,
    activeDay,
    today: doses.filter((dose) => dose.day === activeDay),
    position: positionOf(plan, activeDay),
    baseFinished,
    finished: current === null && next === null,
  }
}
