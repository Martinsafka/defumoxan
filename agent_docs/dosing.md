# Dosing

Authoritative for **every number and rule the app schedules by**. It mirrors `src/domain/regimen.ts` (the numbers) and explains `src/domain/schedule.ts` (the rules). Change code and this doc together, and cite the source for anything that comes from the leaflet.

Two kinds of statements live here, and they must never be mixed up:

- **Leaflet** — taken from the package leaflet. Changes only when the leaflet changes.
- **App decision** — where the leaflet leaves room, the app had to choose. Marked as such below, with the reasoning.

## Source

Package leaflet (příbalová informace) of **Defumoxan 1,5 mg tablety**, active substance cytisinicline (formerly cytisine), marketing authorisation holder Aflofarm Farmacja Polska. Reference **sp. zn. sukls323763/2025**, text last revised **31. 10. 2025**. SÚKL code of the product: **0232285**; the leaflet is published in the SÚKL medicines database (the link the app shows is `LEAFLET.url` in `src/ui/format.ts`).

When the leaflet is revised: re-read section 3, compare with the table below, update `regimen.ts`, this doc and the reference string in `format.ts` together, and say so in the dev log.

## The leaflet's dosing table

| Treatment days | Dosing | Maximum daily dose | In `regimen.ts` |
| --- | --- | --- | --- |
| 1–3 | 1 tablet every 2 hours | 6 tablets | interval 120 min, 6 a day |
| 4–12 | 1 tablet every 2.5 hours | 5 tablets | interval 150 min, 5 a day |
| 13–16 | 1 tablet every 3 hours | 4 tablets | interval 180 min, 4 a day |
| 17–20 | 1 tablet every 5 hours | 3 tablets | interval 300 min, 3 a day |
| 21–25 | 1–2 tablets a day | up to 2 tablets | 2 a day, the second optional |

The Czech wording of the two leaflet columns is kept verbatim in `regimen.ts` (`dosing`, `maxDaily`); the app prints the table from there.

## Other leaflet facts the app relies on

- The treatment lasts **25 days**; one pack holds **100 tablets** and is meant to cover the course. Tablets are swallowed with enough water.
- Smoking has to stop **by day 5 at the latest**; smoking on during treatment can worsen side effects. If stopping fails within 5 days of starting, the user should talk to a doctor.
- A **missed tablet is not made up for** — the next dose must not be doubled.
- If the treatment fails it is to be stopped; it can be started again after 2–3 months.
- The leaflet lists overdose symptoms, contraindications and groups for whom the product is not recommended (under 18, over 65, impaired kidney or liver function; not in pregnancy or while breastfeeding). The app repeats the essentials in Settings and links to the full leaflet. It never paraphrases them into advice of its own.

## From the table to a timetable (app decisions)

The leaflet gives intervals and daily maxima, not clock times. The app's model:

- **Treatment day N is a calendar date**: the date of the first tablet plus N − 1 days.
- **Day 1 starts at the first tablet.** Every later day starts at the same clock time — unless the user chose a different **daily start** (at setup, for day 2 onwards, or later during the course).
- **Within a day** the tablets follow at the phase's interval, as many as the daily maximum: 6 × 2 h, 5 × 2.5 h, 4 × 3 h, 3 × 5 h. Every such day spans 10 hours from its first tablet to its last (9 hours on days 13–16).
- **Days 21–25** ("1–2 tablets a day"): two tablets, **10 hours apart** (`TWICE_DAILY_GAP_MINUTES`). The first is the one the leaflet asks for, the second is marked **optional** ("volitelná"). Ten hours puts the second tablet where the day's last tablet has been all along.
- **The timetable is fixed.** It does not shift when a tablet is taken late or missed. A plan that runs past midnight (late first tablet) keeps those tablets in their treatment day.
- **Tablet states** (`status.ts`): a tablet is *due* from its time until the next tablet's time, but for one dosing interval at most; after that it is *missed* and the app stops offering it — this is how the "do not double" rule shows up in the app. The notification's "Užito" action accepts only a tablet whose time has come within the last 24 hours.

### 101 tablets on paper, 100 in the pack

The daily maxima add up to 18 + 45 + 16 + 12 + 10 = **101** tablets, one more than the pack. Five of them are the optional second tablets of days 21–25, so the leaflet's own scheme needs **96 to 101**. The app plans all 101 and shows on the Plan screen how many of the remaining ones are optional. Do not "fix" this by dropping a tablet.

## The daily-maximum rule

