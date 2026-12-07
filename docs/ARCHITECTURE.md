# Architecture

Status: scaffold. See [the spec](SPEC.md#11-system-architecture) for the full design.

The `web/` app and server routes share Aevum chain metadata, the tUSD8 ABI and log chunking in `packages/aevum/`. `contracts/` holds the payment state machine and forwarder deployment. The chain is the source of truth for amounts and lease state, while server storage will hold private documents and a rebuildable event index. The keeper will advance elapsed windows, not control the reserve.

Only Aevum Testnet is a settlement target. The separate local fork uses chain ID `440050` for development and testing.
