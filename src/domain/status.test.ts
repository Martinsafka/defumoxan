import { describe, expect, it } from 'vitest'
import { toEpoch } from './local-time'
import { buildSchedule, createExtension, type Plan } from './schedule'
import { isTaken, snapshot, viewSchedule, type Snapshot, type TakenLog } from './status'

const basePlan: Plan = {
  firstDoseAt: '2026-12-23T08:00',
  startChanges: [],
  extension: null,
}

function at(date: string, time: string, taken: TakenLog = {}, plan: Plan = basePlan): Snapshot {
  return snapshot(plan, buildSchedule(plan), taken, toEpoch(date, time))
}

const statuses = (snap: Snapshot): string[] => snap.today.map((dose) => dose.status)

describe('dose status', () => {
  it('is upcoming before its time and due from its time on', () => {
    expect(at('2026-12-23', '07:59').doses[0]!.status).toBe('upcoming')
    expect(at('2026-12-23', '08:00').doses[0]!.status).toBe('due')
    expect(at('2026-12-23', '09:59').doses[0]!.status).toBe('due')
  })

  it('becomes missed once the next tablet is planned', () => {
    const snap = at('2026-12-23', '10:00')
    expect(snap.doses[0]!.status).toBe('missed')
    expect(snap.doses[1]!.status).toBe('due')
  })

  it('offers the last tablet of a day for one interval only, not all night', () => {
    // Day 1 ends at 18:00 with a 2-hour interval.
    expect(at('2026-12-23', '19:59').doses[5]!.status).toBe('due')
    expect(at('2026-12-23', '20:00').doses[5]!.status).toBe('missed')
  })

  it('stays taken whatever the time', () => {
    const taken = { '1-1': 1, '1-3': 2 }
    const snap = at('2026-12-23', '15:00', taken)
    expect(statuses(snap)).toEqual(['taken', 'missed', 'taken', 'due', 'upcoming', 'upcoming'])
  })

  it('exposes the end of the due window', () => {
    const doses = viewSchedule(buildSchedule(basePlan), {}, 0)
    expect(doses[0]!.dueUntil).toBe(toEpoch('2026-12-23', '10:00'))
    expect(doses[5]!.dueUntil).toBe(toEpoch('2026-12-23', '20:00'))
    // Twice-daily days: the morning tablet waits until the evening one.
    const morning = doses.find((dose) => dose.id === '21-1')!
    expect(morning.dueUntil).toBe(toEpoch('2027-01-12', '18:00'))
  })

  it('never has more than one tablet due at a time', () => {
    const schedule = buildSchedule(basePlan)
    const start = toEpoch('2026-12-23', '00:00')
    for (let minutes = 0; minutes < 26 * 24 * 60; minutes += 17) {
      const due = viewSchedule(schedule, {}, start + minutes * 60_000).filter(
        (dose) => dose.status === 'due',
      )
      expect(due.length).toBeLessThanOrEqual(1)
    }
  })

  it('does not mistake inherited object keys for taken tablets', () => {
    expect(isTaken({}, 'constructor')).toBe(false)
    expect(isTaken({ '1-1': 5 }, '1-1')).toBe(true)
  })
})

describe('snapshot: current and next tablet', () => {
  it('waits for the first tablet before the plan starts', () => {
    const snap = at('2026-12-22', '20:00')
    expect(snap.current).toBeNull()
    expect(snap.next?.id).toBe('1-1')
    expect(snap.position).toEqual({ kind: 'before' })
    expect(snap.today).toEqual([])
    expect(snap.finished).toBe(false)
  })

  it('shows day 1 as today on the morning of the first tablet', () => {
    const snap = at('2026-12-23', '06:00')
    expect(snap.position).toEqual({ kind: 'base', day: 1, of: 25 })
    expect(snap.today).toHaveLength(6)
    expect(snap.next?.id).toBe('1-1')
  })

  it('points at the due tablet and the one after it', () => {
    const snap = at('2026-12-23', '12:30', { '1-1': 1, '1-2': 2 })
    expect(snap.current?.id).toBe('1-3')
    expect(snap.next?.id).toBe('1-4')
  })

  it('skips ahead when a tablet was marked early', () => {
    const snap = at('2026-12-23', '11:50', { '1-1': 1, '1-2': 2, '1-3': 3 })
    expect(snap.current).toBeNull()
    expect(snap.next?.id).toBe('1-4')
  })

  it('moves on to tomorrow in the evening', () => {
    const snap = at('2026-12-23', '21:00')
    expect(snap.current).toBeNull()
    expect(snap.next?.id).toBe('2-1')
    expect(snap.activeDay).toBe(1)
    expect(snap.calendarDay).toBe(1)
  })

  it('follows the phases through the course', () => {
    expect(at('2026-12-26', '09:00').position).toEqual({ kind: 'base', day: 4, of: 25 })
    expect(at('2026-12-26', '09:00').today).toHaveLength(5)
    expect(at('2027-01-16', '09:00').position).toEqual({ kind: 'base', day: 25, of: 25 })
  })
})

