/**
 * Everything that talks to the phone in the Android app (Capacitor). Fetched in the app
 * only — see native.ts.
 *
 * Reminders here are alarms that the phone keeps and delivers by itself; the app does not
 * have to be alive. Its job is to keep them in step with the plan: when it starts, when it
 * comes back to the foreground and after every change, `sync` compares what is wanted
 * with what was handed over (reminder-plan.ts).
 *
 * What the app cannot do is stop a phone from dropping the alarms — some makers' battery
 * savers do, and so does a forced stop. The UI says so and tells how to check.
 */

import { SystemBars, SystemBarsStyle, SystemBarType, type PermissionState } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { buildSchedule, type Dose, type Plan } from '../domain/schedule'
import { snapshot } from '../domain/status'
import { store } from '../state/store'
import { setNativeReminderStatus } from './native'
import { reminderChanges, reminderId, remindersAhead, type PlannedReminder } from './reminder-plan'
import type { ReminderTexts } from './reminders'
import { ACTION_TAKEN, isDoseNotificationData, type DoseNotificationData } from './sw-protocol'

/**
 * The phone remembers a channel's sound and importance from its first creation and lets
 * only the user change them afterwards. Different defaults need a new id.
 */
const CHANNEL_ID = 'tablets'
/** Android's IMPORTANCE_HIGH: sound, and the notification slides in over what is on screen. */
const CHANNEL_IMPORTANCE = 4
const ACTION_TYPE_ID = 'tablet'
/** Not a tablet's number — see `isReminderId`. */
const SAMPLE_ID = 1

export interface NativeAppOptions {
  /** Name and description of the notification channel, shown in the phone's settings. */
  channelName: string
  channelDescription: string
  /** Label of the notification's "taken" button. */
  takenLabel: string
  describe: (dose: Dose) => ReminderTexts
  /** Called when the user pressed "taken" on a tablet's notification. */
  onDoseTaken: (doseId: string) => void
}

interface Reminder extends PlannedReminder {
  notification: LocalNotificationSchema
}

/** What the phone allows — the answer behind `NativeReminderStatus`. */
interface PhoneStatus {
  permission: NotificationPermission
  exactAlarms: boolean
}

const toPermission = (state: PermissionState): NotificationPermission =>
  state === 'granted' || state === 'denied' ? state : 'default'

/** Asks the phone what it allows and tells the UI. */
async function readStatus(): Promise<PhoneStatus> {
  let status: PhoneStatus
  try {
    const [{ display }, { exact_alarm: exact }] = await Promise.all([
      LocalNotifications.checkPermissions(),
      LocalNotifications.checkExactNotificationSetting(),
    ])
    status = { permission: toPermission(display), exactAlarms: exact === 'granted' }
  } catch {
    status = { permission: 'denied', exactAlarms: true }
  }
  setNativeReminderStatus(status)
  return status
}

let describe: NativeAppOptions['describe'] | null = null
let cached: { plan: Plan; schedule: Dose[] } | null = null
/** Reminders handed to the phone by this run of the app: id → signature. */
let armed = new Map<number, string>()
let syncing = false
let syncAgain = false

function scheduleOf(plan: Plan): Dose[] {
  if (cached?.plan !== plan) cached = { plan, schedule: buildSchedule(plan) }
  return cached.schedule
}

function toReminder(dose: Dose, texts: ReminderTexts, exact: boolean): Reminder {
  const extra: DoseNotificationData = { doseId: dose.id }
  const id = reminderId(dose)
  return {
    id,
    signature: [dose.at, texts.title, texts.body, exact].join('|'),
    notification: {
      id,
      title: texts.title,
      body: texts.body,
      channelId: CHANNEL_ID,
      actionTypeId: ACTION_TYPE_ID,
      extra,
      // Without `allowWhileIdle` a phone lying still for a while holds the alarm back.
      schedule: { at: new Date(dose.at), allowWhileIdle: true },
      // Asked for only where allowed: otherwise the plugin would open the phone's
      // settings on its own, in the middle of whatever the user is doing.
      isExactNotification: exact,
    },
  }
}

