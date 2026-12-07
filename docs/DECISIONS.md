# Decisions

- **Canonical specification:** preserve the supplied `docs-SPEC.md` verbatim as `docs/SPEC.md` — all phases use the same source of truth.
- **Phase boundary:** only implement and verify setup and P0 contracts now — deployment must wait for the green contract gate and funded test wallets, and P1 must wait for deployed P0.
- **Submission sources (7 Dec 2026):** [QDay](https://qday.io/builder-challenge) and [DoraHacks](https://dorahacks.io/hackathon/qday/detail#starter-guide) agree on the Dec 11 08:00 UTC deadline, tUSD8 testnet flow, public repo, working deployment/demo and documentation; DoraHacks also marks the submission video as required, separate from the live finalist call on Dec 15 at 06:00 UTC.
- **Verified source:** DoraHacks asks for verifiable source; publish the exact deployed commit and explorer-linked addresses and transactions instead of trying explorer verification, which the starter kit documents as unavailable.
- **Faucet:** QDay's event page advertises a separate web faucet; the starter kit documents the participant Discord `/faucet` as once per account and address — confirm receipts/balances rather than assuming an amount or a second claim.
