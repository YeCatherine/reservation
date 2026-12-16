# 0004. Store instants, show local time

Status: Accepted · Date: 2026-12-16

## Context

The original app stored "08:30 - 08:45" strings and labelled them UTC while showing Pacific time, so bookings moved when the viewer changed zone.

## Decision

The database stores `timestamptz` instants plus the IANA zone a window was entered in. The UI converts with dayjs timezone helpers in `src/utils/zonedTime.ts`, which are tested across DST gaps and repeated hours. Each booking shows the UTC offset it was made in.

## Consequences

- A slot keeps its real time in every zone (tested in the browser for Pacific and Eastern).
- The mock API still returns its old string shape; it goes away with R17.
