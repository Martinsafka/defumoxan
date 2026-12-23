/**
 * The persisted application state and its validation.
 *
 * Everything the app knows about a user lives in this one object, stored in the
 * browser's localStorage — per browser / device, never on a server. Because it outlives
 * app versions (and can be edited by hand), it is never trusted: `parseState` rebuilds
 * a valid state from whatever it finds.
 */

import { isLocalDate, isLocalDateTime, isLocalTime } from '../domain/local-time'
import { BASE_COURSE_DAYS, isExtensionMonths } from '../domain/regimen'
import { dateOfDay, type Extension, type Plan, type StartChange } from '../domain/schedule'

/** Bump when the shape changes, and add a migration in `parseState`. */
export const STATE_VERSION = 1
export const STORAGE_KEY = 'defumoxan:state'

export interface AppState {
  version: typeof STATE_VERSION
  plan: Plan | null
  /** Dose id → when the user marked it as taken (epoch ms). */
  taken: Record<string, number>
  /** The user's own switch for reminders; the browser permission is tracked separately. */
  remindersEnabled: boolean
  /** Tablets planned at or before this moment have already been announced (epoch ms). */
  notifiedUpTo: number
  installHintDismissed: boolean
}

export const emptyState = (): AppState => ({
  version: STATE_VERSION,
  plan: null,
  taken: {},
  remindersEnabled: false,
  notifiedUpTo: 0,
  installHintDismissed: false,
})

const DOSE_ID_RE = /^\d{1,4}-\d{1,2}$/
/** Highest treatment day a dose id can name. */
const MAX_DAY = 9999

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isTimestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

function parseExtension(raw: unknown): Extension | null {
  if (!isRecord(raw)) return null
  const { months, startDate, createdAt } = raw
  if (!isExtensionMonths(months) || !isLocalDate(startDate) || !isTimestamp(createdAt)) return null
  return { months, startDate, createdAt }
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

/**
 * Valid entries only, oldest first, one per day (the last one written wins). Whatever
 * they say, the schedule still enforces the daily maximum on its own.
 */
function parseStartChanges(raw: unknown): StartChange[] {
  if (!Array.isArray(raw)) return []
  const byDay = new Map<number, StartChange>()
  for (const item of raw as unknown[]) {
    if (!isRecord(item)) continue
    const { fromDay, time, keepBefore } = item
    if (!isCount(fromDay) || fromDay < 2 || fromDay > MAX_DAY || !isLocalTime(time)) continue
    byDay.set(fromDay, { fromDay, time, keepBefore: isCount(keepBefore) ? keepBefore : null })
  }
  return [...byDay.values()].sort((a, b) => a.fromDay - b.fromDay)
}

function parsePlan(raw: unknown): Plan | null {
  if (!isRecord(raw) || !isLocalDateTime(raw.firstDoseAt)) return null
  const plan: Plan = {
    firstDoseAt: raw.firstDoseAt,
    startChanges: parseStartChanges(raw.startChanges),
    extension: null,
  }
  const extension = parseExtension(raw.extension)
  // An extension can only follow the base course.
  if (extension && extension.startDate >= dateOfDay(plan, BASE_COURSE_DAYS + 1)) {
    plan.extension = extension
  }
  return plan
}

function parseTaken(raw: unknown): Record<string, number> {
  const taken: Record<string, number> = {}
  if (!isRecord(raw)) return taken
  for (const [id, at] of Object.entries(raw)) {
    if (DOSE_ID_RE.test(id) && isTimestamp(at)) taken[id] = at
  }
  return taken
}

/** Builds a valid state from parsed JSON of unknown shape. Never throws. */
export function parseState(raw: unknown): AppState {
  const state = emptyState()
  if (!isRecord(raw) || raw.version !== STATE_VERSION) return state
  state.plan = parsePlan(raw.plan)
  if (state.plan) {
    state.taken = parseTaken(raw.taken)
    if (isTimestamp(raw.notifiedUpTo)) state.notifiedUpTo = raw.notifiedUpTo
  }
  state.remindersEnabled = raw.remindersEnabled === true
  state.installHintDismissed = raw.installHintDismissed === true
  return state
}

/** Reads a stored JSON string. Never throws. */
export function deserialize(json: string | null): AppState {
  if (json === null) return emptyState()
  try {
    return parseState(JSON.parse(json) as unknown)
  } catch {
    return emptyState()
  }
}
