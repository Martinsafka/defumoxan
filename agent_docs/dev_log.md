# Dev Log

Running log of changes — the project's memory for future sessions. **Append a new entry after every task** (newest at the top). Keep entries concrete and skimmable, not verbose.

## How to write an entry

Each entry has: a dated title, then **What / Why / How** (and optional **Follow-ups**):

- **What** — what changed (files / features touched).
- **Why** — the goal or reason.
- **How** — approach taken, key decisions, tradeoffs, anything non-obvious the next session needs. Say what was verified and what was not.
- **Follow-ups** — known gaps, TODOs, deferred items (optional).

Example shape:

> ### 2026-12-23 — Calendar export
> **What:** Added `src/domain/ics.ts` (+ tests), `src/ui/calendar-export.ts`; "Stáhnout kalendář" in Settings.
> **Why:** Notifications only fire while the app is alive — the phone's calendar is the reliable reminder.
> **How:** One event with an alert per remaining tablet, UTC times (no VTIMEZONE needed), stable UIDs so a re-import updates instead of duplicating. Lines folded at 75 octets per RFC 5545.
> **Follow-ups:** Check the import on iOS Calendar and Google Calendar on a real phone.

---

<!-- Newest entries below. Add yours on top of the list. -->

### 2026-12-25 — On the owner's phone: reminders arrive

**What:** Nothing in the code. The owner committed and pushed the strip (`4b1aba8`); the workflow went through in 2 min 40 s — website deployed, release `android-516592` published as the latest. They installed the app on the Redmi Note 13 Pro (HyperOS 3.0.304.0), asked which settings of the phone to change, got the list from the app's help (autostart, battery saver on "Žádné omezení", notifications, locking the app in recents) and then reported: "připomínky chodí a aplikace vypadá skvěle".

**Why:** The first word from a real phone — the main point under *Not verified* of the Android entry below.

**Verified:** The published page serves the strip (script, styles and the link to the APK). All three jobs passed; the signed build went through the new password check on its passing side.

**Still open:**

- What exactly was tried on the phone was not said: the test with the app closed, a night, a restart, days of real use.
- Whether HyperOS 3 names the settings as the help does. The owner did not say anything was missing or called differently.
- Nobody looked at the edge-to-edge layout on purpose; "vypadá skvěle" is all there is.
- The download from the strip on a phone, and the workflow's path without a key.

### 2026-12-25 — Website: a strip that offers the Android app

**What:** New `src/ui/AndroidAppOffer.tsx`, shown by `App.tsx` under the app bar on every screen; `ANDROID_APP_URL` in `format.ts`, `IconDownload` in `icons.tsx`, the `.app-offer` block in `styles.css`. Docs: `architecture.md` ("Android app"), `conventions.md` (texts), README (install, step 1).

**Why:** The owner asked for a link to the APK on the website — "ideálně nějakou pěknou lištu s buttonem nahoře". Until now the app could be found only through the README.

**How:**

- A plain link to `…/releases/latest/download/defumoxan.apk`, the address the README uses. The page requests nothing from GitHub by itself; the link carries `rel="noreferrer"`.
- **Website only:** not in the Android app (`isNativeApp()`), not on an iPhone or iPad (`isIos()`), where an APK is of no use. On a computer it stays — the owner wanted the link on the page, and the file can be passed on to a phone.
- **It cannot be closed.** Remembering that would be a new field in `AppState`, which by the project's rule means a new `STATE_VERSION` and a migration. The first version bump has a catch of its own: code of the old version that is still open (another tab, a PWA not yet updated) reads a newer state as empty, and its next change overwrites the plan. Not a risk to take for a strip — it is slim and scrolls away with the page instead (the app bar stays).
- **The text** says "Umí připomenout tabletu, i když je zavřená": what the app is able to do, the way the website says "neumí" of itself. What can stop a reminder (a battery saver, a forced stop) does not fit a strip and is told in the app.
- **Looks:** the app's own icon (`favicon.svg`, precached anyway) from 24 rem up; a small button (36 px, with a larger area for the finger); a non-breaking space and `text-wrap: balance`, so that on a phone the pitch breaks into two even lines.

