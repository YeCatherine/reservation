# @reservation/core

The rules the web app (`src/`) and the native app (`mobile/`) share, as
TypeScript source with no UI and no network access:

| Import                                         | What it holds                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| `@reservation/core/booking`                    | nearest free alternatives to a taken slot; a client's upcoming bookings  |
| `@reservation/core/schedule`                   | placing reservations on a week grid in the viewer's time zone            |
| `@reservation/core/assistant`                  | the booking assistant: intent and slot parsing (`understand`), next step |
| `@reservation/core/assistant/evals/cases.json` | the assistant's eval set                                                 |

`dayjs` is a peer dependency: each app bundles its own copy.

```sh
npm -w @reservation/core test        # Vitest, in America/Los_Angeles
npm -w @reservation/core run typecheck
npm -w @reservation/core run eval    # assistant eval report, rewrites src/assistant/evals/results/report.json
```

The eval report (`src/assistant/evals/report.ts`) runs every case in `cases.json` and
summarises the pass rate (a case passes only when intent, date, time, provider, part of
day and bulk flag are all right), the refusals (expected, caught, missed, false) and the
p50/p99 latency of one request, `understand()` plus `nextStep()` on an in-memory port.
The committed `results/report.json` records the machine and its load average with the
timings.
