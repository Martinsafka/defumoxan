import { describe, expect, it } from 'vitest'
import { localTimeOf, toEpoch } from '../domain/local-time'
import { buildSchedule, type Plan } from '../domain/schedule'
import { brokenRule, randomClock, seededRandom, SLOW } from '../domain/test-support'
import { emptyState, type AppState } from './app-state'
import {
  cancelExtension,
  confirmTaken,
  dismissInstallHint,
  extendPlan,
  markTaken,
  resetPlan,
  setDailyStart,
  setNotifiedUpTo,
  setReminders,
  startPlan,
  unmarkTaken,
} from './transitions'

const NOON_BEFORE = toEpoch('2026-12-22', '12:00')
const input = { firstDoseAt: '2026-12-23T08:00', dailyStart: null }

const started = (now = NOON_BEFORE): AppState => startPlan(emptyState(), input, now)

describe('startPlan', () => {
  it('creates the plan and announces nothing from before now', () => {
    const state = started()
    expect(state.plan).toEqual({
      firstDoseAt: '2026-12-23T08:00',
      startChanges: [],
      extension: null,
    })
    expect(state.taken).toEqual({})
    expect(state.notifiedUpTo).toBe(NOON_BEFORE)
  })

  it('counts a first tablet in the past as taken', () => {
    const state = started(toEpoch('2026-12-23', '09:15'))
    expect(state.taken).toEqual({ '1-1': toEpoch('2026-12-23', '08:00') })
  })

  it('plans the later days from the daily start, when one is given', () => {
    const same = startPlan(emptyState(), { ...input, dailyStart: '08:00' }, NOON_BEFORE)
    expect(same.plan?.startChanges).toEqual([])
    const other = startPlan(emptyState(), { ...input, dailyStart: '07:00' }, NOON_BEFORE)
    // Day 1 gives up its 18:00 tablet for the 07:00 one of day 2.
    expect(other.plan?.startChanges).toEqual([{ fromDay: 2, time: '07:00', keepBefore: 5 }])
  })

  it('replaces an older plan and its history', () => {
    const old = markTaken(started(), '1-2', 5)
    const fresh = startPlan(old, { firstDoseAt: '2027-02-01T09:00', dailyStart: null }, NOON_BEFORE)
    expect(fresh.plan?.firstDoseAt).toBe('2027-02-01T09:00')
    expect(fresh.taken).toEqual({})
  })
})

describe('taken log', () => {
  it('marks and unmarks a tablet', () => {
    const marked = markTaken(started(), '1-2', 42)
    expect(marked.taken).toEqual({ '1-2': 42 })
    expect(unmarkTaken(marked, '1-2').taken).toEqual({})
  })

  it('keeps the first mark and returns the same state when nothing changes', () => {
    const marked = markTaken(started(), '1-2', 42)
    expect(markTaken(marked, '1-2', 99)).toBe(marked)
    expect(unmarkTaken(marked, '9-9')).toBe(marked)
  })

  it('ignores tablets that are not in the plan', () => {
    const state = started()
    expect(markTaken(state, '1-7', 1)).toBe(state)
    expect(markTaken(state, '26-1', 1)).toBe(state)
    expect(markTaken(emptyState(), '1-1', 1).taken).toEqual({})
  })
})

describe('confirmTaken (notification action)', () => {
  const state = started()

  it('confirms a tablet whose time has come', () => {
    const now = toEpoch('2026-12-23', '10:05')
    expect(confirmTaken(state, '1-2', now).taken).toEqual({ '1-2': now })
  })

  it('still accepts a notification answered a few hours late', () => {
    const now = toEpoch('2026-12-23', '21:00')
    expect(confirmTaken(state, '1-2', now).taken).toEqual({ '1-2': now })
  })

  it('refuses tablets that are still ahead, long gone or unknown', () => {
    expect(confirmTaken(state, '1-2', toEpoch('2026-12-23', '09:59'))).toBe(state)
    expect(confirmTaken(state, '1-2', toEpoch('2026-12-24', '10:01'))).toBe(state)
    expect(confirmTaken(state, '99-1', toEpoch('2026-12-23', '10:05'))).toBe(state)
    expect(confirmTaken(emptyState(), '1-2', toEpoch('2026-12-23', '10:05')).taken).toEqual({})
  })
})

