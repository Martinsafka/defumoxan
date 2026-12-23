import { localDateOf } from '../domain/local-time'
import { dateOfDay, groupDays, type Dose, type Plan } from '../domain/schedule'
import { formatDayRange, formatTime, groupDosing, groupTitle } from './format'

/** Clock times of one day's tablets. Times past midnight are marked as such. */
export function TimeChips({ doses }: { doses: readonly Dose[] }) {
  const firstDate = doses[0] ? localDateOf(doses[0].at) : null
  return (
    <ul className="chips">
      {doses.map((dose) => (
        <li key={dose.id} className={dose.optional ? 'chip chip--optional' : 'chip'}>
          {formatTime(dose.at)}
          {localDateOf(dose.at) !== firstDate && <span className="chip-note"> po půlnoci</span>}
          {dose.optional && <span className="chip-note"> volitelná</span>}
        </li>
      ))}
    </ul>
  )
}

/** The whole plan at a glance: one row per run of equally planned days. */
export function PlanOverview({ plan, schedule }: { plan: Plan; schedule: readonly Dose[] }) {
  return (
    <ol className="phase-list">
      {groupDays(schedule).map((group) => (
        <li key={`${group.stage}-${group.fromDay}`} className="phase">
          <div className="phase-head">
            <span className="phase-title">{groupTitle(group)}</span>
            <span className="phase-dates">
              {formatDayRange(dateOfDay(plan, group.fromDay), dateOfDay(plan, group.toDay))}
            </span>
          </div>
          <p className="phase-dosing">{groupDosing(group)}</p>
          <TimeChips doses={group.sample} />
        </li>
      ))}
    </ol>
  )
}
