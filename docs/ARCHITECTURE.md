# Architecture in production

Rentave settles only on **Aevum Testnet (44005)**. The web app is [rentave-app.vercel.app](https://rentave-app.vercel.app); [`deployments/aevum.json`](../deployments/aevum.json) pins the contracts and [on-chain evidence](../ONCHAIN-EVIDENCE.md) pins their source. [SPEC.md](SPEC.md) is the original blueprint; [SUBMISSION.md](SUBMISSION.md) identifies differences in the shipped build.

```text
Browser + injected wallet
  ├─ HTTPS reads → Aevum RPC → LeaseVault, forwarder, tUSD8
  └─ Signed requests / authenticated documents → web/src/app/api/
       ├─ Guarded legacy relay → Aevum Testnet
       ├─ Session, evidence, limits and share controls → scoped Upstash Redis
       └─ Private terms and rebuildable events → Redis, or Supabase if configured
```

| Boundary | What it owns |
| --- | --- |
| `contracts/` | Lease state, amounts, reserve custody, immutable payout, time windows and final settlement. EIP-3009 nonces bind exact token payments to a lease and action. The trusted ERC-2771 forwarder handles supported signed non-payment actions. |
| `packages/aevum/` | Chain configuration, ABI exports, token and typed-data helpers. The production build is Shanghai-safe and uses HTTPS and legacy transactions. |
| `web/src/lib/` and `web/src/components/` | Wallet switching, agreement verification, document encryption for invites, amount previews, sending actions and checking receipts. Due dates are derived from the recorded schedule; activity loads separately. |
| `web/src/server/` | Wallet challenge/session, authenticated terms and evidence, allowlisted transaction relay, shared rate/fee limits, read-only share links, and event cache. Local development uses a filesystem store. |
| `scripts/` and `keeper/` | Evidence runner and operational documentation. The protected keeper can index events and finalise elapsed windows; users can still finalise permissionlessly. No autopay keeper or periodic production schedule is established by this repo. |

## Evidence and access

Terms are canonical JSON bound to the lease `termsHash`. Invite previews are encrypted with the browser-held fragment key. Evidence files are separate: an authenticated party stages a manifest and files, the browser and server calculate the same digest, and the vault records the digest rather than the files. Reads verify the live lease party, matching on-chain fingerprint and amount; a download additionally verifies its SHA-256. The Redis key scope includes chain and vault, and evidence expires after 90 days.

Evidence is optional for an uploaded checklist or counter. The hosted relay requires a matching itemised manifest for positive deduction proposals. Zero deductions, acceptance and permissionless finalisation are not gated by evidence storage. Direct contract calls remain governed by the deployed contract, which cannot check that a file exists or that its claims are true.
