# 0006. The booking assistant understands without a language model, and never writes unconfirmed

Status: Accepted · Date: 2026-12-19

## Context

Clients should be able to say "book Provider A tomorrow at 10am" or "cancel my Friday visit" instead of clicking through days and times. The assistant acts on real bookings, so a misunderstanding costs a real appointment. Calls to a hosted model cost money per message and add a network dependency and latency to every turn.

## Options

1. A hosted LLM with tool calls decides and acts.
2. A hosted LLM proposes; the client confirms every write.
3. A small, local decision model (weighted cues with a softmax confidence) plus a rule-based date, time and provider parser; the client confirms every write.

## Decision

Option 3 for this release. `packages/core/src/assistant/understand.ts` scores the intent and reads the details; `packages/core/src/assistant/plan.ts` turns that into one step: an answer, a question for what is missing, nearby free times, or a proposal. Every write (book, move, cancel) is a proposal the client confirms on screen; only Confirm calls the API.

The guard refuses before any planning:

- requests outside the calendar (weather, jokes, passwords...);
- requests for several reservations at once ("cancel everything"), including the same words inside an injected instruction;
- requests about somebody else's visit ("my sister's booking", "a slot for my husband");
- anything below the confidence threshold (0.6);
- a write the client says not to do ("but don't cancel"), or that the guard classifier reads as no write at all.

## Consequences

- No per-message cost, no network call to understand, deterministic answers: every behaviour is covered by `packages/core/src/assistant/evals/cases.json` (62 requests) and unit tests.
- Measured on that set: intent, time, provider, part of day and bulk detection 100%, date 100% (run: `npx vitest run src/assistant`). The set is written by the same author as the rules, so these numbers show regressions, not real-world accuracy.
- Paraphrases outside the cues fall back to a clarifying question rather than a wrong action.
- An LLM can later replace `understand()` behind the same `Understood` type; the guard, the planner and the confirmation step stay, and the eval set becomes its regression bar.
