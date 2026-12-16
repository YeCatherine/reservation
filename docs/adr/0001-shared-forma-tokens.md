# 0001. One token source for web, native and the other apps (Forma)

Status: Accepted · Date: 2026-12-16

## Context

Reservation, PokéDex and BookVerse each had their own colours, spacing and type, written by hand per platform. The web theme and a React Native theme would drift, and contrast was not checked anywhere.

## Decision

Tokens live once in `packages/forma` (`@forma/ui`). A compiler emits CSS custom properties, a JSON theme and a React Native theme for three brands from the same source; tests assert that the outputs agree and that text/background pairs meet WCAG AA. Accessible primitives (web) and adapters (native) are built on those tokens. Other apps consume a packed, versioned tarball (`npm pack`) vendored into their repo, not a registry.

## Consequences

- A colour change is one edit and is tested for contrast before any app sees it.
- Consumers pin a tarball version; upgrading is an explicit change in their lockfile, and rolling back is pointing at the previous tarball.
- No registry or publishing step is needed (and none is allowed in this project).
- The reservation web app still uses MUI with a theme derived from the same values; moving every screen to Forma primitives is not done.
