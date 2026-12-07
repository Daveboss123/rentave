# Architecture

Status: the contract layer is implemented; web and service integration are pending. See [the spec](SPEC.md#11-system-architecture) for the full design.

The `web/` app and server routes share Aevum chain metadata, the tUSD8 ABI and log chunking in `packages/aevum/`. `contracts/` holds the payment state machine and forwarder deployment. The chain is the source of truth for amounts and lease state, while server storage will hold private documents and a rebuildable event index. The keeper will advance elapsed windows, not control the reserve.

Only Aevum Testnet is a settlement target. The separate local fork uses chain ID `440050` for development and testing.

## Contract boundary

`LeaseVault` holds the reserve, binds signed token payments to a lease and forwards rent in the same transaction. Only the disputed portion remains in custody after a counter. `ERC2771Forwarder` handles signed actions such as creating a lease or proposing deductions; a relayer's address is not given landlord or tenant authority. Both addresses and the deploy block will be recorded after testnet deployment. The contracts cannot be upgraded.
