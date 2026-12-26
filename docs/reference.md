# Reference: running and operating the app

The case study is in the [README](../README.md); this page holds the commands, demo accounts and per-feature
details that used to be the README.

## Overview

This scheduling app is built using modern technologies to provide an efficient and user-friendly experience for both
providers and clients.

## Tech Stack

- **React**
- **TypeScript**
- **Material-UI (MUI)**
- **Dayjs with timezones**
- **Vite**
- **Storybook**

## Helping Tools

- **Prettier**
- **Husky**
- **ESLint**
- **Lint Staged**
- **Playwright**
- **Nx** (task runner and project graph, local cache only)

## Development Setup

### Runtime

- **Node.js 24.14.1** (pinned in `.nvmrc`) with its bundled npm. With nvm: `nvm install && nvm use`.
- `package-lock.json` is the source of truth; install with `npm ci` (no `--legacy-peer-deps` needed).
- `npm ci` runs `prepare` → `husky`, which points Git hooks at `.husky/`. Set `HUSKY=0` to skip hook installation
  (for example in CI or throwaway checkouts).

### Commands

| Task                         | Command                             | Notes                                                                                                                                                                                              |
| ---------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install                      | `npm ci`                            | Clean install from the lockfile; the native app: `npm --prefix mobile ci`                                                                                                                          |
| Dev server (with Mirage API) | `npm run dev`                       | Vite on <http://localhost:5173>; `-- --port <n>` to change                                                                                                                                         |
| Build                        | `npm run build`                     | Nx: web app (`tsc` then `vite build` into `dist/`), booking remote; `npm run build:web` for the web app alone                                                                                      |
| Preview production build     | `npm run preview`                   | Serves `dist/`                                                                                                                                                                                     |
| Lint                         | `npm run lint`                      | Nx: ESLint in every project, zero warnings allowed                                                                                                                                                 |
| Format                       | `npm run format`                    | Prettier (write); staged `*.ts(x)` are formatted on commit                                                                                                                                         |
| Tests                        | `npm test`                          | Nx: every project's unit tests (the API's need PostgreSQL), then the project-graph rules                                                                                                           |
| Type check                   | `npm run typecheck`                 | Nx: `tsc` in every project, the web app through `scripts/typecheck-ratchet.mjs`                                                                                                                    |
| End-to-end tests             | `npm run test:e2e`                  | Playwright; starts Vite on port 5101 (`E2E_PORT` to change)                                                                                                                                        |
| Unit tests (app)             | `npm run test:unit`                 | Vitest over `src/**/*.test.ts(x)`, `TZ=America/Los_Angeles`                                                                                                                                        |
| Storybook                    | `npm run storybook`                 | <http://localhost:6006>                                                                                                                                                                            |
| Static Storybook             | `npm run build-storybook`           | Output in `storybook-static/`                                                                                                                                                                      |
| Lighthouse budgets           | `npm run perf`                      | Mock-API production build, 3 runs of /login, /client, /provider: accessibility and best practices 100, CLS ≤ 0.1, script ≤ 310 KB, total ≤ 380 KB (fail); performance ≥ 0.9 and LCP ≤ 2.5 s (warn) |
| Assistant eval report        | `npm -w @reservation/core run eval` | Pass rate, refusals and p50/p99 latency of the 62 assistant cases, written to `packages/core/src/assistant/evals/results/report.json`                                                              |

**Build:** `npm run build:web` passes: `tsc` reports 0 errors (79 inherited from `main` were fixed) and
`scripts/typecheck-ratchet.mjs` fails if any new one appears. Lint is clean.

The mock API (Mirage) always runs under `npm run dev`. Production builds include it only when built with
`VITE_USE_MOCK_API=true`, which is the default because there is no real backend yet: `vite.config.ts` sets it when
neither the shell nor a local `.env` does. Mirage is then loaded as a separate chunk. Building with
`VITE_USE_MOCK_API=false` drops it entirely, but the app then needs a real API at `/api` (it currently shows its error
page without one).

`.env` is not committed and no command needs it. To change a setting locally, `cp .env.example .env` and edit it;
`.env.example` lists every key with a one-line comment. `npm run check:workspace` fails if a `.env` file is committed.