describe('setDailyStart', () => {
  const planOf = (state: AppState): Plan => {
    if (!state.plan) throw new Error('no plan')
    return state.plan
  }
  const clockOfDay = (state: AppState, day: number): string[] =>
    buildSchedule(planOf(state))
      .filter((dose) => dose.day === day)
      .map((dose) => localTimeOf(dose.at))

  it('makes the plan anew while the first tablet is still ahead', () => {
    const changed = setDailyStart(started(), '07:00', NOON_BEFORE)
    expect(changed.plan?.startChanges).toEqual([{ fromDay: 2, time: '07:00', keepBefore: 5 }])
    expect(setDailyStart(changed, '08:00', NOON_BEFORE).plan?.startChanges).toEqual([])
    expect(setDailyStart(changed, '07:00', NOON_BEFORE)).toBe(changed)
    expect(setDailyStart(started(), '08:00', NOON_BEFORE)).toEqual(started())
  })

  it('applies from tomorrow once the course runs; what is still ahead today gives way', () => {
    // Day 3 at 12:30: 08:00, 10:00 and 12:00 are behind.
    const changed = setDailyStart(started(), '07:00', toEpoch('2026-12-25', '12:30'))
    expect(changed.plan?.startChanges).toEqual([{ fromDay: 4, time: '07:00', keepBefore: 5 }])
    expect(clockOfDay(changed, 3)).toEqual(['08:00', '10:00', '12:00', '14:00', '16:00'])
    expect(clockOfDay(changed, 4)).toEqual(['07:00', '09:30', '12:00', '14:30', '17:00'])
  })

  it('never takes away a tablet that is already taken', () => {
    const now = toEpoch('2026-12-25', '12:30')
    // The last tablet of the day was ticked off ahead of its time.
    const state = markTaken(started(), '3-6', now)
    const changed = setDailyStart(state, '07:00', now)
    expect(changed.plan?.startChanges).toEqual([{ fromDay: 4, time: '07:00', keepBefore: null }])
    expect(clockOfDay(changed, 3)).toHaveLength(6)
    // So the new day gives way instead.
    expect(clockOfDay(changed, 4)).toEqual(['09:30', '12:00', '14:30', '17:00'])
  })

  it('replaces a change made earlier the same day and drops one that changes nothing', () => {
    const first = setDailyStart(started(), '07:00', toEpoch('2026-12-25', '12:30'))
    const second = setDailyStart(first, '06:30', toEpoch('2026-12-25', '12:35'))
    expect(second.plan?.startChanges).toEqual([{ fromDay: 4, time: '06:30', keepBefore: 5 }])
    expect(setDailyStart(second, '06:30', toEpoch('2026-12-25', '12:40'))).toBe(second)
    // Back to the time that applies anyway.
    const back = setDailyStart(second, '08:00', toEpoch('2026-12-25', '12:45'))
    expect(back.plan?.startChanges).toEqual([])
    const state = started()
    expect(setDailyStart(state, '08:00', toEpoch('2026-12-25', '12:30'))).toBe(state)
  })

  it('stacks changes made on different days', () => {
    const first = setDailyStart(started(), '09:00', toEpoch('2026-12-25', '12:30'))
    const second = setDailyStart(first, '10:00', toEpoch('2026-12-30', '12:30'))
    expect(second.plan?.startChanges).toEqual([
      { fromDay: 4, time: '09:00', keepBefore: null },
      { fromDay: 9, time: '10:00', keepBefore: null },
    ])
  })

  describe('with tablets that run past midnight', () => {
    // Day 1: 20:00, 22:00, 00:00, 02:00, 04:00, 06:00.
    const night = startPlan(
      emptyState(),
      { firstDoseAt: '2026-12-23T20:00', dailyStart: null },
      toEpoch('2026-12-23', '20:00'),
    )

    it("applies to the day of today's date while yesterday's tablets are still in play", () => {
      const changed = setDailyStart(night, '07:00', toEpoch('2026-12-24', '00:30'))
      // Three tablets are behind; three more fit into their 24 hours this morning.
      expect(changed.plan?.startChanges).toEqual([{ fromDay: 2, time: '07:00', keepBefore: 3 }])
      expect(clockOfDay(changed, 1)).toEqual(['20:00', '22:00', '00:00'])
      expect(clockOfDay(changed, 2)).toEqual(['07:00', '09:00', '11:00'])
      expect(clockOfDay(changed, 3)).toHaveLength(6)
    })

    it('waits a day when that day would have to start in the past', () => {
      // 07:30: the 06:00 tablet is still due, but 07:00 today has passed.
      const changed = setDailyStart(night, '07:00', toEpoch('2026-12-24', '07:30'))
      expect(changed.plan?.startChanges).toEqual([{ fromDay: 3, time: '07:00', keepBefore: 0 }])
      expect(clockOfDay(changed, 1)).toHaveLength(6)
      expect(clockOfDay(changed, 2)).toEqual([])
      expect(clockOfDay(changed, 3)).toEqual(['07:00', '09:00', '11:00', '13:00', '15:00', '17:00'])
    })

    it('takes a waiting change back when the time in force is chosen again', () => {
      const morning = toEpoch('2026-12-24', '07:30')
      const changed = setDailyStart(night, '07:00', morning)
      // Back to 20:00 a moment later: that applies from tonight, a day before the change.
      const back = setDailyStart(changed, '20:00', morning + 60_000)
      expect(back.plan).toEqual(night.plan)
      expect(clockOfDay(back, 2)).toHaveLength(6)
      // And asking for what the plan already has changes nothing.
      expect(setDailyStart(changed, '07:00', morning + 60_000)).toBe(changed)
      expect(setDailyStart(back, '20:00', morning + 120_000)).toBe(back)
    })
  })

  it('does nothing without a plan', () => {
    const empty = emptyState()
    expect(setDailyStart(empty, '07:00', NOON_BEFORE)).toBe(empty)
  })

  it('keeps the daily maximum and everything behind through any course of events', SLOW, () => {
    const random = seededRandom(19880412)
    let changes = 0
    for (let run = 0; run < 250; run++) {
      const firstDoseAt = `2027-01-04T${randomClock(random)}`
      const begin = toEpoch('2027-01-04', firstDoseAt.slice(11))
      let state = startPlan(
        emptyState(),
        { firstDoseAt, dailyStart: random(2) === 0 ? null : randomClock(random) },
        begin,
      )
      let now = begin
      for (let step = 0; step < 12; step++) {
        now += (1 + random(60)) * 30 * 60_000
        const before = buildSchedule(planOf(state))

        // Tick off some of what has come due, now and then a tablet ahead of its time.
        for (const dose of before) {
          if (dose.at > now + 4 * 3_600_000) break
          const dueOrEarly = dose.at <= now ? random(3) > 0 : random(6) === 0
          if (dueOrEarly) state = markTaken(state, dose.id, now)
        }

        const changed = setDailyStart(state, randomClock(random), now)
        if (changed === state) continue
        changes++
        const context = `${JSON.stringify(state.plan)} → ${JSON.stringify(changed.plan)}`
        state = changed

        const after = buildSchedule(planOf(state))
        const broken = brokenRule(after)
        if (broken) throw new Error(`${context}: ${broken}`)
        for (const dose of before) {
          if (dose.at > now && !(dose.id in state.taken)) continue
          const same = after.find((other) => other.id === dose.id)
          if (same?.at !== dose.at) throw new Error(`${context}: ${dose.id} is gone or moved`)
        }
        const ahead = after.find(
          (dose) => !before.some((other) => other.id === dose.id && other.at === dose.at),
        )
        if (ahead && ahead.at <= now) throw new Error(`${context}: ${ahead.id} planned in the past`)
      }
    }
    expect(changes).toBeGreaterThan(1500)
  })
})

