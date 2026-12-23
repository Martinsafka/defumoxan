/**
 * The small vocabulary shared by the page and the service worker. Imported by both, so it
 * must not touch `window`, `document` or any worker global.
 */

/** Notification action: "I have taken this tablet". */
export const ACTION_TAKEN = 'taken'

/** Message the worker posts to an open window after that action. */
export const MSG_DOSE_TAKEN = 'dose-taken'

/** URL hash the worker opens the app with when no window is open: `#taken=<doseId>`. */
export const TAKEN_HASH_PREFIX = 'taken='

export interface DoseNotificationData {
  doseId: string
}

export interface DoseTakenMessage {
  type: typeof MSG_DOSE_TAKEN
  doseId: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function isDoseNotificationData(value: unknown): value is DoseNotificationData {
  return isRecord(value) && typeof value.doseId === 'string'
}

export function isDoseTakenMessage(value: unknown): value is DoseTakenMessage {
  return isRecord(value) && value.type === MSG_DOSE_TAKEN && typeof value.doseId === 'string'
}
