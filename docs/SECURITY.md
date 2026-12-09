# Security and limits

**Not audited. Use only test tokens.** Rentave is not a substitute for tenancy law. Do not reuse a wallet that holds real funds.

The target security model is in [the spec](SPEC.md#20-security-and-threat-model). The repo must never contain private keys or passwords. Use a Foundry encrypted keystore for deployment. Invite keys travel in the URL fragment, never in the API, analytics or logs. On-chain addresses and amounts will be public; terms documents must not be posted to the chain.

The landlord’s browser keeps an AES-GCM encrypted invitation backup in IndexedDB, with a non-exportable browser key. The lease room only offers it for a still-proposed lease when the connected landlord is signed in. It does not sync across devices or protect against a compromised browser. If no full link or backup survives, the signer fixed on-chain cannot be replaced: cancel the unused lease and create a new one.

## Wallet sign-in

The app uses a Sign-In with Ethereum message for the configured app origin and Aevum Testnet. The challenge has a single-use nonce and expires after five minutes; the server verifies the wallet signature before issuing a session cookie. This is separate from test tUSD8 payment authorisation and does not move funds or grant allowances. Rentave never asks people to enter a recovery phrase or wallet private key.

If a wallet shows a security warning, cancel the request rather than ignoring it. The [read-only testnet replay](https://rentave-app.vercel.app/demo) requires no wallet. See the [release manifest](https://rentave-app.vercel.app/api/release) for the current web commit and contract addresses.

## Contract limits

- The fixed payout and only trusted forwarder are set at lease creation and vault deployment, respectively. There is no owner, upgrade, pause, payout-edit or token-rescue function. Direct transfers to the vault are not credited to a lease and cannot be recovered by this contract.
- Settlement verifies roles, amounts, and stored deadlines. A nonzero deduction commits to an itemized document hash; the contract cannot tell whether an item or its supporting evidence is true.
- At natural expiry the landlord must start move-out, as specified in §13.2. Permissionless silence finalization begins **after** the lease enters Ending. If the landlord never starts it, the deployed lifecycle as specified has no unilateral tenant exit at natural expiry. Default termination also starts the claim window.
- The tUSD8 issuer is outside the vault's control. If the token refuses a transfer, the transaction reverts and no lease state or payout changes; the vault has no bypass.
- Payment signatures bind the exact amount, vault, lease and action. For acceptance they also bind the exact terms hash. An invite signature binds a specific tenant address; treat the fragment key like a private invitation and never send it to the server.

## Private evidence and limits

- Only the authenticated landlord or tenant of the exact lease can view stored evidence. For a download, the server checks both the canonical manifest against the current vault commitment and the file's SHA-256. Pending uploads do not appear until a matching commitment is on-chain.
- A positive hosted deduction must match the staged manifest and itemised total. The contract cannot authenticate the contents of a file or prove damage. Zero deductions, a plain counter, and deadline finalisation do not require evidence uploads.
- Up to 3 JPEG, PNG, WebP or PDF files per record, 512 KiB each and 1 MiB total. Files are served as downloads, not executed or rendered inline. Storage and request limits are shared. The testnet service retains files for 90 days; keep a copy if you need them. The storage operator is trusted: access control is not end-to-end encryption or malware scanning. Do not upload identity documents or personally identifying material.
- The original testnet replay did not upload files, and its older hashes cannot be filled in retroactively with files that would change their digest.
