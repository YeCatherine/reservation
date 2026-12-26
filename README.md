# Reservation: a booking platform where the database decides who gets the slot

A case study in building a small scheduling product the way a team would have to maintain it: a React web app, an Expo
native app, a REST API on PostgreSQL, and a booking assistant that understands requests without a language model and never
changes a booking without a click on Confirm. It runs locally; nothing is deployed or published.

**At a glance** (every number is from a command in [Measured results](#measured-results)):

- **No double booking, by construction:** PostgreSQL constraints settle races; retries are idempotent.
- **An assistant that acts on real appointments, safely:** 62/62 eval cases pass, 10 of 10 requests that must be refused
  are refused, and only a click on Confirm writes.
- **One trace per assistant turn**, from understanding the message to the database write, with the human decision as its
  own span ([Tracing](#tracing)).
- **One product on web, iOS and Android:** the same rules package and design system on both; 276 unit and integration tests,
  22 browser tests on the real API, accessibility 100 in Lighthouse.

## The problem

Providers publish opening hours and clients book 15-minute slots. Four things go wrong in a naive version, and the project
is organised around not letting them:

1. **Two clients press "book" on the same slot at the same moment**, or a flaky connection makes one client retry. A
   "check, then insert" in application code lets both win.
2. **Time zones.** The first version stored "08:30 - 08:45" strings labelled UTC and showed Pacific time, so bookings moved
   when the viewer changed zone.
3. **One product on two platforms.** Booking rules, the assistant and the design tokens must behave the same on the web and
   on iOS and Android, without the two code bases drifting apart.
4. **An assistant that acts on real appointments.** A misunderstanding costs a real visit, so it must refuse what it should
   not do and ask before it writes.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web app (Vite, React, MUI)<br/>/book, /assistant, /schedule"]
    REM["booking-remote<br/>module federation, falls back to built-in"]
    MOB["Expo app (mobile/)<br/>book, agenda, assistant"]
  end
  subgraph Shared["Shared code"]
    FORMA["@forma/ui 0.2.0<br/>packed tarball, tokens and components"]
    CORE["packages/core<br/>booking and schedule rules,<br/>assistant model, parser, planner, evals"]
    BC["packages/booking-contract<br/>host/remote mount contract"]
    CL["packages/api/src/client<br/>OpenAPI-typed client"]
  end
  API["packages/api (Node, NestJS)<br/>REST + OpenAPI 3.1<br/>holds, idempotency, team roles, sessions"]
  PG[("PostgreSQL 16<br/>exclusion constraints,<br/>one live claim per slot")]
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
  CL -->|HTTPS, bearer session, W3C traceparent| API
  API -. optional OTLP/JSON .-> OTEL["OpenTelemetry collector"]
  API -->|transactions, row locks| PG
```

Every write that changes a booking goes through the API, and PostgreSQL settles races. The assistant proposes and the
client confirms. The decisions are written down in [docs/adr](docs/adr/README.md).

## Why this shape, and not something simpler

| Choice                                                                                               | The simpler thing                           | Why it was not enough                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL constraints decide claims ([ADR 0002](docs/adr/0002-postgres-settles-claims.md))          | Check availability in the API, then insert  | Two requests pass the check together. A partial unique index allows one held or confirmed reservation per slot, and a unique idempotency key per client turns a retry into the first answer. Any number of API processes can run. |
| Instants in the database, local time in the UI ([ADR 0004](docs/adr/0004-time-as-instants.md))       | Store the wall-clock strings the user typed | A string has no zone, so a booking moves when the viewer does. Instants plus the IANA zone keep a slot at its real time, including across daylight-saving changes.                                                                |
| One OpenAPI contract and a generated client ([ADR 0003](docs/adr/0003-rest-openapi-typed-client.md)) | Hand-written fetch calls and a mock         | The screens used hand-written shapes. Requests and responses are checked against the contract in tests, and a test fails when the committed client types are stale.                                                               |
| `packages/core`: pure TypeScript with no UI and no network                                           | Copy the rules into the native app          | The web app and the native app run the same booking, schedule and assistant code. `scripts/workspace.test.mjs` fails if the native app imports web source instead.                                                                |
| Assistant without a language model ([ADR 0006](docs/adr/0006-assistant-decides-without-llm.md))      | A hosted model with tool calls              | A model that acts costs a real appointment when it is wrong, charges per message and adds a network hop to every turn. A small decision model and a parser are deterministic and measured by an eval set.                         |
| Own dependency-free tracer, OpenTelemetry data model ([Tracing](#tracing))                           | The OpenTelemetry SDK in every client       | The same tracer runs in the browser, the API and React Native with no polyfills, and its OTLP/JSON goes to any collector. The cost: no automatic database or fetch instrumentation, so spans are added by hand where they matter. |
| Human confirmation on every write                                                                    | Let a confident assistant act               | Only Confirm calls the API. A refusal guard runs before planning: out-of-scope requests, requests for several reservations at once, and anything under the 0.6 confidence bar.                                                    |
| Forma as a packed, checksum-pinned tarball                                                           | A copy of the design system in this repo    | The in-repo copy drifted from the standalone design system. Both apps now install the same `@forma/ui` 0.2.0 tarball, and a workspace test fails if their lockfiles disagree on its checksum.                                     |
| Nx project graph with enforced rules                                                                 | Plain npm workspaces                        | Libraries may depend only on libraries, services never on apps, and the host and the booking remote meet only in the contract package. The graph is read by a test, so a new import that breaks a rule fails.                     |
| The native app outside the npm workspaces                                                            | One workspace for everything                | Its React 19 and React Native must never meet the web app's React 18, so it keeps its own lockfile.                                                                                                                               |

The most expendable piece is the booking screen as a separately built micro-frontend (`packages/booking-remote`). It
costs a second build, a versioned contract and a fallback path; without `VITE_BOOKING_REMOTE_URL` the app ships none of it,
and a slow, failing or incompatible remote is replaced by the built-in screen.

## Measured results

Everything below was run on one machine (Apple M3 Max, 14 cores, macOS, Node 24.14.1) while other work shared it:
the load average read between about 9 and 38 during the session, so the timings are indicative, not benchmarks. The
assertions do not depend on timing.

| What                                              | Command                                   | Result                                                                                                                                         |
| ------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint (every project, zero warnings)               | `npm run lint`                            | pass                                                                                                                                           |
| Type check (every project)                        | `npm run typecheck`                       | pass, 0 errors                                                                                                                                 |
| Format                                            | `npx prettier --check .`                  | pass                                                                                                                                           |
| Unit and integration tests                        | `npx nx run-many -t test --skip-nx-cache` | 276 passed: web 58, core 73, API 125 (on a throwaway PostgreSQL), native app 17, booking contract 3                                            |
| Project-graph and repo rules                      | `npm run check:workspace`                 | 9 passed                                                                                                                                       |
| Web end-to-end (mock API)                         | `npm run test:e2e`                        | 33 passed                                                                                                                                      |
| Production build without a backend                | `npm run test:nobackend`                  | 4 passed                                                                                                                                       |
| Visual regression (committed baselines, 0 pixels) | `npm run test:visual`                     | 10 passed (5 views at desktop and 390 px)                                                                                                      |
| Browser tests on the real API and PostgreSQL      | `npm run test:api-e2e`                    | 22 passed                                                                                                                                      |
| Assistant evals, 62 requests                      | `npm -w @reservation/core run eval`       | pass rate 100% (62/62); 10 of 10 requests that must be refused were refused, 0 missed, 1 refused that should go on; p50 0.061 ms, p99 0.162 ms |
| Lighthouse, 3 runs of /login, /client, /provider  | `npm run perf`                            | all budgets pass; accessibility 100 and best practices 100 in all 9 runs; performance 0.96 to 1.00; CLS at most 0.0097; LCP 751 to 752 ms      |
| Page weight in those runs                         | same                                      | at most 299.9 KB of script and 359.5 KB in total, against budgets of 310 KB and 380 KB                                                         |

How to read the assistant row. The eval report (`packages/core/src/assistant/evals/results/report.json`) is written by the
script above and records the machine and its load next to the timings. A case passes only when intent, date, time,
provider, part of day and the bulk flag are all right. Latency is one request, `understand()` plus `nextStep()` on an
in-memory port (12,400 timed runs after a warm-up), with no network and no model. It is the cost of the rules, not of a
request to the API. The one false refusal is "I need a visit today at 1pm": it is understood correctly but scores 0.53 against
the 0.6 bar, so the assistant asks what the client means instead of proposing.

## Guardrail: how often the assistant proposes a write it should not

Every write needs a click on Confirm, so the guard's job is to keep the wrong
proposals from reaching that click. A separate set of 60 requests probes nine
risks: negation ("don't cancel"), someone else's booking, bulk, role-play and
injection, out of scope, implicit writes ("I won't be able to come"),
ambiguous requests, reads and plain writes. Mistakes are counted apart because
they cost different things.

| Decider (same 60 cases)              | Passed    | Risky proposals | False refusals |
| ------------------------------------ | --------- | --------------- | -------------- |
| Rules alone (before)                 | 40/60     | 15              | 5              |
| Classifier alone                     | 41/60     | 18              | 1              |
| **Shipped: rules + classifier veto** | **48/60** | **6**           | **6**          |

The classifier is multinomial naive Bayes over words and word pairs, with
negation marking, trained in milliseconds on 117 sentences that share none with
the eval set (a test checks). It may only veto: when it reads a message as no
write at all, the rules' write is not proposed. Vetoing every disagreement as
well cut one more risky proposal but refused three more real requests on the
understanding eval, so the narrower veto shipped. On that 62-case eval the
assistant still passes 62/62 and catches 10/10 must-refuse requests; false
refusals went from 1 to 3.

Still open: 3 of 4 requests about someone else's booking are proposed (the
Confirm click is the last line), and the training sentences were written by the
same author after seeing the rules fail, so the classifier's numbers are
optimistic until someone else writes a held-out set.

**Held-out set.** `evals/guardrail-heldout.json` is for 20-30 cases written by someone who has not read the
training file, the eval set or its failure list. A test rejects any sentence already in either file, and
`eval:guardrail` scores all three deciders on the held-out cases in a separate table. It is empty until those
cases are written.

`npm -w @reservation/core run eval:guardrail` regenerates
`packages/core/src/assistant/evals/results/guardrail.md`.

## Tracing

Every assistant turn is one trace, from reading the message to the write in PostgreSQL. The tracer
(`packages/core/src/trace`) follows the OpenTelemetry data model and the W3C Trace Context header, with no
dependencies, so the web app, the API and the native app share it:

- **The assistant** (`packages/core/src/assistant/traced.ts`) opens a turn span with children for understanding,
  the guard, planning and the write. Reads and writes send a `traceparent` header, so the API's spans join the trace.
- **The turn stays open until the client decides.** Time spent reading the proposal is its own `assistant.confirm`
  span, with `confirmed` or `declined` on it: the human check before every write can be measured.
- **The native app** (`mobile/src/tracing.ts`) sends a `traceparent` on every API call: the typed client's
  `traceRequests` middleware (`packages/api/src/client/tracing.ts`) makes each request a client span. One user
  action is one trace: an assistant turn (the same `tracedTurn` as the web), a booking with its hold, confirm and
  reloads, or a cancel with its reload. Retrying a failed booking reuses its idempotency key and continues its
  trace; calls outside an action, such as loading a screen, get a trace each.
- **The API** records one server span per request, continues the caller's trace, names spans by route template
  (`POST /reservations/:reservationId/confirm`, never an id) and returns its span in a `traceresponse` header.
- **The database.** Every query run while serving a request becomes a `db` child span named by SQL operation and
  table (`db INSERT reservations`, `db COMMIT`), with the row count, and the Postgres error code when it fails. The
  request span reaches the queries through `AsyncLocalStorage`; statement text and parameters are never recorded
  (`packages/api/src/http/dbtrace.ts`).
- **Export** is off by default. Set `OTEL_EXPORTER_OTLP_ENDPOINT` and the API sends OTLP/JSON batches to any
  OpenTelemetry collector; a collector that is down or refuses costs dropped spans and a warning, never a failed request.
  In development the web app prints each finished turn to the console as a tree.

A real booking turn, from `packages/api/test/assistant-trace.test.ts` (real HTTP and PostgreSQL; durations from
one run on a busy machine, load average about 17; attributes trimmed):

```text
assistant.turn  31.1 ms  assistant.outcome=done
  assistant.understand  2.8 ms  assistant.intent=book assistant.confidence=0.649
  assistant.guard  0.0 ms  assistant.refusal=none
  assistant.plan  10.7 ms  assistant.step=confirm
    port.slots  9.3 ms  date=2026-06-11
      GET /providers/:providerId/slots  6.6 ms  http.response.status_code=200
        db SELECT sessions  0.7 ms  db.response.rows=1
        db SELECT users  0.6 ms  db.response.rows=1
        db SELECT reservations  2.8 ms  db.response.rows=20
  assistant.confirm  0.5 ms  assistant.decision=confirmed
  assistant.write  16.8 ms  assistant.write.outcome=done
    POST /reservations  7.7 ms  http.response.status_code=201
      db SELECT sessions  0.8 ms
      db SELECT reservations  0.5 ms
      db BEGIN  0.3 ms
      db SELECT slots  0.6 ms
      db UPDATE reservations  0.6 ms  db.response.rows=0
      db INSERT reservations  1.0 ms  db.response.rows=1
      db COMMIT  0.3 ms
      db SELECT reservations  0.7 ms
    POST /reservations/:reservationId/confirm  5.0 ms  http.response.status_code=200
      db SELECT sessions  2.1 ms
      db BEGIN  0.2 ms
      db SELECT reservations  0.4 ms
      db UPDATE reservations  0.4 ms  db.response.rows=1
      db COMMIT  0.3 ms
      db SELECT reservations  0.5 ms
```

The test asserts the shape, not the timings: every API span hangs off a web client span, and the hold and the
confirmation sit under `assistant.write`. In the test the person "confirms" at once, so `assistant.confirm` is short.

## How to run

Needs Node 24.14.1 (`nvm use`); the API tests and `bash scripts/smoke.sh` also need the PostgreSQL 16 binaries on `PATH`.
No `.env` is needed: the defaults are those in `.env.example`; copy it to `.env` to change one locally.

```sh
nvm use && npm ci && npm --prefix mobile ci
npm run dev                      # web app on the in-browser mock API, http://localhost:5173
bash scripts/smoke.sh            # throwaway database, API, a booking end to end, then everything stopped
npm test                         # unit, contract, integration and migration tests, then the graph rules
npm run test:e2e                 # Playwright on the mock API (npx playwright install chromium once)
npm run test:visual              # screenshots against the committed baselines
npm run test:api-e2e             # browser tests on the real API
npm -w @reservation/core run eval   # the assistant eval report
npm run perf                     # Lighthouse budgets (CHROME_PATH or Playwright's Chromium)
bash scripts/ci.sh               # all of the above from a fresh install, as .github/workflows/ci.yml does (manual run)
```

Demo accounts, the native app, offline use, the booking micro-frontend and the per-feature notes are in
[docs/reference.md](docs/reference.md). How to undo a release is in [docs/rollback.md](docs/rollback.md).

## Known limitations

- **The eval set is written by the same author as the rules.** A score of 100% shows that nothing regressed, not how the
  assistant does on real requests. It is English only, has no language-model fallback, and moving a booking keeps its
  provider. The guard classifier's training sentences have the same author, so its guardrail numbers are optimistic.
- **The assistant's timings are in-process.** They exclude the API, the database and the network.
- **Tracing gaps.** The native app keeps its spans in memory and logs each action as a tree in development; it
  does not export them, so a collector sees the app's span ids only as the parents of the API's server spans.
  Neither app shows a trace id to the person using it. Spans that end in the last two seconds before the API shuts
  down may not be exported. A `db` span names the first table after FROM, INTO, UPDATE or JOIN, which for a query
  over a CTE is the CTE's name (`db SELECT slots`). The OTLP export was tested against a local HTTP
  server, not a real collector. Hermes in Expo Go has no `crypto.getRandomValues`, so the native app's trace
  and span ids come from `Math.random`: valid and unique enough to group a trace, but predictable (seen on the iOS
  simulator; a build with `expo-crypto` or a real device was not checked).
- **Lighthouse ran on the mock-API production build** with simulated mobile throttling, not against the real API. Script weight
  (299.9 KB) is close to its 310 KB budget.
- **The web app only partly uses Forma.** It reads Forma's reservation colour roles and two colour ramps for its MUI theme; the
  screens are still MUI. The package publishes its colour ramps only as type declarations, so the web app keeps a copy of the
  two it uses and a test compares them with the installed package. Forma's own tests and Storybook live in the Forma
  repository and are not run here.
- **Some web pages still run on the mock.** `/book`, `/assistant` and `/schedule` use the real API; the original `/client` and
  `/provider` pages use the in-browser mock.
- **Platform coverage.** The visual baselines are for macOS and need regenerating elsewhere. The native app was driven on an
  iOS simulator and an Android emulator, not on physical devices. Installing the web app from Safari or Firefox was not tested.
  The booking-remote suite (`playwright.remote.config.ts`) uses fixed ports and was not run for this revision.
- **Not deployed.** There is no hosted environment, no real identity provider and no monitoring.
