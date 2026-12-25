/**
 * Reminders that the phone delivers by itself (the Android app): which tablets get one,
 * under which number, and what has to change when the plan does.
 *
 * Pure — the part that talks to the phone is native-app.ts.
 */

import type { Dose } from '../domain/schedule'
import { isTaken, type TakenLog } from '../domain/status'

/**
 * Android keeps at most 500 alarms per app. The longest course the app plans (six months
 * of extended dosing) stays well below that; the limit is here so that a longer one would
 * lose its far end — planned later, as the near end passes — instead of failing as a whole.
 */
export const MAX_REMINDERS = 450

/** A day never has this many tablets (ids are `<day>-<n>` with `n` of two digits at most). */
const ID_STEP = 100

/**
 * The number the phone knows a tablet's reminder by (it wants a 32-bit integer). Derived
 * from the tablet's id, so it is exactly as stable as the id.
 */
export const reminderId = (dose: Pick<Dose, 'day' | 'n'>): number => dose.day * ID_STEP + dose.n

/** Whether a notification id belongs to a tablet — the app also shows samples of its own. */
export const isReminderId = (id: number): boolean =>
  Number.isInteger(id) && id > ID_STEP && id % ID_STEP !== 0

/** Tablets to plan a reminder for: still ahead and not ticked off, the nearest first. */
export function remindersAhead(schedule: readonly Dose[], taken: TakenLog, now: number): Dose[] {
  return schedule
    .filter((dose) => dose.at > now && !isTaken(taken, dose.id))
    .slice(0, MAX_REMINDERS)
}

export interface PlannedReminder {
  id: number
  /** Everything the phone was told about it; a different signature means "plan it again". */
  signature: string
}

export interface ReminderChanges<R> {
  /** Reminders to take back: their alarm, and their notification if it is on screen. */
  drop: number[]
  /** Reminders to hand to the phone, replacing what it has under the same id. */
  arm: R[]
}

/**
 * What has to be done so that the phone holds exactly the `wanted` reminders.
 *
 * @param armed what this run of the app has handed over: reminder id → signature. Empty
 *   after a start, so the first pass hands over everything again — a phone that stopped
 *   the app by force has dropped its alarms, while its own records still list them.
 * @param known ids the phone has a record of, waiting or already shown
 * @param keep the reminder of the tablet that is due right now, which stays on screen
 */
export function reminderChanges<R extends PlannedReminder>(
  wanted: readonly R[],
  armed: ReadonlyMap<number, string>,
  known: readonly number[],
  keep: number | null,
): ReminderChanges<R> {
  const wantedIds = new Set(wanted.map((reminder) => reminder.id))
  return {
    drop: known.filter((id) => isReminderId(id) && !wantedIds.has(id) && id !== keep),
    arm: wanted.filter((reminder) => armed.get(reminder.id) !== reminder.signature),
  }
}
