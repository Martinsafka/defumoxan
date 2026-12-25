import { useState, type ReactNode } from 'react'
import { dateOf, isLocalTime } from '../domain/local-time'
import { BASE_COURSE_DAYS, EXTENSION_DOSING, QUIT_SMOKING_BY_DAY } from '../domain/regimen'
import {
  buildSchedule,
  dateOfDay,
  extensionRange,
  firstTabletAt,
  latestDailyStart,
  shortenedDays,
  startTimeOfDay,
  type Plan,
} from '../domain/schedule'
import type { Snapshot, TakenLog } from '../domain/status'
import { canShareFile, downloadFile, shareFile } from '../platform/files'
import { useInstallState } from '../platform/install'
import { isNativeApp, loadNativeApp, useNativeReminderStatus } from '../platform/native'
import { actions } from '../state/actions'
import { changeDailyStart, type DailyStartChange } from '../state/transitions'
import { calendarFile } from './calendar-export'
import { ExtensionCaveat, ExtensionOffer, MonthsPicker } from './ExtensionOffer'
import {
  atClock,
  atTime,
  capitalize,
  DAILY_MAXIMUM_RULE,
  formatDay,
  formatDayRange,
  formatTime,
  joinList,
  LEAFLET,
  relativeDate,
  relativeDay,
  shortenedCount,
  sinceDate,
  tablets,
} from './format'
import { InstallSteps } from './InstallCard'
import { Disclaimer, LeafletLink } from './Legal'
import { useReminders, type TestResult } from './use-reminders'

interface Props {
  plan: Plan
  snap: Snapshot
  taken: TakenLog
  now: number
  remindersEnabled: boolean
}

export function SettingsView({ plan, snap, taken, now, remindersEnabled }: Props) {
  // The Android app is installed already, and its reminders do not need the calendar's help.
  const native = isNativeApp()
  return (
    <>
      <RemindersCard enabled={remindersEnabled} />
      {!native && <CalendarCard plan={plan} snap={snap} now={now} />}
      {!native && <InstallCard />}
      {snap.baseFinished && !plan.extension && <ExtensionOffer />}
      <PlanCard plan={plan} snap={snap} taken={taken} now={now} />
      <LeafletCard />
      <AboutCard />
    </>
  )
}

function RemindersCard({ enabled }: { enabled: boolean }) {
  const reminders = useReminders(enabled)
  const native = isNativeApp()
  const [test, setTest] = useState<TestResult | null>(null)

  let body: ReactNode
  if (reminders.permission === null) {
    // The Android app is still asking the phone; the answer comes within a moment.
    body = null
  } else if (reminders.support === 'unsupported') {
    body = (
      <p className="muted">
        Tento prohlížeč systémové notifikace nepodporuje. Použijte připomínky v kalendáři níže.
      </p>
    )
  } else if (reminders.support === 'needs-install') {
    body = (
      <p className="muted">
        Na iPhonu a iPadu fungují notifikace až po přidání aplikace na plochu (viz níže). Potom je
        tady půjde zapnout.
      </p>
    )
  } else if (reminders.permission === 'denied') {
    body = native ? (
      <p className="muted">
        Oznámení má aplikace v telefonu vypnutá. Zapněte je v nastavení telefonu (Aplikace →
        Defumoxan → Oznámení) a vraťte se sem.
      </p>
    ) : (
      <p className="muted">
        Notifikace jsou pro tuto aplikaci zakázané. Povolte je v nastavení prohlížeče nebo telefonu
        a vraťte se sem.
      </p>
    )
  } else if (reminders.active) {
    body = (
      <>
        <p className="status status--on">Zapnuto</p>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              void reminders.test().then(setTest)
            }}
          >
            {native ? 'Zkusit za minutu' : 'Poslat zkušební'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={reminders.disable}>
            Vypnout
          </button>
        </div>
        {test === 'failed' && <p className="notice">Zkušební notifikaci se nepodařilo zobrazit.</p>}
        {test === 'scheduled' && (
          <p className="notice">
            Zkušební připomínka přijde za minutu. Aplikaci teď zavřete – poznáte, jestli se telefon
            ozve i tak.
          </p>
        )}
      </>
    )
  } else {
    body = (
      <button type="button" className="btn btn--primary" onClick={() => void reminders.enable()}>
        Zapnout připomínky
      </button>
    )
  }

  return (
    <section className="card">
      <h2>Připomínky</h2>
      {body}
      {native ? (
        <NativeReminderNotes active={reminders.active} />
      ) : (
        <p className="small muted">
          Notifikace přijde, dokud je aplikace otevřená nebo běží na pozadí. Když ji telefon uspí
          nebo ji zavřete, webová aplikace bez serveru upozornit neumí – pro jistotu si proto plán
          přidejte i do kalendáře.
        </p>
      )}
    </section>
  )
}

