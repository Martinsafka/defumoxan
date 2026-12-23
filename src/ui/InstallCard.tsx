import { promptInstall, useInstallState, type InstallState } from '../platform/install'

/** How to get the app onto the home screen, for whatever browser this is. */
export function InstallSteps({ state }: { state: InstallState }) {
  switch (state) {
    case 'installed':
      return <p className="muted">Aplikace je na ploše – spouštějte ji odtud.</p>
    case 'available':
      return (
        <button type="button" className="btn btn--secondary" onClick={() => void promptInstall()}>
          Přidat na plochu
        </button>
      )
    case 'ios':
      return (
        <ol className="steps">
          <li>
            Otevřete tuto stránku v <strong>Safari</strong>.
          </li>
          <li>
            Klepněte na tlačítko <strong>Sdílet</strong> (čtvereček se šipkou nahoru).
          </li>
          <li>
            Zvolte <strong>Přidat na plochu</strong>.
          </li>
        </ol>
      )
    case 'manual':
      return (
        <p className="muted">
          V nabídce prohlížeče (⋮) zvolte <strong>Nainstalovat aplikaci</strong> nebo{' '}
          <strong>Přidat na plochu</strong>.
        </p>
      )
  }
}

/** Dismissible nudge on the Today screen. Hidden once the app runs from the home screen. */
export function InstallHint({ onDismiss }: { onDismiss: () => void }) {
  const state = useInstallState()
  if (state === 'installed') return null
  return (
    <section className="card card--quiet">
      <h2>Dejte si aplikaci na plochu</h2>
      <p className="muted">
        Otevře se jedním klepnutím, funguje i bez připojení
        {state === 'ios' ? ' a na iPhonu teprve z plochy umí posílat připomínky' : ''}.
      </p>
      <InstallSteps state={state} />
      <button type="button" className="btn btn--ghost btn--small" onClick={onDismiss}>
        Teď ne
      </button>
    </section>
  )
}
