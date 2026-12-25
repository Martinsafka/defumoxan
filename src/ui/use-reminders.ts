import { useEffect, useState } from 'react'
import { isNativeApp, loadNativeApp, useNativeReminderStatus } from '../platform/native'
import {
  notificationPermission,
  notificationSupport,
  requestNotificationPermission,
  showTestNotification,
  type NotificationSupport,
} from '../platform/notifications'
import { actions } from '../state/actions'

/** `scheduled`: the Android app plans the sample a minute ahead instead of showing it. */
export type TestResult = 'shown' | 'scheduled' | 'failed'

export interface Reminders {
  support: NotificationSupport
  /** `null` while the Android app is still asking the phone. */
  permission: NotificationPermission | null
  /** Reminders will actually fire: supported, permitted and switched on. */
  active: boolean
  /** Asks for permission if needed and switches reminders on. Call from a click. */
  enable: () => Promise<void>
  disable: () => void
  /** Sends a sample notification. */
  test: () => Promise<TestResult>
}

const SAMPLE_BODY = 'Takhle vás aplikace upozorní na každou tabletu.'
/** Long enough to close the app, short enough to wait for. */
const NATIVE_TEST_DELAY_MS = 60_000

function useWebReminders(enabled: boolean): Reminders {
  const [permission, setPermission] = useState(() => notificationPermission())

  // The permission can change behind our back (browser or system settings).
  useEffect(() => {
    const refresh = (): void => setPermission(notificationPermission())
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const support = notificationSupport()

  return {
    support,
    permission,
    active: support === 'supported' && permission === 'granted' && enabled,
    async enable() {
      const result = permission === 'granted' ? permission : await requestNotificationPermission()
      setPermission(result)
      if (result !== 'granted') return
      actions.setReminders(true)
      void showTestNotification('Připomínky jsou zapnuté', SAMPLE_BODY)
    },
    disable() {
      actions.setReminders(false)
    },
    test: async () =>
      (await showTestNotification('Zkušební připomínka', SAMPLE_BODY)) ? 'shown' : 'failed',
  }
}

/** The Android app: the phone holds the reminders, native-app.ts keeps them up to date. */
function useNativeReminders(enabled: boolean): Reminders {
  const { permission } = useNativeReminderStatus()

  return {
    support: 'supported',
    permission,
    active: permission === 'granted' && enabled,
    async enable() {
      try {
        const native = await loadNativeApp()
        if ((await native.requestReminderPermission()) !== 'granted') return
        actions.setReminders(true)
        void native.sendSample('Připomínky jsou zapnuté', SAMPLE_BODY)
      } catch {
        // The native part did not load — there is nothing to switch on.
      }
    },
    disable() {
      actions.setReminders(false)
    },
    async test() {
      try {
        const native = await loadNativeApp()
        const planned = await native.sendSample(
          'Zkušební připomínka',
          SAMPLE_BODY,
          NATIVE_TEST_DELAY_MS,
        )
        return planned ? 'scheduled' : 'failed'
      } catch {
        return 'failed'
      }
    },
  }
}

/** Everything a view needs to show and control the reminder switch. */
export const useReminders: (enabled: boolean) => Reminders = isNativeApp()
  ? useNativeReminders
  : useWebReminders