/**
 * The Android app: what its reminders can do, and what to check on a phone that gets in
 * their way. No more is promised than the app can see to itself.
 */
function NativeReminderNotes({ active }: { active: boolean }) {
  const { exactAlarms } = useNativeReminderStatus()
  return (
    <>
      {active && !exactAlarms && (
        <div className="notice notice--stack">
          <p>Telefon aplikaci nedovoluje přesné budíky, připomínky se proto mohou opozdit.</p>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                void loadNativeApp()
                  .then((app) => app.openExactAlarmSetting())
                  .catch(() => undefined)
              }}
            >
              Povolit přesné budíky
            </button>
          </div>
        </div>
      )}
      <p className="small muted">
        Připomínky si telefon uloží předem a ozve se, i když je aplikace zavřená. Po změně plánu se
        přeplánují samy.
      </p>
      <details className="help">
        <summary>Když připomínka nepřijde</summary>
        <div className="help__body">
          <p>
            Některé telefony (Xiaomi, Redmi, POCO, Huawei a další) kvůli baterii aplikace na pozadí
            ukončují, a s nimi i jejich připomínky. V nastavení telefonu proto u aplikace Defumoxan
            zkontrolujte:
          </p>
          <ul className="bullets">
            <li>
              <strong>Automatické spuštění</strong> (i „na pozadí“) je povolené – jinak připomínky
              přestanou po restartu telefonu nebo po zavření aplikace.
            </li>
            <li>
              <strong>Spořič baterie</strong> je nastavený na <strong>Žádné omezení</strong>.
            </li>
            <li>
              <strong>Oznámení</strong> mají povolený zvuk, plovoucí oznámení a zamykací obrazovku.
            </li>
          </ul>
          <p>
            Na telefonech Xiaomi to najdete po podržení ikony aplikace v nabídce Informace o
            aplikaci; názvy se podle verze systému mohou lišit. V přehledu spuštěných aplikací jde
            aplikaci navíc podržet a zamknout, aby ji telefon při úklidu nezavřel. Potom to
            vyzkoušejte tlačítkem Zkusit za minutu.
          </p>
          <p>
            Připomínky se ztratí i tehdy, když aplikaci v nastavení telefonu vynuceně zastavíte. Po
            restartu telefonu začnou chodit až po jeho prvním odemknutí. V obou případech stačí
            aplikaci otevřít – naplánuje si je znovu.
          </p>
        </div>
      </details>
    </>
  )
}

function CalendarCard({ plan, snap, now }: { plan: Plan; snap: Snapshot; now: number }) {
  const upcoming = snap.doses.filter((dose) => dose.status === 'upcoming')
  // Feature check with a stand-in file; the real one is built on click.
  const [shareable] = useState(() =>
    canShareFile(new File([''], 'calendar.ics', { type: 'text/calendar' })),
  )
  const makeFile = (): File => calendarFile(plan, upcoming, now)

  return (
    <section className="card">
      <h2>Připomínky v kalendáři</h2>
      <p className="muted">
        Zbývající tablety ({tablets(upcoming.length)}) si můžete uložit jako události s upozorněním.
        Kalendář v telefonu připomíná spolehlivě, i když je aplikace zavřená.
      </p>
      <div className="btn-row">
        <button
          type="button"
          className="btn btn--secondary"
          disabled={upcoming.length === 0}
          onClick={() => downloadFile(makeFile())}
        >
          Stáhnout kalendář (.ics)
        </button>
        {shareable && (
          <button
            type="button"
            className="btn btn--ghost"
            disabled={upcoming.length === 0}
            onClick={() => void shareFile(makeFile(), 'Defumoxan – připomínky')}
          >
            Sdílet…
          </button>
        )}
      </div>
      <p className="small muted">
        Tip: události vložte do samostatného kalendáře – při změně plánu ho smažete a stáhnete nový.
        Na iPhonu soubor stahujte v Safari. Čas upozornění si po importu zkontrolujte, některé
        kalendáře používají vlastní výchozí nastavení.
      </p>
    </section>
  )
}

function InstallCard() {
  const state = useInstallState()
  return (
    <section className="card">
      <h2>Aplikace na ploše</h2>
      <InstallSteps state={state} />
    </section>
  )
}

