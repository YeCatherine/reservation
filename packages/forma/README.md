# @forma/ui

Forma design tokens and accessible React primitives shared by the reservation, pokedex and bookverse apps. Built from `tokens/` and `src/`; component props shared by web and native live in `src/contracts`.

## Install (vendored tarball)

Copy the tarball **and** its `.sha256` file into `vendor/`, verify, then install:

```sh
(cd vendor && shasum -a 256 -c forma-ui-0.2.0.tgz.sha256) \
  && npm install ./vendor/forma-ui-0.2.0.tgz   # records "file:vendor/forma-ui-0.2.0.tgz"
```

Peer dependencies: `react` and `react-dom` >= 17 (tested with 17, 18 and 19). `react-native` >= 0.73 is an optional peer, needed only for `@forma/ui/native`.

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

**React Native components:** `@forma/ui/native` has the same components and props, rendered with React Native views:

```tsx
import { Platform } from 'react-native';
import { Button, FormaProvider } from '@forma/ui/native';

<FormaProvider brand="pokedex" platform={Platform.OS}>
  <Button onPress={save}>Save</Button>
</FormaProvider>;
```

- Each component sets its accessibility role, name (from `label` or its text) and state.
- `IconButton` uses `label` as its accessible name.
- `Input` and `Select` errors are announced and also exposed as the accessibility hint.
- Toasts are announced with `announceForAccessibility` and live regions.
- `Dialog` moves screen reader focus to its title and closes on the system back action.
- Text follows the user's font size: scaling is allowed, there is no fixed `lineHeight`, and controls use `minHeight`.
- Touch areas reach 44pt on iOS and 48dp on Android. When a control is drawn smaller, `hitSlop` makes up the difference, so leave that much space around it.
- Without `mode`, the brand's default mode is used. `OfflineBanner` cannot detect connectivity on native, so pass `online` yourself, for example from `@react-native-community/netinfo`.

**React Native tokens:** `getTheme(brand, mode?, platform?)` from `@forma/ui/native/tokens`. Pass `Platform.OS` so minimum targets resolve to 44 (iOS), 48 (Android) or 44 (web); without a platform the strictest value (48) is used.

## Entry points

| Import                    | File                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `@forma/ui`               | `dist/web/index.js` (ESM) / `dist/web/index.cjs` (CJS), types in `dist/types`      |
| `@forma/ui/styles.css`    | component styles, reading only `--forma-*` variables                               |
| `@forma/ui/tokens.css`    | token variables per brand and mode                                                 |
| `@forma/ui/tokens.json`   | flat token values                                                                  |
| `@forma/ui/native`        | React Native components: `dist/native/index.js` (ESM, Metro) / `index.cjs` (Jest)  |
| `@forma/ui/native/tokens` | typed React Native token module                                                    |
| `@forma/ui/dist/*`        | the same files by path, for resolvers that ignore `exports` (Jest 27, older Metro) |

The JavaScript is one bundled file per format with classic JSX (`React.createElement`): no `react/jsx-runtime` subpath and no relative imports, so React 17 and webpack 5 resolve it. Type declarations use `React.ReactElement`, which every `@types/react` from 17 to 19 has.

## Develop

```sh
npm -w @forma/ui run build                      # tokens + web + native bundles + .d.ts
npm -w @forma/ui test                           # Vitest (tokens, contrast, web, build), then Jest (native)
npm -w @forma/ui run test:native                # React Native components only (Jest, react-native preset)
npm -w @forma/ui run pack:release -- <outDir>   # tarball + .sha256 (runs the build first)
```