async function syncOnce(): Promise<void> {
  const { permission, exactAlarms } = await readStatus()
  const state = store.get()
  const now = Date.now()
  const schedule = state.plan ? scheduleOf(state.plan) : []
  const texts = describe
  // `schedule()` would ask for the permission by itself; that is for the user's tap only.
  const on = state.remindersEnabled && permission === 'granted' && texts !== null

  const wanted = on
    ? remindersAhead(schedule, state.taken, now).map((dose) =>
        toReminder(dose, texts(dose), exactAlarms),
      )
    : []
  const due = on && state.plan ? snapshot(state.plan, schedule, state.taken, now).current : null

  const known = await LocalNotifications.getPending()
  const { drop, arm } = reminderChanges(
    wanted,
    armed,
    known.notifications.map((notification) => notification.id),
    due ? reminderId(due) : null,
  )

  if (drop.length > 0) {
    await LocalNotifications.cancel({ notifications: drop.map((id) => ({ id })) })
    await LocalNotifications.removeDeliveredNotificationsById({ ids: drop })
  }
  if (arm.length > 0) {
    await LocalNotifications.schedule({
      notifications: arm.map((reminder) => reminder.notification),
    })
  }
  armed = new Map(wanted.map((reminder) => [reminder.id, reminder.signature]))
}

/** Brings the phone's reminders in step with the plan. One pass at a time. */
function sync(): void {
  if (syncing) {
    syncAgain = true
    return
  }
  syncing = true
  void (async () => {
    try {
      do {
        syncAgain = false
        await syncOnce()
      } while (syncAgain)
    } catch {
      // Whatever the phone refused: forget what we believe it holds, the next pass
      // hands everything over again.
      armed = new Map()
    } finally {
      syncing = false
    }
  })()
}

/** Call once at startup. */
export function startNativeApp(options: NativeAppOptions): void {
  describe = options.describe

  // The app bar is dark in both colour schemes and runs under the status bar.
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(
    () => undefined,
  )

  void (async () => {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: options.channelName,
        description: options.channelDescription,
        importance: CHANNEL_IMPORTANCE,
        vibration: true,
      })
      await LocalNotifications.registerActionTypes({
        types: [{ id: ACTION_TYPE_ID, actions: [{ id: ACTION_TAKEN, title: options.takenLabel }] }],
      })
      // A press that started the app is kept by the plugin until somebody listens.
      await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
        if (event.actionId !== ACTION_TAKEN) return
        const data: unknown = event.notification.extra
        if (isDoseNotificationData(data)) options.onDoseTaken(data.doseId)
      })
    } catch {
      // A phone that refuses any of this still shows the plan.
    }

    store.subscribe(sync)
    const wake = (): void => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    sync()
  })()
}

/** Shows the system's permission dialog if the phone still allows asking. Call from a tap. */
export async function requestReminderPermission(): Promise<NotificationPermission> {
  try {
    await LocalNotifications.requestPermissions()
  } catch {
    // What counts is what the phone says now.
  }
  return (await readStatus()).permission
}

/** Opens the phone's "Alarms & reminders" setting for this app and follows the answer. */
export async function openExactAlarmSetting(): Promise<void> {
  try {
    await LocalNotifications.changeExactNotificationSetting()
  } catch {
    // Nothing to open on this phone.
  }
  sync()
}

/**
 * A sample notification — at once, or after `delayMs` along the same path as the real
 * reminders, so that it also tells whether the phone delivers with the app closed.
 */
export async function sendSample(title: string, body: string, delayMs = 0): Promise<boolean> {
  const { permission, exactAlarms } = await readStatus()
  if (permission !== 'granted') return false
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: SAMPLE_ID,
          title,
          body,
          channelId: CHANNEL_ID,
          isExactNotification: exactAlarms,
          ...(delayMs > 0 && {
            schedule: { at: new Date(Date.now() + delayMs), allowWhileIdle: true },
          }),
        },
      ],
    })
    return true
  } catch {
    return false
  }
}
