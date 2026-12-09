# Rentave

**Monthly rent. Protected reserves. Verifiable rental history.**

A landlord can accept monthly payments with a small reserve instead of a year of rent upfront. The tenant can see exactly what is held and how it is returned. Rent is forwarded immediately; rules and time windows govern the reserve.

Built for Aevum Builder Challenge #1. **Test tokens only. Not audited.** No real money moves. This is a payment tool, not a lender, eviction system or substitute for tenancy law.

- **Live app:** https://rentave-app.vercel.app
- **Source:** https://github.com/Daveboss123/rentave
- **Recorded lifecycle:** https://rentave-app.vercel.app/demo
- **On-chain evidence:** [ONCHAIN-EVIDENCE.md](ONCHAIN-EVIDENCE.md)
- **Submission checklist:** [docs/SUBMISSION.md](docs/SUBMISSION.md)
- **Implementation:** [Architecture](docs/ARCHITECTURE.md) · [Workflows](docs/WORKFLOWS.md) · [Security and limits](docs/SECURITY.md)

![Rentave lease room showing the closed Aevum Testnet sample, paid and reserve-covered rent periods, and zero reserve remaining](docs/media/lease-room-ra-0001.webp)

## Why it matters

Tenants are often asked for a year of rent up front and a deposit that is hard to trace at move-out. Rentave keeps the monthly payment predictable and puts the reserve in a small contract with readable rules, fixed deadlines and a public receipt for every movement.

1. The tenant signs once for the reserve and the first month. The landlord is paid immediately.
2. Each later month is one signed authorisation; the relayer pays gas and rent goes straight to the landlord's payout address.
3. If a month is missed, the landlord can claim exactly one month from the reserve after the grace period, opening a cure window.
4. At move-out the landlord proposes itemised deductions. The tenant accepts, counters, or the dispute timeout splits only the contested amount.

The reserve is a predefined buffer against a missed month. It is **not insurance**, does not guarantee recovery of every unpaid month, and does not automatically verify damage. A hash proves a list has not changed; it does not prove the list is true.

The Lagos example uses **₦400,000 per month** and an **₦800,000 reserve** to show how a tenancy could be structured. The recorded run uses **0.10 tUSD8 per rent period** and a **0.20 tUSD8 reserve** on Aevum Testnet. These are separate examples, not equivalent amounts. Rentave does not convert or transfer naira.

## QDay / Aevum

- Network: Aevum Testnet, chain ID **44005**
- RPC: `https://rpc-test.qday.info`
- Explorer: `https://explorer-test.qday.info`
- Settlement token: [tUSD8](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483), 6 decimals, test tokens only
- Compiler: Solidity 0.8.24, Shanghai EVM, legacy transactions only
- Logs are read in chunks below the 1,000-block limit; money is handled as `bigint`

## Deployed contracts

| Contract | Address | Deploy block |
| --- | --- | ---: |
| LeaseVault | [`0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4`](https://explorer-test.qday.info/address/0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4) | 5105127 |
| ERC2771Forwarder | [`0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f`](https://explorer-test.qday.info/address/0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f) | 5105126 |

The tables in [On-chain evidence](ONCHAIN-EVIDENCE.md) link the lease creation, acceptance, rent, reserve claim, top-up, move-out, deduction, dispute and settlement transactions, plus the simulated refusals. All listed receipts were re-checked over the public RPC and returned status `0x1`.

## Build and test

Use Node 22+, pnpm (pinned in `package.json`), GNU Make and Foundry. On Windows use WSL or a Git Bash setup that has GNU Make. From a fresh clone:

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
make check
```

`make check` builds the contracts, runs the Shanghai opcode and ABI checks, then runs local and public-RPC fork tests, web tests, workspace type checking and the production build. No wallets or funds are needed for the gate. Start an Aevum fork with `make fork` (chain `440050`); it does not broadcast to Aevum.

The contract gate exercises the full lease lifecycle with the real tUSD8 on a Forge fork. `make build` also checks that the exported ABIs in `packages/aevum/src/lease-abis.ts` match the compiled vault and forwarder. After changing their ABI, run `forge build` in `contracts/`, then `node tools/export-abis.mjs` at the repo root.

## Limitations

- Unaudited testnet software; test tokens have no value.
- Signed-in lease parties can download test evidence matching the on-chain fingerprint, including itemised deductions and attached JPEG, PNG, WebP or PDF files. Files and manifests are off-chain, limited to 3 files and 1 MiB total per record, and expire after 90 days. Do not upload real tenant data. The historical replay predates file uploads.
- There is no admin key, upgrade path, pause switch, arbitration service, automatic inspection or fiat conversion.
- The recorded demo is a completed testnet run, clearly labelled as a recording. The ordinary web wizard uses 30-day periods. A fresh live move-in needs two testnet wallets and tUSD8; the replay needs neither.

## Credits

Based on Aevum Starter Kit (MIT, PQA Labs). See [NOTICE.md](NOTICE.md) for upstream provenance and dependency licenses.
