# @forma/ui

The Forma design system: design tokens and accessible React primitives shared by the reservation, pokedex and bookverse apps. The packaged files are built from `tokens/` and `src/`. Component props shared by web and native are defined in `src/contracts`.

## Install (vendored tarball)

```sh
cp forma-ui-0.1.0.tgz vendor/
npm install ./vendor/forma-ui-0.1.0.tgz   # writes "file:vendor/forma-ui-0.1.0.tgz"
shasum -a 256 -c vendor/forma-ui-0.1.0.tgz.sha256
```

Peer dependencies are `react` and `react-dom` version 17 or later.

## Use

```tsx
import '@forma/ui/tokens.css';
import '@forma/ui/styles.css';
import { Button, FormaProvider } from '@forma/ui';

<FormaProvider brand="reservation" mode="light">
  <Button onPress={save}>Save</Button>
</FormaProvider>;
```

If you leave out `mode`, the theme follows `prefers-color-scheme`. Tokens are also available as:

- `@forma/ui/tokens.json`, a flat list;
- `@forma/ui/native/tokens`, a typed React Native module.

## Entry points

| Import                 | File                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@forma/ui`            | `dist/web/index.js` (ESM) or `dist/web/index.cjs` (CJS), types in `dist/types`                                                                          |
| `@forma/ui/styles.css` | component styles; they read only `--forma-*` variables                                                                                                  |
| `@forma/ui/tokens.css` | the token variables for each brand and mode                                                                                                             |
| `@forma/ui/dist/*`     | the same files by path. Use this with resolvers that ignore `exports`, such as Jest 27 (CRA 5) and older Metro: for example `@forma/ui/dist/styles.css` |

The JavaScript is one bundled file per format and uses classic JSX (`React.createElement`). This means it needs no `react/jsx-runtime` subpath and no fully specified relative imports, so React 17 and webpack 5 resolve it.

## Develop

```sh
npm -w @forma/ui run build   # tokens + web bundle + .d.ts
npm -w @forma/ui test        # tokens, contrast, components (axe, keyboard)
npm -w @forma/ui pack        # runs the build first (prepack)
```
