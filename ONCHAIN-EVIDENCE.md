# On-chain evidence

Network: **Aevum Testnet (44005)**. Settlement token: [tUSD8](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483). Test tokens only. Not audited.

## Deployment

Exact deployed source commit: `d7699f80e5a278f2432a09f82a9545e832c27c9b`. Build: Solidity 0.8.24, Shanghai, OpenZeppelin Contracts 5.1.0. The public addresses and vault deployment block are also in [`deployments/aevum.json`](deployments/aevum.json). Source is under [`contracts/`](contracts/); explorer source verification was not attempted.

| Contract | Address | Block | Successful legacy transaction |
| --- | --- | ---: | --- |
| LeaseVault | [`0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4`](https://explorer-test.qday.info/address/0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4) | 5105127 | [Receipt](https://explorer-test.qday.info/tx/0xfad656133f7c844efd93c55a6a4f42c01bae1d28f10cce66a6fadd16640ae1c9) |
| ERC2771Forwarder | [`0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f`](https://explorer-test.qday.info/address/0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f) | 5105126 | [Receipt](https://explorer-test.qday.info/tx/0x5cee1d233cbc8ee47a9b66a7056c54510363a8d0b754f5f2d15ca1117094f356) |

Independently checked both receipts, runtime code, and the vault's immutable token and forwarder bindings over the Aevum HTTPS RPC.

<!-- aevum-lifecycle:start -->

## Live lease lifecycle

No lifecycle run has been recorded yet. The deployment receipts above are live; the earlier fork tests are not live settlement evidence.

<!-- aevum-lifecycle:end -->
