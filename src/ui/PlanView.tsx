import { useMemo, useState } from 'react'
import { BASE_COURSE_DAYS, QUIT_SMOKING_BY_DAY } from '../domain/regimen'
import {
  courseDates,
  dateOfDay,
  groupDays,
  shortenedDays,
  type DayGroup,
  type Plan,
} from '../domain/schedule'
import type { DoseView, Snapshot } from '../domain/status'
import {
  atTime,
  DAILY_MAXIMUM_RULE,
  formatDay,
  formatDayRange,
  groupDosing,
  groupTitle,
  LEAFLET,
  plural,
  shortenedDaysNote,
} from './format'
import { LeafletLink, LeafletTable } from './Legal'
import { TimeChips } from './PlanOverview'

/** The whole plan: key dates, every phase with its days, and the leaflet table. */
export function PlanView({ plan, snap }: { plan: Plan; snap: Snapshot }) {
  const dates = courseDates(plan)
  const groups = useMemo(() => groupDays(snap.doses), [snap.doses])
  const byDay = useMemo(() => {
    const map = new Map<number, DoseView[]>()
    for (const dose of snap.doses) {
      const list = map.get(dose.day)
      if (list) list.push(dose)
      else map.set(dose.day, [dose])
    }
    return map
  }, [snap.doses])

  const first = snap.doses[0]
  const takenCount = snap.doses.filter((dose) => dose.status === 'taken').length
  // The leaflet's maximum doses add up to 101 tablets while a pack holds 100, so the plan
  // is not shown as "x of 101": optional tablets are counted apart.
  const ahead = snap.doses.filter((dose) => dose.status === 'upcoming' || dose.status === 'due')
  const optionalAhead = ahead.filter((dose) => dose.optional).length
  const shortened = useMemo(() => shortenedDays(plan), [plan])
  const shortenedNote = shortenedDaysNote(shortened)

  // Days left without any tablet belong to no group; list them in their place all the same.
  const cards = [
    ...groups.map((group) => ({ day: group.fromDay, group })),
    ...shortened
      .filter((entry) => entry.planned === 0)
      .map((entry) => ({ day: entry.day, group: null })),
  ].sort((a, b) => a.day - b.day)

  return (
    <>
      <section className="card">
        <h2>Přehled plánu</h2>
        <dl className="facts">
          <div>
            <dt>První tableta</dt>
            <dd>
              {formatDay(dates.start)}
              {first && ` ${atTime(first.at)}`}
            </dd>
          </div>
          <div>
            <dt>Přestat kouřit nejpozději</dt>
            <dd>
              {formatDay(dates.quitBy)} ({QUIT_SMOKING_BY_DAY}. den)
            </dd>
          </div>
          <div>
            <dt>Poslední den kúry</dt>
            <dd>
              {formatDay(dates.baseEnd)} ({BASE_COURSE_DAYS}. den)
            </dd>
          </div>
          {dates.extension && (
            <div>
              <dt>Prodloužené dávkování</dt>
              <dd>{formatDayRange(dates.extension.first, dates.extension.last)}</dd>
            </div>
          )}
          <div>
            <dt>Užité tablety</dt>
            <dd>{takenCount}</dd>
          </div>
          <div>
            <dt>Zbývá v plánu</dt>
            <dd>
              {ahead.length}
              {optionalAhead > 0 && `, z toho ${optionalAhead} ${optionalWord(optionalAhead)}`}
            </dd>
          </div>
        </dl>
        {shortenedNote && <p className="small muted">{shortenedNote}</p>}
      </section>

      {cards.map(({ day, group }) =>
        group ? (
          <PhaseCard
            key={`${group.stage}-${group.fromDay}`}
            plan={plan}
            group={group}
            byDay={byDay}
            activeDay={snap.activeDay}
            calendarDay={snap.calendarDay}
          />
        ) : (
          <EmptyDayCard key={`empty-${day}`} plan={plan} day={day} today={day === snap.activeDay} />
        ),
      )}

      <section className="card">
        <h2>Dávkování podle příbalového letáku</h2>
        <LeafletTable />
        <p className="small muted">
          {LEAFLET.product}, {LEAFLET.reference}. <LeafletLink />
        </p>
      </section>
    </>
  )
}

/** A day that the daily-maximum rule left without any tablet. */
function EmptyDayCard({ plan, day, today }: { plan: Plan; day: number; today: boolean }) {
  return (
    <section className={today ? 'card phase-card phase-card--current' : 'card phase-card'}>
      <div className="phase-head">
        <h2 className="phase-title">
          {day <= BASE_COURSE_DAYS ? `Den ${day}` : 'Prodloužené dávkování'}
        </h2>
        <span className="phase-dates">{formatDay(dateOfDay(plan, day))}</span>
      </div>
      <p className="phase-dosing">
        Bez tablet – začátek dne se posunul na dřívější čas. {DAILY_MAXIMUM_RULE}
      </p>
    </section>
  )
}

/** `1 volitelná`, `2 volitelné`, `5 volitelných` */
const optionalWord = (count: number): string =>
  plural(count, ['volitelná', 'volitelné', 'volitelných'])

interface PhaseCardProps {
  plan: Plan
  group: DayGroup
  byDay: ReadonlyMap<number, DoseView[]>
  activeDay: number
  /** Treatment day of today's date — after midnight the active day can be the one before. */
  calendarDay: number
}

/** One run of equally planned days; its individual days unfold on demand. */
function PhaseCard({ plan, group, byDay, activeDay, calendarDay }: PhaseCardProps) {
  const containsToday = activeDay >= group.fromDay && activeDay <= group.toDay
  const [open, setOpen] = useState(containsToday)
  const dayNumbers = Array.from(
    { length: group.toDay - group.fromDay + 1 },
    (_, index) => group.fromDay + index,
  )

  return (
    <section className={containsToday ? 'card phase-card phase-card--current' : 'card phase-card'}>
      <div className="phase-head">
        <h2 className="phase-title">{groupTitle(group)}</h2>
        <span className="phase-dates">
          {formatDayRange(dateOfDay(plan, group.fromDay), dateOfDay(plan, group.toDay))}
        </span>
      </div>
      <p className="phase-dosing">{groupDosing(group)}</p>
      <TimeChips doses={group.sample} />
      <button
        type="button"
        className="btn btn--ghost btn--small"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Skrýt jednotlivé dny' : 'Zobrazit jednotlivé dny'}
      </button>
      {open && (
        <ol className="day-rows">
          {dayNumbers.map((day) => {
            const doses = byDay.get(day) ?? []
            const taken = doses.filter((dose) => dose.status === 'taken').length
            return (
              <li key={day} className={day === activeDay ? 'day-row day-row--today' : 'day-row'}>
                <span className="day-name">
                  {group.stage === 'base' && `Den ${day} · `}
                  {formatDay(dateOfDay(plan, day))}
                  {day === activeDay && (day === calendarDay ? ' · dnes' : ' · probíhá')}
                </span>
                <span className="pips" aria-hidden="true">
                  {doses.map((dose) => (
                    <span key={dose.id} className={`pip pip--${dose.status}`} />
                  ))}
                </span>
                <span className="day-count">
                  {taken}/{doses.length}
                  <span className="visually-hidden"> užito</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