**Verified:**

- `pnpm check` (135 tests) and `pnpm build`; the precache still has 11 files, none native.
- `pnpm preview` in Chrome, Setup and Today, at 320 / 360 / 412 / 590 px (in frames — the test window would not go below 606 px): the title on one line everywhere, the strip 72 px high on a phone and 59 px when wide, no sideways scrolling, no console messages. The dark theme by applying the stylesheet's own dark values by hand (the browser's setting could not be switched from the test).
- The gate, in the running page: with an iPhone's user agent the strip goes and returns with the desktop's; with a stand-in for the shell (`window.Capacitor`) it goes and returns without.
- Android 16 emulator, a debug APK built from these sources: no strip on screen or in the accessibility tree, the content follows the app bar as before. The plan made there two days earlier was still in place after installing over the app.

**Not verified:** The browser of a real Android phone (the download itself and how Chrome presents an APK), Safari and Firefox, the link from inside an installed PWA. The link was not followed from the page — it is the address checked earlier today (302, then the APK).

**Follow-ups:** If the strip gets in the way of people who stay on the website, letting them close it needs the state migration designed with care (see above) — not a field added on the side.

### 2026-12-25 — First APK release; the signing setup made harder to trip over

**What:**

- `README.md` ("Podpisový klíč"): `-dname "CN=Defumoxan"` in the `keytool` command and its comment; a sentence that both secrets have to exist before the push.
- `.github/workflows/deploy.yml`: "Build the signed APK" stops with a message of its own when the password did not arrive.
- No app code changed.

**Why:** The owner created the key, set the secrets and pushed the Android app (`789509a`). The instructions tripped them twice:

- keytool's questions about the name went round several times: the last one ("Is CN=… correct?") answers "no" on Enter and starts over. The name is a formality — Android only compares the key of an update with the key of the installed app.
- The push went out 7 s before the second secret was saved. A run gets the secrets as they are when it is queued, so the job had the keystore and an empty password — and Gradle said "keystore password was incorrect", which reads like a typing mistake.

**How:**

- With a name on the command line keytool asks for none — `man keytool` says of `-dname` that it prompts only when the name is not given. Read, not run: creating a key is the owner's to do. The owner's own key was made the old way and is fine as it is.
- The guard is an `if` at the top of the step. Tried locally as the runner would run it (`bash -e`): it stops with exit 1 when the password is empty or unset and passes when it is there.

**Verified:**

- The cause, in the first attempt's log: `KEYSTORE_BASE64: ***` but `ANDROID_KEYSTORE_PASSWORD:` empty. Run queued 17:24:42Z, secret created 17:24:49Z, job started 17:25:39Z.
- The owner's re-run of the failed job got the password and passed in about two minutes: the signing tasks, then release `android-516564` on `789509a`, marked latest, with `defumoxan.apk` (1,139,779 bytes). The README's link (`…/releases/latest/download/defumoxan.apk`) answers 200 with that size. No warnings in its log.
- The website after the same push, every published file against a local build of the commit: nine of fourteen are identical; `index.html`, `sw.js`, the main script and the two native chunks differ only in the hash names of those three scripts (they refer to each other) and in what follows from them. The names came out differently on the runner than here, the code did not — so compare a deployment by content, not by file name. In the first deployment, before the native chunks, the names matched.
- `pnpm check` (135 tests) and `pnpm build` pass; the workflow file parses.

**Not verified:**

- The published APK was not downloaded or looked into, and nobody has installed it on a phone yet.
- The guard has not run on GitHub, nor has the path without a key (a test APK as an artifact of the run).

**Follow-ups:** The phone checks of the entry below still stand: "Zkusit za minutu" with the app closed, a night, a restart.

### 2026-12-23 — Android app: reminders that arrive with the app closed

**What:**

