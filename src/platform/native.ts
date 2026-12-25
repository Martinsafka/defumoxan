/**
 * The Android app is this same web build inside a native shell (Capacitor) — see
 * agent_docs/architecture.md, "Android app".
 *
 * This module is the only trace of it that the website loads: a check for the shell, the
 * state of the phone's reminder permissions for the UI, and the door to native-app.ts,
 * which holds everything that talks to the phone and is fetched in the app only.
 */

import { useSyncExternalStore } from 'react'

/** What the shell puts on `window` before any of our code runs. */
interface NativeShell {
  isNativePlatform?: () => boolean
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false
  const shell = (window as Window & { Capacitor?: NativeShell }).Capacitor
  return shell?.isNativePlatform?.() === true
}

export interface NativeReminderStatus {
  /** `null` until the phone has answered. */
  permission: NotificationPermission | null
  /** The phone lets the app ring at the exact minute (Android: "Alarms & reminders"). */
  exactAlarms: boolean
}

let status: NativeReminderStatus = { permission: null, exactAlarms: true }
const listeners = new Set<() => void>()

/** Called by native-app.ts whenever it has asked the phone. */
export function setNativeReminderStatus(next: NativeReminderStatus): void {
  if (next.permission === status.permission && next.exactAlarms === status.exactAlarms) return
  status = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useNativeReminderStatus(): NativeReminderStatus {
  return useSyncExternalStore(subscribe, () => status)
}

type NativeApp = typeof import('./native-app')
let loading: Promise<NativeApp> | undefined

/** Loads the part of the app that talks to the phone. Call only when `isNativeApp()`. */
export function loadNativeApp(): Promise<NativeApp> {
  loading ??= import('./native-app')
  return loading
}
