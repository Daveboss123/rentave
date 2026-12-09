# Rentave

**Monthly rent. Protected reserves. Verifiable rental history.**

Rentave helps landlords and tenants agree to monthly rent, keep the reserve out of either party’s wallet, and see where every payment went.

**[Open the live app](https://rentave-app.vercel.app/app).** Choose **I’m a landlord** to create a lease or **I’m a tenant** to open an invitation. Use an Aevum Testnet wallet to sign. No local setup needed.

Just looking? Choose **Try demo** in the app to step through both roles in a real testnet lease. The walkthrough needs no wallet and sends no new transactions. [Full recorded replay](https://rentave-app.vercel.app/demo) · [On-chain receipts](ONCHAIN-EVIDENCE.md)

Built for **QDay Aevum Builder Challenge #1**. Test tokens only. Not audited.

## The problem

A year of rent upfront is a lot to ask of someone who’s trying to move in. But a landlord who accepts monthly rent still needs a plan for a missed payment. Rentave gives both sides a buffer with rules they can read before they sign.

## How it works

1. **Move in.** The landlord writes the agreement and sends an invitation. The tenant signs once for the first month’s rent plus the agreed reserve. The rent goes straight to the landlord; only the reserve stays in the vault.
2. **Pay monthly.** Each payment leaves a receipt. After the grace period, the landlord can claim an eligible missed payment if the reserve can cover it. The tenant can then top the reserve back up.
3. **Settle at move-out.** The landlord can propose itemised deductions. The tenant can accept or counter. If they counter, the undisputed money is released right away and only the disputed amount stays locked.

![Closed Rentave lease showing two paid rent periods, one covered by the reserve, and zero reserve remaining](docs/media/lease-room-ra-0001.webp)

*This is [lease RA-0001](https://rentave-app.vercel.app/app/leases/1), the completed Lagos testnet run. The replay uses 0.10 tUSD8 rent and a 0.20 tUSD8 reserve, with links to all 11 recorded transactions. It does not send new payments.*

## How Rentave uses Aevum

- **tUSD8 moves the money.** First rent, monthly payments, reserve top-ups and move-out settlements all use the test stablecoin on **Aevum Testnet (44005)**.
- **The LeaseVault contract enforces the agreement.** It keeps the reserve separate from rent, tracks which periods are paid, and applies the agreed rules for missed payments and move-out.
- **Wallet signatures replace personal gas payments.** Tenants sign an exact tUSD8 payment authorisation (**EIP-3009**). Supported lease actions, including creation and move-out, are signed and sent through the **ERC-2771** forwarder. Rentave’s relayer submits the transactions and pays the network fee in test tQDAY.
- **Aevum RPC and Explorer provide the receipts.** Starter-kit helpers supply chain configuration and signing data. Rentave reads lease state and transaction events over HTTPS and links to the actual Explorer receipts. The contracts target Shanghai, and the relay sends legacy transactions.

### Deployed contracts

| Contract | Aevum Testnet address |
| --- | --- |
| LeaseVault | [`0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4`](https://explorer-test.qday.info/address/0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4) |
| ERC-2771 forwarder | [`0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f`](https://explorer-test.qday.info/address/0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f) |
| tUSD8 test token | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

[Deployment receipts and contract source](ONCHAIN-EVIDENCE.md) · [Active web release](https://rentave-app.vercel.app/api/release) · [Architecture](docs/ARCHITECTURE.md) · [Submission checklist](docs/SUBMISSION.md)

## What it doesn’t do

The reserve is a buffer, not insurance or guaranteed rent. You can check whether an evidence file has changed since it was recorded, but that doesn’t prove the damage happened. Private test evidence expires after 90 days; don’t upload real tenant data. Naira prices on the homepage are illustrations, not conversions or a way to pay in naira. See [Security and limits](docs/SECURITY.md).

## Build and test

<details>
<summary>Optional developer setup — skip this if you’re using the live app</summary>

To run the source locally, you’ll need Node.js 22+ and pnpm:

```sh
git clone --recurse-submodules https://github.com/Daveboss123/rentave.git
cd rentave
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). To send testnet actions from your local app, copy [`.env.example`](.env.example) to `web/.env.local` and configure a testnet relayer.

With GNU Make and Foundry installed, run `make check` to test the contracts and web app, including the Aevum tUSD8 fork and production build. No wallet or funds are needed to run these checks.

</details>

Based on the **Aevum Starter Kit** (MIT, PQA Labs). See [NOTICE.md](NOTICE.md) for credits and licences.