describe('extension', () => {
  const END = toEpoch('2027-01-16', '18:00')

  it('cannot start before the base course is finished', () => {
    const state = started()
    expect(extendPlan(state, 3, toEpoch('2027-01-16', '17:00'))).toBe(state)
    expect(extendPlan(state, 3, toEpoch('2026-12-30', '12:00'))).toBe(state)
  })

  it('starts once the last base tablet is due', () => {
    const state = extendPlan(started(), 3, END)
    expect(state.plan?.extension).toEqual({ months: 3, startDate: '2027-01-17', createdAt: END })
  })

  it('starts early when the last base tablet was already marked', () => {
    const early = toEpoch('2027-01-16', '17:00')
    const state = extendPlan(markTaken(started(), '25-2', early), 2, early)
    expect(state.plan?.extension?.startDate).toBe('2027-01-17')
  })

  it('changes only the length of a running extension', () => {
    const state = extendPlan(started(), 2, END)
    const longer = extendPlan(state, 6, toEpoch('2027-02-10', '12:00'))
    expect(longer.plan?.extension).toEqual({ months: 6, startDate: '2027-01-17', createdAt: END })
    expect(extendPlan(longer, 6, END)).toBe(longer)
  })

  it('cancels the extension and forgets its tablets, keeping the base history', () => {
    let state = extendPlan(started(), 2, END)
    state = markTaken(state, '25-2', END)
    state = markTaken(state, '26-1', END + 1)
    const cancelled = cancelExtension(state)
    expect(cancelled.plan?.extension).toBeNull()
    expect(cancelled.taken).toEqual({ '25-2': END })
    expect(cancelExtension(cancelled)).toBe(cancelled)
  })
})

describe('reminder bookkeeping', () => {
  it('switching reminders on starts announcing from now', () => {
    const state = started()
    const on = setReminders(state, true, 5_000_000_000_000)
    expect(on.remindersEnabled).toBe(true)
    expect(on.notifiedUpTo).toBe(5_000_000_000_000)
    const off = setReminders(on, false, 6_000_000_000_000)
    expect(off.remindersEnabled).toBe(false)
    expect(off.notifiedUpTo).toBe(5_000_000_000_000)
    expect(setReminders(off, false, 1)).toBe(off)
  })

  it('only ever moves the announcement watermark forward', () => {
    const state = started()
    expect(setNotifiedUpTo(state, NOON_BEFORE - 1)).toBe(state)
    expect(setNotifiedUpTo(state, NOON_BEFORE + 1).notifiedUpTo).toBe(NOON_BEFORE + 1)
  })
})

describe('resetPlan', () => {
  it('forgets the plan but keeps device preferences', () => {
    let state = dismissInstallHint(setReminders(started(), true, NOON_BEFORE))
    state = markTaken(state, '1-1', 1)
    const reset = resetPlan(state)
    expect(reset.plan).toBeNull()
    expect(reset.taken).toEqual({})
    expect(reset.notifiedUpTo).toBe(0)
    expect(reset.remindersEnabled).toBe(true)
    expect(reset.installHintDismissed).toBe(true)
    expect(resetPlan(reset)).toBe(reset)
  })
})
