/**
 * "Add to home screen": captures the browser's install prompt where one exists
 * (Chromium) and tells the UI which instructions to show elsewhere.
 */

import { useSyncExternalStore } from 'react'
import { isIos, isStandalone } from './device'

/** Chromium-only event, not in TypeScript's DOM library. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState =
  /** Running from the home screen, or just installed. */
  | 'installed'
  /** The browser offers an install prompt we can trigger. */
  | 'available'
  /** iPhone / iPad: installed by hand from the share menu. */
  | 'ios'
  /** No prompt: point the user at the browser menu. */
  | 'manual'

let promptEvent: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function currentState(): InstallState {
  if (installed) return 'installed'
  if (promptEvent) return 'available'
  return isIos() ? 'ios' : 'manual'
}

/** Call once at startup — the install prompt event can fire before the UI mounts. */
export function initInstall(): void {
  installed = isStandalone()

  window.addEventListener('beforeinstallprompt', (event) => {
    // Hold the prompt back: we show our own button instead of the browser's banner.
    event.preventDefault()
    promptEvent = event as BeforeInstallPromptEvent
    emit()
  })

  window.addEventListener('appinstalled', () => {
    promptEvent = null
    installed = true
    emit()
  })
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, currentState)
}

/** Shows the browser's install dialog. Resolves to whether the user accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = promptEvent
  if (!event) return false
  // A prompt event can be used only once.
  promptEvent = null
  try {
    await event.prompt()
    const { outcome } = await event.userChoice
    return outcome === 'accepted'
  } catch {
    return false
  } finally {
    emit()
  }
}
