# Architecture

How the app is built at runtime. Authoritative for layers, state, time, notifications, the Android app and deployment. For the dosing rules themselves see `dosing.md`.

## Responsibilities at a glance

| Layer | Owns | May use |
| --- | --- | --- |
| `src/domain/` | dosing table, timetable, tablet states, calendar arithmetic, `.ics` text | nothing but itself — no clock, no storage, no DOM |
| `src/state/` | the persisted `AppState`, its validation, transitions, the store | `domain`; only `store.ts` and `actions.ts` touch `localStorage` / `Date.now()` |
| `src/platform/` | notifications, reminder loop, service-worker registration, install prompt, files; in the Android app the phone's reminders | browser APIs, `domain`, `state`; Capacitor in `native-app.ts` only |
| `src/ui/` | React views, Czech texts, formatting | everything above |
| `src/sw.ts` | offline cache, notification clicks | Workbox, `platform/sw-protocol.ts` only |

Dependencies point one way: `ui → platform → state → domain`. The domain can be tested without a browser, and is.

## Data flow

```
localStorage ──parseState──▶ store (AppState) ──useAppState──▶ App
                                  ▲                             │ plan
                actions.* ────────┘                             ▼
        (transition(state, …, Date.now()))        buildSchedule(plan) → Dose[]
                                                  snapshot(plan, doses, taken, now) → Snapshot
                                                                │
                                                     TodayView / PlanView / SettingsView
```

- **The plan is tiny; the timetable is derived.** `Plan` = first tablet (`firstDoseAt`), changes of the daily start (`startChanges`) and an optional `extension`. `buildSchedule(plan)` turns it into every `Dose` of the course. Nothing derived is stored.
- **`taken`** maps a dose id (`"<day>-<n>"`) to the moment the user ticked it.
- **`snapshot`** answers "where are we now": the tablet that is due, the next one, the active day, the course position, whether the base course is finished.
- Views get `plan`, `snap` and `now` as props and render. They never compute dosing themselves.

## State and persistence

- One object, `AppState` (`state/app-state.ts`), stored as JSON under `defumoxan:state` in `localStorage`. This is the app's whole notion of a "session": per browser and device, never sent anywhere.
- **Never trusted.** `parseState` rebuilds a valid state from whatever is stored (other version, hand-edited, corrupt) and never throws. Whatever a stored plan says, `buildSchedule` enforces the daily maximum on its own.
- **Versioned.** `STATE_VERSION`; another version currently means "start empty". A real shape change needs a migration in `parseState` plus tests.
- **Transitions are pure** (`state/transitions.ts`): `(state, …, now) → state`, returning the same object when nothing changes. `actions.ts` is the only place that applies them with `Date.now()`.
- **The store** (`state/store.ts`) is ~80 lines: holds the state, writes every change, notifies subscribers (`useSyncExternalStore`), follows changes from other tabs through the `storage` event, and reports when the browser refuses to store (private mode) so the UI can warn.
- After the first plan is created the app asks for persistent storage (`navigator.storage.persist()`), best effort.

## Time

- Stored times are **local wall-clock strings** (`2026-12-23T08:00`). Instants (`at`, `now`, `taken`) are epoch milliseconds.
- Day arithmetic happens on the calendar (`local-time.ts`): 08:00 stays 08:00 across a clock change. Intervals *within* a day are elapsed time.
- `ui/use-now.ts` gives views the current time, refreshed on each full minute and when the app returns to the foreground — tablet times are whole minutes, so a minute tick flips the view exactly when a tablet comes due.
- Tests run in `Europe/Prague` (`vitest.config.ts`); clock changes are part of what they verify.

## Notifications on the website — and their limit

There is **no push server**. A web page can show a notification only while it is alive. (The Android app does not use any of this — see "Android app" below.)

- `platform/reminders.ts` runs a loop in the page: it wakes at the next tablet's time (and at least every 30 s, and on focus / visibility / pageshow), and when a tablet has come due that was not announced yet, it shows a system notification through the service worker's registration (`platform/notifications.ts`). `notifiedUpTo` in the state is the watermark that prevents duplicates across tabs and restarts.
- Coming back after a sleep, it announces the tablet that is still due — not the ones missed meanwhile.
- The notification has an action "Užito". The service worker (`sw.ts`) handles the click: it focuses the open app and posts a message, or opens the app with `#taken=<doseId>`. Either way the page calls `confirmTaken`, which accepts only a tablet whose time has come within the last 24 hours.
- **What this means for users:** reminders arrive while the app is open or still alive in the background. Once the phone suspends or closes it, nothing fires until it is opened again. The UI says exactly this, and offers the **calendar export** (`domain/ics.ts`, `ui/calendar-export.ts`): one event with an alert per remaining tablet, which the phone's calendar delivers reliably. After the plan changes the export has to be downloaded again.
- On iOS notifications exist only for an app added to the home screen; `notificationSupport()` tells the UI which message to show.