describe('snapshot: plans that run past midnight', () => {
  const late: Plan = { ...basePlan, firstDoseAt: '2026-12-23T20:00' }
  // Day 1: 20:00, 22:00, 00:00, 02:00, 04:00, 06:00.

  it('keeps the treatment day active after midnight while its tablets are in play', () => {
    const snap = at('2026-12-24', '00:30', {}, late)
    expect(snap.calendarDay).toBe(2)
    expect(snap.current?.id).toBe('1-3')
    expect(snap.activeDay).toBe(1)
    expect(snap.today).toHaveLength(6)
  })

  it('keeps it active between two night tablets too', () => {
    const snap = at('2026-12-24', '01:00', { '1-3': 1 }, late)
    expect(snap.current).toBeNull()
    expect(snap.next?.id).toBe('1-4')
    expect(snap.activeDay).toBe(1)
  })

  it('switches to the calendar day once the night tablets are settled', () => {
    const snap = at('2026-12-24', '09:00', {}, late)
    expect(snap.current).toBeNull()
    expect(snap.next?.id).toBe('2-1')
    expect(snap.activeDay).toBe(2)
  })
})

describe('snapshot: end of the base course and extension', () => {
  it('is not finished while the last tablet is still ahead', () => {
    const snap = at('2027-01-16', '17:59')
    expect(snap.baseFinished).toBe(false)
    expect(snap.finished).toBe(false)
  })

  it('finishes the base course when the last tablet comes due', () => {
    const snap = at('2027-01-16', '18:00')
    expect(snap.baseFinished).toBe(true)
    expect(snap.current?.id).toBe('25-2')
    expect(snap.finished).toBe(false)
  })

  it('finishes it early when the last tablet is marked before its time', () => {
    expect(at('2027-01-16', '17:30', { '25-2': 1 }).baseFinished).toBe(true)
  })

  it('has nothing left after the course without an extension', () => {
    const snap = at('2027-01-17', '09:00')
    expect(snap.finished).toBe(true)
    expect(snap.position).toEqual({ kind: 'between' })
    expect(snap.today).toEqual([])
  })

  it('continues into the extension', () => {
    const extension = createExtension(basePlan, 2, toEpoch('2027-01-16', '18:05'))
    const plan: Plan = { ...basePlan, extension }
    const first = at('2027-01-17', '07:00', {}, plan)
    expect(first.finished).toBe(false)
    expect(first.next?.id).toBe('26-1')
    expect(first.position).toEqual({ kind: 'extension', day: 1, of: 59 })

    const last = at('2027-03-16', '12:00', {}, plan)
    expect(last.position).toEqual({ kind: 'extension', day: 59, of: 59 })

    const after = at('2027-03-17', '12:00', {}, plan)
    expect(after.finished).toBe(true)
    expect(after.position).toEqual({ kind: 'done' })
  })

  it('stays on the last base day until the extension starts the next morning', () => {
    // Chosen on the evening of day 25; the extension begins on day 26.
    const extension = createExtension(basePlan, 3, toEpoch('2027-01-16', '21:00'))
    const snap = at('2027-01-16', '23:00', {}, { ...basePlan, extension })
    expect(snap.position).toEqual({ kind: 'base', day: 25, of: 25 })
    expect(snap.next?.id).toBe('26-1')
  })
})
