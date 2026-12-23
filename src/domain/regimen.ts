/**
 * Dosing regimen — the single source of truth for every number the app schedules.
 *
 * BASE_PHASES mirrors the table in section 3 ("Jak se Defumoxan užívá") of the Czech
 * package leaflet: Defumoxan 1,5 mg tablety, sp. zn. sukls323763/2025, revised
 * 31. 10. 2025 (SÚKL code 0232285). The `dosing` and `maxDaily` strings are the
 * leaflet's wording, verbatim.
 *
 * Do not change anything here without updating agent_docs/dosing.md and citing the
 * source — see the invariants in AGENTS.md.
 */

export interface Phase {
  /** First and last treatment day of the phase (1-based, inclusive). */
  fromDay: number
  toDay: number
  /** Minutes between two tablets within one day. */
  intervalMinutes: number
  /** Tablets planned per day — the leaflet's "maximální denní dávka". */
  tabletsPerDay: number
  /** How many of them (counted from the end of the day) the leaflet leaves optional. */
  optionalTablets: number
  /** Leaflet column "Doporučené dávkování". */
  dosing: string
  /** Leaflet column "Maximální denní dávka". */
  maxDaily: string
}

/**
 * Gap between the two tablets of a twice-daily day.
 *
 * App decision, not leaflet text: the leaflet only says "1–2 tablety denně". Ten hours is
 * the span the leaflet's own earlier phases produce (6 × 2 h, 5 × 2.5 h, 3 × 5 h), so the
 * second tablet lands where the last tablet of the day has been all along.
 */
export const TWICE_DAILY_GAP_MINUTES = 600

export const BASE_PHASES: readonly Phase[] = [
  {
    fromDay: 1,
    toDay: 3,
    intervalMinutes: 120,
    tabletsPerDay: 6,
    optionalTablets: 0,
    dosing: '1 tableta každé 2 hodiny',
    maxDaily: '6 tablet',
  },
  {
    fromDay: 4,
    toDay: 12,
    intervalMinutes: 150,
    tabletsPerDay: 5,
    optionalTablets: 0,
    dosing: '1 tableta každé 2,5 hodiny',
    maxDaily: '5 tablet',
  },
  {
    fromDay: 13,
    toDay: 16,
    intervalMinutes: 180,
    tabletsPerDay: 4,
    optionalTablets: 0,
    dosing: '1 tableta každé 3 hodiny',
    maxDaily: '4 tablety',
  },
  {
    fromDay: 17,
    toDay: 20,
    intervalMinutes: 300,
    tabletsPerDay: 3,
    optionalTablets: 0,
    dosing: '1 tableta každých 5 hodin',
    maxDaily: '3 tablety',
  },
  {
    fromDay: 21,
    toDay: 25,
    intervalMinutes: TWICE_DAILY_GAP_MINUTES,
    tabletsPerDay: 2,
    optionalTablets: 1,
    dosing: '1–2 tablety denně',
    maxDaily: 'do 2 tablet',
  },
]

/** Leaflet: "Doba trvání léčby je 25 dní." */
export const BASE_COURSE_DAYS = 25

/** Leaflet: "S kouřením je třeba přestat nejpozději do 5. dne léčby." */
export const QUIT_SMOKING_BY_DAY = 5

/**
 * Extended dosing — NOT part of the package leaflet. It is a feature requested by the
 * project owner: after the 25-day course the user may continue with two tablets a day
 * for 2, 3 or 6 months. The UI must keep labelling it as outside the leaflet.
 */
export const EXTENSION_MONTH_OPTIONS = [2, 3, 6] as const
export type ExtensionMonths = (typeof EXTENSION_MONTH_OPTIONS)[number]
export const EXTENSION_TABLETS_PER_DAY = 2
export const EXTENSION_DOSING = '2 tablety denně'

export function isExtensionMonths(value: unknown): value is ExtensionMonths {
  return EXTENSION_MONTH_OPTIONS.some((option) => option === value)
}

export function phaseForDay(day: number): Phase | null {
  return BASE_PHASES.find((phase) => day >= phase.fromDay && day <= phase.toDay) ?? null
}
