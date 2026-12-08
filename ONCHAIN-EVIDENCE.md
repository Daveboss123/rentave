# On-chain evidence

Network: **Aevum Testnet (44005)**. Settlement token: [tUSD8](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483). Test tokens only. Not audited.

## Deployment

Exact deployed source commit: `d7699f80e5a278f2432a09f82a9545e832c27c9b`. Build: Solidity 0.8.24, Shanghai, OpenZeppelin Contracts 5.1.0. The public addresses and vault deployment block are also in [`deployments/aevum.json`](deployments/aevum.json). Source is under [`contracts/`](contracts/); explorer source verification was not attempted.

| Contract | Address | Block | Successful legacy transaction |
| --- | --- | ---: | --- |
| LeaseVault | [`0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4`](https://explorer-test.qday.info/address/0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4) | 5105127 | [Receipt](https://explorer-test.qday.info/tx/0xfad656133f7c844efd93c55a6a4f42c01bae1d28f10cce66a6fadd16640ae1c9) |
| ERC2771Forwarder | [`0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f`](https://explorer-test.qday.info/address/0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f) | 5105126 | [Receipt](https://explorer-test.qday.info/tx/0x5cee1d233cbc8ee47a9b66a7056c54510363a8d0b754f5f2d15ca1117094f356) |

Independently checked both receipts, runtime code, and the vault's immutable token and forwarder bindings over the Aevum HTTPS RPC.

## Web app

- **Live app:** <https://rentave-app.vercel.app>
- **Recorded demo (replays the receipts below):** <https://rentave-app.vercel.app/demo>
- **Source:** <https://github.com/Daveboss123/rentave> at web deployment commit `ad0c806cb6e7ae6b269cb7cd16f8307bfd10b907`

The homepage’s Lagos example uses naira for illustration. Lease 1 and the receipts below use exact tUSD8 test-token amounts; no exchange rate or conversion links the two.

The product and repository were renamed from Rent Vault to Rentave after the contracts were deployed. The contracts above still come from commit `d7699f80e5a278f2432a09f82a9545e832c27c9b`; their addresses, bytecode and deployment blocks did not change. The rename only affects off-chain names: site copy, document hash domains (`rentave-checklist-v1`, `rentave-deductions-v1`) and the shared storage namespace. The old Vercel project hostnames redirect to the canonical host.

<!-- aevum-lifecycle:start -->

## Live lease lifecycle

**Sample lease 1** on Aevum Testnet · evidence runner commit `516d7908ec8beda18e5b032d8ed4d74ce44f2989`.

Continued the same lease from confirmed receipts at 2026-12-07T12:06:06.164Z (`0c9b869dc99789bca6ee6c6df605061d53b336fe`). No funding or rent transaction was repeated.

Three two-minute rent periods. The tenant and landlord both had zero tQDAY before and after the run. The first transfer funded the tenant with 0.50 tUSD8; the relayer submitted every lease action as a successful legacy transaction.

| Action | Block | Transaction |
| --- | ---: | --- |
| Fund sample tenant (0.50 tUSD8) | 5106434 | [Receipt](https://explorer-test.qday.info/tx/0x240ebf69d762fa87f3d67b471bf6391b54a786e6016df33f8eced48d1cca1a49) |
| Create invite lease | 5106443 | [Receipt](https://explorer-test.qday.info/tx/0x5e8a5513c69fb0f3398c85d36b800b36e34419ca3b8598607a5a11b9821ef59a) |
| Accept, fund reserve, pay first rent | 5106450 | [Receipt](https://explorer-test.qday.info/tx/0x34f44785d37b01d913f57929a118d793d577c85f2b1684735742814b1e9c71fb) |
| Pay second rent | 5106455 | [Receipt](https://explorer-test.qday.info/tx/0xfabde8782b04b3e9bbda5bb0f001dafb9c73afb7a05b597478ad12af815e986f) |
| Cover missed rent from reserve | 5109828 | [Receipt](https://explorer-test.qday.info/tx/0x73dc2f99b56361fed1b051c71cbdacad3f9c79bf6c12e0ec4baf386f1be9ef17) |
| Restore the reserve | 5109834 | [Receipt](https://explorer-test.qday.info/tx/0x53d5c03cc29338ebb5f98eaf0b156926d5cbf4306ea605d3808a621a18f13168) |
| Start move-out | 5109841 | [Receipt](https://explorer-test.qday.info/tx/0x6e596b3ff0f883b9c58b63dccd320bf4994122cd46baee19d7837ae7e13a61c2) |
| Propose itemized deductions | 5109848 | [Receipt](https://explorer-test.qday.info/tx/0xf6b26d592e9dcc9bb848fce626dba985a005c7ece85f60fec641162707c3339a) |
| Counter; release the uncontested reserve | 5109855 | [Receipt](https://explorer-test.qday.info/tx/0xfb54072294e5b0aa9562494722dbf9b7fde8f58ad9c2431b91f40e9e5965dbcc) |
| Propose a split of the disputed amount | 5109863 | [Receipt](https://explorer-test.qday.info/tx/0x3522eea1148462524f072d53fa1f53cdc0939bb1b996f7f3310eabe9883c5afd) |
| Confirm split and close lease | 5109870 | [Receipt](https://explorer-test.qday.info/tx/0xb785d58adf3a106905528f0b75d57673434b2d2778a5ebc30c06f3520e24be34) |

The landlord received 0.30 tUSD8 in rent (including one reserve claim) and 0.05 tUSD8 in deductions. The tenant kept 0.15 tUSD8 after the settlement. The lease is **Closed** with zero reserve and zero contested funds.

Every transaction above was re-checked over `https://rpc-test.qday.info` and returned status `0x1`. These are testnet receipts: they prove the transactions ran and what the contract emitted, not that the underlying tenancy was real.

### Evidence limits

- The move-out deduction hash commits to an itemised list. It proves the list has not changed; it does not prove the damage happened or that the amount is fair.
- The list itself is not uploaded anywhere. It lives in the proposing browser and is shared by copying it, so a reader of the chain alone can verify the fingerprint but not the content.
- The reserve covers at most the predefined target. It is protection against a missed month, not insurance, and it does not guarantee recovery of every unpaid month.

### Refusals on live state

Each refusal was simulated against the live vault at the recorded block. The runner checked the revert and did not broadcast known-failing transactions.

| Attempt | Refusal | Block |
| --- | --- | ---: |
| Claim before grace ends | `TooEarly` | 5106457 |
| Tenant tries to claim rent | `NotLandlord` | 5106458 |
| Claim a paid period | `PeriodAlreadySettled` | 5106458 |
| Replay signed rent payment | `PeriodAlreadySettled` | 5106459 |
| Landlord tries to change payout alone | `No payout-change entry point` | 5106460 |
| Claim the same missed period again | `PeriodAlreadySettled` | 5109828 |
| Finalize before the tenant can respond | `WindowNotElapsed` | 5109848 |
| Finalize before the dispute timeout | `WindowNotElapsed` | 5109855 |

<!-- aevum-lifecycle:end -->
