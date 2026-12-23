# Architecture

How the app is built at runtime. Authoritative for layers, state, time, notifications and deployment. For the dosing rules themselves see `dosing.md`.

## Responsibilities at a glance

| Layer | Owns | May use |
| --- | --- | --- |
| `src/domain/` | dosing table, timetable, tablet states, calendar arithmetic, `.ics` text | nothing but itself — no clock, no storage, no DOM |
| `src/state/` | the persisted `AppState`, its validation, transitions, the store | `domain`; only `store.ts` and `actions.ts` touch `localStorage` / `Date.now()` |
| `src/platform/` | notifications, reminder loop, service-worker registration, install prompt, files | browser APIs, `domain`, `state` |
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

## Notifications — and their limit

There is **no push server**. A web page can show a notification only while it is alive.

- `platform/reminders.ts` runs a loop in the page: it wakes at the next tablet's time (and at least every 30 s, and on focus / visibility / pageshow), and when a tablet has come due that was not announced yet, it shows a system notification through the service worker's registration (`platform/notifications.ts`). `notifiedUpTo` in the state is the watermark that prevents duplicates across tabs and restarts.
- Coming back after a sleep, it announces the tablet that is still due — not the ones missed meanwhile.
- The notification has an action "Užito". The service worker (`sw.ts`) handles the click: it focuses the open app and posts a message, or opens the app with `#taken=<doseId>`. Either way the page calls `confirmTaken`, which accepts only a tablet whose time has come within the last 24 hours.
- **What this means for users:** reminders arrive while the app is open or still alive in the background. Once the phone suspends or closes it, nothing fires until it is opened again. The UI says exactly this, and offers the **calendar export** (`domain/ics.ts`, `ui/calendar-export.ts`): one event with an alert per remaining tablet, which the phone's calendar delivers reliably. After the plan changes the export has to be downloaded again.
- On iOS notifications exist only for an app added to the home screen; `notificationSupport()` tells the UI which message to show.

Making reminders reliable with the app closed would need Web Push and therefore a server that knows each user's timetable. That is out of scope by design (see `project_brief.md`).

## PWA shell

- `vite-plugin-pwa` in `injectManifest` mode builds `src/sw.ts`: Workbox precaches every built file (JS, CSS, HTML, icons, manifest), so the app starts offline; navigations get the cached `index.html`.
- `registerType: 'autoUpdate'`: a new version installs in the background and takes over; an installed app that stays open for long checks for an update when it comes to the foreground (`platform/pwa.ts`).
- The service worker holds **no dosing logic and no user data** — it cannot read `localStorage` anyway.
- No service worker in `pnpm dev`. Use `pnpm build && pnpm preview` to try offline mode, install and notifications.
- Install prompt: `platform/install.ts` captures Chromium's `beforeinstallprompt` for our own button; on iOS and elsewhere the UI explains the manual steps.

## Build and deploy

- `base: './'` in `vite.config.ts`: every URL in the build is relative, so the same `dist/` works under `/defumoxan/` on GitHub Pages, on a custom domain and under `pnpm preview`. The app has one page and no routes — keep it that way, or revisit the base.
- `.github/workflows/deploy.yml`: on every push to `main` → install → lint → format check → tests → build → publish `dist/` to GitHub Pages. One-time repo setting: *Settings → Pages → Source = GitHub Actions*.
- `__APP_VERSION__` (from `package.json`) is shown in Settings.

## Testing

- Vitest, `src/**/*.test.ts`, Node environment — the domain and the state transitions, nothing that needs a browser.
- The scheduling rules are guarded three ways: worked examples, an exhaustive sweep (every first-tablet time × every daily start in half-hour steps) and seeded random sequences of changes and ticks. `domain/test-support.ts` holds the independent checker (`brokenRule`) they share. The sweep and the random sequences are the slow part of the suite (seconds each) and run with their own time limit (`SLOW`).
- UI and browser integration are verified by hand: `pnpm build && pnpm preview`, a phone-sized window, then the real phone after deploy. To try the build the way GitHub Pages serves it, from a sub-path: `pnpm exec vite preview --base /defumoxan/`. What was and was not verified goes into the dev log.
