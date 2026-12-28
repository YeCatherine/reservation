# 0003. REST with an OpenAPI 3.1 contract and a generated client

Status: Accepted · Date: 2026-12-16

## Context

The web app talked to a Mirage mock with hand-written shapes. The plan asks for NestJS REST endpoints with validation and typed clients.

## Decision

NestJS serves the endpoints (10 when this was decided, 12 since). `src/http/openapi.ts` is the single contract: requests are validated against it with Ajv (strict mode), every response in the test suite is checked against it, and TypeScript types for `openapi-fetch` are generated from it (`npm -w @reservation/api run api:types`). A test fails when the committed client types are stale. Sessions are HMAC-signed bearer tokens; demo sign-in by handle exists only when `DEMO_LOGIN=true` and is refused in production.

## Consequences

- Contract drift fails tests rather than reaching users.
- Demo sign-in is not real authentication; a real identity provider is still to be chosen.
- The web app's first pages ran on the Mirage mock until 2026-12-27. They are removed now: every page uses this API.
