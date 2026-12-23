/**
 * Minimal iCalendar (RFC 5545) writer for exporting reminders to the phone's calendar.
 * Pure string building: the caller supplies the texts and the timestamp.
 */

export interface CalendarEvent {
  /** Globally unique and stable — importing the same event twice must not duplicate it. */
  uid: string
  /** Start, epoch ms. */
  start: number
  durationMinutes: number
  summary: string
  description: string
  /** Text of the alert shown at the start of the event. */
  alarm: string
}

export interface CalendarOptions {
  /** Calendar display name. */
  name: string
  /** Creation time (DTSTAMP), epoch ms. */
  stamp: number
}

const MAX_LINE_OCTETS = 75
const encoder = new TextEncoder()

/** `20261223T070000Z` — UTC, so no VTIMEZONE block is needed. */
function utcStamp(epoch: number): string {
  return new Date(epoch)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/**
 * Content lines are limited to 75 octets; longer ones continue on the next line after a
 * single space. Counting bytes (not characters) keeps multi-byte letters intact.
 */
function fold(line: string): string {
  const parts: string[] = []
  let chunk = ''
  let octets = 0
  let limit = MAX_LINE_OCTETS
  for (const char of line) {
    const size = encoder.encode(char).length
    if (octets + size > limit) {
      parts.push(chunk)
      chunk = ''
      octets = 0
      // Continuation lines start with a space that counts towards the limit.
      limit = MAX_LINE_OCTETS - 1
    }
    chunk += char
    octets += size
  }
  parts.push(chunk)
  return parts.join('\r\n ')
}

export function buildCalendar(events: readonly CalendarEvent[], options: CalendarOptions): string {
  const stamp = utcStamp(options.stamp)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//defumoxan-pwa//dosing plan//CS',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(options.name)}`,
  ]
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utcStamp(event.start)}`,
      `DTEND:${utcStamp(event.start + event.durationMinutes * 60_000)}`,
      `SUMMARY:${escapeText(event.summary)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(event.alarm)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
