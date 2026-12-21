# @reservation/booking-remote

The client booking screen (`src/booking/BookVisit.tsx` in the app) built on its
own as a Module Federation remote. The app's `/book` page loads it at runtime
when it is built with `VITE_BOOKING_REMOTE_URL`, and falls back to its built-in
copy of the same screen otherwise.

## Contract (`packages/booking-contract`, version 1.0.0)

The remote exposes `./entry`, whose default export is:

| Field                                             | Meaning                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `contractVersion`                                 | semver of the mount contract it implements                                             |
| `remoteVersion`                                   | this package's version                                                                 |
| `mount(element, { apiUrl, colorMode, onError? })` | renders into `element` with its own React root; returns `{ update(props), unmount() }` |

The host accepts any remote whose contract major equals its own (`1.x`).
Breaking changes to the props or the handle raise the major.
React and ReactDOM are shared singletons (`^18.2.0`): the remote uses the host's copy.

## When the app uses its built-in booking instead

| Case                                                             | What the user sees                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| no answer within `VITE_BOOKING_REMOTE_TIMEOUT_MS` (default 4000) | built-in booking, status "the booking module did not answer in time" |
| `remoteEntry.js` or a chunk fails to load                        | built-in booking, "could not be loaded"                              |
| another contract major                                           | built-in booking, "not compatible with this version of the app"      |
| the remote throws while rendering                                | built-in booking, "could not be loaded"                              |
| rolled back on this device (inspector)                           | built-in booking, no message                                         |

Add `?inspect` to `/book` for the module inspector: it outlines the remote
boundary and shows the remote's version, contract, URL and load time, or why the
built-in copy is shown, with "Roll back to built-in booking" (kept in
localStorage) and "Use the remote again".

## Commands

```sh
npm -w @reservation/booking-remote run build        # dist/remoteEntry.js
npm -w @reservation/booking-remote run preview      # http://127.0.0.1:5110
npm -w @reservation/booking-contract test           # contract unit tests
npx playwright test -c playwright.remote.config.ts  # host + remote + API end to end
```

`npm run dev` here shows the remote on its own page (`index.html`).
