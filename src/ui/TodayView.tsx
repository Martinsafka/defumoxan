import { phaseForDay, QUIT_SMOKING_BY_DAY } from '../domain/regimen'
import { courseDates, doseId, shortenedDays, type Plan } from '../domain/schedule'
import type { DoseView, Snapshot } from '../domain/status'
import { isNativeApp } from '../platform/native'
import { actions } from '../state/actions'
import { ExtensionOffer } from './ExtensionOffer'
import {
  atTime,
  dosingLine,
  extensionDosingLine,
  formatDate,
  formatDuration,
  formatTime,
  relativeDay,
  shortenedTodayNote,
  stageLabel,
  tabletLabel,
  WATER_HINT,
} from './format'
import { IconCheck } from './icons'
import { InstallHint } from './InstallCard'
import { useReminders } from './use-reminders'

interface Props {
  plan: Plan
  snap: Snapshot
  now: number
  remindersEnabled: boolean
  installHintDismissed: boolean
}

const LATE_AFTER_MS = 5 * 60_000

export function TodayView({ plan, snap, now, remindersEnabled, installHintDismissed }: Props) {
  const missedToday = snap.today.some((dose) => dose.status === 'missed')
  const shortenedToday = shortenedDays(plan).find((entry) => entry.day === snap.activeDay)
  return (
    <>
      <Progress plan={plan} snap={snap} />
      <Hero snap={snap} now={now} />
      {snap.baseFinished && !plan.extension && <ExtensionOffer />}
      {snap.today.length > 0 && <TodayList doses={snap.today} now={now} />}
      {shortenedToday && <p className="notice">{shortenedTodayNote(shortenedToday)}</p>}
      {missedToday && (
        <p className="notice">
          Vynechanou tabletu nenahrazujte – následující dávku nezdvojnásobujte.
        </p>
      )}
      <QuitSmokingNotice plan={plan} snap={snap} />
      <ReminderPrompt enabled={remindersEnabled} />
      {!installHintDismissed && !isNativeApp() && (
        <InstallHint onDismiss={actions.dismissInstallHint} />
      )}
    </>
  )
}

/** Where in the course the user is: day counter, dosing of the current phase, a bar. */
function Progress({ plan, snap }: { plan: Plan; snap: Snapshot }) {
  const { position } = snap
  let title: string
  let detail: string | null = null
  let ratio = 1

  switch (position.kind) {
    case 'before':
      title = 'Plán je připraven'
      detail = 'Začne první tabletou.'
      ratio = 0
      break
    case 'base': {
      const phase = phaseForDay(position.day)
      title = `Den ${position.day} z ${position.of}`
      detail = phase ? dosingLine(phase) : null
      ratio = position.day / position.of
      break
    }
    case 'between':
      title = 'Základní kúra je dokončena'
      detail = plan.extension
        ? `Prodloužené dávkování začíná ${formatDate(plan.extension.startDate)}`
        : 'Plán podle příbalového letáku máte za sebou.'
      break
    case 'extension':
      title = `Prodloužení · den ${position.day} z ${position.of}`
      detail = extensionDosingLine
      ratio = position.day / position.of
      break
    case 'done':
      title = 'Dávkování je dokončeno'
      break
  }

  return (
    <header className="progress">
      <h2>{title}</h2>
      {detail && <p className="muted">{detail}</p>}
      <div
        className="progress-track"
        role="progressbar"
        aria-label="Průběh léčby"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
      >
        <div className="progress-fill" style={{ width: `${ratio * 100}%` }} />
      </div>
    </header>
  )
}

