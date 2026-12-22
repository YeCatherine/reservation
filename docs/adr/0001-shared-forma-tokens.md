# 0001. One token source for web, native and the other apps (Forma)

Status: Accepted · Date: 2026-12-16

## Context

Reservation, PokéDex and BookVerse each had their own colours, spacing and type, written by hand per platform. The web theme and a React Native theme would drift, and contrast was not checked anywhere.

## Decision

Tokens live once in the Forma design system (`@forma/ui`; until 2026-12-21 a copy lived in this repo as `packages/forma`, see Update below). A compiler emits CSS custom properties, a JSON theme and a React Native theme for three brands from the same source; tests assert that the outputs agree and that text/background pairs meet WCAG AA. Accessible primitives (web) and adapters (native) are built on those tokens. Other apps consume a packed, versioned tarball (`npm pack`) vendored into their repo, not a registry.

## Consequences

- A colour change is one edit and is tested for contrast before any app sees it.
- Consumers pin a tarball version; upgrading is an explicit change in their lockfile, and rolling back is pointing at the previous tarball.
- No registry or publishing step is needed (and none is allowed in this project).
- The reservation web app still uses MUI, but its palette is built from Forma: primary, text and background roles come from Forma's reservation theme (`tokens.json` of the installed package) and the tint ramps from its cobalt and slate primitives. Unit tests (`getLPTheme.test.ts`, `forma.test.ts`) fail if they drift. (Until 2026-12-19 the web palette was a hand-written teal that did not match Forma; this bullet wrongly said otherwise.) Moving every screen to Forma primitives is not done.

## Update, 2026-12-21: one copy, installed by both apps

The in-repo `packages/forma` had drifted from the standalone design system (it lacked, for example, the shadcn/ui registry). It is removed. The web app now installs the same packed build as the native app (`@forma/ui` 0.2.0, `mobile/vendor/forma-ui-0.2.0.tgz`), pinned by the sha512 integrity in both lockfiles, and a workspace test checks that both apps point at one tarball with one checksum. The package publishes semantic roles at run time but its primitive colour ramps only as type declarations, so the web theme keeps the two ramps it uses (cobalt, neutral) in `src/components/ui/components/forma.ts`, and `forma.test.ts` compares them with the installed package.
