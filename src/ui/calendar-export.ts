import { buildCalendar, type CalendarEvent } from '../domain/ics'
import type { Dose, Plan } from '../domain/schedule'
import { stageLabel, tabletLabel, WATER_HINT } from './format'

const EVENT_MINUTES = 5

function toEvent(plan: Plan, dose: Dose): CalendarEvent {
  // Stable per plan and tablet: importing a newer export updates events instead of
  // duplicating them (in calendars that honour UIDs).
  const planKey = plan.firstDoseAt.replace(/\D/g, '')
  const optional = dose.optional ? 'Volitelná tableta (1–2 tablety denně). ' : ''
  return {
    uid: `dose-${planKey}-${dose.id}@defumoxan-pwa`,
    start: dose.at,
    durationMinutes: EVENT_MINUTES,
    summary: `Defumoxan – ${tabletLabel(dose)}`,
    description: `${stageLabel(dose)}. ${optional}${WATER_HINT}`,
    alarm: 'Čas na tabletu Defumoxan',
  }
}

/** An .ics file with one event (and an alert) per tablet. */
export function calendarFile(plan: Plan, doses: readonly Dose[], now: number): File {
  const ics = buildCalendar(
    doses.map((dose) => toEvent(plan, dose)),
    { name: 'Defumoxan', stamp: now },
  )
  return new File([ics], 'defumoxan-pripominky.ics', { type: 'text/calendar' })
}
