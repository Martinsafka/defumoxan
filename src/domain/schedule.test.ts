import { describe, expect, it } from 'vitest'
import { localDateOf, localTimeOf, toEpoch } from './local-time'
import { BASE_PHASES, phaseForDay } from './regimen'
import {
  buildSchedule,
  courseDates,
  createExtension,
  createPlan,
  dateOfDay,
  dayOfDate,
  extensionRange,
  groupDays,
  latestDailyStart,
  retime,
  shortenedDays,
  startTimeOfDay,
  type Dose,
  type Plan,
} from './schedule'
import { brokenRule, randomClock, seededRandom, SLOW } from './test-support'

const plan = (overrides: Partial<Plan> = {}): Plan => ({
  firstDoseAt: '2026-12-23T08:00',
  startChanges: [],
  extension: null,
  ...overrides,
})

/** A change of the daily start made at `now`, when everything planned until then is behind. */
function retimedAt(p: Plan, fromDay: number, time: string, now: number): Plan {
  const settled = buildSchedule(p).filter((dose) => dose.day === fromDay - 1 && dose.at <= now)
  return retime(p, fromDay, time, settled.length, now)
}

const ofDay = (doses: Dose[], day: number): Dose[] => doses.filter((dose) => dose.day === day)
const clock = (doses: Dose[]): string[] => doses.map((dose) => localTimeOf(dose.at))

const HOUR_MS = 3_600_000

describe('regimen (package leaflet table)', () => {
  it('covers days 1–25 without gaps or overlaps', () => {
    let expectedFrom = 1
    for (const phase of BASE_PHASES) {
      expect(phase.fromDay).toBe(expectedFrom)
      expect(phase.toDay).toBeGreaterThanOrEqual(phase.fromDay)
      expectedFrom = phase.toDay + 1
    }
    expect(expectedFrom).toBe(26)
  })

  it('matches the leaflet: interval and maximum daily dose per phase', () => {
    const table = BASE_PHASES.map((phase) => [
      phase.fromDay,
      phase.toDay,
      phase.intervalMinutes,
      phase.tabletsPerDay,
    ])
    expect(table).toEqual([
      [1, 3, 120, 6],
      [4, 12, 150, 5],
      [13, 16, 180, 4],
      [17, 20, 300, 3],
      [21, 25, 600, 2],
    ])
  })

  it('finds the phase of a day', () => {
    expect(phaseForDay(1)?.tabletsPerDay).toBe(6)
    expect(phaseForDay(12)?.tabletsPerDay).toBe(5)
    expect(phaseForDay(13)?.tabletsPerDay).toBe(4)
    expect(phaseForDay(25)?.tabletsPerDay).toBe(2)
    expect(phaseForDay(0)).toBeNull()
    expect(phaseForDay(26)).toBeNull()
  })
})

