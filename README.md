# Rent Vault

**Rent, paid monthly. Protected both ways.** A landlord can accept monthly payments with a small reserve instead of a year of rent upfront. The tenant can see exactly what is held and how it is returned. Rent is forwarded immediately; rules and time windows govern the reserve.

Built for Aevum Builder Challenge #1. **Test tokens only. Not audited.** No real money moves. This is a payment tool, not a lender, eviction system or substitute for tenancy law.

## Build and test

Use Node 22+, pnpm (pinned in `package.json`), GNU Make and Foundry. On Windows use WSL or a Git Bash setup that has GNU Make. From a fresh clone:

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
make check
```

`make check` builds the contracts, runs the Shanghai opcode scan, runs local and public-RPC fork tests, then checks and builds the web workspace. No wallets or funds are needed for the gate. Start an Aevum fork with `make fork` (chain `440050`); it does not broadcast to Aevum.

The [product specification](docs/SPEC.md) and [build log](PROGRESS.md) describe the current scope and status. Live deployment and transaction records will be published in [On-chain evidence](ONCHAIN-EVIDENCE.md).

## Credits

Based on Aevum Starter Kit (MIT, PQA Labs). See [NOTICE.md](NOTICE.md) for upstream provenance and dependency licenses.
