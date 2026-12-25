# Project Brief

The assignment and vision. Authoritative for **what** we are building and what is in / out of scope. For the dosing rules see `dosing.md`, for **how** it is built see `architecture.md`.

## The app

A simple, installable web app (PWA) that helps a person through a course of **Defumoxan 1.5 mg** (cytisinicline) — a 25-day smoking-cessation treatment with a dosing scheme that changes five times and asks for up to six tablets a day at fixed intervals. Keeping that in one's head is the hard part; the app does the arithmetic and the reminding.

The owner's four requirements:

1. **Compute the plan** from the date and time of the first tablet.
2. **Live on the phone's home screen and remind** of every tablet with a notification. For the owner this has to work with the app closed, and without a server — hence the Android app below.
3. **Extended dosing**: once the 25 days are done, the user may continue with two tablets a day for 2, 3 or 6 months.
4. **Per-user plans without accounts**: the repo and the site are public, so the plan is bound to the visitor's own browser ("session") and anybody can use the app for themselves.

## Two ways to run it

- **The website** — the PWA on GitHub Pages, for anybody, on any phone or computer. Its reminders depend on the page being alive (see `architecture.md`).
- **The Android app** — the same build in a native shell, installed from an APK that this repo publishes with its releases. The owner's own way of using it (they said so on 2026-12-23): the phone keeps the reminders and delivers them with the app closed. It is not in Google Play, and there is no iOS app.

Both are one codebase and one set of screens; they differ only in how reminders are delivered and in what Settings offers around them.

## Who uses it

Czech-speaking adults taking the medicine — on a phone, several times a day, for a few seconds each time. Hence: Czech UI, mobile first, big tap targets, the next tablet visible at a glance, works offline.

## Screens

- **Setup** — date and time of the first tablet, optionally a different daily start for the following days; shows the resulting plan before it starts.
- **Dnes (Today)** — the tablet that is due or comes next, today's list with tick-off, the stop-smoking deadline, the offer of extended dosing after day 25.
- **Plán** — the whole course by phase, progress, tablets taken / left.
- **Nastavení (Settings)** — reminders, calendar export and install help (website only), what to check when a reminder does not arrive (Android app only), daily start, extended dosing, the key points of the leaflet, reset.

## Scope

**In:**

- The 25-day base course exactly as the leaflet's table gives it.
- Extended dosing (the owner's feature — not in the leaflet, and labelled so).
- On the website: notifications while the app is alive, plus a calendar (`.ics`) export as the reliable reminder.
- In the Android app: a reminder for every remaining tablet, handed to the phone in advance.
- Installability, offline use, automatic updates of the website. The Android app is updated by installing a newer APK over it.
- Changing the daily start during the course, with a preview of what it does to the plan.

**Out:**

- Any backend: accounts, sync between devices, server-sent push. (Push would make the website's reminders reliable with the app closed, but needs a server and sends data off the device. The owner turned it down on 2026-12-23 and chose the Android app instead.)
- App stores: no Google Play listing, no iOS app.
- Medical advice beyond the leaflet: no side-effect tracking, no dose adjustments, no "catch-up" for missed tablets (the leaflet forbids doubling).
- Other medicines, other languages, multiple plans at once.
- Analytics and tracking of any kind.

## Why these decisions (short)

- **localStorage instead of a server:** satisfies "everybody has their own plan" with zero infrastructure and zero personal data leaving the device. The price — no sync, and reminders that depend on the app being alive — is stated honestly in the UI.
- **Calendar export next to notifications:** a web app without push cannot wake itself up; the phone's calendar can. Offering both is the honest way to deliver "it reminds me".
- **A native shell instead of a push server:** an Android app can hand its reminders to the phone's own alarm clock, so they arrive with the app closed and nothing leaves the device. The price is a second thing to build and install, and phones whose battery management interferes — the app says what to check.
- **A fixed timetable:** the plan is computed from the first tablet and does not drift when a tablet is taken late. It is predictable, matches the leaflet's table, and makes the daily maximum easy to guarantee.
- **The daily maximum is enforced in any 24 hours,** not per calendar day — a plan that looks fine "per day" could otherwise put seven tablets into one night. See `dosing.md`.
- **No UI kit, no state library, no router:** four screens and one small state object do not need them; fewer dependencies in an app people rely on for medication.
