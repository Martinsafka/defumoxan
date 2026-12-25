/** Czech wording and number / date formatting shared by the views and the reminders. */

import { diffDays, localDateOf, type LocalDate, type LocalTime } from '../domain/local-time'
import { EXTENSION_DOSING, phaseForDay, type Phase } from '../domain/regimen'
import type { DayGroup, Dose, ShortenedDay } from '../domain/schedule'

const LOCALE = 'cs-CZ'

const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
})
const dateFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric' })

/** Noon avoids any edge around midnight or a clock change when only the date matters. */
function atNoon(date: LocalDate): Date {
  return new Date(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    12,
  )
}

/** `8:00` */
export const formatTime = (epoch: number): string => timeFormat.format(epoch)

/** A stored clock time the way the app prints times: `08:00` → `8:00`. */
export const formatClock = (time: LocalTime): string => time.replace(/^0/, '')

/** Hours whose Czech name takes "ve": ve dvě, ve tři, ve čtyři, ve dvanáct, ve dvacet… */
const VE_HOURS = new Set([2, 3, 4, 12, 13, 14, 20, 21, 22, 23])

/** `v 8:00`, `ve 12:00` */
export function atTime(epoch: number): string {
  return `${VE_HOURS.has(new Date(epoch).getHours()) ? 've' : 'v'} ${formatTime(epoch)}`
}

/** The same for a stored clock time. */
export function atClock(time: LocalTime): string {
  return `${VE_HOURS.has(Number(time.slice(0, 2))) ? 've' : 'v'} ${formatClock(time)}`
}

/** `st 23. 12.` */
export const formatDay = (date: LocalDate): string => dayFormat.format(atNoon(date))
/** `27. 12.` — for running text, where the weekday abbreviation "ne" (Sunday) reads as "not". */
export const formatDate = (date: LocalDate): string => dateFormat.format(atNoon(date))

export function formatDayRange(from: LocalDate, to: LocalDate): string {
  return from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`
}

type PluralForms = readonly [one: string, few: string, many: string]

/** Czech plural: 1 tableta, 2–4 tablety, 5+ tablet. */
export function plural(count: number, forms: PluralForms): string {
  if (count === 1) return forms[0]
  return count >= 2 && count <= 4 ? forms[1] : forms[2]
}

export const tablets = (count: number): string =>
  `${count} ${plural(count, ['tableta', 'tablety', 'tablet'])}`
export const months = (count: number): string =>
  `${count} ${plural(count, ['měsíc', 'měsíce', 'měsíců'])}`
export const days = (count: number): string => `${count} ${plural(count, ['den', 'dny', 'dní'])}`

/** A time span for "za …" / "před …": `45 min`, `1 h 12 min`, `2 dny 3 h`. */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000))
  if (totalMinutes < 60) return `${totalMinutes} min`
  const totalHours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (totalHours < 24) return minutes === 0 ? `${totalHours} h` : `${totalHours} h ${minutes} min`
  const wholeDays = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return hours === 0 ? days(wholeDays) : `${days(wholeDays)} ${hours} h`
}

/** `dnes`, `zítra`, `včera`, otherwise the short date. */
export function relativeDay(at: number, now: number): string {
  const date = localDateOf(at)
  const offset = diffDays(localDateOf(now), date)
  if (offset === 0) return 'dnes'
  if (offset === 1) return 'zítra'
  if (offset === -1) return 'včera'
  return formatDay(date)
}

/** `dnes`, `zítra`, `včera`, otherwise the short date — for a calendar date. */
export const relativeDate = (date: LocalDate, now: number): string =>
  relativeDay(atNoon(date).getTime(), now)

/** "From that day on": `ode dneška`, `od zítřka`, `od čt 24. 12.` */
export function sinceDate(date: LocalDate, now: number): string {
  const offset = diffDays(localDateOf(now), date)
  if (offset === 0) return 'ode dneška'
  if (offset === 1) return 'od zítřka'
  return `od ${formatDay(date)}`
}

/** `a`, `a a b`, `a, b a c` */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`
}

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** `Den 3` for the base course, a plain label for the extension. */
export const stageLabel = (dose: Dose): string =>
  dose.stage === 'base' ? `Den ${dose.day}` : 'Prodloužené dávkování'

