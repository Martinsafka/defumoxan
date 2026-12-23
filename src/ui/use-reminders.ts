import { useEffect, useState } from 'react'
import {
  notificationPermission,
  notificationSupport,
  requestNotificationPermission,
  showTestNotification,
  type NotificationSupport,
} from '../platform/notifications'
import { actions } from '../state/actions'

export interface Reminders {
  support: NotificationSupport
  permission: NotificationPermission
  /** Reminders will actually fire: supported, permitted and switched on. */
  active: boolean
  /** Asks for permission if needed and switches reminders on. Call from a click. */
  enable: () => Promise<void>
  disable: () => void
  /** Shows a sample notification. Resolves to whether it could be shown. */
  test: () => Promise<boolean>
}

const SAMPLE_BODY = 'Takhle vás aplikace upozorní na každou tabletu.'

/** Everything a view needs to show and control the reminder switch. */
export function useReminders(enabled: boolean): Reminders {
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
    test: () => showTestNotification('Zkušební připomínka', SAMPLE_BODY),
  }
}
