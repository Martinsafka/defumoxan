import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initInstall } from './platform/install'
import { initPwa } from './platform/pwa'
import { startReminders } from './platform/reminders'
import { actions } from './state/actions'
import { App } from './ui/App'
import { reminderTexts } from './ui/format'
import './styles.css'

// Browser integration runs outside React: it must work whichever screen is showing,
// and the install prompt can arrive before the first render.
initInstall()
initPwa(actions.confirmTaken)
startReminders(reminderTexts)

const rootEl = document.getElementById('root')
if (!rootEl) {
  throw new Error('Root element #root not found in index.html')
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
