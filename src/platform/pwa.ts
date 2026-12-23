/**
 * Service-worker registration and the page's side of the notification "taken" action.
 */

import { registerSW } from 'virtual:pwa-register'
import { isDoseTakenMessage, TAKEN_HASH_PREFIX } from './sw-protocol'

const UPDATE_CHECK_INTERVAL_MS = 60 * 60_000

/** Reads and removes `#taken=<doseId>` — how the worker opens a closed app. */
function takeDoseIdFromHash(): string | null {
  const hash = window.location.hash.slice(1)
  if (!hash.startsWith(TAKEN_HASH_PREFIX)) return null
  history.replaceState(null, '', window.location.pathname + window.location.search)
  try {
    return decodeURIComponent(hash.slice(TAKEN_HASH_PREFIX.length))
  } catch {
    return null
  }
}

/**
 * An installed app can stay open for weeks without a navigation, which is when browsers
 * look for a new version. Look ourselves when it comes back to the foreground.
 */
function keepUpToDate(registration: ServiceWorkerRegistration): void {
  let lastCheck = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return
    lastCheck = Date.now()
    void registration.update().catch(() => undefined)
  })
}

/**
 * @param onDoseTaken called when the user pressed "taken" on a tablet's notification
 */
export function initPwa(onDoseTaken: (doseId: string) => void): void {
  const fromHash = takeDoseIdFromHash()
  if (fromHash !== null) onDoseTaken(fromHash)

  if (!('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener('message', (event) => {
    const data: unknown = event.data
    if (isDoseTakenMessage(data)) onDoseTaken(data.doseId)
  })

  registerSW({
    immediate: true,
    onRegisteredSW(_scriptUrl, registration) {
      if (registration) keepUpToDate(registration)
    },
  })
}
