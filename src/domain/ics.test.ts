import { describe, expect, it } from 'vitest'
import { buildCalendar, type CalendarEvent } from './ics'
import { toEpoch } from './local-time'

const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  uid: 'dose-1-1@example',
  start: toEpoch('2026-12-23', '08:00'),
  durationMinutes: 5,
  summary: 'Defumoxan – tableta 1/6',
  description: 'Den 1',
  alarm: 'Čas na tabletu',
  ...overrides,
})

const options = { name: 'Defumoxan', stamp: toEpoch('2026-12-22', '12:00') }

/** Undo RFC 5545 line folding. */
const unfold = (ics: string): string[] => ics.replace(/\r\n /g, '').split('\r\n')

describe('buildCalendar', () => {
  it('wraps events in a calendar and ends every line with CRLF', () => {
    const ics = buildCalendar([event()], options)
    const lines = unfold(ics)
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines).toContain('X-WR-CALNAME:Defumoxan')
    expect(lines.at(-2)).toBe('END:VCALENDAR')
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('writes times in UTC', () => {
    const lines = unfold(buildCalendar([event()], options))
    expect(lines).toContain('DTSTAMP:20261222T110000Z')
    expect(lines).toContain('DTSTART:20261223T070000Z')
    expect(lines).toContain('DTEND:20261223T070500Z')
  })

  it('adds an alert at the start of each event', () => {
    const lines = unfold(buildCalendar([event(), event({ uid: 'dose-1-2@example' })], options))
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(2)
    expect(lines.filter((line) => line === 'BEGIN:VALARM')).toHaveLength(2)
    expect(lines.filter((line) => line === 'TRIGGER:PT0M')).toHaveLength(2)
    expect(lines).toContain('ACTION:DISPLAY')
    expect(lines).toContain('UID:dose-1-2@example')
  })

  it('escapes commas, semicolons, backslashes and line breaks', () => {
    const lines = unfold(
      buildCalendar([event({ summary: 'a, b; c \\ d', description: 'first\nsecond' })], options),
    )
    expect(lines).toContain('SUMMARY:a\\, b\\; c \\\\ d')
    expect(lines).toContain('DESCRIPTION:first\\nsecond')
  })

  it('folds long lines to 75 octets without splitting multi-byte characters', () => {
    const description = 'Žluťoučký kůň úpěl ďábelské ódy. '.repeat(8).trim()
    const ics = buildCalendar([event({ description })], options)
    const encoder = new TextEncoder()
    for (const line of ics.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    }
    expect(unfold(ics)).toContain(`DESCRIPTION:${description}`)
  })

  it('produces a valid empty calendar', () => {
    const lines = unfold(buildCalendar([], options))
    expect(lines).not.toContain('BEGIN:VEVENT')
    expect(lines.at(-2)).toBe('END:VCALENDAR')
  })
})
