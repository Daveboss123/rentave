# Security and limits

**Not audited. Use only test tokens.** Rent Vault is not a substitute for tenancy law. Do not reuse a wallet that holds real funds.

The target security model is in [the spec](SPEC.md#20-security-and-threat-model). The repo must never contain private keys or passwords. Use a Foundry encrypted keystore for deployment. Invite keys must stay in the browser URL fragment, never in the API, analytics or logs. On-chain addresses and amounts will be public; terms documents must not be posted to the chain.
