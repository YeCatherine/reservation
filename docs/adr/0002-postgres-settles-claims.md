# 0002. The database decides who gets a slot

Status: Accepted · Date: 2026-12-16

## Context

Two clients can press "book" on the same slot at the same moment, and a flaky network makes clients retry. An application-level "check then insert" lets both win.

## Decision

Slots and reservations live in PostgreSQL 16. A partial unique index allows only one `held` or `confirmed` reservation per slot; `(client_id, idempotency_key)` is unique, so a retried request finds the first result instead of creating a second one. Holds last 30 minutes (`hold_expires_at`); expired holds are released inside the same transaction that claims the slot. Confirm and cancel lock the reservation row (`FOR UPDATE`) and check ownership in the same statement. Overlapping availability windows are rejected by an exclusion constraint; role rules are composite foreign keys.

## Consequences

- Correctness does not depend on one API process: any number of instances can run.
- Tests prove it with real concurrent connections (12 connections racing one slot: exactly one wins), not mocks.
- Requires PostgreSQL (with `btree_gist`); there is no SQLite fallback.
- Migrations are reversible SQL pairs with checksums; see `docs/rollback.md`.
