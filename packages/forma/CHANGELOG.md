# Changelog

All notable changes to `@forma/ui`. Versions follow semantic versioning; while the version is below 1.0.0, a minor release (0.x.0) may contain breaking changes and lists them first.

## 0.2.0

### Breaking

- **Native touch targets are real boxes.** `Chip`, `Tabs`, `Input` and `Select` (trigger and options) are now at least the platform minimum tall themselves (44pt iOS, 48dp Android) instead of reaching it through `hitSlop`, which React Native never honours past the parent view. On Android, `Input`, `Select` and `Tabs` grow from 44 to 48dp; chips take 44/48 of vertical space with the pill drawn at 32 in the middle, and the remove button is a separate square.
- **Native sheets show a Close button.** `Dialog variant="sheet"` (and so `Select`'s option sheet) has a visible "Close" button in its header.
- **Native toasts announce once per platform.** iOS uses `announceForAccessibility`; Android relies on the toast's live region only.

### Added

- `Button` renders a link styled as a button when given `href` (or `as="a"`), with `target`, `rel`, `download`, `hrefLang` and `referrerPolicy`. A disabled or loading link drops its `href` and is `aria-disabled`.
- `EmptyState` and `ErrorState` take `headingLevel` (1–6, default 2). Native accepts it and keeps the header role.
- `Chip` and `Skeleton` (web) forward `className`, `style` and other attributes. `Skeleton` merges your `style` after its size styles.
- `Input` accepts `type="date" | "time" | "datetime-local"` (native: text entry with a numbers-and-punctuation keyboard).
- Native `FormaProvider` and `getTheme`/`getNativeTheme` accept every `Platform.OS` value: `macos` uses iOS targets, `windows` web targets. `toNativePlatform` and the `PlatformOS` type are exported.
- `@forma/ui/styles.layer.css`: the component styles inside `@layer forma`, for apps that order CSS with cascade layers.
- `@forma/ui/tokens.<brand>.css` (`reservation`, `pokedex`, `bookverse`): one brand's variables, for apps that use a single brand.
- Native `Dialog` closes on the VoiceOver escape gesture (`onAccessibilityEscape`).

### Fixed

- A reset loaded after Forma (Tailwind's preflight styles `[type='button']`) no longer erases button fills: the fill selector is more specific, so stylesheet order no longer matters.
- The toast action button's touch target is no longer clipped by its wrapper on native.
- `react-dom` is an optional peer dependency, so React Native apps do not need it.
- README: the native example type-checks (no `platform={Platform.OS}` on 0.1.x types), and the Server Components note no longer claims that every component can be rendered from a Server Component.

## 0.1.1

### Breaking (shipped in a patch release by mistake)

- **Native token shape:** in `@forma/ui/native/tokens`, raw minimum-target tokens (for example `tokens.reservation.light.component.button.minTarget`) changed from a number to `{ web, ios, android }`. Use `getTheme(brand, mode, platform)`, which resolves them to a number (the strictest, 48, without a platform). Code that read the raw number from `tokens` breaks; this should have been a minor release.

### Added

- Per-platform minimum targets: iOS 44pt, Android 48dp, web 44px (`getTheme(brand, mode, platform)`).
- `"use client"` is the first statement of both web bundles, so Next.js App Router Server Components can import `FormaProvider` and the components.
- `npm run pack:release`: reproducible tarball plus `.sha256`.

### Fixed

- A loading `Button` keeps full label contrast (spinner, `aria-busy` and `aria-disabled` show that it is busy).
- Dialog focus escape and restore, SSR-safe portal, z-index tokens, loading submit buttons, checkbox mixed state, Tabs stopping at the ends, focus ring fallback.
- Type declarations no longer reference `react/jsx-runtime`.

## 0.1.0

- First release: token compiler (CSS variables, JSON and typed React Native values from one source, three brands × light/dark), accessible web primitives (Button, IconButton, Input, Select, Checkbox, Tabs, Chip, Card, Dialog/Sheet, Toast, Progress, Skeleton, Empty/Error/Loading/Offline states), contrast checks for every component colour pairing.
