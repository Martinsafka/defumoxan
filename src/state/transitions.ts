/**
 * State transitions — pure `(state, …) → state` functions. They return the same object
 * when nothing changes, so the store can skip saving and re-rendering.
 */

import { toEpoch, type LocalDateTime, type LocalTime } from '../domain/local-time'
import { BASE_COURSE_DAYS, type ExtensionMonths } from '../domain/regimen'
import {
  buildSchedule,
  createExtension,
  createPlan,
  dateOfDay,
  firstTabletAt,
  retime,
  type Plan,
  type StartChange,
} from '../domain/schedule'
import { isTaken, snapshot, type TakenLog } from '../domain/status'
import type { AppState } from './app-state'

const DAY_MS = 86_400_000

export interface PlanInput {
  firstDoseAt: LocalDateTime
  dailyStart: LocalTime | null
}

export function startPlan(state: AppState, input: PlanInput, now: number): AppState {
  const plan = createPlan(input.firstDoseAt, input.dailyStart)
  const first = buildSchedule(plan)[0]
  // The setup form asks when the first tablet is (or was) taken — one in the past is taken.
  const taken: Record<string, number> = first && first.at <= now ? { [first.id]: first.at } : {}
  // Nothing before this moment gets announced.
  return { ...state, plan, taken, notifiedUpTo: now }
}

export function markTaken(state: AppState, doseId: string, now: number): AppState {
  if (!state.plan || isTaken(state.taken, doseId)) return state
  if (!buildSchedule(state.plan).some((dose) => dose.id === doseId)) return state
  return { ...state, taken: { ...state.taken, [doseId]: now } }
}

/**
 * "Taken" pressed on a tablet's notification. Only a tablet whose time has come within
 * the last day can be confirmed this way — a stale notification or a hand-made link must
 * not tick off tablets that are still ahead.
 */
export function confirmTaken(state: AppState, doseId: string, now: number): AppState {
  if (!state.plan) return state
  const dose = buildSchedule(state.plan).find((candidate) => candidate.id === doseId)
  if (!dose || dose.at > now || now - dose.at > DAY_MS) return state
  return markTaken(state, doseId, now)
}

export function unmarkTaken(state: AppState, doseId: string): AppState {
  if (!isTaken(state.taken, doseId)) return state
  const taken = { ...state.taken }
  delete taken[doseId]
  return { ...state, taken }
}

/** What moving the daily start would do: the new plan and the first day it applies to. */
export interface DailyStartChange {
  plan: Plan
  fromDay: number
}

const sameStartChanges = (a: readonly StartChange[], b: readonly StartChange[]): boolean =>
  a.length === b.length &&
  a.every((change, index) => {
    const other = b[index]
    return (
      other !== undefined &&
      change.fromDay === other.fromDay &&
      change.time === other.time &&
      change.keepBefore === other.keepBefore
    )
  })

/**
 * Moves the clock time at which the days start; `null` when that changes nothing.
 *
 * The change applies from the next day that has not begun. Whatever is behind — taken, or
 * its time has come — stays as it is; the rest is planned again (see `retime`). A change
 * saved earlier that has not begun either is replaced, so going back to the time in force
 * takes it back.
 */
export function changeDailyStart(
  plan: Plan,
  taken: TakenLog,
  time: LocalTime,
  now: number,
): DailyStartChange | null {
  const schedule = buildSchedule(plan)

  // Before the first tablet everything after it is still open.
  let fromDay = 2
  if (now >= firstTabletAt(plan)) {
    // The day in play. After midnight that can still be yesterday's, with its last tablets
    // ahead — then the new start already applies to the day of today's date…
    fromDay = snapshot(plan, schedule, taken, now).activeDay + 1
    // …unless that start would lie in the past.
    if (toEpoch(dateOfDay(plan, fromDay), time) <= now) fromDay += 1
  }
  // A day with a tablet already ticked off is not planned again.
  for (const dose of schedule) {
    if (dose.day >= fromDay && isTaken(taken, dose.id)) fromDay = dose.day + 1
  }

  // The first tablet is what the plan hangs on, even while it is still ahead.
  let settled = fromDay === 2 ? 1 : 0
  schedule
    .filter((dose) => dose.day === fromDay - 1)
    .forEach((dose, index) => {
      if (dose.at <= now || isTaken(taken, dose.id)) settled = index + 1
    })
  const next = retime(plan, fromDay, time, settled, now)
  return sameStartChanges(plan.startChanges, next.startChanges) ? null : { plan: next, fromDay }
}

export function setDailyStart(state: AppState, time: LocalTime, now: number): AppState {
  if (!state.plan) return state
  const change = changeDailyStart(state.plan, state.taken, time, now)
  return change ? { ...state, plan: change.plan } : state
}

/**
 * Starts the extension, or changes its length when one is already running.
 * It can only be started once the 25-day base course has reached its last tablet.
 */
export function extendPlan(state: AppState, months: ExtensionMonths, now: number): AppState {
  const { plan } = state
  if (!plan) return state
  if (plan.extension) {
    if (plan.extension.months === months) return state
    return { ...state, plan: { ...plan, extension: { ...plan.extension, months } } }
  }
  if (!snapshot(plan, buildSchedule(plan), state.taken, now).baseFinished) return state
  return { ...state, plan: { ...plan, extension: createExtension(plan, months, now) } }
}

export function cancelExtension(state: AppState): AppState {
  if (!state.plan?.extension) return state
  const taken: Record<string, number> = {}
  for (const [id, at] of Object.entries(state.taken)) {
    if (Number(id.split('-')[0]) <= BASE_COURSE_DAYS) taken[id] = at
  }
  return { ...state, plan: { ...state.plan, extension: null }, taken }
}

export function setReminders(state: AppState, enabled: boolean, now: number): AppState {
  if (state.remindersEnabled === enabled) return state
  // Switching on starts from now — a tablet that came due earlier is not announced late.
  return { ...state, remindersEnabled: enabled, notifiedUpTo: enabled ? now : state.notifiedUpTo }
}

export function setNotifiedUpTo(state: AppState, at: number): AppState {
  return at > state.notifiedUpTo ? { ...state, notifiedUpTo: at } : state
}

export function dismissInstallHint(state: AppState): AppState {
  return state.installHintDismissed ? state : { ...state, installHintDismissed: true }
}

/** Forgets the plan and its history; device preferences stay. */
export function resetPlan(state: AppState): AppState {
  if (!state.plan) return state
  return { ...state, plan: null, taken: {}, notifiedUpTo: 0 }
}
