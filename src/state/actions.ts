/** What the UI calls: transitions applied to the store at the current time. */

import type { LocalTime } from '../domain/local-time'
import type { ExtensionMonths } from '../domain/regimen'
import { store } from './store'
import {
  cancelExtension,
  confirmTaken,
  dismissInstallHint,
  extendPlan,
  markTaken,
  resetPlan,
  setDailyStart,
  setReminders,
  startPlan,
  unmarkTaken,
  type PlanInput,
} from './transitions'

/** Ask the browser not to evict our data under storage pressure. Best effort. */
function requestPersistentStorage(): void {
  try {
    void navigator.storage?.persist?.().catch(() => undefined)
  } catch {
    // Not supported — nothing to do.
  }
}

export const actions = {
  startPlan(input: PlanInput): void {
    store.update((state) => startPlan(state, input, Date.now()))
    requestPersistentStorage()
  },
  markTaken(doseId: string): void {
    store.update((state) => markTaken(state, doseId, Date.now()))
  },
  /** From a notification's "taken" button — see `confirmTaken` for what it accepts. */
  confirmTaken(doseId: string): void {
    store.update((state) => confirmTaken(state, doseId, Date.now()))
  },
  unmarkTaken(doseId: string): void {
    store.update((state) => unmarkTaken(state, doseId))
  },
  /** Applies from the next day that has not begun — see `changeDailyStart`. */
  setDailyStart(time: LocalTime): void {
    store.update((state) => setDailyStart(state, time, Date.now()))
  },
  extendPlan(months: ExtensionMonths): void {
    store.update((state) => extendPlan(state, months, Date.now()))
  },
  cancelExtension(): void {
    store.update(cancelExtension)
  },
  setReminders(enabled: boolean): void {
    store.update((state) => setReminders(state, enabled, Date.now()))
  },
  dismissInstallHint(): void {
    store.update(dismissInstallHint)
  },
  resetPlan(): void {
    store.update(resetPlan)
  },
}