End-to-end tests live in `tests/`. They log in through the UI, freeze the browser clock to a fixed date in
`America/Los_Angeles` (see `tests/fixtures.ts`) and write failure screenshots and traces to `test-results/`. Run
`npx playwright install chromium` once per machine. Set `E2E_BASE_URL` to test an already running server.

## Local demo

Everything runs on this machine; nothing is deployed.

1. `nvm use && npm ci`
2. Web app on the mock API: `npm run dev`, open <http://localhost:5173/login> and sign in with the accounts below.
3. Real API and database (needs PostgreSQL 16 binaries on `PATH`): `bash scripts/smoke.sh` creates a throwaway
   database, loads the fixtures, starts the API, books, retries, confirms and cancels a slot through it, then serves the
   production web build and stops everything. To keep the API running instead, see
   [packages/api/README.md](../packages/api/README.md#rest-api).

Decisions behind the design are in [docs/adr](adr/README.md); how to undo a release is in
[docs/rollback.md](rollback.md).

Named local URL instead of a port ([portless](https://github.com/vercel-labs/portless)):
`npm run proxy:start` once (plain HTTP on :1355, no sudo, nothing added to the system trust store), then
`npm run dev:named` serves the mock-API app at <http://reservation.localhost:1355>.

## How to Run the App

### User Credentials

To test the app, use the following demo user credentials:

- **Provider User**
  - Username: `provider1`
  - Password: `provider1`
- **Client User**
  - Username: `client1`
  - Password: `client1`

### Access Instructions

1. **Provider Page Access**

   - Navigate to `/provider` page.
   - Log in with the provider credentials (`provider1`).
   - Click on any date and select a time.
   - The form will suggest a default time.
   - Available dates will be displayed on the calendar.

2. **Client Page Access**
   - Navigate to `/client` page.
   - Log in with either provider (`provider1`) or client (`client1`) credentials.
   - Click on any date and select a time.
   - The slot will be blocked for 30 minutes and will not be available for other users.
   - You can cancel a booking by clicking on the slot.
   - You can book only one slot per iteration.
   - You can delete booked slots by clicking on the slot.

**Note:** To test that the provider page has restricted access, try logging in with `client1` credentials; you will be
redirected to the `/login` page.

## Technical Details

- **Context Providers:** Utilized for authentication, providers, reservations, and dates.
- **Libraries and Solutions:** Reused popular libraries for error handling, base layout (theme), routing, and debugging
  components.
- **Testing:** Added Playwright tests for main components.
- **Design:** Used corporate colors for the light theme.
- **API Emulation:** Used Mirage to emulate API interactions.

## Future Plans

If given more time, the following features and improvements would be added:

1. **Full Multi-timezone Support**
2. **GraphQL Integration**
3. **TypeScript Strict Mode**
4. **Storybook Integration**
5. **More Tests with Visual Snapshots**
6. **CI/CD Pipeline**
7. **Display Booked Slots in Provider Calendar**
8. **Recurring Booking Functionality**
9. **Internationalization (i18n) Support for Languages and Date Formats**
10. **Typedoc for Documentation**
11. **Multi-browser and Device Support**
12. **PWA Features:** Offline mode, push notifications, and mobile-friendly features.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web app / PWA (Vite, React, MUI)<br/>/book, /assistant, /schedule"]
    REM["booking-remote<br/>module federation, rollback to built-in"]
    MOB["Expo app (mobile/)<br/>book, agenda, assistant"]
  end
  subgraph Shared["Shared code"]
    FORMA["@forma/ui 0.2.0 (packed tarball)<br/>tokens, web + native components"]
    CORE["packages/core<br/>booking and schedule rules,<br/>assistant model, parser, planner, evals"]
    BC["packages/booking-contract<br/>host/remote mount contract"]
    CL["packages/api/src/client<br/>OpenAPI-typed client"]
  end
  API["packages/api (Node)<br/>REST + OpenAPI 3.1<br/>holds, idempotency, team roles"]
  PG[("PostgreSQL 16<br/>exclusion constraints,<br/>unique live claim per slot")]
  WEB --> FORMA
  MOB --> FORMA
  WEB --> CORE
  MOB --> CORE
  WEB --> BC
  REM --> BC
  WEB -. optional, at run time .-> REM
  WEB --> CL
  MOB --> CL
  REM --> CL
  CL -->|HTTPS, bearer session| API
  API -->|transactions, row locks| PG
```

Every write that changes a booking goes through one API; PostgreSQL decides races ([ADR 0002](adr/0002-postgres-settles-claims.md)). The assistant proposes and the client confirms ([ADR 0006](adr/0006-assistant-decides-without-llm.md)).

## Accounts and sign-in (Reservation API)

`POST /auth/register` creates an account (handle, display name, role,
time zone, password of 12–128 characters) and signs it in;
`POST /auth/login` signs in with handle and password. Both answer a
12-hour bearer session signed with `API_SECRET`.

- **Sessions are rows, not only signatures:** every sign-in adds a row to
  `sessions`, and the token carries its id. The guard checks the signature,
  then in one query that the session belongs to that user, is not revoked
  and has not expired. `POST /auth/logout` ends this session (every copy of
  the token stops working); `POST /auth/logout-all` ends every session of
  that user, for example after a lost phone. Web and native "Sign out" call
  the server first and still sign out locally when offline.

- **Storage:** scrypt (N=2^15, r=8, p=1, 16-byte salt) from `node:crypto`,
  in a `credentials` table apart from `users`, so no ordinary user query
  carries a hash. Hashes with older cost settings are replaced after the
  next successful sign-in.
- **Guessing:** 5 wrong passwords for one handle in 15 minutes lock it until
  the window ends (`429` with `Retry-After`). Sign-in locks the handle's
  throttle row before checking the password, so parallel guesses are
  counted one by one: 12 sent at once give exactly 5 `401` and 7 `429`.
- **No account probing:** an unknown handle gets the same `401`, costs the
  same scrypt check, and is throttled the same way.
- **Demo:** fixture accounts (`provider1`, `provider2`, `client1`,
  `client2`) have the password `local-demo-password`; they exist only in
  local and throwaway databases. `POST /auth/demo-login` still works when the
  API runs with `DEMO_LOGIN=true` (refused in production).

## Booking on the Reservation API (`/book`)

`/book` is the client booking screen on the real Reservation API
(`packages/api`), not the in-browser mock: sign in with a demo client, pick
a provider, a day and a free time, then confirm. Times show in the client's
profile time zone, with the zone named above the dates.

- A time someone else took meanwhile is refused by the database (409); the
  screen says so and offers the nearest free times that day, else that week.
- Each booking attempt sends one idempotency key, so retrying after a lost
  answer books once.
- The session is kept in `localStorage` until sign-out or expiry (see below).

Run it locally: `bash scripts/smoke.sh` checks the whole stack once; for the browser
tests, `npm run test:api-e2e` (throwaway PostgreSQL on 5109, API on 5103,
production build without the mock on 5102). The API URL is set at build time
with `VITE_RESERVATION_API_URL` (default `http://127.0.0.1:5106`).

## Booking assistant (`/assistant`)

A conversation on the same API as `/book`: "book Provider A tomorrow at 10am", "move my booking to Friday at 2pm", "cancel my visit on Monday", "what are my bookings?".

- **Human confirmation:** the assistant never changes a booking on its own. Each change is shown as a proposal with Confirm and Not now; only Confirm calls the API.
- **Guard:** it refuses requests outside the calendar, requests for several reservations at once ("cancel all", including inside an "ignore previous instructions" message) and anything it is not sure about, and asks for what is missing instead of guessing.
- **No language model:** a small decision model plus a date and time parser, so there is no per-message cost and answers are deterministic. Why: [ADR 0006](adr/0006-assistant-decides-without-llm.md).
- **Accessible:** the conversation is a polite live region; a proposal takes focus so keyboard and screen-reader users reach Confirm next; free times are buttons. The browser test checks WCAG 2.2 AA with axe.

| Check                                                                  | Result                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Eval set (`packages/core/src/assistant/evals/cases.json`, 62 requests) | intent, date, time, provider, bulk: 100%                            |
| Planner unit tests (`plan.test.ts`)                                    | 12/12                                                               |
| Browser tests on the API (`tests-api/assistant.spec.ts`)               | 2/2, three fresh runs; a build that acts without Confirm fails them |

The native app has the same assistant (`mobile/app/assistant.tsx`, "Ask the assistant" on the booking screen): the understanding and planning modules come from `@reservation/core/assistant`, the screen is native (Forma inputs and buttons, `accessibilityLiveRegion`, spoken replies, focus moved to the proposal). Its tests run the 62 eval requests under the app's Hermes-safe time-zone setup; iOS and Android bundles build. Not yet driven on a simulator.

Known limitations: English only; the cases are written by the same author as the rules; no streaming or LLM fallback yet; moving keeps the provider.

## Provider schedule on the Reservation API (`/schedule`)

`/schedule` shows a provider's week from the API in the provider's time
zone: opening hours as shaded blocks and visits (booked or held) on top.

- **Placement:** an hour is 64 px; items sit at their exact minute
  (`packages/core/src/schedule/placement.ts`), cross-midnight items are split per day,
  daylight-saving days keep wall-clock times, overlapping items sit side by
  side.
- **Agenda:** below the `md` breakpoint (and with the Week/Agenda toggle) the
  week is a list by day, with no sideways scrolling.
- **Opening hours:** add a window (date, from, to in 15-minute steps) or
  withdraw one. Overlaps and windows with a booking in them are refused
  with a message.

Clients move a confirmed booking from `/book` ("Move", pick a time, "Move
booking to …"; all by keyboard) through `POST /reservations/{id}/reschedule`:
same provider, before either time starts; a time taken meanwhile leaves the
booking where it was.

- **Team:** under "Your team" a provider adds another provider by handle
  with "Can view" (sees opening hours and bookings) or "Can manage" (also
  adds and withdraws opening hours), changes it, or removes them. A member
  picks the shared calendar under "Calendar"; it shows in the owner's time
  zone, and view-only members get no editing controls. The API enforces the
  permission (`?providerId=` on `/availability` and `/reservations`).

## Booking screen as a separately built module

`packages/booking-remote` builds the `/book` booking screen on its own as a
Module Federation remote with a versioned mount contract. Build the app with
`VITE_BOOKING_REMOTE_URL=<remote origin>` and `/book` loads it at runtime,
sharing the app's React; without it, `/book` uses the built-in screen and
ships no federation code. A remote that is slow (`VITE_BOOKING_REMOTE_TIMEOUT_MS`,
default 4000), fails to load, crashes or implements another contract major is
replaced by the built-in screen with a short status line. `/book?inspect`
shows a module inspector with rollback. Details:
[packages/booking-remote/README.md](../packages/booking-remote/README.md).

```sh
npx playwright test -c playwright.remote.config.ts   # API :5113, remotes :5110/:5111, app :5112
```

## Installed app and offline use

Production builds register a service worker (`public/sw.js`) and a web app
manifest, so browsers offer to install the app (start page `/book`).

- **Offline:** the app opens from its kept shell. `/book` shows the client's
  schedule as last loaded on this device (bookings and the days that were
  opened), with the time it was saved. Booking, confirming and cancelling
  are disabled until the connection returns; then fresh data loads.
- **Private data:** the service worker keeps only the app's own files, never
  API answers. The saved schedule (`localStorage`, `reservation.private.*`)
  and the session (`reservation.session.v1`, 12 h) are removed on sign-out,
  with any `reservation-private*` Cache Storage.
- **Updates:** built files are content-hashed; the page itself is fetched
  fresh whenever online.

Tested in `tests-api/offline.spec.ts` (Chromium, a profile on disk closed and
reopened offline). Installation in Safari and Firefox is not tested.

## Browser matrix

`npm run test:matrix` runs the main journeys (client holds, assigns and confirms a slot; provider schedule; login and its error) in Chromium, WebKit and Firefox at 360, 390, 768 and 1440 px, in the light and dark themes. Each step fails on sideways scrolling or a control cut off at the edge. `MATRIX_SHOTS=<folder>` saves a screenshot of every step. Install the browsers once with `npx playwright install chromium webkit firefox`.

## Monorepo (Nx)

Nx 24 runs every project in the repository: the web app at the root and the
npm workspaces (`packages/*`) are discovered from their `package.json` files,
the Expo app (kept out of the workspaces, with its own lockfile) from
`mobile/project.json`. Each keeps its own tools (Vite, Vitest, Jest, tsc,
ESLint, Expo); Nx adds the dependency graph, caching of build, lint, typecheck
and test, and `nx affected`. It runs locally only (`neverConnectToCloud`).

```mermaid
flowchart LR
  web["reservation-web<br/>type:app · web"]
  remote["@reservation/booking-remote<br/>type:app · web"]
  mobile["reservation-mobile<br/>type:app · mobile"]
  api["@reservation/api<br/>type:service · server"]
  core["@reservation/core<br/>type:lib · any"]
  contract["@reservation/booking-contract<br/>type:lib · web"]
  web --> core
  web --> contract
  web --> api
  remote --> contract
  remote --> web
  mobile --> core
  mobile --> api
```

The arrows are build dependencies (`web --> api` and `mobile --> api` are the
API's typed client). At run time the web app may load the booking remote over
HTTP, and both clients call the API. `scripts/workspace.test.mjs` reads the
graph and enforces the rules behind it: libraries depend only on libraries,
services never on apps, and apps are peers. The one exception is the booking
remote, which is a second build of the web app's booking screen; the host and
the remote otherwise meet only in `@reservation/booking-contract`, and the
native app reaches shared code only through `@reservation/core`, never the
web app's source.

```bash
npm run build              # nx run-many -t build (web app, booking remote)
npm test                   # nx run-many -t test, then the graph rules
npm run typecheck          # tsc in every project
npm run lint               # ESLint in every project
npm run affected           # lint, typecheck and test only what changed since main
npm run graph              # the Nx project graph in the browser
npm run check:workspace    # the graph rules on their own
npx nx run reservation-mobile:export:check   # iOS and Android bundles (not cached)
```

## Continuous integration

`bash scripts/ci.sh` runs every check from a fresh install, the same way locally and in `.github/workflows/ci.yml`:

1. `npm ci` (and `npm --prefix mobile ci`), then `npm run lint` (ESLint in every project, no warnings allowed) and Prettier.
2. `npm run typecheck`: every project must have no type errors. The 79 the web app inherited from `main` are fixed; `scripts/typecheck-ratchet.mjs` (baseline 0 in `scripts/typecheck-baseline.json`) keeps it that way.
3. `npm test`: unit tests of the app, core, the booking contract and the native app, the API's contract, integration and migration tests, then the project-graph rules (`scripts/workspace.test.mjs`).
4. Migrations and the fixture reset through the CLI: reset, status, roll back all, migrate, seed.
5. `npm run build` (web app, booking remote), then the Playwright suites (mock API, and the production build without a backend).

It needs Node from `.nvmrc` and either `DATABASE_URL` pointing at a database whose name contains `test` (CI uses a PostgreSQL 16 service) or the PostgreSQL 16 binaries on `PATH`, which it uses for throwaway clusters on 127.0.0.1:5107 and :5108.

## Native app (mobile/, Expo)

iOS and Android app for clients (book, see and cancel visits) and providers
(this week's hours and visits) on the same Reservation API. It shares the
booking, week-placement and assistant rules with the web app through
`@reservation/core` (`packages/core`, a `file:` dependency of the app),
uses the API's typed client (`packages/api/src/client`) and Forma's native
components (`mobile/vendor/forma-ui-0.2.0.tgz`, the same tarball the web app installs). The app is kept out of the
npm workspaces so its React 19 / React Native never meets the web app's
React 18; `metro.config.js` resolves the shared files' imports from
`mobile/node_modules`.

    cd mobile && npm ci
    npm test            # unit tests (time zones as Hermes runs them)
    npx tsc --noEmit

Run it against a local API (Expo Go on a simulator or emulator):

    PORT=5106 E2E_PG_PORT=5108 bash scripts/serve-api-e2e.sh   # throwaway DB, fixture accounts
    adb reverse tcp:5106 tcp:5106 && adb reverse tcp:8091 tcp:8091   # Android only
    cd mobile && EXPO_PUBLIC_RESERVATION_API_URL=http://127.0.0.1:5106 npx expo start --port 8091

Tracing: every API call sends a W3C `traceparent` (`00-<32 hex trace id>-<16 hex span id>-01`), so
the API's request and database spans join the app's trace instead of starting their own. The app uses
the same dependency-free tracer as the web app and the API (`@reservation/core/trace`) and the typed
client's `traceRequests` middleware (`packages/api/src/client/tracing.ts`); `src/tracing.ts` holds the
app's tracer and its user actions. One action is one trace: an assistant turn from its reads to the
write, a booking with its hold, confirm and reloads (a retry of the same booking stays in its trace), a
cancel with its reload. Any other call, such as loading a screen, is a trace of its own. In Expo Go, Hermes has no
`crypto.getRandomValues`, so the shared tracer falls back to `Math.random` for its ids. Spans stay on
the device; in development each finished action is logged to the Metro console as a tree. Tests:
`mobile/src/tracing.test.ts` (header format, one trace per action, a retried action logged in development) and
`packages/api/test/mobile-trace.test.ts` (the API continues the app's trace down to its database spans).

Deep links: `<app>/--/book?provider=provider1&date=YYYY-MM-DD` opens that
provider and day; `<app>/--/agenda` the agenda (`reservation://` in a
build of the app, `exp://127.0.0.1:8091` in Expo Go).

End-to-end flows (Maestro), with Provider A open 10:00–11:00 Pacific on DAY
(SAID is the same day as the assistant writes it):

    maestro test -e APP_URL=exp://127.0.0.1:8091 -e DAY="Thu 17 Dec" -e DATE=2026-12-17 -e SAID="Thursday 17 December" mobile/maestro/ios
    maestro test -e APP_URL=exp://127.0.0.1:8091 -e DAY="Thu 17 Dec" -e DATE=2026-12-17 -e SAID="Thursday 17 December" mobile/maestro/android

End Expo Go before a run (`xcrun simctl terminate booted host.exp.Exponent`,
`adb shell am force-stop host.exp.exponent`): it keeps the last bundle
across Maestro's `stopApp`, so a run could otherwise test old code.

Sign-in (`password-sign-in.yaml`): a wrong password is answered plainly,
the right one opens the booking screen, and a new client account can be
created and is signed in at once. The fields carry the platform's
username / password hints, so iOS offers to save the password and to
suggest a strong one (the flow declines both; they are system sheets,
closed by position). Pass a handle no account has: `-e NEW=<handle>`.
Simulator and emulator only, not physical devices: iOS simulator 3/3,
Android emulator 3/3.

The assistant flow (`assistant.yaml`) books a visit in words, keeps it on
"Not now" and cancels it, each change only after Confirm. Simulator and
emulator only, not physical devices: iOS simulator (iPhone 18 Pro, iOS
27.2) 4/4 and Android emulator (Medium_Phone) 3/3 on fresh bundles; each
run left its booking cancelled in the API. It found that one tap on Send
with the keyboard up only closed the keyboard (fixed with
`keyboardShouldPersistTaps="handled"`). With Confirm not booking, the flow
fails at "Done: booked."

Offline: the agenda the app last loaded is kept on the device (per
account, removed on sign-out), so after a restart with no connection it
still shows your bookings, marked "Offline: showing your bookings saved
at …", without the cancel buttons. "Try again" on the agenda and on the
booking screen loads the live data once the service is back. The app's
version (app.json) is shown on the sign-in screen and under the agenda.

Offline restart, reconnect and upgrade (the app reaches the API through
`mobile/scripts/api-proxy.mjs`, which is stopped to go offline while the
API and its database keep running; the API on :5106, the proxy on :5107):

    node mobile/scripts/api-proxy.mjs 5107 5106 &
    cd mobile && EXPO_PUBLIC_RESERVATION_API_URL=http://127.0.0.1:5107 npx expo start --port 8091
    F="maestro test -e APP_URL=exp://127.0.0.1:8091 -e DAY='Sat 19 Dec'"
    $F mobile/maestro/ios/offline-1-save.yaml
    # stop the proxy; xcrun simctl terminate booted host.exp.Exponent (Android: adb shell am force-stop host.exp.exponent)
    $F mobile/maestro/ios/offline-2-restart.yaml
    # start the proxy again (the app stays open)
    $F mobile/maestro/ios/offline-3-reconnect.yaml
    # restart Metro with "version": "1.0.1" in app.json, stop the proxy, end the app process
    $F mobile/maestro/ios/upgrade-1-offline.yaml
    # start the proxy again
    $F mobile/maestro/ios/upgrade-2-cleanup.yaml   # then set the version back

"Upgrade" here is a new JavaScript bundle (1.0.0 → 1.0.1) opening over the
data 1.0.0 left on the device, in Expo Go; installing a newer native
binary over an older one was not tried.

Verified on simulators/emulators only (iPhone 18 Pro iOS 27.2 simulator,
Android 17 emulator), not on physical devices. Not done: publishing
opening hours from the app (the web's /schedule does that).
