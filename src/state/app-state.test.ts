import { describe, expect, it } from 'vitest'
import { deserialize, emptyState, parseState, STATE_VERSION, type AppState } from './app-state'

const stored: AppState = {
  version: STATE_VERSION,
  plan: {
    firstDoseAt: '2026-12-23T08:00',
    startChanges: [
      { fromDay: 2, time: '07:00', keepBefore: 5 },
      { fromDay: 9, time: '06:30', keepBefore: null },
    ],
    extension: { months: 3, startDate: '2027-01-17', createdAt: 1_800_000_000_000 },
  },
  taken: { '1-1': 1_798_000_000_000, '26-2': 1_800_100_000_000 },
  remindersEnabled: true,
  notifiedUpTo: 1_800_000_000_000,
  installHintDismissed: true,
}

describe('deserialize', () => {
  it('starts empty when nothing is stored', () => {
    expect(deserialize(null)).toEqual(emptyState())
  })

  it('survives broken JSON', () => {
    expect(deserialize('{"version":1,')).toEqual(emptyState())
    expect(deserialize('null')).toEqual(emptyState())
    expect(deserialize('[]')).toEqual(emptyState())
    expect(deserialize('"plan"')).toEqual(emptyState())
  })

  it('round-trips a valid state', () => {
    expect(deserialize(JSON.stringify(stored))).toEqual(stored)
  })

  it('starts over on an unknown version rather than misreading it', () => {
    expect(deserialize(JSON.stringify({ ...stored, version: 99 }))).toEqual(emptyState())
  })
})

describe('parseState', () => {
  it('drops a plan with an invalid first tablet, together with its history', () => {
    const state = parseState({
      ...stored,
      plan: { ...stored.plan, firstDoseAt: '2026-02-30T08:00' },
    })
    expect(state.plan).toBeNull()
    expect(state.taken).toEqual({})
    expect(state.notifiedUpTo).toBe(0)
    // Device preferences are independent of the plan.
    expect(state.remindersEnabled).toBe(true)
    expect(state.installHintDismissed).toBe(true)
  })

  it('keeps only well-formed start changes, oldest first and one per day', () => {
    const state = parseState({
      ...stored,
      plan: {
        ...stored.plan,
        startChanges: [
          { fromDay: 12, time: '09:00', keepBefore: null },
          { fromDay: 1, time: '09:00', keepBefore: null },
          { fromDay: 5, time: '25:00', keepBefore: null },
          { fromDay: 4.5, time: '09:00', keepBefore: null },
          { fromDay: 7, time: '06:00', keepBefore: 3 },
          'nonsense',
          { fromDay: 12, time: '10:00', keepBefore: -1 },
          { fromDay: 15, time: '11:00' },
          { fromDay: 16, time: '7:00', keepBefore: 2 },
        ],
      },
    })
    expect(state.plan?.startChanges).toEqual([
      { fromDay: 7, time: '06:00', keepBefore: 3 },
      { fromDay: 12, time: '10:00', keepBefore: null },
      { fromDay: 15, time: '11:00', keepBefore: null },
    ])
    expect(
      parseState({ ...stored, plan: { ...stored.plan, startChanges: 'x' } }).plan,
    ).toMatchObject({
      startChanges: [],
    })
  })

  it('drops a malformed extension but keeps the plan', () => {
    const broken = [
      { months: 4, startDate: '2027-01-17', createdAt: 1 },
      { months: 3, startDate: '17. 1. 2027', createdAt: 1 },
      { months: 3, startDate: '2027-01-17', createdAt: 'yesterday' },
      'three months',
    ]
    for (const extension of broken) {
      const state = parseState({ ...stored, plan: { ...stored.plan, extension } })
      expect(state.plan?.firstDoseAt).toBe('2026-12-23T08:00')
      expect(state.plan?.extension).toBeNull()
    }
  })

  it('drops an extension that would start inside the base course', () => {
    const extension = { months: 2, startDate: '2027-01-16', createdAt: 1 }
    const state = parseState({ ...stored, plan: { ...stored.plan, extension } })
    expect(state.plan?.extension).toBeNull()
  })

  it('keeps only well-formed entries of the taken log', () => {
    const taken = {
      '1-1': 1_798_000_000_000,
      '2-3': 'yes',
      '3-1': -5,
      '4-1': Number.NaN,
      constructor: 12,
      'x-1': 12,
    }
    expect(parseState({ ...stored, taken }).taken).toEqual({ '1-1': 1_798_000_000_000 })
  })

  it('treats anything but `true` as a switched-off preference', () => {
    const state = parseState({ ...stored, remindersEnabled: 'yes', installHintDismissed: 1 })
    expect(state.remindersEnabled).toBe(false)
    expect(state.installHintDismissed).toBe(false)
  })
})