/** `tableta 2/6` */
export const tabletLabel = (dose: Dose): string => `tableta ${dose.n}/${dose.ofDay}`

/** Leaflet wording of a phase: `1 tableta každé 2 hodiny · nejvýše 6 tablet denně`. */
export function dosingLine(phase: Phase): string {
  // "1–2 tablety denně" already states its own maximum.
  return phase.optionalTablets > 0
    ? phase.dosing
    : `${phase.dosing} · nejvýše ${phase.maxDaily} denně`
}

export const extensionDosingLine = `${EXTENSION_DOSING} · nad rámec příbalového letáku`

/** Heading of a run of equally planned days: `Den 4–12`. */
export function groupTitle(group: DayGroup): string {
  if (group.stage === 'extension') return 'Prodloužené dávkování'
  return group.fromDay === group.toDay
    ? `Den ${group.fromDay}`
    : `Den ${group.fromDay}–${group.toDay}`
}

export function groupDosing(group: DayGroup): string {
  if (group.stage === 'extension') return extensionDosingLine
  const phase = phaseForDay(group.fromDay)
  return phase ? dosingLine(phase) : ''
}

/** Why a day can have fewer tablets than its dosing gives (see agent_docs/dosing.md). */
export const DAILY_MAXIMUM_RULE =
  'Plán hlídá, aby během žádných 24 hodin nevyšlo víc tablet, než je maximální denní dávka.'

/** `4 tablety místo 5`, `žádná tableta místo 5` */
export const shortenedCount = ({ planned, full }: ShortenedDay): string =>
  `${planned === 0 ? 'žádná tableta' : tablets(planned)} místo ${full}`

/** Which days are shortened and why: `Den 1: 2 tablety místo 6. Plán hlídá…` Empty when none is. */
export function shortenedDaysNote(days: readonly ShortenedDay[]): string {
  if (days.length === 0) return ''
  const list = days.map((entry) => `den ${entry.day}: ${shortenedCount(entry)}`).join(', ')
  return `${capitalize(list)}. ${DAILY_MAXIMUM_RULE}`
}

/** The same for the day that the "today" view shows. */
export const shortenedTodayNote = (entry: ShortenedDay): string =>
  `Dnes ${shortenedCount(entry)}. ${DAILY_MAXIMUM_RULE}`

export const WATER_HINT = 'Tabletu zapijte dostatečným množstvím vody.'

/** The package leaflet the dosing comes from (see agent_docs/dosing.md). */
export const LEAFLET = {
  product: 'Defumoxan 1,5 mg tablety',
  reference: 'sp. zn. sukls323763/2025, revize 31. 10. 2025',
  url: 'https://prehledy.sukl.cz/prehled_leciv.html#/leciva/0232285',
} as const

/**
 * The Android app: the newest APK among the repository's releases. The file name is the
 * one the workflow publishes (.github/workflows/deploy.yml); README links to it as well.
 */
export const ANDROID_APP_URL =
  'https://github.com/Martinsafka/defumoxan/releases/latest/download/defumoxan.apk'

/** Label of the button on a tablet's notification that ticks the tablet off. */
export const TAKEN_LABEL = 'Užito'

/** Texts of the system notification for a tablet. */
export function reminderTexts(dose: Dose): { title: string; body: string; takenLabel: string } {
  const optional = dose.optional ? ' · volitelná' : ''
  return {
    title: 'Čas na tabletu Defumoxan',
    body: `${stageLabel(dose)} · ${tabletLabel(dose)} · ${formatTime(dose.at)}${optional}`,
    takenLabel: TAKEN_LABEL,
  }
}

/** How the Android app's reminders are listed in the phone's notification settings. */
export const REMINDER_CHANNEL = {
  name: 'Připomínky tablet',
  description: 'Upozornění, že je čas na tabletu.',
} as const