Making the website's reminders reliable with the app closed would need Web Push and therefore a server that knows each user's timetable. That is out of scope by design (see `project_brief.md`); the Android app is the answer instead.

## Android app

The same `dist/` inside a native shell: **Capacitor** shows it in a WebView, served from `https://localhost` out of the APK. It exists for one reason — a native app can hand reminders to the phone's alarm clock, so they arrive with the app closed and without a server.

**What is where**

- `capacitor.config.ts` — app id, name, the folder to wrap (`dist`), plugin settings.
- `android/` — the Gradle project. Ours: `app/build.gradle` (versions, signing), `AndroidManifest.xml` (permissions, no backup), `res/values*/` (colours, theme, splash), `MainActivity.java`, the icons. Written by `cap sync`: `capacitor.build.gradle`, `capacitor.settings.gradle` (tracked, as Capacitor expects — they point into `node_modules`) and everything `android/.gitignore` lists, including the copied web build.
- `src/platform/native.ts` — all the website ever loads of this: `isNativeApp()` (the shell puts `window.Capacitor` in place before our code runs), the phone's permission state for the UI, and the lazy import of
- `src/platform/native-app.ts` — everything that talks to the phone, and the only module that imports Capacitor. Vite puts its chunk and Capacitor's into `dist/assets/native/`, which the service worker's precache leaves out (`vite.config.ts`): the website never downloads them.
- `src/platform/reminder-plan.ts` — which tablets get a reminder, under which number, and what has to change. Pure and tested.

In the app `main.tsx` starts `startNativeApp` instead of the service worker, the install prompt and the page's reminder loop; Settings and Today hide the calendar export and the install help.

**On the website** a strip under the app bar offers the app (`ui/AndroidAppOffer.tsx`): a plain link to the newest release's APK (`ANDROID_APP_URL` in `ui/format.ts`, the address the README uses), so nothing is requested until the user taps it. It is left out in the app itself and on an iPhone or iPad. It cannot be closed — remembering that would be a new field in the stored state, and with it the first state migration.

**Reminders**

- Every tablet that is still ahead and not ticked off gets one exact alarm (`remindersAhead`), for the whole rest of the course at once — the app does not have to be opened again. The longest stretch, a six-month extension, is about 370 alarms; Android allows 500 per app, `MAX_REMINDERS` cuts at 450.
- The plugin (`@capacitor/local-notifications`) keeps a record per reminder and hands it to `AlarmManager` (`setExactAndAllowWhileIdle`, so it also fires while the phone dozes). A reminder's id is `day * 100 + n`; its text is fixed when it is handed over.
- `sync()` keeps the phone in step with the plan: at start, on return to the foreground and after every change of the store. It compares what is wanted with `armed` — what *this run of the app* handed over — and with the plugin's records. The first pass after a start therefore hands over everything again (97 alarms took 0.2 s in the emulator): after a forced stop the phone has dropped the alarms while the plugin's records still list them, and nothing tells the two cases apart.
- Records that are no longer wanted are taken back, together with their notification if it is on screen — except the one of the tablet that is due right now.
- The notification's button "Užito" opens the app (that is how the plugin's actions work) and the app calls `confirmTaken`. The plugin keeps the press until somebody listens, so it survives a cold start.

**Permissions**

- Notifications (Android 13+): asked for on the user's tap only. `schedule()` is never called without the permission — the plugin would ask by itself.
- Exact alarms: `USE_EXACT_ALARM` from Android 13 (granted at install; Google Play accepts it only from alarm and calendar apps, which is fine for an APK), `SCHEDULE_EXACT_ALARM` up to Android 12L. If the phone still says no, reminders are handed over as inexact (`isExactNotification: false` — otherwise the plugin opens the system settings on its own), the UI says they may be late and offers the setting.
- The notification channel (`tablets`) gets its sound and importance at first creation; afterwards only the user can change them. Other defaults need a new channel id.

**What the phone may still do — and the UI says**

- A forced stop drops all alarms, and so do some makers' battery savers (Xiaomi, Huawei, …). The app can neither prevent nor notice it; opening the app plans everything again. Settings has "Když připomínka nepřijde" and a test, "Zkusit za minutu", that goes the same way as a real reminder.
- After a restart the plugin's boot receiver plans the remaining reminders again — once the phone has been unlocked, and only if the maker lets the app start by itself ("Automatické spuštění" on Xiaomi). A reminder whose time passed while the phone was off is not shown afterwards.
- Reminders nobody answered stay in the shade until the app is opened; then only the one that is due remains.

