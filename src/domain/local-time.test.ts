import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  dateOf,
  diffDays,
  isLocalDate,
  isLocalDateTime,
  isLocalTime,
  joinDateTime,
  localDateOf,
  localTimeOf,
  timeOf,
  toEpoch,
} from './local-time'

describe('test environment', () => {
  it('runs in Europe/Prague so daylight-saving cases are deterministic', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Prague')
  })
})

describe('validation', () => {
  it('accepts real calendar dates only', () => {
    expect(isLocalDate('2026-12-23')).toBe(true)
    expect(isLocalDate('2028-02-29')).toBe(true)
    expect(isLocalDate('2027-02-29')).toBe(false)
    expect(isLocalDate('2027-02-30')).toBe(false)
    expect(isLocalDate('2027-13-01')).toBe(false)
    expect(isLocalDate('0026-01-01')).toBe(false)
    expect(isLocalDate('2026-1-1')).toBe(false)
    expect(isLocalDate(20261223)).toBe(false)
    expect(isLocalDate(null)).toBe(false)
  })

  it('accepts 24-hour clock times only', () => {
    expect(isLocalTime('00:00')).toBe(true)
    expect(isLocalTime('23:59')).toBe(true)
    expect(isLocalTime('24:00')).toBe(false)
    expect(isLocalTime('12:60')).toBe(false)
    expect(isLocalTime('8:00')).toBe(false)
    expect(isLocalTime('08:00:00')).toBe(false)
  })

  it('accepts datetime-local values', () => {
    expect(isLocalDateTime('2026-12-23T08:00')).toBe(true)
    expect(isLocalDateTime('2026-12-23 08:00')).toBe(false)
    expect(isLocalDateTime('2026-12-23T08:00:00')).toBe(false)
    expect(isLocalDateTime('2026-02-30T08:00')).toBe(false)
  })
})

describe('conversion', () => {
  it('splits and joins date-times', () => {
    expect(dateOf('2026-12-23T08:05')).toBe('2026-12-23')
    expect(timeOf('2026-12-23T08:05')).toBe('08:05')
    expect(joinDateTime('2026-12-23', '08:05')).toBe('2026-12-23T08:05')
  })

  it('round-trips wall-clock time through an instant', () => {
    const epoch = toEpoch('2026-12-23', '08:05')
    expect(localDateOf(epoch)).toBe('2026-12-23')
    expect(localTimeOf(epoch)).toBe('08:05')
    // Prague is UTC+1 in winter.
    expect(new Date(epoch).toISOString()).toBe('2026-12-23T07:05:00.000Z')
  })

  it('uses the summer offset after the clocks change', () => {
    expect(new Date(toEpoch('2027-03-27', '08:00')).toISOString()).toBe('2027-03-27T07:00:00.000Z')
    expect(new Date(toEpoch('2027-03-28', '08:00')).toISOString()).toBe('2027-03-28T06:00:00.000Z')
  })
})

describe('calendar arithmetic', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-23', 0)).toBe('2026-12-23')
    expect(addDays('2026-12-23', 9)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('adds days across a daylight-saving change without drifting', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2027-10-30', 2)).toBe('2027-11-01')
  })

  it('adds months and clamps to the end of a shorter month', () => {
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15')
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2027-08-31', 6)).toBe('2028-02-29')
    expect(addMonths('2027-01-17', 6)).toBe('2027-07-17')
  })

  it('counts whole calendar days', () => {
    expect(diffDays('2026-12-23', '2026-12-23')).toBe(0)
    expect(diffDays('2026-12-23', '2027-01-16')).toBe(24)
    expect(diffDays('2027-01-16', '2026-12-23')).toBe(-24)
    // 23-hour and 25-hour days are still one day each.
    expect(diffDays('2027-03-27', '2027-03-29')).toBe(2)
    expect(diffDays('2027-10-30', '2027-11-01')).toBe(2)
  })
})
