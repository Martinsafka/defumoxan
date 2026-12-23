/** Helpers shared by the test files. Not part of the app. */

import { phaseForDay } from './regimen'
import type { Dose } from './schedule'

const HOUR_MS = 3_600_000

/**
 * Options for the tests that play through hundreds of generated courses. They run for
 * seconds where the others take milliseconds, and a shared CI runner is slower than a
 * laptop — Vitest's default limit of 5 s is too tight for them, so they get their own.
 */
export const SLOW = { timeout: 60_000 } as const

/**
 * The first rule a timetable breaks, or `null`: more tablets within the 24 hours from a
 * tablet than that tablet's daily maximum, two tablets closer than the dosing interval,
 * or a hole in the middle of a day. (For courses that meet no clock change.)
 */
export function brokenRule(
  doses: readonly Pick<Dose, 'id' | 'day' | 'at' | 'intervalMinutes'>[],
): string | null {
  let end = 0
  for (const [start, dose] of doses.entries()) {
    while (end < doses.length && (doses[end]?.at ?? Infinity) < dose.at + 24 * HOUR_MS) end++
    const maximum = phaseForDay(dose.day)?.tabletsPerDay ?? 2
    if (end - start > maximum) return `${end - start} tablets in the 24 h from ${dose.id}`
    const next = doses[start + 1]
    if (!next) continue
    const gap = next.at - dose.at
    if (gap < dose.intervalMinutes * 60_000) return `${next.id} follows ${dose.id} too soon`
    if (next.day === dose.day && gap !== dose.intervalMinutes * 60_000) {
      return `day ${dose.day} has a hole after ${dose.id}`
    }
  }
  return null
}

/** A reproducible pseudo-random sequence of integers below a bound. */
export function seededRandom(seed: number): (below: number) => number {
  let state = seed
  return (below) => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state % below
  }
}

/** A random clock time on a half hour. */
export const randomClock = (random: (below: number) => number): string =>
  `${String(random(24)).padStart(2, '0')}:${random(2) === 0 ? '00' : '30'}`