- New: `capacitor.config.ts`; `android/` (Capacitor 9 project — manifest, theme, icons, `app/build.gradle` with version and signing from the environment, a debug variant of its own); `src/platform/native.ts`, `native-app.ts`, `reminder-plan.ts` (+ 16 tests).
- Changed: `main.tsx` (starts either the web integration or the native one), `ui/use-reminders.ts` (one hook per platform), `SettingsView.tsx` and `TodayView.tsx` (the app's reminder card with "Zkusit za minutu" and "Když připomínka nepřijde"; no calendar export, no install help in the app), `format.ts`, `styles.css`, `vite.config.ts`, `scripts/generate-icons.mjs` (Android launcher and status-bar icons), `package.json` (Capacitor, `android:sync`, `android:apk`, Node ≥ 24), `.gitignore` (keystores), lint and format ignores, `.github/workflows/deploy.yml` (job `android`).
- Docs: `AGENTS.md`, `project_brief.md`, `architecture.md` ("Android app"), `conventions.md`, `README.md` (install, phone settings, signing key).

**Why:** The website can remind only while it is alive. Asked about it, the owner turned down a push server ("nelíbí se mi právě ten server a co s tím souvisí") and chose an Android app through Capacitor with the APK published on GitHub. The app is first of all for themselves (Redmi Note 13 Pro, HyperOS 3).

**How:**

- **A shell, not a rewrite.** The same `dist/` in a WebView. Everything native sits behind `isNativeApp()`; `native-app.ts` is the only importer of Capacitor and loads lazily. Its chunks go to `dist/assets/native/` and stay out of the precache, so the website downloads nothing new (main bundle 268.5 → 272.9 kB for the check and the UI texts).
- **New dependencies:** `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` (dev) and `@capacitor/local-notifications`. The plugin is what turns "remind me at 08:00" into an exact `AlarmManager` alarm with a boot receiver and an action button; the alternative was Kotlin of our own to maintain. No other plugin: the back button simply leaves the app, links open in the browser by default.
- **All remaining reminders at once**, not the next few — the point is that the app need not be opened again. At most about 370 (six months of extension); cut at 450, below Android's 500 per app.
- **`armed` lives in memory.** The plugin's `getPending()` lists its records, not the alarms the system still holds, and a forced stop drops the alarms only. So every start hands everything over again, and later passes only the difference.
- **Two things the plugin does on its own are avoided:** it asks for the notification permission inside `schedule()` (so `schedule()` runs only when granted), and it opens the "Alarms & reminders" settings when an exact alarm is not allowed (so `isExactNotification` is passed as what the phone allows).
- **Exact alarms without a question:** `USE_EXACT_ALARM` (Android 13+). Google Play accepts it only from alarm and calendar apps — fine for an APK, to be revisited if the app ever goes to a store.
- **`allowBackup="false"`**, so "data stays on the phone" is also true of Android's cloud backup.
- **Identity:** app id `io.github.martinsafka.defumoxan`; `versionCode` = the commit's time in minutes since 2026-01-01 (a commit always gives the same code and the same release tag), shown after the version in the phone's app info; the signing key comes from environment variables and is the owner's to create and keep — it is not in the repository and no agent holds it. The debug build is a separate app ("Defumoxan (test)").
- From the plugin's source (9.0.1), for whoever touches this next: a record stays after its reminder fired; clearing one needs `cancel` *and* `removeDeliveredNotificationsById`; the boot receiver plans only reminders still ahead, after the first unlock; action buttons always open the app.
- A `<details>` wraps its content in a box of its own in current Chromium, so `gap` on `<details>` does not space the children — hence `.help__body`.

**Verified** — Android 16 emulator (API 36, WebView 133), debug build unless said otherwise:

- First start, plan, light and dark theme, launcher icon, splash.
- Permission: declined once (the button stays), declined twice (the text about the phone's settings), granted behind the app's back (`pm grant`, as the phone's settings would) and picked up on return.
- 100 exact alarms registered for a new plan (`dumpsys alarm`: `window=0`, `exactAllowReason=policy_permission`).
- With the app swiped away: the one-minute test arrives, also in deep idle (`dumpsys deviceidle force-idle`); a tablet's reminder arrives.
- "Užito" on the notification cold-starts the app and ticks the tablet. Tapping the notification's text opens the app.
- Ticking a tablet ahead takes its alarm back, unticking returns it. Of two unanswered reminders, opening the app clears the older one. A due tablet's reminder stays when the app is opened from the launcher and goes when the tablet is ticked in the app.
- A changed daily start plans the reminders again (97 → 91 alarms at the new times). Switching reminders off leaves 0.
- Restart of the phone: 99 of 99 alarms back without opening the app. Forced stop: 0 alarms, 97 again after the next start (0.2 s). An update installed over the app keeps the alarms.
- The leaflet link opens the phone's browser.
- **Without exact alarms** (a temporary build without `USE_EXACT_ALARM`): no jump to the settings, alarms inexact (`window=+1h`), the notice and its button show; after allowing in the settings all alarms are exact again.
- **Release build** (R8-minified, 1.1 MB, signed with the SDK's debug key through the same variables the workflow uses): permission dialog, test with the app closed, a tablet's reminder, cold start from "Užito".
- `reminder-plan.ts`: ten rules broken on purpose, each caught by a test (the cap needed a new one).
- `pnpm check` (135 tests) and `pnpm build` pass; precache still 11 files, none native.
- The website from `vite preview` in Chrome: no trace of the shell, service worker active, no native chunk requested, Settings as before, no console errors.
- Workflow: the file parses; its version-code and signed-build steps ran locally in bash and gave a signed APK.

**Not verified:**

- **A real phone.** Above all whether HyperOS lets the alarms live — an emulator has no maker's battery management. The Czech names of the settings in the help come from web articles; one report says a HyperOS 3 build has no "Automatické spuštění" at all.
- **The edge-to-edge layout** (WebView 140+, which the owner's phone will have): the emulator's WebView is 133, so only the padded fallback was seen. The page relies on the same safe-area paddings as the installed PWA.
- **The `android` job on GitHub** — it runs for the first time after the next push (SDK parts on the runner, `gh release create`, the secrets).
- Restoring after a restart on a phone locked with a PIN (read from the plugin's source: after the first unlock).
- Android 8–12 (the app installs from Android 8; permissions differ there).

**Follow-ups:**

- Owner: create the signing key and the two secrets (README, "Podpisový klíč") — before the push if the first run should already publish an APK; until then the link in the README leads nowhere.
- On the phone: "Zkusit za minutu" with the app closed, a night, a restart. If HyperOS drops alarms whatever is set, the next options are a foreground service (a permanent notification) or bringing the calendar export into the app (needs a plugin to hand a file over from a WebView).
- Unanswered reminders pile up in the shade until the app is opened; the plugin has no expiry for a notification.
- `android/capacitor.settings.gradle` holds pnpm paths with version numbers — expect it in the diff after a dependency update (`cap sync` rewrites it).
- The development machine now has JDK 21, the Android SDK and an emulator from this session (about 10 GB, three quarters of it the emulator and its system image).

### 2026-12-23 — First deployment is live

**What:** Nothing in the code. The owner committed and pushed the test-limit fix (`fc484b7`), and the Pages workflow ran through for the first time (build 30 s, deploy 10 s).

**Why:** Closes the "workflow has not run yet" items of the two entries below.

**Verified:** On the published site the page, the manifest (`application/manifest+json`), `sw.js` and all 11 precached files answer 200, and the published bundle has the same content as the local production build.

**Not verified:** The published site in a browser or on a phone — install, a real notification with its "Užito" action, the calendar import (the follow-ups of the first entry still stand).

**Follow-ups:** The owner asked whether the app has to keep running to send notifications. It does, and on a phone that in practice means open on the screen. Whether to add Web Push — which needs a server and sends tablet times off the device — is their open decision; see `project_brief.md`.

### 2026-12-23 — CI: the property tests ran into the 5 s test limit

**What:** `SLOW` (`{ timeout: 60_000 }`) in `src/domain/test-support.ts`, given to the three property tests: the sweep and the random changes in `schedule.test.ts`, the random course of events in `transitions.test.ts`. One line each in `conventions.md` and `architecture.md`. No production code changed.

**Why:** The first run of the Pages workflow failed in `pnpm test`: "keeps the daily maximum and everything behind through any course of events" took 5173 ms against Vitest's default limit of 5000 ms. No assertion failed, the other 118 tests passed. Nothing was deployed.

**How:**

- The three tests take 4.0 / 3.5 / 1.9 s on the development machine and took 5.2 / 4.6 / 2.9 s on the GitHub runner — the other two were a matter of time as well.
- The time is honest work: each of them builds tens of thousands of timetables at around 0.1 ms apiece (profiled: three quarters of a build is wall-clock ↔ epoch conversion). That cost means nothing in the app, so `schedule.ts` stays untouched, and the runs are not cut down either — they are what catches a broken rule (see the mutation checks in the first entry). The tests get a time limit of their own instead, with a wide margin.
- `it(name, SLOW, fn)` rather than a global `testTimeout`: ordinary tests keep the 5 s limit, and the slow ones are marked where they are written.

**Verified:**

- The failure reproduces locally on throttled cores (`taskpolicy -b pnpm test`, about 2.5× slower): two of the three time out (9.9 s, 9.0 s), the third comes within 0.3 s of the limit. With the change the same run passes, 119 tests.
- With `SLOW` lowered to 1 s for a moment, exactly these three tests fail with "timed out in 1000ms": the option is honoured, and nothing else uses it.
- `pnpm check` and `pnpm build` pass.
- The steps the workflow never reached were rehearsed on a clean clone of the repository on a case-sensitive volume, with `CI=true TZ=UTC`: `pnpm install --frozen-lockfile`, `lint`, `format:check`, `test`, `build` pass, and the bundle has the same content as the local one. On GitHub, Pages has the source "GitHub Actions" and the `github-pages` environment accepts deployments from `main`.

**Not verified:** The workflow itself past `pnpm test` — the upload and deploy steps run for the first time on the next push.

**Follow-ups:** Should the suite's 6 s ever get in the way: `slotOf` in `schedule.ts` works out the end of each tablet's 24 hours up front, while `fits` needs it only when a daily maximum is about to be exceeded.

### 2026-12-23 — First version: dosing planner PWA, agentic setup, Pages deploy

**What:** The whole app and its project setup, from an empty repo.

- **Domain** (`src/domain/`): the leaflet's dosing table (`regimen.ts`), plan → timetable (`schedule.ts`), tablet states and "where are we now" (`status.ts`), calendar arithmetic (`local-time.ts`), `.ics` writer (`ics.ts`).
- **State** (`src/state/`): `AppState` v1 in `localStorage`, validated on load; pure transitions; a small store with cross-tab sync.
- **Platform** (`src/platform/`, `src/sw.ts`): reminder loop + system notifications with an "Užito" action, service worker (offline precache, notification clicks), install prompt, file download / share.
- **UI** (`src/ui/`): Setup, Dnes, Plán, Nastavení; Czech texts; light + dark; phone first.
- **Tooling**: Vite 8, React 19, TypeScript 6, vite-plugin-pwa 2 (`injectManifest`), Vitest 5, ESLint 10 + Prettier 3, pnpm 10. `pnpm check` = typecheck + lint + format + tests.
- **Agentic setup**, modelled on the owner's `point-and-click-pixin` project: `CLAUDE.md` → `AGENTS.md`, `agent_docs/` (brief, dosing, architecture, conventions, workflow, this log), the dev-log Stop hook (`.claude/`), the GitHub Pages workflow.

**Why:** The owner's assignment: a simple public PWA that (1) computes the Defumoxan plan from the first tablet, (2) sits on the phone's home screen and reminds of each tablet, (3) offers extended dosing after day 25 (two tablets a day for 2, 3 or 6 months), (4) keeps each visitor's plan to themselves without accounts.

**How:**

- **Leaflet first.** Dosing comes from the official SÚKL leaflet (sp. zn. sukls323763/2025, revised 31. 10. 2025), read in full. Its table is mirrored once in `regimen.ts` and documented in `agent_docs/dosing.md`. The extension is *not* in the leaflet and is labelled so everywhere. The table's maxima add up to 101 tablets against a pack of 100 — kept as is, with the optional tablets shown in the UI.
- **Day model.** Treatment day = calendar date; day 1 starts at the first tablet, later days at the same clock time or at a daily start the user picks. Fixed timetable, counted on the calendar so it survives clock changes.
- **The 24-hour rule** took three attempts and is the part to be careful with. A daily start *earlier* than the first tablet's time brings two days closer than 24 hours, and a naive plan then holds up to twice the daily maximum in 24 hours (first tablet at 18:00, further days from 07:00: twelve tablets). (1) A special case for the first two days, plus a "floor" for later changes — correct, but two rules, and the floor threw away half a day needlessly. (2) "Today never changes, tomorrow gives way" — simple, but an evening starter switching to mornings got an empty next day. (3) **Final: the new start comes first; today's tablets that are still ahead give way, the latest first** (`retime`), and only when settled tablets alone are in the way does the new day shrink to its longest run that fits (`admitRun`). One rule for setup and for later changes. The result of a change is stored in it (`StartChange.keepBefore`), which keeps the builder a plain forward pass and makes sure a later action (say, adding the extension) can never reshuffle tablets that are already behind.
- **Clock changes.** A tablet's "24 hours" end at the same clock time on the next day when that comes sooner (spring), and after 24 real hours otherwise (autumn). Without the first half every plan would lose a tablet each spring.
- **Changing the daily start** applies from the next day that has not begun (after midnight that can be today's date), never from a day with a ticked-off tablet, and never touches what is behind. Settings show a preview — from when, which tablets drop out or return, the first new day — and apply it only on "Uložit změnu".
- **Sessions = `localStorage`.** No backend, nothing leaves the device. Stored state is rebuilt by `parseState`, never trusted. The plan's shape changed during development (`dailyStart` → `startChanges` with `keepBefore`); nothing was released in between, so `STATE_VERSION` stays 1 and there is no migration.
- **Reminders, honestly.** No push server → notifications fire only while the app is alive. The UI says so and offers a calendar export (one event with an alert per remaining tablet) as the reliable path.
- **PWA.** `base: './'` keeps the build relative, so it runs under `/defumoxan/` on Pages unchanged. Precache of all 11 build files; `autoUpdate`.
- **Deviations from the reference setup:** the Stop hook lists untracked files one by one (`--untracked-files=all`) — otherwise a brand-new `agent_docs/` shows up as one directory and the log is never seen; the workflow uses the current action majors and runs `lint`, `format:check`, `test`, `build`; pnpm's version comes from `packageManager`.

**Verified:**

- `pnpm check` (119 tests) and `pnpm build` pass; the lockfile is in sync (`pnpm install --frozen-lockfile`).
- Each scheduling rule was broken on purpose (11 mutations: no maximum, no interval, nothing gives way, past tablets return, no clock-change handling, …); every one fails at least one test. A comparison with the first design showed identical plans for all 2 352 setup combinations on a date without a clock change.
- In Chrome on a phone-sized window against the production build: setup with and without a separate daily start, tick-off, the daily-start preview / save / cancel / take back, shortened and empty days on Dnes and Plán, the extension (start, change of length, cancel), reset, the `.ics` file (86 events, CRLF, folded lines, UTC), dark theme, offline start with the server stopped, and the same from a `/defumoxan/` sub-path.

**Not verified:**

- Nothing on a real phone: install to the home screen (Android, iOS), behaviour when the system suspends the app.
- A notification actually appearing and its "Užito" action — the test browser's notification permission was left untouched. The code paths around it (permission states, service-worker handler, `confirmTaken`) are covered by reading and unit tests only.
- The GitHub Pages workflow has not run yet.
- Importing the `.ics` into a real calendar app.
- The label "probíhá" in the Plan list (a previous treatment day still running after midnight) was added after the last browser pass; it is type-checked only.

**Follow-ups:**

- After the first deploy: install on Android and iOS, switch reminders on, check a real notification and the "Užito" action, import the calendar file.
- Decide whether reminders with the app closed are worth a push server (out of scope now — see `project_brief.md`).
- `vite-plugin-pwa` 2.0.0 prints "`inlineDynamicImports` option is deprecated" during the service-worker build. It comes from the plugin's own config, not ours; harmless, revisit on the plugin's next release.
- Watch for a new leaflet revision at SÚKL; re-check the table when it changes.
