# 0005. Node 24 LTS and Playwright 1.66

Status: Accepted · Date: 2026-12-16

## Context

The project was pinned to Node 18 (end of life). Firefox from Playwright 1.49 and 1.61 would not start on the current macOS, so the browser matrix could not run Firefox.

## Decision

Pin Node 24.14.1 in `.nvmrc` and move Playwright to 1.66 (Firefox 162). Type-only imports where Node 24 strips TypeScript types.

## Consequences

- All three engines run in the matrix (60 tests).
- Contributors need Node 24; `nvm use` picks it up.
- Rolling back means reverting the whole commit (`f77af25`): Playwright 1.66 does not run on Node 18.
