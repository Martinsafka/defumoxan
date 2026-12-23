# Problem-Solving Workflow

Follow this loop for **every** task. Don't skip analysis or the log.

## 1. Analyze the assignment

- Re-read the request. Identify what is actually being asked and what "done" looks like.
- Read the relevant `agent_docs/` doc(s) for the area you are touching (see the progressive-disclosure list in `AGENTS.md`). Don't load everything. **Anything about tablets, days or times → read `dosing.md` first.**
- If the task touches dosing, find out which kind of statement is involved: **leaflet** (needs the leaflet as its source) or **app decision** (needs a reason, written down).
- If anything is **missing, ambiguous, or needs a design/product decision the user should make → ask before building.** A wrong assumption costs more than a question. State any assumptions you do make inline.
- Do focused research only if the docs don't cover it. Medical facts come from the official leaflet (SÚKL), not from memory or forums.

## 2. Propose architecture

- Before writing code, outline the approach: which files/modules, what data shapes, how it fits the existing layers and the **invariants** in `AGENTS.md`.
- Respect the invariants (one source of dosing numbers, the 24-hour maximum, what is behind never changes, pure domain, no backend, honest texts). If the task seems to require breaking one, **stop and flag it** — don't work around it.
- **Don't over-engineer.** Four screens and one small state object: the simplest thing that is correct. YAGNI.
- For non-trivial changes, get a quick nod on the approach before executing.

## 3. Execute

- Implement the agreed approach. Logic first, in `src/domain/` or `src/state/`, with tests; then the UI.
- Keep changes focused on the task; don't refactor unrelated code without flagging.
- Run `pnpm check` and `pnpm build`. For UI or browser changes also try the result: `pnpm build && pnpm preview`, phone-sized window. The service worker only exists in the built app.
- Say plainly what you verified and what you could not (a real phone, a notification actually arriving).

## 4. Log

- **Dev log (always).** After finishing, add an entry on top of `agent_docs/dev_log.md`: **what** you did, **why**, and **how** you approached it (key decisions, tradeoffs, anything the next session needs). This is the project's running engineering memory. **Mandatory, not optional** — a Stop hook (`.claude/hooks/check-devlog.mjs`) reminds you when files changed and the log did not.
- **Dosing doc (whenever a rule changed).** `agent_docs/dosing.md` must describe what the code does now, with the source for anything from the leaflet.

## 5. Propose a commit message

- After logging, **propose a commit message** for the change — a concise subject plus a short body covering what/why. Match the repo's existing commit style.
- **Don't run `git commit` or `git push` unless explicitly asked.** Propose the message text; the user commits. Remember that a push to `main` deploys the site.

## 6. Point to the next step

- Finish by naming what is left open: follow-ups from the dev log, things that still need a check on a real device, decisions waiting for the user.
