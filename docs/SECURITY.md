# Security and limits

**Not audited. Use only test tokens.** Rentave is not a substitute for tenancy law. Do not reuse a wallet that holds real funds.

The target security model is in [the spec](SPEC.md#20-security-and-threat-model). The repo must never contain private keys or passwords. Use a Foundry encrypted keystore for deployment. Invite keys travel in the URL fragment, never in the API, analytics or logs. On-chain addresses and amounts will be public; terms documents must not be posted to the chain.

The landlord’s browser keeps an AES-GCM encrypted invitation backup in IndexedDB, with a non-exportable browser key. The lease room only offers it for a still-proposed lease when the connected landlord is signed in. It does not sync across devices or protect against a compromised browser. If no full link or backup survives, the signer fixed on-chain cannot be replaced: cancel the unused lease and create a new one.

## Contract limits

- The fixed payout and only trusted forwarder are set at lease creation and vault deployment, respectively. There is no owner, upgrade, pause, payout-edit or token-rescue function. Direct transfers to the vault are not credited to a lease and cannot be recovered by this contract.
- Settlement verifies roles, amounts, and stored deadlines. A nonzero deduction commits to an itemized document hash; the contract cannot tell whether an item or its supporting evidence is true.
- At natural expiry the landlord must start move-out, as specified in §13.2. Permissionless silence finalization begins **after** the lease enters Ending. If the landlord never starts it, the deployed lifecycle as specified has no unilateral tenant exit at natural expiry. Default termination also starts the claim window.
- The tUSD8 issuer is outside the vault's control. If the token refuses a transfer, the transaction reverts and no lease state or payout changes; the vault has no bypass.
- Payment signatures bind the exact amount, vault, lease and action. For acceptance they also bind the exact terms hash. An invite signature binds a specific tenant address; treat the fragment key like a private invitation and never send it to the server.
