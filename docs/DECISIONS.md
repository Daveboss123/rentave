# Decisions

- **Canonical specification:** preserve the supplied `docs-SPEC.md` verbatim as `docs/SPEC.md` — all phases use the same source of truth.
- **Phase boundary:** only implement and verify setup and P0 contracts now — deployment must wait for the green contract gate and funded test wallets, and P1 must wait for deployed P0.
- **Submission sources (7 Dec 2026):** [QDay](https://qday.io/builder-challenge) and [DoraHacks](https://dorahacks.io/hackathon/qday/detail#starter-guide) agree on the Dec 11 08:00 UTC deadline, tUSD8 testnet flow, public repo, working deployment/demo and documentation; DoraHacks also marks the submission video as required, separate from the live finalist call on Dec 15 at 06:00 UTC.
- **Verified source:** DoraHacks asks for verifiable source; publish the exact deployed commit and explorer-linked addresses and transactions instead of trying explorer verification, which the starter kit documents as unavailable.
- **Faucet:** QDay's event page advertises a separate web faucet; the starter kit documents the participant Discord `/faucet` as once per account and address — confirm receipts/balances rather than assuming an amount or a second claim.
- **Signing domains:** use `LeaseVault` and `LeaseVaultForwarder`, version `1`, for invite claims and forwarding — changing the app name must not invalidate signatures.
- **Time boundaries:** allow rent one calendar period ahead; claim at or after due plus grace; allow responses and split confirmation through their deadline, then allow permissionless finalization after it — there is no second in which both outcomes are valid.
- **Cure:** start the clock at the first outstanding reserve deficit and clear it only on full restoration — additional claims or partial top-ups cannot reset it.
- **Deductions:** a positive proposal needs a nonzero item hash and is immutable; a counter conceding the full proposal closes immediately — there is no amount to contest.
- **Move-out clock:** entering Ending begins the claim window; recording a default move-out checklist never restarts it — the natural-end path still requires landlord initiation as specified in §13.2.
- **Timeout rounding:** split any odd base unit to the tenant — the landlord receives `contested / 2`, and no dust stays in custody.
- **Lease views:** dashboard tenant indexing happens on acceptance only; unscheduled dates are zero and active `nextDue` returns a separate found flag — declined or unwanted invites do not fill a tenant's dashboard.
- **Immutable P0:** no dormant autopay or payout-change permissions — P1 contract features will need a separately versioned deployment for new leases, not an upgrade or a migration of existing reserves.
- **Real tUSD8 fork:** confirmed six decimals, `tUSD8` version `2` on chain `44005`, signed `receiveWithAuthorization`, `permit` with nonce replay protection, and `cancelAuthorization(address,bytes32,uint8,bytes32,bytes32)` — cancellation makes the nonce unusable, and a fresh salt allows re-signing.
- **Forwarded reverts:** a valid forward request can still fail vault rules; OpenZeppelin returns `FailedCall` for those reverts — relay preflight must also simulate the vault with the verified logical caller to show precise error text.
- **Throwaway wallets:** fresh keys are generated directly into Foundry's encrypted keystores instead of exporting a key just to re-import it — only public addresses are shared; externally supplied keys would be imported with `cast wallet import --interactive`.
- **Live lifecycle evidence:** use a small sample with three real two-minute periods and record forbidden actions as checked `eth_call` reverts pinned to live blocks — demonstrates guards without burning test gas on known failures.
