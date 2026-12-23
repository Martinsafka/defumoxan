/**
 * The app's single store: holds the state, saves every change to localStorage and tells
 * subscribers. No library — the state is small and changes rarely.
 *
 * "Session" in this app means this browser's localStorage: every visitor of the public
 * site gets their own plan, and nothing leaves the device.
 */

import { useSyncExternalStore } from 'react'
import { deserialize, STORAGE_KEY, type AppState } from './app-state'

type Listener = () => void

const listeners = new Set<Listener>()

function read(): AppState {
  try {
    return deserialize(localStorage.getItem(STORAGE_KEY))
  } catch {
    // Storage blocked (privacy settings): run in memory only.
    return deserialize(null)
  }
}

/** Whether the browser lets us keep data — false e.g. with storage blocked. */
function probeStorage(): boolean {
  try {
    const key = `${STORAGE_KEY}:probe`
    localStorage.setItem(key, '1')
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

let state: AppState = read()
let persistent = probeStorage()

function emit(): void {
  for (const listener of listeners) listener()
}

export const store = {
  get: (): AppState => state,

  update(change: (current: AppState) => AppState): void {
    const next = change(state)
    if (next === state) return
    state = next
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      persistent = true
    } catch {
      persistent = false
    }
    emit()
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  /** False when changes cannot be saved and will be lost with the page. */
  isPersistent: (): boolean => persistent,
}

// The plan changed in another tab or in the installed app window: follow it.
window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== STORAGE_KEY) return
  state = read()
  emit()
})

export function useAppState(): AppState {
  return useSyncExternalStore(store.subscribe, store.get)
}
