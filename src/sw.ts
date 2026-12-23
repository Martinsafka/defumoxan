/// <reference lib="webworker" />

/**
 * Service worker: offline app shell (Workbox precaching) and notification clicks.
 *
 * It deliberately holds no dosing logic and no user data — the plan lives in the page's
 * localStorage, which a worker cannot read. Notifications are shown by the page through
 * this worker's registration (see src/platform/notifications.ts); the worker only reacts
 * when the user taps one.
 */

import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import {
  ACTION_TAKEN,
  isDoseNotificationData,
  MSG_DOSE_TAKEN,
  TAKEN_HASH_PREFIX,
  type DoseTakenMessage,
} from './platform/sw-protocol'

declare const self: ServiceWorkerGlobalScope

// A new version takes over immediately; the page reloads itself once it is controlled
// by the new worker (registerType 'autoUpdate' in vite.config.ts).
void self.skipWaiting()
clientsClaim()

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// Every navigation inside the scope gets the cached app shell, online or not.
if (import.meta.env.PROD) {
  registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data: unknown = event.notification.data
  const doseId = isDoseNotificationData(data) ? data.doseId : null
  const takenDoseId = event.action === ACTION_TAKEN ? doseId : null
  event.waitUntil(openApp(takenDoseId))
})

/** Brings the app to the front and, for the "taken" action, tells it which tablet. */
async function openApp(takenDoseId: string | null): Promise<void> {
  const scope = self.registration.scope
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const existing = windows.find((client) => client.url.startsWith(scope))

  if (existing) {
    if (takenDoseId !== null) {
      const message: DoseTakenMessage = { type: MSG_DOSE_TAKEN, doseId: takenDoseId }
      existing.postMessage(message)
    }
    await existing.focus().catch(() => undefined)
    return
  }

  const hash = takenDoseId !== null ? `#${TAKEN_HASH_PREFIX}${encodeURIComponent(takenDoseId)}` : ''
  await self.clients.openWindow(scope + hash)
}