/** The one thing to know right now: take a tablet, or when the next one is. */
function Hero({ snap, now }: { snap: Snapshot; now: number }) {
  const { current, next } = snap

  if (current) {
    const late = now - current.at
    return (
      <section className="card hero hero--due" aria-live="polite">
        <p className="eyebrow">
          {current.optional ? 'Čas na volitelnou tabletu' : 'Je čas na tabletu'}
        </p>
        <p className="hero-time">{formatTime(current.at)}</p>
        <p className="hero-sub">
          {stageLabel(current)} · {tabletLabel(current)}
          {late >= LATE_AFTER_MS && ` · před ${formatDuration(late)}`}
        </p>
        <button
          type="button"
          className="btn btn--primary btn--big"
          onClick={() => actions.markTaken(current.id)}
        >
          Označit jako užitou
        </button>
        <p className="hero-hint">
          {current.optional
            ? 'V těchto dnech stačí 1–2 tablety denně – tuto můžete vynechat.'
            : WATER_HINT}
        </p>
        {next && (
          <p className="hero-hint">
            Další tableta {relativeDay(next.at, now)} {atTime(next.at)}.
          </p>
        )}
      </section>
    )
  }

  if (next) {
    const settledToday =
      snap.today.length > 0 &&
      snap.today.every((dose) => dose.status === 'taken' || dose.status === 'missed')
    return (
      <section className="card hero">
        <p className="eyebrow">{next.id === doseId(1, 1) ? 'První tableta' : 'Další tableta'}</p>
        <p className="hero-time">{formatTime(next.at)}</p>
        <p className="hero-sub">
          {relativeDay(next.at, now)} · za {formatDuration(next.at - now)}
        </p>
        {settledToday && <p className="hero-hint">Pro dnešek máte hotovo.</p>}
      </section>
    )
  }

  return (
    <section className="card hero hero--done">
      <p className="eyebrow">Hotovo</p>
      <p className="hero-title">
        {snap.position.kind === 'done'
          ? 'Prodloužené dávkování je u konce'
          : 'Základní kúra je u konce'}
      </p>
      <p className="hero-hint">Žádné další tablety už v plánu nejsou.</p>
    </section>
  )
}

function statusText(dose: DoseView, now: number): string {
  switch (dose.status) {
    case 'taken':
      return 'užito'
    case 'due':
      return 'teď'
    case 'missed':
      return 'vynecháno'
    case 'upcoming':
      return `za ${formatDuration(dose.at - now)}`
  }
}

/** Today's tablets. Tapping one marks it as taken; tapping again undoes it. */
function TodayList({ doses, now }: { doses: readonly DoseView[]; now: number }) {
  return (
    <section className="card">
      <h2>Dnešní tablety</h2>
      <ul className="dose-list">
        {doses.map((dose) => {
          const taken = dose.status === 'taken'
          return (
            <li key={dose.id}>
              <button
                type="button"
                className={`dose dose--${dose.status}`}
                aria-pressed={taken}
                onClick={() => (taken ? actions.unmarkTaken(dose.id) : actions.markTaken(dose.id))}
              >
                <span className="dose-check">{taken && <IconCheck />}</span>
                <span className="dose-time">{formatTime(dose.at)}</span>
                <span className="dose-label">
                  {tabletLabel(dose)}
                  {dose.optional && ' · volitelná'}
                  {/* A treatment day can run past midnight; say which calendar day is meant. */}
                  {relativeDay(dose.at, now) !== 'dnes' && ` · ${relativeDay(dose.at, now)}`}
                </span>
                <span className="dose-status">{statusText(dose, now)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="small muted">Klepnutím tabletu označíte jako užitou (nebo označení zrušíte).</p>
    </section>
  )
}

/** Leaflet: smoking has to stop by day 5 at the latest. */
function QuitSmokingNotice({ plan, snap }: { plan: Plan; snap: Snapshot }) {
  const { position } = snap
  if (position.kind !== 'base' || position.day > QUIT_SMOKING_BY_DAY) return null
  if (position.day === QUIT_SMOKING_BY_DAY) {
    return (
      <p className="notice notice--strong">
        Dnes je {QUIT_SMOKING_BY_DAY}. den léčby – nejpozději dnes je třeba přestat kouřit. Pokud se
        vám to do {QUIT_SMOKING_BY_DAY} dnů od zahájení léčby nepodaří, poraďte se s lékařem.
      </p>
    )
  }
  return (
    <p className="notice">
      S kouřením je třeba přestat nejpozději do {QUIT_SMOKING_BY_DAY}. dne léčby (
      <strong>{formatDate(courseDates(plan).quitBy)}</strong>). Během léčby v něm není možné
      pokračovat, protože může zhoršit nežádoucí účinky.
    </p>
  )
}

/** One-tap way to switch reminders on, shown until they are. */
function ReminderPrompt({ enabled }: { enabled: boolean }) {
  const reminders = useReminders(enabled)
  if (reminders.support !== 'supported' || reminders.active) return null
  // Denied in the browser or the phone — or the Android app is still asking the phone.
  if (reminders.permission === 'denied' || reminders.permission === null) return null
  return (
    <section className="card card--quiet">
      <h2>Zapněte si připomínky</h2>
      <p className="muted">Aplikace vás upozorní, když přijde čas na tabletu.</p>
      <button type="button" className="btn btn--secondary" onClick={() => void reminders.enable()}>
        Zapnout připomínky
      </button>
    </section>
  )
}
