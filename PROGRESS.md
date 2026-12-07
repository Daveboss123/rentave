# Rent Vault build log

Deadline: **Friday, 11 December 2026 at 08:00 UTC (09:00 Lagos)**. The product specification is in `docs/SPEC.md`; decisions and deviations are in `docs/DECISIONS.md`.

## Phase checklist

- [ ] **0 — Setup:** clone and credit the starter kit, pin the toolchain and dependencies, set up CI and run `make check` from a clean checkout.
- [ ] **1 — Contracts:** P0 lifecycle, forwarder deployment script, unit/fuzz/invariant and live-token fork tests, Shanghai scan, warning-free build.
- [ ] **2 — Aevum deployment:** fund test wallets, deploy, publish addresses/block and run a real lifecycle and record evidence.
- [ ] **3 — Backend:** guarded relay, wallet sign-in, canonical documents, event sync, keeper and local/production storage; pass API gates.
- [ ] **4 — Frontend:** P0 screens, gasless actions and receipts; typecheck, build and pass a local-fork browser lifecycle.
- [ ] **5 — Demo and evidence:** live guided scenario, recorded verified run and evidence links; verify on a fresh client.
- [ ] **6 — P1 (only after P0 is live and green):** quick wallet, autopay, evidence uploads, payout change, rent record, draft assistant, optional email. P2 only if time remains.
- [ ] **7 — Submission:** documentation, evidence, demo script, accessibility/mobile and public-readiness checks.

## Status — Phase 0 in progress

- **Done:** read the supplied specification in full and moved it unchanged to `docs/SPEC.md`. Read both official challenge pages; the DoraHacks submission needs a video in addition to the separate finalist presentation. The public RPC returned chain ID `44005` and non-empty bytecode at the supplied tUSD8 address.
- **Done:** scaffolded a new Git repository without upstream history. Starter revision `e87bcff10fbaffcc920df658b2fdf79b4586b277`; preserved the MIT notice and exact Solidity submodule pins (`forge-std` v1.9.6, OpenZeppelin Contracts v5.1.0). Added build/CI, the non-live web scaffold, and the starter Shanghai/log helpers. The Phase 0 reference contract and tests are not the product and will be replaced before deployment.
- **Tools:** Node 24.20.0, Git, GNU Make 4.4.1, pnpm 10.8.1, Solidity 0.8.24, Forge v1.5.1 and Cast v1.5.1 are verified. The resumed per-tool archives passed SHA-512 checks. The verified Anvil v1.5.1 executable is blocked by this host's Windows Application Control (`WinError 4551`); do not bypass the policy. The in-process Forge forks work without Anvil; Phase 4 will need an approved environment that can run it.
- **Setup checks so far:** the workspace passes an offline frozen-lockfile check (lock only). Native Solidity 0.8.24 compiled the five scaffold sources without warnings, and the Shanghai scanner passed all four creation/runtime blobs. The scanner also allowed `PUSH` data and rejected a real `MCOPY` in synthetic checks. These are preflight results, not a substitute for the full `make check` gate.
- **Clean-checkout contract results:** checkout `eeb0c15` passed `make build test test-fork`: 4 Shanghai-safe bytecode blobs, 11 local and 3 tUSD8 fork tests. Forge warned that the network interrupted the fetch of a nested OpenZeppelin test-only submodule, not a compiler warning. Setup/CI now check out submodules recursively before compiling.
- **Starter baseline:** `make build test test-fork` passed: Solidity 0.8.24 build, 4 Shanghai-safe bytecode blobs, 11 local tests, 3 real tUSD8 fork tests. Full `make check` still needs the workspace typecheck. The frozen install accepted the lockfile; its network retries failed on the Next.js package and Windows compiler archive. TypeScript, viem and the Windows sharp archive passed integrity verification. The scratch downloader uses only locked checksums and is not committed.
- **Scaffold commit:** `eeb0c15` (`chore: scaffold Rent Vault from the credited Aevum starter kit`). Everything in it is local; no remote or deployment was created.
- **Next:** finish the pinned workspace install, then run full `make check` in the starter baseline and a clean project clone. Start Phase 1 only once the setup gate passes.
- **Blocked on David now:** nothing yet. Phase 4 will need an approved Anvil runtime if Windows Application Control still blocks it. Do not fund accounts until the P0 contract gate is green. No live transactions or wallets have been created.

## Resume the setup gate on this Windows machine

If the staged downloads cannot finish, install Foundry v1.5.1 from the [official installation guide](https://getfoundry.sh/introduction/installation) in Git Bash or copy the official release from a working connection. Verify `forge --version`, `cast --version` and `anvil --version`; report only those lines and the binary directory if it is not the default.

With the pinned tools installed, use Git Bash to run `make check`, or prepend the staged tool directories in PowerShell:

```powershell
$tools = Join-Path $env:LOCALAPPDATA 'Temp\opencode\rent-vault-tools'
$env:Path = "$tools\bin;$tools\foundry-1.5.1\bin;$HOME\.foundry\bin;$tools\usr\bin;C:\Program Files\Git\usr\bin;$env:Path"
$env:NEXT_TELEMETRY_DISABLED = '1'
pnpm.cmd install --frozen-lockfile
make.exe check
```

The upstream baseline is the unmodified starter revision checked out in `%LOCALAPPDATA%\Temp\opencode\aevum-baseline-fd3a2aa8`. Run the same `pnpm install --frozen-lockfile` and `make check` there before the clean project checkout in `%LOCALAPPDATA%\Temp\opencode\rent-vault-clean-eb824d4a` (scaffold commit `eeb0c15`). Both checkouts already have the exact direct Solidity submodule revisions.

## Phase 1 plan (after the setup gate)

1. Replace the starter example with `LeaseVault`, move the token mock under tests only, and add a guarded Shanghai/legacy deployment entry point for the pinned forwarder and real tUSD8.
2. Test rent and reserve flows first (exact amount, nonce binding, forwarder, period and actor bounds), then move-out windows and contested-only custody. Run table-driven boundary, randomized action and invariant tests.
3. On the real token fork, verify the domain, signed receive, permit and cancellation. Export the verified contract ABIs. Record the test results and remaining protocol limits before asking for wallet funding.
