# Scripts

Contract deployments use [`contracts/script/Deploy.s.sol`](../contracts/script/Deploy.s.sol) with an encrypted keystore and `--legacy`. The active submission deployment is pinned in [`deployments/aevum.json`](../deployments/aevum.json); do not redeploy it to run evidence.

## Aevum evidence

- `pnpm evidence --check` verifies the live bindings without signing or broadcasting.
- `pnpm evidence --live` runs one **testnet-only** sample lifecycle. It requires encrypted Foundry keystores for distinct deployer, relayer, landlord and tenant accounts. Only the first two need tQDAY; the deployer also needs 0.50 tUSD8. Start from a clean Git checkout with fresh, unfunded landlord/tenant wallets. The run waits for real block timestamps, so allow several minutes.
- Set `RENT_VAULT_EVIDENCE_CONFIG` to a local JSON file **outside the repository**, containing `cast` (executable path) and `wallets` with `deployer`, `relayer`, `landlord` and `tenant` entries. Each entry has an `address`, a `keystore` path and a `passwordFile` path; never include raw private keys or plaintext passwords in the JSON. Keep unlock files local and remove them after use.
- On the original Windows workstation, `scripts/evidence-windows.ps1 -Cast <cast.exe> -Pnpm <pnpm.cmd> -Live` uses the existing Windows-user-protected unlock material, creates the two fresh evidence-only keystores and removes temporary unlock files on normal completion or handled failure.

The runner checks each signed transaction before broadcasting and journals its hash first. If the run stops, inspect `deployments/.aevum-evidence-in-progress.json` and check its hashes on Aevum before any retry; do not blindly rerun or send a replacement. Completed runs produce public `deployments/aevum-evidence.json` and update the marked section of `ONCHAIN-EVIDENCE.md`. Expected refusals are pinned `eth_call` simulations against this vault, not intentionally failing broadcasts.
