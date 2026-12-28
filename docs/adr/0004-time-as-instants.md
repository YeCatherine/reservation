# 0004. Store instants, show local time

Status: Accepted · Date: 2026-12-16

## Context

The original app stored "08:30 - 08:45" strings and labelled them UTC while showing Pacific time, so bookings moved when the viewer changed zone.

## Decision

The database stores `timestamptz` instants plus the IANA zone a window was entered in. The UI converts with dayjs in the viewer's profile zone, named on screen. Week placement is in `packages/core/src/schedule/placement.ts`, tested across daylight-saving changes.

## Consequences

- A slot keeps its real time in every zone (tested in the browser for Pacific and Eastern).
- The mock API that returned the old strings was removed on 2026-12-27, with the pages that used it.
