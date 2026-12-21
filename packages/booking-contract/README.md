# @reservation/booking-contract

The mount contract between the web app (the host, `src/remote/`) and the
booking micro-frontend (`packages/booking-remote`): `CONTRACT_VERSION`, the
`BookingProps` / `BookingHandle` / `BookingRemote` types and
`incompatibility()`, which the host uses to refuse a remote built for another
contract major. Both sides import it from here, so neither imports the
other's code for it. The rules for changing it are in
[packages/booking-remote/README.md](../booking-remote/README.md#contract-packagesbooking-contract-version-100).

```sh
npm -w @reservation/booking-contract test
npm -w @reservation/booking-contract run typecheck
```
