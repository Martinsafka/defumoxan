import { describe, expect, it } from 'vitest'
import { toEpoch } from '../domain/local-time'
import { EXTENSION_MONTH_OPTIONS } from '../domain/regimen'
import { buildSchedule, createExtension, type Dose, type Plan } from '../domain/schedule'
import {
  isReminderId,
  MAX_REMINDERS,
  reminderChanges,
  reminderId,
  remindersAhead,
  type PlannedReminder,
} from './reminder-plan'

const basePlan: Plan = {
  firstDoseAt: '2026-12-23T08:00',
  startChanges: [],
  extension: null,
}
const schedule = buildSchedule(basePlan)

/** The base course followed by an extension chosen on its last evening. */
function extendedPlan(months: (typeof EXTENSION_MONTH_OPTIONS)[number]): Plan {
  const chosenAt = toEpoch('2027-01-16', '20:00')
  return { ...basePlan, extension: createExtension(basePlan, months, chosenAt) }
}

const ids = (doses: readonly Dose[]): string[] => doses.map((dose) => dose.id)

describe('reminderId', () => {
  it('gives every tablet of the longest course a number of its own', () => {
    const doses = buildSchedule(extendedPlan(6))
    const numbers = doses.map(reminderId)
    expect(new Set(numbers).size).toBe(doses.length)
    for (const id of numbers) {
      expect(isReminderId(id)).toBe(true)
      expect(id).toBeLessThan(2 ** 31)
    }
  })

  it('follows the tablet id, so it is as stable as the id', () => {
    expect(reminderId({ day: 1, n: 1 })).toBe(101)
    expect(reminderId({ day: 25, n: 2 })).toBe(2502)
  })

  it('leaves room for notifications that are not about a tablet', () => {
    expect(isReminderId(1)).toBe(false)
    expect(isReminderId(100)).toBe(false)
    expect(isReminderId(2500)).toBe(false)
    expect(isReminderId(101.5)).toBe(false)
  })
})

describe('remindersAhead', () => {
  it('covers the whole course before it starts, the nearest tablet first', () => {
    const ahead = remindersAhead(schedule, {}, toEpoch('2026-12-22', '20:00'))
    expect(ids(ahead)).toEqual(ids(schedule))
    for (let index = 1; index < ahead.length; index += 1) {
      expect(ahead[index]!.at).toBeGreaterThan(ahead[index - 1]!.at)
    }
  })

  it('leaves out a tablet from the minute its time has come', () => {
    expect(ids(remindersAhead(schedule, {}, toEpoch('2026-12-23', '07:59')))[0]).toBe('1-1')
    expect(ids(remindersAhead(schedule, {}, toEpoch('2026-12-23', '08:00')))[0]).toBe('1-2')
  })

  it('leaves out a tablet that was ticked off ahead of its time', () => {
    const now = toEpoch('2026-12-23', '09:50')
    const ahead = remindersAhead(schedule, { '1-2': now }, now)
    expect(ids(ahead).slice(0, 2)).toEqual(['1-3', '1-4'])
  })

  it('has nothing left once the course is over', () => {
    expect(remindersAhead(schedule, {}, toEpoch('2027-01-17', '00:00'))).toEqual([])
  })

  it('fits every course the app can plan into what the phone allows', () => {
    const beforeStart = toEpoch('2026-12-22', '20:00')
    expect(remindersAhead(schedule, {}, beforeStart).length).toBe(schedule.length)
    for (const months of EXTENSION_MONTH_OPTIONS) {
      const plan = extendedPlan(months)
      const chosenAt = plan.extension!.createdAt
      const left = buildSchedule(plan).filter((dose) => dose.at > chosenAt)
      expect(left.length).toBeGreaterThan(0)
      expect(left.length).toBeLessThan(MAX_REMINDERS)
      expect(remindersAhead(buildSchedule(plan), {}, chosenAt)).toEqual(left)
    }
  })

  it('keeps to the nearest tablets when there are more than the phone allows', () => {
    // Cannot happen in the app — an extension is chosen when the base course is nearly
    // over — but seen from before its start, the longest plan is long enough to show it.
    const longest = buildSchedule(extendedPlan(6))
    expect(longest.length).toBeGreaterThan(MAX_REMINDERS)
    const ahead = remindersAhead(longest, {}, toEpoch('2026-12-22', '20:00'))
    expect(ids(ahead)).toEqual(ids(longest.slice(0, MAX_REMINDERS)))
  })
})

describe('reminderChanges', () => {
  const planned = (doses: readonly Dose[]): PlannedReminder[] =>
    doses.map((dose) => ({ id: reminderId(dose), signature: `${dose.at}` }))
  const armedFrom = (reminders: readonly PlannedReminder[]): Map<number, string> =>
    new Map(reminders.map((reminder) => [reminder.id, reminder.signature]))

  const morning = toEpoch('2026-12-23', '07:00')
  const all = planned(remindersAhead(schedule, {}, morning))

  it('hands everything over on the first pass, whatever the phone still lists', () => {
    // After a forced stop the phone has dropped the alarms but kept its records.
    const known = all.map((reminder) => reminder.id)
    const changes = reminderChanges(all, new Map(), known, null)
    expect(changes.arm).toEqual(all)
    expect(changes.drop).toEqual([])
  })

  it('does nothing when the phone already holds what is wanted', () => {
    const known = all.map((reminder) => reminder.id)
    expect(reminderChanges(all, armedFrom(all), known, null)).toEqual({ drop: [], arm: [] })
  })

  it('takes back the reminder of a tablet ticked off ahead of its time', () => {
    const now = toEpoch('2026-12-23', '09:50')
    const before = planned(remindersAhead(schedule, {}, now))
    const after = planned(remindersAhead(schedule, { '1-2': now }, now))
    const changes = reminderChanges(
      after,
      armedFrom(before),
      before.map((reminder) => reminder.id),
      reminderId({ day: 1, n: 1 }),
    )
    expect(changes).toEqual({ drop: [reminderId({ day: 1, n: 2 })], arm: [] })
  })

  it('plans a reminder again when its time or wording changed', () => {
    const moved = all.map((reminder) =>
      reminder.id === 2101 ? { ...reminder, signature: 'another time' } : reminder,
    )
    const changes = reminderChanges(
      moved,
      armedFrom(all),
      all.map((reminder) => reminder.id),
      null,
    )
    expect(changes.drop).toEqual([])
    expect(changes.arm.map((reminder) => reminder.id)).toEqual([2101])
  })

  it('keeps the reminder of the tablet that is due and clears the ones before it', () => {
    // 12:05 on day 1: 8:00 and 10:00 went by unanswered, 12:00 is due.
    const now = toEpoch('2026-12-23', '12:05')
    const wanted = planned(remindersAhead(schedule, {}, now))
    const changes = reminderChanges(
      wanted,
      armedFrom(all),
      all.map((reminder) => reminder.id),
      reminderId({ day: 1, n: 3 }),
    )
    expect(changes).toEqual({ drop: [101, 102], arm: [] })
  })

  it('takes everything back when reminders are switched off', () => {
    const known = all.map((reminder) => reminder.id)
    const changes = reminderChanges([], armedFrom(all), known, null)
    expect(changes).toEqual({ drop: known, arm: [] })
  })

  it('never touches a notification that is not about a tablet', () => {
    const changes = reminderChanges([], new Map(), [1, 100, 101], null)
    expect(changes.drop).toEqual([101])
  })
})
