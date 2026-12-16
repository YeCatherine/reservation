# @forma/ui

Forma design tokens and accessible React primitives shared by the reservation, pokedex and bookverse apps. Built from `tokens/` and `src/`; component props shared by web and native live in `src/contracts`.

## Install (vendored tarball)

Copy the tarball **and** its `.sha256` file into `vendor/`, verify, then install:

```sh
(cd vendor && shasum -a 256 -c forma-ui-0.2.0.tgz.sha256) \
  && npm install ./vendor/forma-ui-0.2.0.tgz   # records "file:vendor/forma-ui-0.2.0.tgz"
```

Peer dependencies: `react` >= 17 (tested with 17, 18 and 19). `react-dom` >= 17 is needed for the web entry (`@forma/ui`) and `react-native` >= 0.73 for `@forma/ui/native`; both are marked optional so each platform installs only its own.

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

**Next.js App Router:** the web bundle starts with `"use client"`, so Server Components (for example `app/layout.tsx`) can import Forma. Props passed from a Server Component must be serialisable, so functions cannot cross:

| Server-safe from a Server Component                                                                                                  | Render from a Client Component                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `FormaProvider`, `Card`, `Progress`, `Skeleton`, `LoadingState`, `OfflineBanner`                                                     | `Tabs` (its child is a function)                                                                     |
| `EmptyState` (with an element as `action`), `ErrorState` without `onRetry`                                                           | `Dialog` (`onOpenChange`), `useToast`                                                                |
| `Button` with `href` and no `onPress`, static `Chip` (no `onPress`/`onRemove`)                                                       | anything with `onPress`, `onRemove`, `onRetry`, `onValueChange`, `onCheckedChange` or `onChangeText` |
| `Input` and `Select` with only `name`/`defaultValue` (e.g. a form posting to a Server Action); `Checkbox` with only `defaultChecked` | controlled `value`/`checked` with change handlers                                                    |

Import the CSS in the root layout.

**CSS:** `@forma/ui/tokens.css` has all three brands; `@forma/ui/tokens.<brand>.css` has one. `@forma/ui/styles.css` is unlayered and does not depend on load order against resets such as Tailwind's preflight. Apps that order CSS with cascade layers can import `@forma/ui/styles.layer.css` instead (the same rules in `@layer forma`) and declare where it goes, for example `@layer theme, base, forma, components, utilities;`.

**React Native components:** `@forma/ui/native` has the same components and props, rendered with React Native views:

```tsx
import { Button, FormaProvider } from '@forma/ui/native';

// platform defaults to Platform.OS (macos → iOS targets, windows → web targets).
<FormaProvider brand="pokedex">
  <Button onPress={save}>Save</Button>
</FormaProvider>;
```

- Each component sets its accessibility role, name (from `label` or its text) and state.
- `IconButton` uses `label` as its accessible name.
- `Input` and `Select` errors are announced and also exposed as the accessibility hint.
- Toasts are announced once: with `announceForAccessibility` on iOS and through a live region on Android (announcing both would make TalkBack read them twice).
- `Dialog` moves screen reader focus to its title. It closes on the system back action (Android), the VoiceOver escape gesture (iOS) and a tap on the overlay; sheets (including `Select`'s options) also show a visible Close button.
- Text follows the user's font size: scaling is allowed, there is no fixed `lineHeight`, and controls use `minHeight`.
- Touch areas reach 44pt on iOS and 48dp on Android. `Input`, `Select`, `Tabs` and `Chip` are at least that tall themselves (a chip draws its pill smaller inside a full-height target, and its remove button is a separate square). `Button` and `IconButton` may be drawn smaller and use `hitSlop` for the difference: touches outside the parent view never arrive, so leave that much space around them inside their parent.
- Without `mode`, the brand's default mode is used. `OfflineBanner` cannot detect connectivity on native, so pass `online` yourself, for example from `@react-native-community/netinfo`.

**React Native tokens:** `getTheme(brand, mode?, platform?)` from `@forma/ui/native/tokens`. Pass `Platform.OS` so minimum targets resolve to 44 (iOS), 48 (Android) or 44 (web); `macos` uses the iOS value and `windows` the web value, and any other value throws. Without a platform the strictest value (48) is used.

## Entry points

| Import                         | File                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `@forma/ui`                    | `dist/web/index.js` (ESM) / `dist/web/index.cjs` (CJS), types in `dist/types`      |
| `@forma/ui/styles.css`         | component styles, reading only `--forma-*` variables                               |
| `@forma/ui/styles.layer.css`   | the same styles inside `@layer forma`                                              |
| `@forma/ui/tokens.css`         | token variables per brand and mode                                                 |
| `@forma/ui/tokens.<brand>.css` | one brand's token variables                                                        |
| `@forma/ui/tokens.json`        | flat token values                                                                  |
| `@forma/ui/native`             | React Native components: `dist/native/index.js` (ESM, Metro) / `index.cjs` (Jest)  |
| `@forma/ui/native/tokens`      | typed React Native token module                                                    |
| `@forma/ui/dist/*`             | the same files by path, for resolvers that ignore `exports` (Jest 27, older Metro) |

The JavaScript is one bundled file per format with classic JSX (`React.createElement`): no `react/jsx-runtime` subpath and no relative imports, so React 17 and webpack 5 resolve it. Type declarations use `React.ReactElement`, which every `@types/react` from 17 to 19 has.

See [CHANGELOG.md](CHANGELOG.md) for changes between versions.

## Develop

```sh
npm -w @forma/ui run build                      # tokens + web + native bundles + .d.ts
npm -w @forma/ui test                           # Vitest (tokens, contrast, web, build), then Jest (native)
npm -w @forma/ui run test:native                # React Native components only (Jest, react-native preset)
npm -w @forma/ui run pack:release -- <outDir>   # tarball + .sha256 (runs the build first)
```