describe('base course', () => {
  const doses = buildSchedule(plan())

  it('plans the leaflet number of tablets on every day', () => {
    const perDay = Array.from({ length: 25 }, (_, i) => ofDay(doses, i + 1).length)
    expect(perDay).toEqual([
      ...Array<number>(3).fill(6),
      ...Array<number>(9).fill(5),
      ...Array<number>(4).fill(4),
      ...Array<number>(4).fill(3),
      ...Array<number>(5).fill(2),
    ])
    expect(doses).toHaveLength(101)
  })

  it('spaces the tablets by the phase interval, starting at the first tablet time', () => {
    expect(clock(ofDay(doses, 1))).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'])
    expect(clock(ofDay(doses, 3))).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'])
    expect(clock(ofDay(doses, 4))).toEqual(['08:00', '10:30', '13:00', '15:30', '18:00'])
    expect(clock(ofDay(doses, 12))).toEqual(['08:00', '10:30', '13:00', '15:30', '18:00'])
    expect(clock(ofDay(doses, 13))).toEqual(['08:00', '11:00', '14:00', '17:00'])
    expect(clock(ofDay(doses, 17))).toEqual(['08:00', '13:00', '18:00'])
    expect(clock(ofDay(doses, 21))).toEqual(['08:00', '18:00'])
    expect(clock(ofDay(doses, 25))).toEqual(['08:00', '18:00'])
  })

  it('puts every treatment day on its own calendar date', () => {
    expect(localDateOf(ofDay(doses, 1)[0]!.at)).toBe('2026-12-23')
    expect(localDateOf(ofDay(doses, 10)[0]!.at)).toBe('2027-01-01')
    expect(localDateOf(ofDay(doses, 25)[0]!.at)).toBe('2027-01-16')
  })

  it('marks only the second tablet of days 21–25 as optional ("1–2 tablety denně")', () => {
    const optional = doses.filter((dose) => dose.optional)
    expect(optional.map((dose) => dose.id)).toEqual(['21-2', '22-2', '23-2', '24-2', '25-2'])
  })

  it('numbers the tablets and keeps ids unique and chronological', () => {
    expect(doses[0]).toMatchObject({ id: '1-1', day: 1, n: 1, ofDay: 6, stage: 'base' })
    expect(doses.at(-1)).toMatchObject({ id: '25-2', day: 25, n: 2, ofDay: 2, stage: 'base' })
    expect(new Set(doses.map((dose) => dose.id)).size).toBe(doses.length)
    for (let i = 1; i < doses.length; i++) {
      expect(doses[i]!.at).toBeGreaterThan(doses[i - 1]!.at)
    }
  })

  it('never plans two tablets closer than the phase interval', () => {
    for (let i = 1; i < doses.length; i++) {
      const gapMinutes = (doses[i]!.at - doses[i - 1]!.at) / 60_000
      expect(gapMinutes).toBeGreaterThanOrEqual(doses[i - 1]!.intervalMinutes)
    }
  })

  it('keeps the daily clock time across a daylight-saving change', () => {
    // Clocks go forward on 28 March 2027; day 9 of this plan is that Sunday.
    const spring = buildSchedule(plan({ firstDoseAt: '2027-03-20T08:00' }))
    for (let day = 1; day <= 25; day++) {
      expect(localTimeOf(ofDay(spring, day)[0]!.at)).toBe('08:00')
    }
    const hoursBetween = (ofDay(spring, 9)[0]!.at - ofDay(spring, 8)[0]!.at) / 3_600_000
    expect(hoursBetween).toBe(23)
  })

  it('resolves dates and day numbers both ways', () => {
    const p = plan()
    expect(dateOfDay(p, 1)).toBe('2026-12-23')
    expect(dateOfDay(p, 25)).toBe('2027-01-16')
    expect(dayOfDate(p, '2026-12-23')).toBe(1)
    expect(dayOfDate(p, '2027-01-16')).toBe(25)
    expect(dayOfDate(p, '2026-12-22')).toBe(0)
    expect(courseDates(p)).toEqual({
      start: '2026-12-23',
      quitBy: '2026-12-27',
      baseEnd: '2027-01-16',
      extension: null,
    })
  })
})

describe('separate daily start', () => {
  it('keeps every day at the clock time of the first tablet by default', () => {
    const p = createPlan('2026-12-23T09:40', null)
    expect(p).toEqual({ firstDoseAt: '2026-12-23T09:40', startChanges: [], extension: null })
    expect(createPlan('2026-12-23T09:40', '09:40')).toEqual(p)
    expect(startTimeOfDay(p, 1)).toBe('09:40')
    expect(startTimeOfDay(p, 7)).toBe('09:40')
    expect(latestDailyStart(p)).toBe('09:40')
  })

  it('starts day 1 at the first tablet and later days at the daily start', () => {
    const p = createPlan('2026-12-23T06:00', '09:00')
    expect(p.startChanges).toEqual([{ fromDay: 2, time: '09:00', keepBefore: null }])
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 1))).toEqual(['06:00', '08:00', '10:00', '12:00', '14:00', '16:00'])
    expect(clock(ofDay(doses, 2))).toEqual(['09:00', '11:00', '13:00', '15:00', '17:00', '19:00'])
    expect(clock(ofDay(doses, 4))).toEqual(['09:00', '11:30', '14:00', '16:30', '19:00'])
    expect(localDateOf(ofDay(doses, 2)[0]!.at)).toBe('2026-12-24')
    expect(startTimeOfDay(p, 1)).toBe('06:00')
    expect(latestDailyStart(p)).toBe('09:00')
    expect(shortenedDays(p)).toEqual([])
  })
})

