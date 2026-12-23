import { useState } from 'react'
import {
  isLocalDate,
  isLocalTime,
  joinDateTime,
  localDateOf,
  localTimeOf,
} from '../domain/local-time'
import { BASE_COURSE_DAYS, QUIT_SMOKING_BY_DAY } from '../domain/regimen'
import {
  buildSchedule,
  courseDates,
  createPlan,
  dateOfDay,
  shortenedDays,
  type Plan,
} from '../domain/schedule'
import { actions } from '../state/actions'
import { formatDay, shortenedDaysNote } from './format'
import { Disclaimer, LeafletLink } from './Legal'
import { PlanOverview } from './PlanOverview'

/** First screen: when is the first tablet? Shows the resulting plan before it starts. */
export function SetupView() {
  const [opened] = useState(() => {
    const now = Date.now()
    return { date: localDateOf(now), time: localTimeOf(now) }
  })
  const [date, setDate] = useState(opened.date)
  const [time, setTime] = useState(opened.time)
  const [ownDailyStart, setOwnDailyStart] = useState(false)
  const [dailyStart, setDailyStart] = useState('08:00')

  const valid =
    isLocalDate(date) && isLocalTime(time) && (!ownDailyStart || isLocalTime(dailyStart))
  const input = valid
    ? { firstDoseAt: joinDateTime(date, time), dailyStart: ownDailyStart ? dailyStart : null }
    : null
  const plan = input ? createPlan(input.firstDoseAt, input.dailyStart) : null

  const setToNow = (): void => {
    const now = Date.now()
    setDate(localDateOf(now))
    setTime(localTimeOf(now))
  }

  return (
    <main className="content">
      <section className="card">
        <h2>Kdy si vezmete první tabletu?</h2>
        <p className="muted">
          Aplikace z toho dopočítá celý {BASE_COURSE_DAYS}denní plán podle příbalového letáku. Pokud
          už první tabletu máte za sebou, zadejte, kdy to bylo.
        </p>

        <div className="field-row">
          <label className="field">
            <span>Datum</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Čas</span>
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              required
            />
          </label>
        </div>
        <button type="button" className="btn btn--ghost btn--small" onClick={setToNow}>
          Nastavit na teď
        </button>

        <label className="check">
          <input
            type="checkbox"
            checked={ownDailyStart}
            onChange={(event) => setOwnDailyStart(event.target.checked)}
          />
          <span>Další dny chci začínat v jiný čas</span>
        </label>
        {ownDailyStart && (
          <label className="field">
            <span>První tableta dne (od 2. dne)</span>
            <input
              type="time"
              value={dailyStart}
              onChange={(event) => setDailyStart(event.target.value)}
              required
            />
          </label>
        )}
      </section>

      {plan ? (
        <PlanPreview plan={plan} ownDailyStart={ownDailyStart} />
      ) : (
        <p className="notice">Vyplňte prosím platné datum a čas.</p>
      )}

      <button
        type="button"
        className="btn btn--primary btn--big"
        disabled={!input}
        onClick={() => {
          if (input) actions.startPlan(input)
        }}
      >
        Spustit plán
      </button>

      <Disclaimer />
      <p className="disclaimer">
        <LeafletLink />
      </p>
    </main>
  )
}

function PlanPreview({ plan, ownDailyStart }: { plan: Plan; ownDailyStart: boolean }) {
  const dates = courseDates(plan)
  const schedule = buildSchedule(plan)
  // A late start pushes tablets past midnight; make sure that is a choice, not a surprise.
  const pastMidnight = schedule.some((dose) => localDateOf(dose.at) !== dateOfDay(plan, dose.day))
  const shortened = shortenedDaysNote(shortenedDays(plan))
  return (
    <section className="card">
      <h2>Váš plán</h2>
      {shortened && <p className="notice">{shortened}</p>}
      {pastMidnight && (
        <p className="notice">
          Některé tablety vycházejí až po půlnoci.
          {!ownDailyStart &&
            ' Další dny můžete začínat dřív – zaškrtněte výše „Další dny chci začínat v jiný čas“.'}
        </p>
      )}
      <PlanOverview plan={plan} schedule={schedule} />
      <dl className="facts">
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
      </dl>
    </section>
  )
}
