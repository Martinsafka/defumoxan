/**
 * Wall-clock helpers.
 *
 * The plan is stored as local date / time strings and every day boundary is computed on
 * the calendar — never by adding 24 h — so a tablet planned for 08:00 stays at 08:00
 * across a daylight-saving change.
 */

/** Calendar date in the device's local zone: `YYYY-MM-DD`. */
export type LocalDate = string
/** Wall-clock time, 24 h: `HH:mm`. */
export type LocalTime = string
/** `YYYY-MM-DDTHH:mm` — the value format of `<input type="datetime-local">`. */
export type LocalDateTime = string

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2})$/
const DAY_MS = 86_400_000

const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

function ymd(date: LocalDate): [year: number, month: number, day: number] {
  return [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))]
}

function hm(time: LocalTime): [hours: number, minutes: number] {
  return [Number(time.slice(0, 2)), Number(time.slice(3, 5))]
}

function fromUtcParts(date: Date): LocalDate {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const [year, month, day] = ymd(value)
  const probe = new Date(Date.UTC(year, month - 1, day))
  // Rejects impossible dates (2027-02-30) and years the Date constructor would remap (0026).
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

export function isLocalTime(value: unknown): value is LocalTime {
  if (typeof value !== 'string' || !TIME_RE.test(value)) return false
  const [hours, minutes] = hm(value)
  return hours < 24 && minutes < 60
}

export function isLocalDateTime(value: unknown): value is LocalDateTime {
  if (typeof value !== 'string' || value.length !== 16 || value[10] !== 'T') return false
  return isLocalDate(value.slice(0, 10)) && isLocalTime(value.slice(11))
}

export const dateOf = (dateTime: LocalDateTime): LocalDate => dateTime.slice(0, 10)
export const timeOf = (dateTime: LocalDateTime): LocalTime => dateTime.slice(11, 16)
export const joinDateTime = (date: LocalDate, time: LocalTime): LocalDateTime => `${date}T${time}`

/** The instant (epoch ms) at which the local clock shows `date` `time`. */
export function toEpoch(date: LocalDate, time: LocalTime): number {
  const [year, month, day] = ymd(date)
  const [hours, minutes] = hm(time)
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime()
}

export function localDateOf(epoch: number): LocalDate {
  const date = new Date(epoch)
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function localTimeOf(epoch: number): LocalTime {
  const date = new Date(epoch)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = ymd(date)
  return fromUtcParts(new Date(Date.UTC(year, month - 1, day + days)))
}

/**
 * The same day of the month `months` later, clamped to the end of a shorter month
 * (31 Dec + 2 months → 28/29 Feb, not 3 Mar).
 */
export function addMonths(date: LocalDate, months: number): LocalDate {
  const [year, month, day] = ymd(date)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDayOfTarget = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate()
  target.setUTCDate(Math.min(day, lastDayOfTarget))
  return fromUtcParts(target)
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: LocalDate, to: LocalDate): number {
  const [y1, m1, d1] = ymd(from)
  const [y2, m2, d2] = ymd(to)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS)
}
