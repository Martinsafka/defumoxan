import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initInstall } from './platform/install'
import { isNativeApp, loadNativeApp } from './platform/native'
import { initPwa } from './platform/pwa'
import { startReminders } from './platform/reminders'
import { actions } from './state/actions'
import { App } from './ui/App'
import { REMINDER_CHANNEL, reminderTexts, TAKEN_LABEL } from './ui/format'
import './styles.css'

// Integration with the browser or the phone runs outside React: it must work whichever
// screen is showing, and the install prompt can arrive before the first render.
if (isNativeApp()) {
  // The Android app: the phone keeps the reminders itself, and there is nothing to
  // install or to cache — the files are part of the app.
  void loadNativeApp()
    .then((native) =>
      native.startNativeApp({
        channelName: REMINDER_CHANNEL.name,
        channelDescription: REMINDER_CHANNEL.description,
        takenLabel: TAKEN_LABEL,
        describe: reminderTexts,
        onDoseTaken: actions.confirmTaken,
      }),
    )
    .catch(() => undefined)
} else {
  initInstall()
  initPwa(actions.confirmTaken)
  startReminders(reminderTexts)
}

const rootEl = document.getElementById('root')
if (!rootEl) {
  throw new Error('Root element #root not found in index.html')
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
