/**
 * System notifications.
 *
 * Honest scope: a web app without a push server can only show a notification while its
 * page is alive (open, or in the background before the system suspends it). The page
 * decides when (src/platform/reminders.ts); this module only knows how.
 */

import { isIos, isStandalone } from './device'
import { ACTION_TAKEN, type DoseNotificationData } from './sw-protocol'

export type NotificationSupport =
  /** The browser can show notifications. */
  | 'supported'
  /** iOS: available only after the app is added to the home screen. */
  | 'needs-install'
  | 'unsupported'

/** Fields browsers support beyond TypeScript's conservative `NotificationOptions`. */
interface RichNotificationOptions extends NotificationOptions {
  actions?: { action: string; title: string }[]
  renotify?: boolean
  timestamp?: number
  vibrate?: number[]
}

export interface DoseNotification {
  doseId: string
  title: string
  body: string
  /** Planned time of the tablet (epoch ms). */
  at: number
  /** Label of the "taken" action button. */
  takenLabel: string
}

const doseTag = (doseId: string): string => `dose-${doseId}`
const assetUrl = (path: string): string => new URL(path, document.baseURI).href

export function notificationSupport(): NotificationSupport {
  if ('Notification' in window) return 'supported'
  return isIos() && !isStandalone() ? 'needs-install' : 'unsupported'
}

export function notificationPermission(): NotificationPermission {
  return 'Notification' in window ? Notification.permission : 'denied'
}

/** Must be called from a user gesture (a click). */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied'
  try {
    return await Notification.requestPermission()
  } catch {
    return notificationPermission()
  }
}

async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    return registration?.active ? registration : null
  } catch {
    return null
  }
}

async function show(title: string, options: RichNotificationOptions): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false
  try {
    const registration = await activeRegistration()
    if (registration) {
      // The only way that works on Android, and the one that survives the page.
      await registration.showNotification(title, options)
    } else {
      // No service worker yet (dev server, first load): desktop browsers accept this.
      new Notification(title, options)
    }
    return true
  } catch {
    return false
  }
}

const baseOptions = (): RichNotificationOptions => ({
  lang: 'cs',
  icon: assetUrl('icons/icon-192.png'),
  badge: assetUrl('icons/badge-96.png'),
})

export function showDoseNotification(notification: DoseNotification): Promise<boolean> {
  const data: DoseNotificationData = { doseId: notification.doseId }
  return show(notification.title, {
    ...baseOptions(),
    body: notification.body,
    // One notification per tablet: a second window announcing the same one replaces it.
    tag: doseTag(notification.doseId),
    renotify: true,
    requireInteraction: true,
    timestamp: notification.at,
    vibrate: [200, 100, 200],
    actions: [{ action: ACTION_TAKEN, title: notification.takenLabel }],
    data,
  })
}

/** Removes a tablet's notification once it is no longer relevant (marked as taken). */
export async function closeDoseNotification(doseId: string): Promise<void> {
  const registration = await activeRegistration()
  if (!registration) return
  try {
    const shown = await registration.getNotifications({ tag: doseTag(doseId) })
    for (const notification of shown) notification.close()
  } catch {
    // Listing notifications is not available everywhere — nothing to clean up then.
  }
}

/** A one-off sample so the user can see (and hear) what a reminder looks like. */
export function showTestNotification(title: string, body: string): Promise<boolean> {
  return show(title, { ...baseOptions(), body, tag: 'test' })
}
