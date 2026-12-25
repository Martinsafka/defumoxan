# Conventions

Code style and patterns for this project. Authoritative for "how we write code here". Keep it pragmatic — a small app, but one about medication: prefer obvious and tested over clever.

## TypeScript

- **No `any`.** Use precise types; reach for `unknown` + narrowing where data comes from outside (stored state, messages from the service worker).
- Distinguish `null` vs `undefined` deliberately: `null` = "deliberately nothing" in our own data (`plan: null`, `extension: null`); `undefined` = "not there" from lookups.
- `strict` and `noUncheckedIndexedAccess` are on. Handle the missing case instead of asserting it away (`!` is acceptable in tests only).
- Use **discriminated unions** for things with variants (`CoursePosition`, `InstallState`).
- Plain data and functions. No classes, no decorators, no enums (use string unions).

## Where code goes

- **Is it a rule about tablets, days or time?** → `src/domain/`, pure, with tests. Functions take `now` (epoch ms) as an argument; they never call `Date.now()`.
- **Does it change what is stored?** → a transition in `src/state/transitions.ts` (pure, tested) + an entry in `actions.ts`.
- **Does it talk to the browser?** → `src/platform/`. Each module guards its feature (`'Notification' in window`, `try/catch`) and degrades quietly; a missing API must never break the plan.
- **Does it talk to the phone (Android app)?** → `src/platform/native-app.ts`, the only module that imports Capacitor — everything else asks `isNativeApp()` and goes through `loadNativeApp()`, so the website never downloads native code. What it decides (which reminders, when to plan them again) belongs in `reminder-plan.ts`, pure and tested. The same rule about failing quietly applies: a phone that refuses something still shows the plan.
- **Is it something the user reads or taps?** → `src/ui/`.
- Views do not compute dosing and do not touch `localStorage`. The service worker contains no dosing logic.

## Dosing data

- Numbers and leaflet wording live **only** in `src/domain/regimen.ts`. Everything else derives from it — never repeat `6`, `25` or "každé 2 hodiny" in a view or a test helper.
- A change there needs its source (see `dosing.md`), an update of `dosing.md`, and a dev-log entry.

## Dates and times

- Use the helpers in `local-time.ts`. `LocalDate` (`YYYY-MM-DD`), `LocalTime` (`HH:mm`) and `LocalDateTime` are plain strings; instants are epoch milliseconds.
- Days are counted on the calendar (`addDays`, `diffDays`), never by adding 24 hours. Only intervals within a day are elapsed time.
- No date library. No `toISOString()` for anything shown to the user (it is UTC).

## Texts

- **Everything the user reads is Czech**, written the way a person would say it; code, comments, commit messages and docs are English.
- Texts and formatting helpers live in `src/ui/format.ts` (plurals `tablets()`, `v`/`ve` before a time, relative days). Reuse them — Czech grammar is easy to get wrong ad hoc.
- Say "tableta" (the leaflet's word), not "prášek" or "pilulka".
- Do not promise what the app cannot do. On the website reminders work "while the app is open or running in the background" — no stronger wording. In the Android app the phone delivers them with the app closed, and the text next to that says what can still stop it (a forced stop, a battery saver) and how to check. The website's strip that offers the Android app has no room for those conditions, so it says only what the app is able to do ("umí připomenout…"), not what will happen.
- Anything about extended dosing carries the note that it is not part of the leaflet.
- The app describes and reminds; it does not advise. No sentence may tell the user to take more, to catch up, or to deviate from the leaflet.

## React

- Function components and hooks; state that belongs to the app goes through the store, local UI state through `useState`.
- Components stay pure during render (lint: `react-hooks/purity`): views take `now` as a prop — `useNow` supplies it at the top. Only event handlers and lazy `useState` initialisers read the clock themselves.
- Destructive or plan-changing actions show their consequence first (reset asks, a new daily start shows a preview) — never apply them on a stray tap.

## Styling

- One stylesheet, `src/styles.css`: CSS custom properties for colours, light and dark via `prefers-color-scheme`, mobile first. No CSS framework.
- Main tap targets are at least 44 px high (`.btn--small`, for secondary actions, 36 px); running text is 0.8 rem or larger; the app bar, content and tab bar respect the safe-area insets.

## Tests

- Vitest, next to the code (`*.test.ts`). Test behaviour through the public functions of a module.
- A scheduling change comes with (1) a worked example that reads like a story, and (2) the property tests still passing — never loosened to make a change fit.
- When a rule is added, break it on purpose once and check that a test fails.
- Time-dependent tests build their instants with `toEpoch(date, time)`; the suite runs in `Europe/Prague`.
- The property tests play through hundreds of generated courses and run for seconds. They carry the `SLOW` option from `domain/test-support.ts` (a time limit of their own). CI is slower than a laptop: a test that takes more than about a second locally gets it too — the default limit is 5 s. Their runs are not cut down to save time.

## Dependencies

- Don't add libraries casually. Runtime dependencies are React and React DOM; Workbox is bundled into the service worker. The Android app adds Capacitor (`@capacitor/core`, `@capacitor/android`) and one plugin, `@capacitor/local-notifications` — loaded in the app only. Justify anything new in the dev log, another Capacitor plugin included: each one is native code with permissions of its own.
- No analytics, no fonts or scripts from other hosts — the app makes no third-party requests.

## Done means

- `pnpm check` (typecheck, lint, format, tests) and `pnpm build` pass.
- Changes to the UI or browser integration were tried in `pnpm preview` on a phone-sized window; what could not be verified is said plainly.
- Changes to the Android app (`native-app.ts`, `android/`, `capacitor.config.ts`) were tried in an emulator or on a phone, and the website still behaves as before — both run the same build.
- If dosing rules changed, `agent_docs/dosing.md` is updated.
- The dev-log entry is written (`agent_docs/dev_log.md`).
- A commit message is proposed for the change (see `workflow.md` step 5).
