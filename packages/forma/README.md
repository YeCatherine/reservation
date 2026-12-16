# @forma/ui

Forma design tokens and accessible React primitives shared by the reservation, pokedex and bookverse apps. Built from `tokens/` and `src/`; component props shared by web and native live in `src/contracts`.

## Install (vendored tarball)

Copy the tarball **and** its `.sha256` file into `vendor/`, verify, then install:

```sh
(cd vendor && shasum -a 256 -c forma-ui-0.1.1.tgz.sha256) \
  && npm install ./vendor/forma-ui-0.1.1.tgz   # records "file:vendor/forma-ui-0.1.1.tgz"
```

Peer dependencies: `react` and `react-dom` >= 17 (tested with 17, 18 and 19).

## Use

```tsx
import '@forma/ui/tokens.css';
import '@forma/ui/styles.css';
import { Button, FormaProvider } from '@forma/ui';

<FormaProvider brand="reservation" mode="light">
  <Button onPress={save}>Save</Button>
</FormaProvider>;
```

Without `mode` the theme follows `prefers-color-scheme`.

**Next.js App Router:** the web bundle starts with `"use client"`, so Server Components (for example `app/layout.tsx`) can import and render `FormaProvider` and the components directly. Import the two CSS files in the root layout.

**React Native tokens:** `getTheme(brand, mode?, platform?)` from `@forma/ui/native/tokens`. Pass `Platform.OS` so minimum targets resolve to 44 (iOS), 48 (Android) or 44 (web); without a platform the strictest value (48) is used.

## Entry points

| Import                    | File                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `@forma/ui`               | `dist/web/index.js` (ESM) / `dist/web/index.cjs` (CJS), types in `dist/types`      |
| `@forma/ui/styles.css`    | component styles, reading only `--forma-*` variables                               |
| `@forma/ui/tokens.css`    | token variables per brand and mode                                                 |
| `@forma/ui/tokens.json`   | flat token values                                                                  |
| `@forma/ui/native/tokens` | typed React Native token module                                                    |
| `@forma/ui/dist/*`        | the same files by path, for resolvers that ignore `exports` (Jest 27, older Metro) |

The JavaScript is one bundled file per format with classic JSX (`React.createElement`): no `react/jsx-runtime` subpath and no relative imports, so React 17 and webpack 5 resolve it. Type declarations use `React.ReactElement`, which every `@types/react` from 17 to 19 has.

## Develop

```sh
npm -w @forma/ui run build                      # tokens + web bundle + .d.ts
npm -w @forma/ui test                           # tokens, contrast, components, build output
npm -w @forma/ui run pack:release -- <outDir>   # tarball + .sha256 (runs the build first)
```
