# Rentave build log

Deadline: **Friday, 11 December 2026 at 08:00 UTC (09:00 Lagos)**. The product specification is in `docs/SPEC.md`; decisions and deviations are in `docs/DECISIONS.md`.

## Current release status

[Submission readiness](docs/SUBMISSION.md) is the current source of truth. The deployed vault was not changed for evidence files. The older build log below records milestones, not the current state of the design, dependencies or hosting.

**After submission:** the ordered plan is in [What's next after submission](docs/SUBMISSION.md#whats-next-after-submission), summarised in the [README](README.md#whats-next).

## Historical phase checklist

- [x] **0 — Setup:** clone and credit the starter kit, pin the toolchain and dependencies, set up CI and run `make check` from a clean checkout.
- [x] **1 — Contracts:** P0 lifecycle, forwarder deployment script, unit/fuzz/invariant and live-token fork tests, Shanghai scan, warning-free build.
- [x] **2 — Aevum deployment:** fund test wallets, deploy, publish addresses/block and run a real lifecycle and record evidence.
- [x] **3 — Backend:** guarded relay, wallet sign-in, canonical documents, event sync, keeper and local/production storage; pass API gates.
- [x] **4 – Frontend:** P0 screens, gasless actions and receipts; typecheck, build and pass a local-fork lifecycle driven through the app's own server API (create → accept → claim → move-out → finalise).
- [ ] **5 — Demo and evidence:** live guided scenario, recorded verified run and evidence links; verify on a fresh client.
- [ ] **6 — P1 (only after P0 is live and green):** quick wallet, autopay, evidence uploads, payout change, rent record, draft assistant, optional email. P2 only if time remains.
- [ ] **7 — Submission:** documentation, evidence, demo script, accessibility/mobile and public-readiness checks.

## Historical status — Phase 3 gate, then Phase 4

- **Done:** read the supplied specification in full and moved it unchanged to `docs/SPEC.md`. Read both official challenge pages; the DoraHacks submission needs a video in addition to the separate finalist presentation. The public RPC returned chain ID `44005` and non-empty bytecode at the supplied tUSD8 address.
- **Done:** scaffolded a new Git repository without upstream history. Starter revision `e87bcff10fbaffcc920df658b2fdf79b4586b277`; preserved the MIT notice and exact Solidity submodule pins (`forge-std` v1.9.6, OpenZeppelin Contracts v5.1.0). Added build/CI, the non-live web scaffold, and the starter Shanghai/log helpers. Phase 1 replaced the reference checkout with `LeaseVault` and the OpenZeppelin forwarder; the mock stablecoin is test-only.
- **Tools:** Node 24.20.0, Git, GNU Make 4.4.1, pnpm 10.8.1, Solidity 0.8.24, Forge v1.5.1 and Cast v1.5.1 are verified. The resumed per-tool archives passed SHA-512 checks. The verified Anvil v1.5.1 executable is blocked by this host's Windows Application Control (`WinError 4551`); do not bypass the policy. The in-process Forge forks work without Anvil; Phase 4 will need an approved environment that can run it.
- **Setup checks so far:** the workspace passes an offline frozen-lockfile check (lock only). Native Solidity 0.8.24 compiled the five scaffold sources without warnings, and the Shanghai scanner passed all four creation/runtime blobs. The scanner also allowed `PUSH` data and rejected a real `MCOPY` in synthetic checks. These are preflight results, not a substitute for the full `make check` gate.
- **Phase 0 gate (7 Dec):** full `make check` passed on the untouched starter revision and clean project checkout `eeb0c15`. Both passed 11 local tests, 3 tUSD8 fork tests, 4 scanned bytecode blobs and workspace type checking; the clean project also passed `next build --webpack`. Stalled npm downloads were resumed and verified against the frozen lockfile before installation. No checks were skipped or weakened.
- **Scaffold commit:** `eeb0c15` (`chore: scaffold Rentave from the credited Aevum starter kit`). Everything in it is local; no remote or deployment was created.
- **Phase 1 gate (7 Dec):** `forge fmt --check`, forced `forge build --deny warnings --sizes`, and the full `make check` passed. The vault runtime is 16,254 bytes and the forwarder runtime is 3,862 bytes. All four creation/runtime artifacts passed the Shanghai scan; the shared ABIs match the build. 48 local tests passed, including three invariant properties with 8,192 handler calls each and zero handler reverts. Six real tUSD8 fork tests passed, including the end-to-end lifecycle, permit, authorization cancellation and separation of the `440050` fork domain. The web scaffold also passed type checking and production build.
- **Deployment preflight:** the legacy deployment script simulated successfully against chain `44005`, estimating `0.005870501 tQDAY` for the two deployments at 1 gwei. No transactions were broadcast and no contracts are live. Tested code and tests: `57f3c37`.
- **Phase 2 so far:** David confirmed funding. RPC verified 2.5 tQDAY and 0.70 tUSD8 in the deployer and 2.3 tQDAY in the relayer before deployment. Both contracts are live and their legacy receipts, bytecode sizes, vault token and trusted forwarder were checked. See [`ONCHAIN-EVIDENCE.md`](ONCHAIN-EVIDENCE.md) and [`deployments/aevum.json`](deployments/aevum.json) for exact source, addresses, block and transaction hashes.
- **Phase 2 gate (7 Dec):** sample lease `1` completed on live Aevum and closed at block `5109870`. The same lease resumed from four confirmed receipts after the first wait timed out; no funding or rent was repeated. Independent RPC verification checked 11 successful legacy receipts, exact deductions and refunds, zero final reserve and contested balance, and zero tQDAY in both party wallets. The run recorded eight checked refusals without broadcasting failing transactions. See [`deployments/aevum-evidence.json`](deployments/aevum-evidence.json) and [`ONCHAIN-EVIDENCE.md`](ONCHAIN-EVIDENCE.md). `make check` passed again: 48 local + 6 real-token fork tests, Shanghai/ABI checks, type checks, and the production build.
- **Phase 3 gate (8 Dec):** the backend passes its five API tests: canonical JSON, relay allowlist, live-state payment amount rules, atomic shared-store limits, and settlement event caching. It includes Aevum-bound SIWE sessions, party-only canonical documents, encrypted invite envelopes, the guarded legacy relay (allowlist, simulation, exact amounts from chain state, per-IP and per-wallet limits, daily fee cap), chunked event sync, a P0 keeper, share tokens, and local/Upstash/Supabase adapters. `make check` passes with 48 local and 6 real-token fork tests, the Shanghai scan, ABI checks, workspace type checking and the production build.
- **Phase 4 so far:** all P0 screens are built against the live deployment: landing, how-it-works, dashboard, four-step new-lease wizard, invite acceptance, lease room, pay/top-up, move-out and dispute, receipt, settings and the shared rent record. The recorded demo replays lease `1` from `deployments/aevum-evidence.json` with a compressed clock and a clear "recorded, not live" label. Type checking, the five API tests and the production build pass. The browser lifecycle on a local fork is still blocked by the host's Anvil restriction; that remains the Phase 4 gate.
- **Phase 4 browser smoke test (8 Dec):** every route renders against live Aevum state in a real browser: `/`, `/docs`, `/demo`, `/app`, `/app/settings`, `/app/leases/new`, `/app/leases/1`, `/app/leases/1/pay`, `/app/leases/1/moveout`, `/invite/1` (missing-fragment error), a real `/app/receipts/{tx}` and an invalid `/r/{token}`. Lease `1` shows closed, 2/3 paid, 1 covered, $0 reserve, correct activity and receipt links. The only console error was a missing favicon, fixed by adding `web/src/app/icon.svg` and `favicon.ico`; no hydration or runtime errors remain. The public RPC occasionally took about 20 seconds for the first chain read, and the loading state covered the wait.
- **Next:** record the Phase 3/4 commits, then complete the browser lifecycle on an approved Anvil runtime or a live-wallet pass, and prepare the submission video and final evidence.

## Phase 2 funding handoff

| Test wallet | Public address |
| --- | --- |
| `rentave-deployer` | `0x634aA76dc0bd985982dFd0F906CA01298490D847` |
| `rentave-relayer` | `0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb` |

Use the [QDay Discord](https://discord.gg/bYPhjmrSfK) participant faucet for the deployer. If Discord only allows one claim, use the [official web faucet](https://faucet.qday.info/en) for the relayer's tQDAY. The relayer does not need tUSD8. Both keys were generated straight into encrypted Foundry keystores outside the repository. Their local unlock material is Windows-user protected under `%USERPROFILE%\.foundry\rentave-local`; it must not be moved into the repo or pasted into chat. No application wallet key has been written to `.env.local`.

## Resume the setup gate on this Windows machine

If the staged downloads cannot finish, install Foundry v1.5.1 from the [official installation guide](https://getfoundry.sh/introduction/installation) in Git Bash or copy the official release from a working connection. Verify `forge --version`, `cast --version` and `anvil --version`; report only those lines and the binary directory if it is not the default.

With the pinned tools installed, use Git Bash to run `make check`, or prepend the staged tool directories in PowerShell:

```powershell
$tools = Join-Path $env:LOCALAPPDATA 'Temp\opencode\rentave-tools'
$env:Path = "$tools\bin;$tools\foundry-1.5.1\bin;$HOME\.foundry\bin;$tools\usr\bin;C:\Program Files\Git\usr\bin;$env:Path"
$env:NEXT_TELEMETRY_DISABLED = '1'
pnpm.cmd install --frozen-lockfile
make.exe check
```

The upstream baseline is the unmodified starter revision checked out in `%LOCALAPPDATA%\Temp\opencode\aevum-baseline-fd3a2aa8`. Run the same `pnpm install --frozen-lockfile` and `make check` there before the clean project checkout in `%LOCALAPPDATA%\Temp\opencode\rentave-clean-eb824d4a` (scaffold commit `eeb0c15`). Both checkouts already have the exact direct Solidity submodule revisions.

## Phase 1 implementation order

1. Replace the starter example with `LeaseVault`, move the token mock under tests only, and add a guarded Shanghai/legacy deployment entry point for the pinned forwarder and real tUSD8.
2. Test rent and reserve flows first (exact amount, nonce binding, forwarder, period and actor bounds), then move-out windows and contested-only custody. Run table-driven boundary, randomized action and invariant tests.
3. On the real token fork, verify the domain, signed receive, permit and cancellation. Export the verified contract ABIs. Record the test results and remaining protocol limits before asking for wallet funding.

## Phase 3 task list

- [x] Server configuration, local durable development storage, and production Supabase/Upstash adapters.
- [x] Aevum-bound wallet sign-in and party-only canonical documents, with an encrypted invite preview that never transmits the fragment key.
- [x] Typed relay allowlist, authoritative amount checks, simulation, shared limits/fee budget, and legacy submission.
- [x] Chunked event cache and protected keeper for permissionless P0 finalization.
- [x] API tests, type checking, production build, and combined gate before frontend work.

## Phase 4 task list

- [x] Landing, how-it-works and dashboard.
- [x] Four-step new-lease wizard with client-side invite key, QR and encrypted document save.
- [x] Invite acceptance with hash verification, balance check and one-signature funding.
- [x] Lease room with period ribbon, reserve gauge, next action, activity and receipts.
- [x] Pay/top-up, move-out/dispute, receipt, settings and shared rent-record screens.
- [x] Recorded demo with a compressed clock and sample-data labeling.
- [x] Route-by-route browser smoke test against the live deployment; favicon 404 fixed.
- [x] Local-fork lifecycle on chain `44005`: create, accept, missed-rent claim, move-out checklist, evidence-backed deduction proposal, tenant counter, dispute timeout and final split — all through the app's server API and relay, with illegal top-up and duplicate move-out refused by the contract.

## Earlier visual redesign pass

- [x] Captured Ramp, Paddle and Mercury at 1440/390 px with measured DOM values; stored in git-ignored `docs/design-refs/`.
- [x] Wrote `docs/DESIGN.md`: per-site analysis, synthesis, Mobbin status, current-UI audit, design system.
- [x] Attempted Mobbin; login-gated, so recorded the exact access needed and used Wise/Monzo/Linear/Notion as a public fallback.
- [x] Captured every current screen at 1440/390 px into `docs/design-refs/current/` and wrote the blunt "Current problems" audit.
- [x] Built `web/src/styles/tokens.css` (colour, type scale, spacing, layout, radii, motion) and rebuilt `globals.css` on those tokens.
- [x] Redesigned the global header (sticky, 4 links + Docs, Testnet badge, Open app, mobile sheet) and the dark multi-column footer.
- [x] Redesigned the landing page: serif hero with a real lease-room preview, problem, how it works, landlord/tenant paths, reserve explainer, receipts/evidence, trust, FAQ and dark closing band.
- [x] Redesigned the lease room: page header, 4-stat strip, document strip, next-action card, ribbon, reserve, activity and a right rail.
- [x] `pnpm typecheck` clean; `pnpm build --webpack` compiled and generated all 17 routes (advisory retry only).
- [x] Browser pass on the redesign: no horizontal overflow at 1440/390, no runtime errors, mobile sheet opens.
- [x] Redesigned the dashboard: `/app` now has an app sub-navigation (Leases / New lease / Settings), a four-stat summary, and a work queue with one primary action per lease, plus skeleton, empty, error and sign-in states. Verified with an injected read-only wallet against leases #2 and #3 at 1440/390/360 (no overflow, one h1, no heading skips, all targets 44 px).
- [x] Design system, landing and lease room approved; dashboard redesigned.
- [x] Redesigned the new-lease wizard: page header, four-step stepper (number, label, done state), two-column form with a sticky agreement summary, reserve choice cards, a footer action bar, and an invitation key card with QR in the created state. Verified at 1440/900/390/360 with no overflow, one h1, no heading skips and 44 px targets.
- [x] Redesigned the invitation: page header, agreement sheet (money, property and rules, timing, hashed document), a sticky acceptance rail with the amount due, and a real reserve explanation accordion; loading, incomplete-link, used and ready states all verified at 1440/390/360.
- [x] Redesigned the pay screen: page header with a status chip, a two-column action layout with a one-signature action card and amount, a "what happens next" rail, and restyled connect-only, not-tenant, confirmed, already-full and all-settled states. Verified with the injected tenant wallet against fork lease #2 at 1440/390/360 (one h1, no heading skips, no overflow, 44 px targets) plus the full-reserve top-up state.
- [x] Redesigned the move-out screen: page header with status, a two-column layout, an itemised-deductions form, a proposal card with the response window, dispute and closed states, and a sticky reserve summary rail. Verified as landlord and tenant against fork lease #2 at 1440/390/360 (one h1, no heading skips, no overflow, 44 px targets) across active, checklist, deductions and proposal states.
- [x] Redesigned the receipt: page header, a printed receipt slip with a restrained confirmation stamp, and a readable "What moved" column that turns raw event args into labelled money, address, date and fingerprint rows instead of raw base units. Success, invalid-hash and unreadable states verified at 1440/390/360.
- [x] Redesigned settings: page header, a two-column layout, wallet identity with a network chip, session status, remembered share links, and a sticky rail for the network, contract addresses and the honest build note. Verified with and without a wallet at 1440/390/360.
- [x] Redesigned the recorded demo: page header, a replay control with a progress bar, a numbered step list that appears one at a time, the refusal table, and a sticky rail with the final settlement and recorded details, plus a closing "why this matters" band. Verified at 1440/390/360 with all eleven steps shown (one h1, no heading skips, no overflow, 44 px targets).
- [x] Redesigned the docs page: a page header with two actions, a four-stat strip, a sticky contents rail, numbered sections with hairline rules, a truthful limits list, contract cards instead of a wide table, and a proper FAQ disclosure list. Verified at 1440/390/360 (one h1, no heading skips, no overflow, 44 px targets).
- [x] Final code gate: `pnpm typecheck` and the production `next build --webpack` pass with the Redis production store added; the Redis store was exercised against the real Upstash database (documents, event ordering, cursor, pending settlements) and its test keys were removed.
- [x] Deployed the web app to Vercel (`https://rentave-app.vercel.app`, project `rentave`, root `web`, Node 22) against the checked-in Aevum Testnet deployment with shared Upstash storage, and warmed the production event cache from the deploy block (131 chunks, 12 events, cursor at block 5224348).
- [x] Production smoke test: landing, app, lease room (closed lease RA-0001), pay, invite, receipt, docs and demo return 200; `/api/events` serves the warm cache; `/api/auth/session` works; the relay rejects a foreign origin; browser audits at 1440/360 show no overflow, console errors or page errors, and the lease room resolves against the public RPC in about ten seconds.
- [x] Fixed the keeper response: `syncEvents` returns `bigint` block numbers, which `Response.json` cannot serialize, so every keeper run answered 503. The summary now stringifies `from` and `through`; a production run returns 200 and advances the shared cursor.
- [x] Renamed the product, repository and deployment from Rent Vault to **Rentave**: user-facing copy, document package identifiers, cookie/local-storage names, evidence hashes and the Redis namespace now use `rentave`; the recorded-event cache was copied from the old namespace without a rescan.
- [x] Polish pass for the demo: Chidi/Amaka Lagos scenario, visible stage and next-actor prompts, contract-enforced explanations, honest reserve language and a live-lease recovery path.
- [x] Final consistency, accessibility, 360 px and Lighthouse pass. Live mobile scores: `/` 97/100/100/100, `/app` 96, `/demo` 98, `/docs` 92, all with 100 accessibility, best practices and SEO; desktop `/` 100 across the board. The closed lease room scores 65 on mobile performance because it waits for the RPC before first paint (LCP 4.8 s) — recorded honestly, with the fix listed as post-submission work. A 15-check layout/accessibility audit of `/`, `/app`, `/demo`, `/docs` and `/app/leases/1` at 360/390/1440 px is clean (no overflow, one `h1`, no heading skips, no target under 44 px, no console errors, no failed requests).