function PlanCard({ plan, snap, taken, now }: Omit<Props, 'remindersEnabled'>) {
  const [confirmingReset, setConfirmingReset] = useState(false)
  const firstDate = dateOf(plan.firstDoseAt)
  const firstAt = firstTabletAt(plan)

  return (
    <section className="card">
      <h2>Plán</h2>
      <dl className="facts">
        <div>
          <dt>První tableta</dt>
          <dd>
            {formatDay(firstDate)} {atTime(firstAt)}
          </dd>
        </div>
      </dl>

      <DailyStartEditor plan={plan} snap={snap} taken={taken} now={now} />
      <ExtensionSettings plan={plan} snap={snap} />

      <div className="subsection">
        {confirmingReset ? (
          <>
            <p>Opravdu smazat plán i záznamy o užitých tabletách? Nejde to vrátit.</p>
            <div className="btn-row">
              <button type="button" className="btn btn--danger" onClick={actions.resetPlan}>
                Ano, smazat
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmingReset(false)}
              >
                Zrušit
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="btn btn--ghost btn--danger-text"
            onClick={() => setConfirmingReset(true)}
          >
            Začít znovu / smazat plán
          </button>
        )}
      </div>
    </section>
  )
}

/**
 * The clock time at which the days start. A new time is first shown with what it does to
 * the plan — it can cost tablets — and applies only once it is saved.
 */
function DailyStartEditor({ plan, snap, taken, now }: Omit<Props, 'remindersEnabled'>) {
  // What the user has entered; `null` while the field shows the time the plan has.
  const [draft, setDraft] = useState<string | null>(null)
  const running = now >= firstTabletAt(plan)
  const change =
    draft !== null && isLocalTime(draft) ? changeDailyStart(plan, taken, draft, now) : null

  // A saved change that has not taken effect yet.
  const inForce = startTimeOfDay(plan, Math.max(1, snap.activeDay))
  const upcoming = plan.startChanges.find((entry) => entry.fromDay > snap.activeDay)

  return (
    <>
      <label className="field">
        <span>{running ? 'První tableta dne' : 'První tableta dne (od 2. dne)'}</span>
        <input
          type="time"
          value={draft ?? latestDailyStart(plan)}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>

      {change && draft !== null ? (
        <div className="notice notice--stack">
          <DailyStartPreview plan={plan} snap={snap} change={change} time={draft} now={now} />
          <div className="btn-row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                actions.setDailyStart(draft)
                setDraft(null)
              }}
            >
              Uložit změnu
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setDraft(null)}>
              Zrušit
            </button>
          </div>
        </div>
      ) : (
        running &&
        upcoming &&
        upcoming.time !== inForce && (
          <p className="notice">
            {capitalize(sinceDate(dateOfDay(plan, upcoming.fromDay), now))} první tableta dne{' '}
            {atClock(upcoming.time)}, do té doby {atClock(inForce)}.
          </p>
        )
      )}
      <p className="small muted">
        Spolu s první tabletou se posunou i ostatní tablety dne. Než změnu uložíte, uvidíte, od kdy
        platí a co udělá s plánem.
      </p>
    </>
  )
}

interface DailyStartPreviewProps {
  plan: Plan
  snap: Snapshot
  change: DailyStartChange
  time: string
  now: number
}

/** What a new daily start would do: from when it applies and which tablets it costs. */
function DailyStartPreview({ plan, snap, change, time, now }: DailyStartPreviewProps) {
  const after = buildSchedule(change.plan)
  const firstDate = dateOfDay(plan, change.fromDay)
  const firstDay = after.filter((dose) => dose.day === change.fromDay)
  const firstDayCut = shortenedDays(change.plan).find((entry) => entry.day === change.fromDay)
  // Tablets still ahead that the plan would no longer have…
  const dropped = snap.doses.filter(
    (dose) =>
      dose.status === 'upcoming' &&
      dose.day < change.fromDay &&
      !after.some((other) => other.id === dose.id && other.at === dose.at),
  )
  // …and those that an earlier change took out and this one brings back.
  const restored = after.filter(
    (dose) =>
      dose.at > now &&
      dose.day < change.fromDay &&
      !snap.doses.some((other) => other.id === dose.id && other.at === dose.at),
  )
  const when = (at: number): string => {
    const day = relativeDay(at, now)
    return day === 'dnes' ? atTime(at) : `${day} ${atTime(at)}`
  }

  return (
    <>
      <p>
        {capitalize(sinceDate(firstDate, now))} první tableta dne {atClock(time)}.
      </p>
      {dropped.length > 0 && (
        <p>
          {dropped.length === 1 ? 'Odpadne tableta' : 'Odpadnou tablety'}{' '}
          {joinList(dropped.map((dose) => when(dose.at)))}.
        </p>
      )}
      {restored.length > 0 && (
        <p>
          {restored.length === 1 ? 'Do plánu se vrátí tableta' : 'Do plánu se vrátí tablety'}{' '}
          {joinList(restored.map((dose) => when(dose.at)))}.
        </p>
      )}
      {firstDay.length > 0 ? (
        <p>
          {capitalize(relativeDate(firstDate, now))}
          {firstDayCut && ` jen ${shortenedCount(firstDayCut)}`}:{' '}
          {firstDay.map((dose) => formatTime(dose.at)).join(', ')}.
        </p>
      ) : (
        firstDayCut && <p>{capitalize(relativeDate(firstDate, now))} nevyjde žádná tableta.</p>
      )}
      {(dropped.length > 0 || firstDayCut) && <p>{DAILY_MAXIMUM_RULE}</p>}
    </>
  )
}