**Screen edges.** Capacitor's `SystemBars` (config: `insetsHandling: 'native'`) hands the system-bar insets to the page when the WebView is version 140 or newer: the page draws edge to edge and its own `env(safe-area-inset-*)` paddings apply, as in the installed PWA. With an older WebView the plugin pads the window instead, and the strips show the theme's `android:windowBackground` — the brand colour (`res/values/colors.xml`, `values-night/`).

**Data.** The WebView's `localStorage`, inside the app's private storage: separate from the website's, gone with the app when it is uninstalled, and with `android:allowBackup="false"` not copied to the user's cloud backup.

**Identity and versions**

- `appId` `io.github.martinsafka.defumoxan` — changing it makes a different app (no update in place, no data).
- `versionCode` comes from `ANDROID_VERSION_CODE` (the workflow: the commit's time in minutes since 2026-01-01); a local build gets 1. `versionName` is the version in `package.json`, in a published build followed by that code — `0.1.0 (513611)` — which is how the phone's app info tells releases apart.
- The published APK is signed with the owner's key, which is not in the repository: `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD` and optionally `ANDROID_KEY_ALIAS` (default `defumoxan`) point Gradle at it. Without them `assembleRelease` gives an unsigned APK. An APK signed with another key cannot update the installed app.
- The debug build is an app of its own — id `….debug`, name "Defumoxan (test)" — so it installs next to the published one.
- `pnpm icons` also writes the launcher icon (adaptive: foreground, monochrome, a gradient background) and the status-bar icon into `android/app/src/main/res/`.

**Building.** `pnpm android:sync` (build + `cap sync android`), `pnpm android:apk` (that + `./gradlew assembleDebug`). Needs Node 24 (Capacitor's CLI), JDK 21 and the Android SDK; the Android Gradle plugin downloads the SDK parts it misses when the SDK's licences are accepted.

## PWA shell

- `vite-plugin-pwa` in `injectManifest` mode builds `src/sw.ts`: Workbox precaches every built file (JS, CSS, HTML, icons, manifest), so the app starts offline; navigations get the cached `index.html`.
- `registerType: 'autoUpdate'`: a new version installs in the background and takes over; an installed app that stays open for long checks for an update when it comes to the foreground (`platform/pwa.ts`).
- The service worker holds **no dosing logic and no user data** — it cannot read `localStorage` anyway.
- No service worker in `pnpm dev`. Use `pnpm build && pnpm preview` to try offline mode, install and notifications.
- Install prompt: `platform/install.ts` captures Chromium's `beforeinstallprompt` for our own button; on iOS and elsewhere the UI explains the manual steps.

## Build and deploy

- `base: './'` in `vite.config.ts`: every URL in the build is relative, so the same `dist/` works under `/defumoxan/` on GitHub Pages, on a custom domain and under `pnpm preview`. The app has one page and no routes — keep it that way, or revisit the base.
- `.github/workflows/deploy.yml`: on every push to `main` → install → lint → format check → tests → build → publish `dist/` to GitHub Pages. One-time repo setting: *Settings → Pages → Source = GitHub Actions*.
- The same workflow's `android` job runs when the checks pass: it builds the release APK, signs it with the key from the repository secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`) and publishes it as a release `android-<versionCode>` with the file `defumoxan.apk` — so `…/releases/latest/download/defumoxan.apk` is always the newest. Without the secrets it builds a debug APK as a workflow artifact, to show that the app still builds.
- `__APP_VERSION__` (from `package.json`) is shown in Settings.

## Testing

- Vitest, `src/**/*.test.ts`, Node environment — the domain and the state transitions, nothing that needs a browser.
- The scheduling rules are guarded three ways: worked examples, an exhaustive sweep (every first-tablet time × every daily start in half-hour steps) and seeded random sequences of changes and ticks. `domain/test-support.ts` holds the independent checker (`brokenRule`) they share. The sweep and the random sequences are the slow part of the suite (seconds each) and run with their own time limit (`SLOW`).
- The Android app's decisions about reminders are tested (`platform/reminder-plan.test.ts`); what it does with the phone is verified by hand in an Android emulator (`adb`, `dumpsys alarm`, `dumpsys notification`) and on a real phone — an emulator has none of the makers' battery management.
- UI and browser integration are verified by hand: `pnpm build && pnpm preview`, a phone-sized window, then the real phone after deploy. To try the build the way GitHub Pages serves it, from a sub-path: `pnpm exec vite preview --base /defumoxan/`. What was and was not verified goes into the dev log.
