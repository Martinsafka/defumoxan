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