describe('first days next to an earlier daily start', () => {
  it('gives day 1 only the room that the next morning leaves in the first 24 hours', () => {
    // Day 2 has 07:00–13:00 (four tablets) within 24 hours of the first tablet at 14:00.
    const p = createPlan('2026-12-23T14:00', '07:00')
    expect(p.startChanges).toEqual([{ fromDay: 2, time: '07:00', keepBefore: 2 }])
    const doses = buildSchedule(p)
    const day1 = ofDay(doses, 1)
    expect(clock(day1)).toEqual(['14:00', '16:00'])
    expect(day1.map((dose) => [dose.id, dose.ofDay])).toEqual([
      ['1-1', 2],
      ['1-2', 2],
    ])
    expect(clock(ofDay(doses, 2))).toEqual(['07:00', '09:00', '11:00', '13:00', '15:00', '17:00'])
    expect(shortenedDays(p)).toEqual([{ day: 1, planned: 2, full: 6 }])
  })

  it('drops just the last tablet when the next day starts a little earlier', () => {
    const doses = buildSchedule(createPlan('2026-12-23T10:00', '08:00'))
    expect(clock(ofDay(doses, 1))).toEqual(['10:00', '12:00', '14:00', '16:00', '18:00'])
    expect(ofDay(doses, 2)).toHaveLength(6)
  })

  it('lets day 2 give way when the first tablet alone is one too many', () => {
    // All six tablets of day 2 (07:00–17:00) fall within 24 hours of the tablet at 22:00.
    const p = createPlan('2026-12-23T22:00', '07:00')
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 1))).toEqual(['22:00'])
    const day2 = ofDay(doses, 2)
    // Of the two runs of five, the one that starts at the time asked for.
    expect(clock(day2)).toEqual(['07:00', '09:00', '11:00', '13:00', '15:00'])
    expect(day2.map((dose) => dose.id)).toEqual(['2-1', '2-2', '2-3', '2-4', '2-5'])
    expect(day2.every((dose) => dose.ofDay === 5)).toBe(true)
    expect(clock(ofDay(doses, 3))).toEqual(['07:00', '09:00', '11:00', '13:00', '15:00', '17:00'])
    expect(shortenedDays(p)).toEqual([
      { day: 1, planned: 1, full: 6 },
      { day: 2, planned: 5, full: 6 },
    ])
  })

  it('keeps one interval between the first tablet and day 2', () => {
    // 00:15 would come 45 minutes after the first tablet.
    const doses = buildSchedule(createPlan('2026-12-23T23:30', '00:15'))
    expect(clock(ofDay(doses, 1))).toEqual(['23:30'])
    expect(clock(ofDay(doses, 2))).toEqual(['02:15', '04:15', '06:15', '08:15', '10:15'])
  })

  it('trims nothing with the default daily start, even past midnight', () => {
    const p = createPlan('2026-12-23T19:00', null)
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 1))).toEqual(['19:00', '21:00', '23:00', '01:00', '03:00', '05:00'])
    expect(ofDay(doses, 2)).toHaveLength(6)
    expect(shortenedDays(p)).toEqual([])
  })

  it('measures the first 24 hours by the wall clock across a clock change', () => {
    // Clocks go forward in the night after day 1: 08:00 the next day is 23 hours later.
    const doses = buildSchedule(createPlan('2027-03-27T08:00', null))
    expect(ofDay(doses, 1)).toHaveLength(6)
    expect(ofDay(doses, 2)).toHaveLength(6)
    expect(ofDay(doses, 2)[0]!.at - ofDay(doses, 1)[0]!.at).toBe(23 * HOUR_MS)
  })

  it('counts no more than 24 real hours in the night the clocks go back', () => {
    // That night lasts an hour longer: 19:00 the next day is a full 24 hours after 20:00,
    // so both days fit whole — although the same clock time is still an hour away.
    const p = createPlan('2027-10-30T20:00', '19:00')
    expect(p.startChanges).toEqual([{ fromDay: 2, time: '19:00', keepBefore: null }])
    expect(shortenedDays(p)).toEqual([])
    const doses = buildSchedule(p)
    expect(ofDay(doses, 2)[0]!.at - ofDay(doses, 1)[0]!.at).toBe(24 * HOUR_MS)
    expect(brokenRule(doses)).toBeNull()

    // Half an hour earlier it is less than 24 hours: day 1 gives up its last tablet.
    expect(createPlan('2027-10-30T20:00', '18:30').startChanges).toEqual([
      { fromDay: 2, time: '18:30', keepBefore: 5 },
    ])
  })

  it('never plans more tablets into any 24 hours than the daily maximum', SLOW, () => {
    // Every first-tablet time against every daily start, in half-hour steps. The course
    // from 4 January 2027 meets no clock change, so 24 hours are 24 hours.
    const halfHours = Array.from(
      { length: 48 },
      (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 === 0 ? '00' : '30'}`,
    )
    let checked = 0
    for (const first of halfHours) {
      for (const dailyStart of [null, ...halfHours]) {
        const doses = buildSchedule(createPlan(`2027-01-04T${first}`, dailyStart))
        expect(doses[0]!.at).toBe(toEpoch('2027-01-04', first))
        const broken = brokenRule(doses)
        if (broken) throw new Error(`${first} / ${dailyStart}: ${broken}`)
        checked++
      }
    }
    expect(checked).toBe(48 * 49)
  })
})

describe('daily start changed during the course', () => {
  const six = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
  const five = ['08:00', '10:30', '13:00', '15:30', '18:00']

  it('applies from its day on and leaves earlier days as they were', () => {
    const p = retimedAt(plan(), 6, '09:30', toEpoch('2026-12-27', '12:00'))
    expect(p.startChanges).toEqual([{ fromDay: 6, time: '09:30', keepBefore: null }])
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 5))).toEqual(five)
    expect(clock(ofDay(doses, 6))).toEqual(['09:30', '12:00', '14:30', '17:00', '19:30'])
    expect(clock(ofDay(doses, 25))).toEqual(['09:30', '19:30'])
    expect(startTimeOfDay(p, 1)).toBe('08:00')
    expect(startTimeOfDay(p, 5)).toBe('08:00')
    expect(startTimeOfDay(p, 6)).toBe('09:30')
    expect(latestDailyStart(p)).toBe('09:30')
    expect(doses).toHaveLength(101)
    expect(shortenedDays(p)).toEqual([])
  })

  it('lets the tablets of today that are still ahead give way to an earlier start', () => {
    // Noon of day 5: 08:00 and 10:30 are behind. With 18:00 gone, day 6 fits from 07:00.
    const p = retimedAt(plan(), 6, '07:00', toEpoch('2026-12-27', '12:00'))
    expect(p.startChanges).toEqual([{ fromDay: 6, time: '07:00', keepBefore: 4 }])
    const doses = buildSchedule(p)
    const day5 = ofDay(doses, 5)
    expect(clock(day5)).toEqual(['08:00', '10:30', '13:00', '15:30'])
    expect(day5.map((dose) => [dose.id, dose.ofDay])).toEqual([
      ['5-1', 4],
      ['5-2', 4],
      ['5-3', 4],
      ['5-4', 4],
    ])
    expect(clock(ofDay(doses, 6))).toEqual(['07:00', '09:30', '12:00', '14:30', '17:00'])
    expect(shortenedDays(p)).toEqual([{ day: 5, planned: 4, full: 5 }])
  })

  it('shortens the new day only when what is behind leaves no other way', () => {
    // The evening of day 2: all six tablets are behind. Day 3 from 06:00 would start
    // 22 hours after day 2, so its 06:00 tablet goes — and only on that day.
    const p = retimedAt(plan(), 3, '06:00', toEpoch('2026-12-24', '21:00'))
    expect(p.startChanges).toEqual([{ fromDay: 3, time: '06:00', keepBefore: null }])
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 2))).toEqual(six)
    const day3 = ofDay(doses, 3)
    expect(clock(day3)).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00'])
    expect(day3.map((dose) => dose.id)).toEqual(['3-1', '3-2', '3-3', '3-4', '3-5'])
    expect(day3.every((dose) => dose.ofDay === 5)).toBe(true)
    expect(clock(ofDay(doses, 4))).toEqual(['06:00', '08:30', '11:00', '13:30', '16:00'])
    expect(shortenedDays(p)).toEqual([{ day: 3, planned: 5, full: 6 }])
  })

  it('switches from nights to mornings on the first evening', () => {
    // First tablet at 20:00, the rest of day 1 would run through the night. At 22:30
    // two tablets are behind; four more fit into their 24 hours the next morning.
    const p = retimedAt(
      createPlan('2026-12-23T20:00', null),
      2,
      '07:00',
      toEpoch('2026-12-23', '22:30'),
    )
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 1))).toEqual(['20:00', '22:00'])
    expect(clock(ofDay(doses, 2))).toEqual(['07:00', '09:00', '11:00', '13:00'])
    expect(clock(ofDay(doses, 3))).toEqual(['07:00', '09:00', '11:00', '13:00', '15:00', '17:00'])
    expect(shortenedDays(p)).toEqual([
      { day: 1, planned: 2, full: 6 },
      { day: 2, planned: 4, full: 6 },
    ])
  })

  it('leaves a day empty when it would have to make room for all of the next', () => {
    // Evenings from 20:00. On the morning of day 4 (its tablets still ahead) the start
    // moves to 07:00: day 5 then starts 11 hours after day 4 would have.
    const p = retimedAt(
      createPlan('2026-12-23T20:00', null),
      5,
      '07:00',
      toEpoch('2026-12-26', '08:30'),
    )
    expect(p.startChanges).toEqual([{ fromDay: 5, time: '07:00', keepBefore: 0 }])
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 3))).toEqual(['20:00', '22:00', '00:00', '02:00', '04:00', '06:00'])
    expect(ofDay(doses, 4)).toEqual([])
    expect(clock(ofDay(doses, 5))).toEqual(['07:00', '09:30', '12:00', '14:30', '17:00'])
    expect(shortenedDays(p)).toEqual([{ day: 4, planned: 0, full: 5 }])
    expect(groupDays(doses).map((group) => [group.fromDay, group.toDay])).toContainEqual([1, 3])
  })

  it('keeps the tablet the leaflet asks for when a 1–2 tablet day loses one', () => {
    // Noon of day 21: the optional 18:00 tablet gives way to day 22 from 06:00.
    const noon = retimedAt(plan(), 22, '06:00', toEpoch('2027-01-12', '12:00'))
    expect(ofDay(buildSchedule(noon), 21).map((dose) => dose.optional)).toEqual([false])
    expect(ofDay(buildSchedule(noon), 22).map((dose) => dose.optional)).toEqual([false, true])

    // The same in the evening, with both tablets behind: day 22 keeps its second tablet,
    // now as the one that is asked for.
    const evening = retimedAt(plan(), 22, '06:00', toEpoch('2027-01-12', '21:00'))
    expect(ofDay(buildSchedule(evening), 21).map((dose) => dose.optional)).toEqual([false, true])
    const day22 = ofDay(buildSchedule(evening), 22)
    expect(clock(day22)).toEqual(['16:00'])
    expect(day22[0]).toMatchObject({ id: '22-1', n: 1, ofDay: 1, optional: false })
    expect(clock(ofDay(buildSchedule(evening), 23))).toEqual(['06:00', '16:00'])
  })

  it('replaces a change made earlier the same day', () => {
    const noon = toEpoch('2026-12-27', '12:00')
    const first = retimedAt(plan(), 6, '07:00', noon)
    expect(clock(ofDay(buildSchedule(first), 5))).toEqual(['08:00', '10:30', '13:00', '15:30'])

    const later = retimedAt(first, 6, '09:00', noon + HOUR_MS)
    expect(later.startChanges).toEqual([{ fromDay: 6, time: '09:00', keepBefore: null }])
    expect(clock(ofDay(buildSchedule(later), 5))).toEqual(five)

    // Back to the time that applies anyway: no change is left.
    expect(retimedAt(first, 6, '08:00', noon + HOUR_MS)).toEqual(plan())
    expect(retimedAt(plan(), 6, '08:00', noon)).toEqual(plan())
  })

  it('does not bring back a tablet whose time passed while it was out of the plan', () => {
    const first = retimedAt(plan(), 6, '07:00', toEpoch('2026-12-27', '12:00'))
    // 18:00 was dropped at noon. At 19:00 the start moves back — too late for that tablet.
    const back = retimedAt(first, 6, '08:00', toEpoch('2026-12-27', '19:00'))
    expect(back.startChanges).toEqual([{ fromDay: 6, time: '08:00', keepBefore: 4 }])
    expect(clock(ofDay(buildSchedule(back), 5))).toEqual(['08:00', '10:30', '13:00', '15:30'])
    expect(clock(ofDay(buildSchedule(back), 6))).toEqual(five)
  })

  it('moves the extension days as well', () => {
    const extension = { months: 2 as const, startDate: '2027-01-17', createdAt: 0 }
    // The evening of day 29: its tablets (08:00, 18:00) are behind.
    const p = retimedAt(plan({ extension }), 30, '06:00', toEpoch('2027-01-20', '21:00'))
    const doses = buildSchedule(p)
    expect(clock(ofDay(doses, 29))).toEqual(['08:00', '18:00'])
    // The 06:00 tablet of day 30 would be the third within 24 hours.
    expect(clock(ofDay(doses, 30))).toEqual(['16:00'])
    expect(ofDay(doses, 30)[0]).toMatchObject({ id: '30-1', n: 1, ofDay: 1 })
    expect(clock(ofDay(doses, 31))).toEqual(['06:00', '16:00'])
    expect(shortenedDays(p)).toEqual([{ day: 30, planned: 1, full: 2 }])
  })

  it('never breaks the daily maximum and never touches what is behind', SLOW, () => {
    // A fixed pseudo-random sequence: reproducible, yet it covers changes on every kind of day.
    const random = seededRandom(20261223)
    const clockTime = (): string => randomClock(random)

    let changes = 0
    let shortened = 0
    for (let run = 0; run < 600; run++) {
      const first = `2027-01-04T${clockTime()}`
      let p: Plan = {
        ...createPlan(first, random(2) === 0 ? null : clockTime()),
        extension: { months: 2, startDate: '2027-01-29', createdAt: 0 },
      }
      // Up to four changes, each some days after the one before.
      let day = 1
      for (let step = random(5); step > 0; step--) {
        day += random(9)
        const now = toEpoch(dateOfDay(p, day), clockTime())
        if (now < toEpoch('2027-01-04', first.slice(11))) continue
        const before = buildSchedule(p)
        p = retimedAt(p, day + 1, clockTime(), now)
        changes++

        const after = buildSchedule(p)
        const broken = brokenRule(after.filter((dose) => dose.day <= 45))
        if (broken) throw new Error(`${JSON.stringify(p)}: ${broken}`)
        for (const dose of before) {
          if (dose.at > now) break
          const same = after.find((other) => other.id === dose.id)
          if (same?.at !== dose.at) throw new Error(`${JSON.stringify(p)}: ${dose.id} changed`)
        }
      }
      shortened += shortenedDays(p).length
    }
    expect(changes).toBeGreaterThan(800)
    expect(shortened).toBeGreaterThan(300)
  })
})

describe('extension (outside the leaflet)', () => {
  const base = plan()
  const lastBaseDose = toEpoch('2027-01-16', '18:00')

  it('follows the base course directly when chosen right at its end', () => {
    const extension = createExtension(base, 2, lastBaseDose + 5 * 60_000)
    expect(extension.startDate).toBe('2027-01-17')
    expect(extensionRange(extension)).toEqual({ first: '2027-01-17', last: '2027-03-16' })
  })

  it('plans two tablets a day for the chosen number of months', () => {
    const extension = createExtension(base, 2, lastBaseDose + 5 * 60_000)
    const doses = buildSchedule({ ...base, extension })
    const extra = doses.filter((dose) => dose.stage === 'extension')
    // 17 Jan – 16 Mar 2027 = 15 + 28 + 16 days.
    expect(extra).toHaveLength(59 * 2)
    expect(extra[0]).toMatchObject({ id: '26-1', day: 26, n: 1, ofDay: 2, optional: false })
    expect(clock(ofDay(doses, 26))).toEqual(['08:00', '18:00'])
    expect(localDateOf(extra.at(-1)!.at)).toBe('2027-03-16')
    expect(doses).toHaveLength(101 + 118)
  })

  it('supports 3 and 6 months', () => {
    expect(extensionRange(createExtension(base, 3, lastBaseDose)).last).toBe('2027-04-16')
    expect(extensionRange(createExtension(base, 6, lastBaseDose)).last).toBe('2027-07-16')
  })

  it('starts today when chosen later, without planning what is already behind', () => {
    const chosenAt = toEpoch('2027-01-20', '10:00')
    const extension = createExtension(base, 2, chosenAt)
    expect(extension.startDate).toBe('2027-01-20')
    const extra = buildSchedule({ ...base, extension }).filter((d) => d.stage === 'extension')
    // Only the evening tablet of that day is still ahead.
    expect(extra[0]).toMatchObject({ id: '29-1', day: 29, n: 1, ofDay: 1 })
    expect(localTimeOf(extra[0]!.at)).toBe('18:00')
    expect(shortenedDays({ ...base, extension })).toEqual([])
    expect(extensionRange(extension).last).toBe('2027-03-19')
  })

  it('never starts before day 26, even when chosen early', () => {
    const extension = createExtension(base, 3, toEpoch('2027-01-10', '12:00'))
    expect(extension.startDate).toBe('2027-01-17')
  })

  it('clamps the end to a shorter month', () => {
    // Day 26 falls on 31 December.
    const p = plan({ firstDoseAt: '2026-12-06T08:00' })
    const extension = createExtension(p, 2, toEpoch('2026-12-30', '19:00'))
    expect(extension.startDate).toBe('2026-12-31')
    expect(extensionRange(extension).last).toBe('2027-02-27')
  })

  it('keeps the daily clock time through the summer-time change', () => {
    const extension = createExtension(base, 3, lastBaseDose)
    const doses = buildSchedule({ ...base, extension })
    const firstOfDay = doses.filter((dose) => dose.stage === 'extension' && dose.n === 1)
    expect(new Set(clock(firstOfDay))).toEqual(new Set(['08:00']))
  })
})

describe('groupDays', () => {
  const span = (doses: Dose[]): string[] =>
    groupDays(doses).map((group) => `${group.stage}:${group.fromDay}-${group.toDay}`)

  it('collapses the base course into the five leaflet phases', () => {
    expect(span(buildSchedule(plan()))).toEqual([
      'base:1-3',
      'base:4-12',
      'base:13-16',
      'base:17-20',
      'base:21-25',
    ])
  })

  it('keeps a differently timed first day apart', () => {
    const doses = buildSchedule(createPlan('2026-12-23T14:00', '07:00'))
    expect(span(doses).slice(0, 3)).toEqual(['base:1-1', 'base:2-3', 'base:4-12'])
  })

  it('adds the extension as its own run', () => {
    const base = plan()
    const extension = createExtension(base, 2, toEpoch('2027-01-16', '18:05'))
    const groups = groupDays(buildSchedule({ ...base, extension }))
    expect(groups.at(-1)).toMatchObject({ stage: 'extension', fromDay: 26, toDay: 84 })
    expect(clock(groups.at(-1)!.sample)).toEqual(['08:00', '18:00'])
  })

  it('does not merge runs across a gap in days', () => {
    const base = plan()
    const extension = createExtension(base, 2, toEpoch('2027-01-20', '06:00'))
    expect(span(buildSchedule({ ...base, extension })).slice(-2)).toEqual([
      'base:21-25',
      'extension:29-87',
    ])
  })
})