function ExtensionSettings({ plan, snap }: { plan: Plan; snap: Snapshot }) {
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const { extension } = plan

  if (!extension) {
    // Once the base course is finished, the offer card above takes over.
    if (snap.baseFinished) return null
    return (
      <div className="subsection">
        <h3>Prodloužené dávkování</h3>
        <p className="muted">
          Po dokončení {BASE_COURSE_DAYS}denní kúry si budete moci dávkování prodloužit:{' '}
          {EXTENSION_DOSING} na 2, 3 nebo 6 měsíců.
        </p>
        <ExtensionCaveat />
      </div>
    )
  }

  const range = extensionRange(extension)
  return (
    <div className="subsection">
      <h3>Prodloužené dávkování</h3>
      <p>
        {EXTENSION_DOSING}, {formatDayRange(range.first, range.last)}
      </p>
      <MonthsPicker value={extension.months} onChange={actions.extendPlan} />
      {confirmingCancel ? (
        <>
          <p>Opravdu zrušit prodloužené dávkování?</p>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                actions.cancelExtension()
                setConfirmingCancel(false)
              }}
            >
              Ano, zrušit
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirmingCancel(false)}
            >
              Ponechat
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() => setConfirmingCancel(true)}
        >
          Zrušit prodloužení
        </button>
      )}
      <ExtensionCaveat />
    </div>
  )
}

/** The leaflet points worth having at hand; everything else is in the leaflet itself. */
function LeafletCard() {
  return (
    <section className="card">
      <h2>Důležité z příbalového letáku</h2>
      <ul className="bullets">
        <li>
          Léčba trvá {BASE_COURSE_DAYS} dní a jedno balení (100 tablet) na ni stačí. Tablety se
          užívají ústy a zapíjejí dostatečným množstvím vody.
        </li>
        <li>
          S kouřením je třeba přestat nejpozději do {QUIT_SMOKING_BY_DAY}. dne léčby. Během léčby v
          něm není možné pokračovat, protože může zhoršit nežádoucí účinky. Pokud se vám do{' '}
          {QUIT_SMOKING_BY_DAY} dnů od zahájení léčby nepodaří přestat, poraďte se s lékařem.
        </li>
        <li>Zapomenutou tabletu nenahrazujte – následující dávku nezdvojnásobujte.</li>
        <li>
          Příznaky předávkování: malátnost, pocit na zvracení, zvracení, zvýšená tepová frekvence,
          kolísání krevního tlaku, poruchy dýchání, rozmazané vidění, křeče. Objeví-li se byť jen
          jeden z nich nebo jiný příznak, přestaňte přípravek užívat a obraťte se na lékaře či
          lékárníka.
        </li>
        <li>
          Přípravek je určen pro dospělé. Nedoporučuje se osobám mladším 18 let, starším 65 let a
          pacientům s poruchou funkce ledvin nebo jater. Nesmí se užívat v těhotenství a v období
          kojení. Kdy ho neužívat vůbec (například při některých onemocněních srdce) a kdy jen po
          poradě s lékařem, najdete v letáku.
        </li>
        <li>
          Pokud je léčba neúspěšná, je nutné ji ukončit. Znovu se s ní může začít za 2 až 3 měsíce.
        </li>
      </ul>
      <p className="small muted">
        {LEAFLET.product}, {LEAFLET.reference}. <LeafletLink />
      </p>
    </section>
  )
}

function AboutCard() {
  return (
    <section className="card card--quiet">
      <h2>O aplikaci</h2>
      <Disclaimer />
      <p className="disclaimer">
        {isNativeApp()
          ? 'Plán a záznamy o tabletách se ukládají jen v této aplikaci na tomto telefonu. Nikam se neodesílají, na jiném zařízení je neuvidíte a odinstalováním aplikace se smažou.'
          : 'Plán a záznamy o tabletách se ukládají jen v tomto prohlížeči na tomto zařízení. Nikam se neodesílají a na jiném zařízení je neuvidíte.'}
      </p>
      <p className="disclaimer">Verze {__APP_VERSION__}</p>
    </section>
  )
}
