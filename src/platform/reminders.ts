/**
 * The reminder loop: watches the plan and shows a system notification the moment a
 * tablet comes due.
 *
 * It runs in the page, so it works while the app is open or still alive in the
 * background — not once the system has suspended or closed it (see notifications.ts).
 * When the app wakes up again it catches up: a tablet that is still waiting is announced
 * right away, one that was missed in the meantime is not.
 */

import { buildSchedule, type Dose, type Plan } from '../domain/schedule'
import { snapshot } from '../domain/status'
import { store } from '../state/store'
import { setNotifiedUpTo } from '../state/transitions'
import {
  closeDoseNotification,
  notificationPermission,
  showDoseNotification,
} from './notifications'

/** Upper bound between checks — also how late we notice a wake-up from sleep. */
const HEARTBEAT_MS = 30_000
/** Timers may fire a touch early; this keeps the check on the right side of the minute. */
const TIMER_SLACK_MS = 25

export interface ReminderTexts {
  title: string
  body: string
  takenLabel: string
}

export function startReminders(describe: (dose: Dose) => ReminderTexts): void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let cached: { plan: Plan; schedule: Dose[] } | null = null
  let knownTaken = store.get().taken

  const scheduleOf = (plan: Plan): Dose[] => {
    if (cached?.plan !== plan) cached = { plan, schedule: buildSchedule(plan) }
    return cached.schedule
  }

  const check = (): void => {
    // Updating the store below re-enters through the subscription; one pass is enough.
    if (running) return
    running = true
    try {
      clearTimeout(timer)
      const state = store.get()
      if (!state.plan) return

      const now = Date.now()
      const snap = snapshot(state.plan, scheduleOf(state.plan), state.taken, now)
      const due = snap.current
      if (due && due.at > state.notifiedUpTo) {
        if (state.remindersEnabled && notificationPermission() === 'granted') {
          void showDoseNotification({ doseId: due.id, at: due.at, ...describe(due) })
        }
        // Advance even when reminders are off, so switching them on later stays quiet
        // about what is already on screen.
        store.update((current) => setNotifiedUpTo(current, due.at))
      }

      if (snap.finished) return
      const untilNext = snap.next ? snap.next.at - now + TIMER_SLACK_MS : HEARTBEAT_MS
      timer = setTimeout(check, Math.min(Math.max(untilNext, 0), HEARTBEAT_MS))
    } finally {
      running = false
    }
  }

  store.subscribe(() => {
    const { taken } = store.get()
    if (taken !== knownTaken) {
      // A tablet marked as taken no longer needs its notification.
      for (const id of Object.keys(taken)) {
        if (!Object.hasOwn(knownTaken, id)) void closeDoseNotification(id)
      }
      knownTaken = taken
    }
    check()
  })

  const wake = (): void => check()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('focus', wake)
  window.addEventListener('pageshow', wake)
  window.addEventListener('online', wake)
  check()
}