The leaflet's maximum is "per day". A timetable can respect it on every *treatment day* and still put more tablets than that into one stretch of 24 hours — whenever a day starts less than 24 hours after the day before. That happens only when the daily start moves to an **earlier clock time**: at setup (first tablet at 14:00, further days from 07:00) or by a change during the course. The app therefore guarantees, for every plan it can produce:

1. **No 24 hours hold more tablets than the daily maximum.** Precisely: for every tablet, the 24 hours beginning with it hold at most the daily maximum of that tablet's day (the tablet itself included).
2. **Two tablets are never closer than the dosing interval** of the earlier one.
3. **A day has no holes**: it keeps an uninterrupted run of its tablets, so the rhythm within a day stays even.

"24 hours" means 24 real hours — with one deliberate exception. In the night the clocks go **forward**, the same clock time on the next day comes after only 23 hours; a plan that simply keeps its clock times would then lose a tablet every spring. So a tablet's window ends at the same clock time on the next calendar day when that comes sooner (`slotOf`). In the night the clocks go **back** the window is still 24 real hours, although the same clock time is 25 hours away.

### Who gives way

When two days come closer than 24 hours, some tablets have to go. The rule (`retime` and `admitRun` in `schedule.ts`):

- **The new start comes first.** The first day at the new time is planned against what can no longer be undone: the tablets of the day before that are already taken or whose time has come (the very first tablet always counts as such).
- **Of the day before, the tablets still ahead give way** — the latest ones first — as far as needed so that they cost that new day nothing. How many the day keeps is stored with the change (`StartChange.keepBefore`), so the outcome is a fact of the plan and does not shift when something else changes later.
- **Only when the settled tablets alone are in the way does the new day lose tablets.** It keeps the longest uninterrupted run that fits; of two equally long runs, the earlier.
- A day can end up **without any tablet** (evening schedule, switched to mornings while the whole evening day is still ahead). The Plan screen shows such a day with an explanation.
- Tablets are only ever left out, never moved to another time and never added.

Examples (all of them are tests in `schedule.test.ts`):

| Situation | Result |
| --- | --- |
| First tablet 14:00, further days from 07:00 | Day 1: 14:00, 16:00 (2 of 6). Day 2: all six from 07:00. |
| First tablet 22:00, further days from 07:00 | Day 1: 22:00 only. Day 2: 07:00–15:00 (5 of 6) — the first tablet is a fact, so day 2 gives up one. |
| Days from 08:00; at noon of day 5 changed to 07:00 | Day 5 loses its 18:00 tablet (4 of 5). Day 6: all five from 07:00. |
| Days from 08:00; on the evening of day 2 changed to 06:00 | Day 2 is all behind, so day 3 loses its 06:00 tablet (5 of 6: 08:00–16:00). Day 4 is whole. |

### From which day a change applies

`changeDailyStart` in `src/state/transitions.ts`:

- Before the first tablet: from day 2 — day 1 always starts with the first tablet.
- During the course: from the day after the one in play. After midnight the day in play can still be yesterday's treatment day (tablets at 02:00, 04:00 …); the change then already applies to today's date — unless the new start today has passed, in which case it waits one more day.
- Never from a day that already has a tablet marked as taken.
- A change that has not begun yet is replaced by a newer one; choosing the time in force again takes it back, and tablets it had pushed out return if their time has not passed.

**What is behind never changes**: a tablet that is taken or whose time has come keeps its id and its time through every change. Settings show a preview of the change (from when, which tablets drop out, how the first new day looks) before the user saves it.

## Extended dosing — not in the leaflet

After the 25-day course the user can continue with **two tablets a day for 2, 3 or 6 months**. This is a feature requested by the project owner. **The leaflet knows only the 25 days** — the UI says so wherever the extension is offered or shown (`ExtensionCaveat`), and suggests asking a doctor or pharmacist. Keep it that way.

App decisions for the extension:

- It can be started only once the base course has reached its last tablet.
- It begins on day 26, or today when the user decides later than that; it ends the day before the same date `months` later (clamped to the end of a shorter month).
- Two tablets a day, 10 hours apart, starting at the daily start; both are planned (none is optional). The daily maximum for the rule above is 2.
- Tablets whose time had passed when the extension was chosen are not planned.
- Changing the length keeps the start; cancelling removes the extension and the record of its taken tablets.

## Things that must never happen

- A plan with more tablets in 24 hours than the daily maximum, or two tablets closer than the interval.
- A tablet that is taken or due changing its time, disappearing, or being renumbered.
- A missed tablet being rescheduled, or two tablets offered at once.
- A dosing number that cannot be traced to the leaflet or to an app decision written down here.
- The extension presented as if it were part of the leaflet.
