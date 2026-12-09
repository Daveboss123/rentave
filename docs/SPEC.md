# Rentave — Product and Technical Specification

> **Original blueprint, not a shipped-feature checklist.** [Architecture](ARCHITECTURE.md), [Core workflows](WORKFLOWS.md), and [Submission](SUBMISSION.md) describe the actual release, implementation deviations, and remaining gates.

**Version 1.0 · 6 December 2026 · Working title: "Rentave"**
**Built for:** Aevum Builder Challenge #1 (QDay × PQA Labs, on DoraHacks)
**Network:** QDay Aevum Testnet (chain ID 44005) · **Settlement token:** tUSD8 (6 decimals)

> **Renaming note.** The product name appears only in UI copy and in one config constant (`APP_NAME`). Contract names are deliberately generic (`LeaseVault`) so a rename never touches Solidity. Everywhere below, "Rentave" means "whatever you name it".

---

## 0. How to read this document

| Section | What it answers |
|---|---|
| 1–5 | What the product is, why it matters, who it is for, how it differs from what exists |
| 6–8 | Exactly what to build (scope tiers), the user journeys, and the lease rules |
| 9–10 | Every screen, and the design system that keeps it from looking like a hackathon build |
| 11–16 | Architecture, wallets, smart contracts, signature flows, backend, frontend |
| 17–19 | The small AI layer, the optional post-quantum seal, the demo page |
| 20–21 | Security model and testing |
| 22–23 | Hackathon compliance, judging map, submission package, Aevum quirks |
| 24–26 | Honest limitations, open decisions with defaults, glossary and sources |

Priority tiers used throughout: **P0** = must ship (the product does not exist without it), **P1** = should ship (makes it feel like a real product), **P2** = stretch (only if P0 and P1 are solid).

---

## 1. Summary

**Rentave lets a tenant pay rent monthly while the landlord stays protected, and makes the security deposit impossible to take silently.**

In many African cities, tenants must pay one to two years of rent upfront because landlords fear default. In many other cities, tenants lock up six to ten months of deposit and often cannot get it back. Rentave replaces both problems with one transparent agreement enforced by a smart contract on Aevum:

1. The tenant pays **one month at a time**, not a year.
2. The landlord is protected by a **small locked reserve** (default: two months of rent) instead of twelve months paid upfront. If a month is missed, the landlord claims it from the reserve.
3. At move-out, the landlord proposes **itemised deductions** with evidence, the tenant gets a **fixed response window**, and the contract enforces the outcome. Silence cannot be used against the tenant, and the tenant cannot hold the deposit hostage either.
4. Rent goes **straight from tenant to landlord**. The vault never holds rent, only the reserve.
5. Every payment produces a **verifiable receipt**, and the history becomes a **rent record** the tenant can share with a future landlord.

**Tagline options** (pick one): *"Rent, paid monthly. Protected both ways."* · *"A deposit that can't disappear."* · *"The lease that keeps its promises."*

**What it is not:** it is not a lender (no interest, no one fronting the year), not an eviction system, and not a replacement for tenancy law. It is a payment-and-protection layer.

---

## 2. Problem and evidence

### 2.1 Annual upfront rent (Nigeria, Ghana and similar markets)

- Tenants in Lagos commonly face one year of rent upfront, sometimes two. A middle-class one-bedroom at about ₦185,000 a month means over ₦2.2 million before getting keys, plus agency and legal fees of roughly 10% each [S1].
- Landlords prefer upfront payment because it removes default risk and administrative work. Tenancy law is widely described as slow and weak for recovering rent, and ejecting a defaulting tenant is legally complicated [S1, S2].
- Existing proptech startups mostly act as lenders: they pay the landlord the full year and the tenant repays with interest, which keeps the upfront system intact and has been described as hard to sustain as a business [S2, S3].
- Surveys disagree on tenant preference (one found most Lagos tenants prefer monthly; another found most Lagos respondents still prefer annual), which signals that tenants want flexibility but also depend on landlord willingness [S2, S4]. The product therefore has to make **landlords** comfortable, not only tenants.

### 2.2 Deposit disputes (India and elsewhere)

- Bengaluru landlords commonly demand six to ten months of rent as deposit and deduct for vague reasons at move-out. Karnataka law requires return within 30 days with itemised receipts, but enforcement is weak [S5].
- The failure is not missing law; it is that nobody can verify what was agreed, what condition the home was in, or when deadlines passed.

### 2.3 What the product must prove to a judge in one sentence

> "A tenant can pay rent monthly and the landlord still can't lose, and when the lease ends the deposit can't be taken without evidence and a fair response window."

---

## 3. The idea in plain English

### 3.1 The three promises

| Promise | How it is enforced |
|---|---|
| **Pay monthly.** | Tenant funds a small reserve plus the first month at signing. After that, one month at a time. |
| **The landlord can't lose.** | If a month is missed past the grace period, the landlord can claim that month from the reserve. The tenant must then top the reserve up. |
| **The deposit can't be silently taken.** | Deductions need an itemised proposal. The tenant has a response window. Silence from the landlord returns the reserve to the tenant; silence from the tenant accepts the proposal. Disputes lock only the contested amount. |

### 3.2 The Vault rules (these are the product)

1. **One lease = one contract record.** Terms are agreed by both parties; the exact terms document is hashed and the hash is stored on-chain.
2. **Signing is funding.** The tenant's single signature both accepts the exact terms and authorises the reserve plus first month. No separate "agree" and "pay" steps.
3. **Rent is never held.** Each rent payment is forwarded to the landlord in the same transaction.
4. **The reserve is the only custody.** It is released only by the rules below.
5. **Landlord claims are capped.** At most one month's rent per unpaid period, never before due date plus grace, never for a period already paid or covered.
6. **Payee lock.** The landlord's payout address is fixed in the lease. Changing it needs the tenant's approval (guards against hijacked-account scams).
7. **Move-out is time-boxed.** The landlord has a claim window to propose deductions; the tenant has a response window; disputes have a hard timeout with a pre-agreed default split.
8. **Everything is a receipt.** Every state change emits an event the UI turns into a human-readable receipt with an explorer link.

---

## 4. Users and roles

| Role | Who | Core job |
|---|---|---|
| **Landlord** | Individual owner, small property manager, estate agent acting for an owner | Get paid reliably without demanding a year upfront; keep proof of every payment; handle move-out fairly and fast |
| **Tenant** | Salaried worker, freelancer, student renting alone or with family | Pay monthly; know exactly what is locked and when it comes back; build a rent record |
| **Keeper (system)** | Automated service and any third party | Execute time-based actions (autopay collection, silence finalisation) that anyone is allowed to trigger |
| **Judge / visitor** | Hackathon judge | Understand the product in 60 seconds and verify it on-chain |

**Primary persona A — Chidi, landlord.** Owns two flats in a Lagos suburb. Wants monthly income but fears defaulters and legal delays. Needs: protection without chasing, clean records for his own accounts.

**Primary persona B — Amaka, tenant.** Salaried, paid monthly, cannot find ₦2.2M upfront. Needs: monthly rent, certainty about her deposit, proof she paid on time for her next landlord.

---

## 5. Originality and positioning

### 5.1 Versus existing real-world products

| Existing approach | Weakness | Rentave difference |
|---|---|---|
| Rent lenders (pay landlord upfront, tenant repays with interest) | Tenant pays interest; platform carries default risk; upfront system survives | No lending, no interest. Landlord protection comes from a small tenant-funded reserve |
| Paper deposit, informal agreements | No proof, no deadlines, disputes by reputation | Terms hash, deadlines and outcomes enforced by contract |
| Bank standing orders | Landlord can't lock a reserve; no deposit logic | Reserve and claim rules built in |

### 5.2 Versus builds already visible in this hackathon (as of 5–6 Dec 2026)

Public repositories show crowded clusters: AI-agent spend limits, invoices and payment links, payee-confirmation registries, generic escrow, payroll streams, subscriptions, and savings circles. Searches for rent, lease, tenancy and security-deposit products on Aevum found none, with two adjacent builds: one for installment invoices paid by multiple wallets, and one for private income proofs shown to landlords or lenders. Rentave differs by combining **monthly pay + protected reserve + evidence-backed deposit settlement + payee lock + shareable rent record** in one lease lifecycle. This was checked on those dates and is not exhaustive; re-run a search just before submission.

### 5.3 Why it fits QDay tech

- **tUSD8 supports EIP-3009 and EIP-2612**, so payments can be single-signature and gasless for the tenant.
- **Cheap, fast transactions** make many small, frequent settlements practical.
- **Long-lived agreements** are exactly the kind of record where the chain's post-quantum direction matters (see optional P2 lease seal, section 18).

---

## 6. Scope tiers

### P0 — must ship

| # | Capability |
|---|---|
| P0-1 | Landlord creates a lease (terms form → terms document hashed → on-chain lease) |
| P0-2 | Invite link with embedded claim key; tenant opens it without prior setup |
| P0-3 | Tenant reviews terms, verifies document hash, signs once to accept + fund (reserve + first month) |
| P0-4 | Monthly rent payment, gasless for the tenant, forwarded straight to landlord |
| P0-5 | Missed-rent claim from reserve; reserve top-up; default termination path |
| P0-6 | Move-out: landlord proposal, tenant accept / counter, silence finalisation, hard-timeout default |
| P0-7 | Landlord dashboard and tenant dashboard, lease page with timeline, receipts for every event |
| P0-8 | Wallet connection (standard wallets) and a gasless relayer for all user actions |
| P0-9 | Demo page with compressed clock running on live testnet |
| P0-10 | Docs, on-chain evidence file, tests, README, licence, submission package |

### P1 — should ship

| # | Capability |
|---|---|
| P1-1 | **Quick wallet** (browser-created wallet) for tenants without MetaMask; enables silent signing |
| P1-2 | **Autopay** via a single permit signature plus permissionless `collect` |
| P1-3 | Evidence uploads (photos/notes) with hashes anchored on-chain |
| P1-4 | AI **Lease Assistant** (drafting only; never signs or moves money) |
| P1-5 | Payout-address change with tenant approval (payee lock) |
| P1-6 | Rent record: printable statement and tenant-controlled read-only share link |
| P1-7 | Email reminders (optional, opt-in) |

### P2 — stretch

| # | Capability |
|---|---|
| P2-1 | Post-quantum **lease seal** (ML-DSA-65 attestation anchored on-chain) |
| P2-2 | Lease renewal with reserve rollover |
| P2-3 | Optional named arbiter for disputes |
| P2-4 | Late fees; co-tenants who split rent |
| P2-5 | Early termination by notice |

### Explicitly out of scope

Eviction or legal process, fiat on/off-ramps, KYC, lending of any kind, ERC-4337 smart accounts (not officially supported on Aevum), ERC-8004 identity (no canonical registry), upgradeable contracts, admin keys.

---

## 7. End-to-end journeys

### Journey A — Landlord creates a lease

1. Landlord opens the app and connects a wallet (section 12).
2. **New lease** wizard, four steps:
   - **Property:** address/area, unit, short description, house rules, what's included.
   - **Money:** monthly rent, number of months (1–36), reserve (1×, 2× or 3× rent; default 2×). The screen shows a live summary: *"Tenant pays $X now (reserve $Y + first month $Z), then $Z each month."*
   - **Rules:** due-date rhythm (monthly), grace period (default 5 days), cure window after a reserve claim (default 14 days), move-out windows (defaults in section 8.3). Advanced values sit behind a single "Adjust rules" disclosure.
   - **Review:** a plain-language lease summary and a preview of the terms document. Landlord signs; the lease is created on-chain in state **Proposed**.
3. The app shows the **invite link** and QR code. The link carries the invite key in the URL fragment (never sent to servers). The signed-in landlord can re-copy it from the same browser’s encrypted backup until the lease is accepted or cancelled. The landlord can cancel an unaccepted lease at any time.

### Journey B — Tenant accepts and funds

1. Tenant opens the invite link. The page loads the lease from the chain and the terms document from storage, and shows **"Verified: this document matches the agreement on-chain."**
2. Tenant sees one clear summary: total due now, monthly amount, what the reserve is, and when it comes back. A short "How your reserve works" explainer is one tap away.
3. Tenant connects a wallet or creates a quick wallet (P1).
4. Tenant taps **Accept and fund**. One signature authorises exactly reserve + first month to this lease. The relayer submits; the tenant needs no gas token.
5. Lease becomes **Active**. Landlord receives the first month immediately. Both see the lease page.

### Journey C — Monthly rent

1. A reminder appears on the dashboard (and by email, P1) before each due date.
2. Tenant taps **Pay rent**, signs once, done. The app shows **Paid on 3 Jan · View receipt**.
3. On-chain, the payment goes tenant → vault → landlord in one transaction. The period is marked paid.

### Journey D — A missed month

1. Due date passes; grace period runs. The lease page shows the period as **Overdue**.
2. After grace, the landlord sees **Claim from reserve**. The claim moves exactly one month's rent from the reserve to the landlord and marks that period **Covered by reserve**.
3. The tenant sees a clear notice: *"Your reserve covered May's rent. Top it up by 19 June to keep the lease in good standing."*
4. Tenant taps **Top up reserve** and signs. If they don't, after the cure window the landlord may **terminate for default**, which moves the lease into move-out with whatever reserve remains.

### Journey E — Autopay (P1)

Tenant signs one permit authorising the vault to collect the monthly rent for the remaining months. On each due date, anyone (the keeper, the landlord, a curious judge) can call `collect`; the vault pulls exactly one month's rent, no more, and only on schedule. Tenant can switch autopay off at any time. If a collection fails, an event records why and the normal manual flow continues.

### Journey F — Move-out and deposit settlement

1. The lease reaches its end date (or is terminated for default).
2. Landlord taps **Start move-out**, records a final condition checklist (photos and notes, P1; hash anchored on-chain).
3. Landlord has a **claim window** to propose deductions: an amount plus an itemised list with cost and evidence per line. The amount cannot exceed the reserve.
   - If the landlord proposes nothing, anyone can trigger **Return full reserve** after the claim window. The reserve goes back to the tenant.
4. Tenant sees the itemised proposal and has the **response window**:
   - **Accept** → settlement executes immediately: landlord gets the proposed amount, tenant gets the rest.
   - **Counter** → tenant states the amount they agree to pay. That amount goes to the landlord now; the rest of the reserve (not in dispute) goes to the tenant now; only the **contested difference** stays locked.
   - **No response** → after the window, anyone can finalise and the proposal executes as written.
5. **Disputed amounts:** the parties may agree on a split (one proposes, the other confirms, executed on-chain). If nothing is agreed by the hard timeout, the contested amount is split 50/50 by pre-agreed rule shown on the lease from day one.
6. Lease becomes **Closed**. A final **Settlement statement** is generated.

### Journey G — Rent record (P1)

Tenant opens **My rent record**, chooses a period and **Create share link**. The link opens a read-only page showing lease dates, rent amount band, on-time count and a verification link to the on-chain events. The tenant can revoke the link at any time. Nothing is shared by default.

---

## 8. Lease lifecycle and rules

### 8.1 States

```
                    ┌────────────┐  landlord cancels
   createLease ───► │  Proposed  │ ───────────────────► Cancelled
                    └─────┬──────┘
                          │ tenant accepts + funds (one signature)
                          ▼
                    ┌────────────┐  terminateForDefault / lease end
                    │   Active   │ ───────────────────► Ending
                    └────────────┘                       │
                                          proposal ──────┼──► accept / silence ──► Closed
                                                         │
                                          counter ───────┴──► Disputed ──► split agreed / timeout ──► Closed
                                          no proposal in claim window ───► reserve returned ──────────► Closed
```

### 8.2 Period model

- A lease has `numPeriods` payments, numbered `0 … numPeriods − 1`.
- Period 0 is paid at acceptance. Period `k` is due at `start + k × period`.
- Lease end is `start + numPeriods × period`.
- Each period is in exactly one of: **Upcoming, Due, Overdue, Paid, Covered by reserve**.
- A period is **Overdue** after its due time. Claims are allowed only after due time plus grace.
- Tenants may pay the next upcoming period early (at most one period ahead).

### 8.3 Parameters, defaults and bounds

| Parameter | Production default | Contract bound | Demo-mode value |
|---|---|---|---|
| Rent per period | set by landlord | > 0 | 0.10 tUSD8 |
| Reserve target | 2 × rent | 1×–3× rent | 0.20 tUSD8 |
| Number of periods | 12 | 1–36 | 3–4 |
| Period length | 30 days | ≥ 60 seconds | 120 seconds |
| Grace after due | 5 days | ≤ period | 30 seconds |
| Cure window after reserve claim | 14 days | 1 minute–60 days | 60 seconds |
| Landlord claim window after end | 14 days | 1 minute–60 days | 60 seconds |
| Tenant response window | 14 days | 1 minute–60 days | 60 seconds |
| Dispute hard timeout | 30 days | 1 minute–90 days | 90 seconds |

These are defaults the landlord can adjust within bounds; tenants see every value on the acceptance screen before signing. Demo values only appear on the demo page and in tests.

### 8.4 Money rules (summary table)

| Event | Caller | Money movement |
|---|---|---|
| Accept | Tenant's signature (relayed) | Tenant → vault: reserve + rent₀; vault → landlord: rent₀; vault keeps reserve |
| Pay rent | Tenant's signature (relayed) | Tenant → vault → landlord: rent; nothing retained |
| Collect (autopay) | Anyone | Tenant → landlord: rent (via allowance) |
| Claim missed rent | Landlord | Reserve → landlord: one rent |
| Top up reserve | Tenant's signature (relayed) | Tenant → vault: up to the deficit |
| Settle deductions | Per rules | Reserve → landlord (agreed amount), reserve → tenant (rest) |

---

## 9. Screens and content

All screens are mobile-first (judges often check on phones) and work at 360 px width.

### 9.1 Public

| Screen | Purpose | Key content |
|---|---|---|
| **Landing** `/` | Explain in 10 seconds, then get out of the way | Headline, one-line promise, a three-step visual ("Sign → Pay monthly → Get your reserve back"), a "See it work live" button to `/demo`, links to docs and the repo. No stock illustrations, no testimonials, no fake metrics |
| **How it works** `/docs` | Trust through transparency | The Vault rules (section 3.2), FAQ, honest limits, contract addresses, explorer links |
| **Invite** `/invite/[id]#key` | Convert a tenant in one screen | Verified-document badge, plain summary, "Accept and fund" |
| **Shared record** `/r/[token]` | Read-only rent record | Dates, on-time count, verification link |

### 9.2 App

| Screen | Purpose | Key content and states |
|---|---|---|
| **Dashboard** `/app` | Everything that needs attention | Role-aware list of leases with a status chip and the single next action ("Pay $120 · due in 3 days", "Claim missed rent", "Respond to proposal"). Empty state explains the first step and offers the demo |
| **New lease** `/app/leases/new` | Four-step wizard (Journey A) | Live money summary; document preview; "Fill from description" (P1, AI); save-draft locally |
| **Lease room** `/app/leases/[id]` | The heart of the app | Header (property, parties with name + short address), status. **Timeline** of periods (paid/covered/overdue/upcoming). **Reserve panel** (held vs target, bar, plain explanation). **Next action** card. **Documents** (terms with verified badge; evidence). **Activity** feed with receipts. For landlords: Claim, Start move-out. For tenants: Pay, Top up, Autopay toggle |
| **Pay** `/app/leases/[id]/pay` | One-tap payment | Amount, due date, "What happens next", signature prompt, success state with receipt |
| **Move-out** `/app/leases/[id]/moveout` | Evidence and deductions | Checklist, itemised-deductions editor (landlord); proposal viewer with Accept / Counter (tenant); countdown for each window |
| **Receipt** `/app/receipts/[txHash]` | Human-readable proof | What happened, who, how much, when, "View on explorer", copy/print |
| **Settings** `/app/settings` | Identity and safety | Display name, optional email reminders, wallet backup for quick wallet, session management |
| **Rent record** `/app/record` | Statement and sharing (P1) | Printable statement, share links with revoke |

### 9.3 Required states on every screen

Loading skeletons (no spinners-only screens), empty, error with a plain-language reason and a retry, "waiting for confirmation" with a progress note, success. Wrong-network and no-gas conditions never block a tenant: the relayer handles gas, and the app offers a one-tap network switch.

### 9.4 Copy rules

- Use everyday words: **rent, reserve, due, paid, receipt, move-out, deduction**. Avoid "tUSD8 transfer", "authorize", "gas", "nonce" in primary UI. Technical details live behind a "Details" disclosure.
- Show money as dollars with two decimals (the token is a dollar stablecoin). The header carries a small **Testnet** badge with a tooltip: *"Test tokens only. No real money moves."* Nothing else in the app should read like a hackathon placeholder.
- Every irreversible action shows an exact **"You are about to…"** sentence before signing.
- Sample data (demo and screenshots) is plausible and labelled **Sample**.

---

## 10. Design system

The goal is a product that looks designed for a purpose, not generated.

### 10.1 Concept

The visual language borrows from **tenancy agreements and bank statements**: warm paper, ink, hairline rules, serial numbers, restrained stamps. It should feel closer to a well-made document or statement than to a SaaS dashboard.

### 10.2 What to avoid (known "generated UI" tells)

Purple-to-blue gradients; indigo/violet as the default accent; Inter as the display face; cards for everything; glassmorphism; floating gradient blobs; emoji as icons; centred hero followed by three feature cards; shimmer on every button; placeholder names like "John Doe" and round fake metrics.

### 10.3 Tokens (defaults — adjust to taste, keep the discipline)

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F5F0E6` | Page background |
| `--paper-2` | `#ECE5D6` | Raised panels, table stripes |
| `--ink` | `#17140F` | Primary text |
| `--ink-2` | `#5B544A` | Secondary text |
| `--rule` | `#D8CFBD` | Hairline borders (1 px) |
| `--accent` | `#1F4D3A` (deep green) | Primary actions, "safe/held" |
| `--accent-ink` | `#F5F0E6` | Text on accent |
| `--due` | `#B7791F` | Due soon |
| `--late` | `#A33A2B` | Overdue, destructive |
| `--paid` | `#2F6B4F` | Paid, confirmed |

Dark mode is optional (P2). If added, define it as a separate "night paper" palette, not an inversion.

**Typography** (self-host as woff2 to avoid font-loading issues in this build setup):
- Display and headings: a characterful serif (e.g., Fraunces or Source Serif 4).
- UI text: a humanist sans (e.g., Instrument Sans or Public Sans). **Not Inter.**
- Figures and receipts: a mono with tabular numerals (e.g., IBM Plex Mono). All money and dates use tabular figures so columns align.

**Shape and rhythm:** 4-px base unit; 2–4 px corner radius on controls; hairline rules instead of heavy shadows; generous line height; maximum text width ~68 characters.

### 10.4 Signature components

| Component | Behaviour |
|---|---|
| **Period ribbon** | A horizontal strip of period marks (filled = paid, hatched = covered by reserve, outlined = upcoming, red-edged = overdue). The one visual a user remembers |
| **Reserve gauge** | A thin horizontal bar with the target marker; text below states held vs target in dollars |
| **Document header** | Serial number ("Lease RA-0042"), parties, dates, and a verified-hash badge |
| **Receipt** | A narrow, monospaced receipt with perforated top/bottom rules; "View on explorer" link; print-friendly |
| **Countdown chip** | Shows deadlines for grace, cure, response and claim windows in human terms ("3 days left") with absolute time on hover |
| **Action card** | Exactly one primary next action per role per state |
| **Stamp** (sparingly) | Small outlined "PAID" or "COVERED" mark on receipts only; never decorative elsewhere |

### 10.5 Motion

Short, purposeful transitions only: state changes on the period ribbon, a gentle count-up on settlement amounts, progress through a transaction. No looping decorative animation. Respect `prefers-reduced-motion`.

### 10.6 Accessibility and responsiveness

WCAG AA contrast (check `--due` on `--paper`), 44 px minimum tap targets, full keyboard navigation, visible focus rings, status never conveyed by colour alone (use icon + label), semantic headings, correct `aria-live` regions for transaction progress.

---

## 11. System architecture

```
┌───────────────────────────── Browser (Next.js app) ─────────────────────────────┐
│  UI · wagmi/viem · Quick wallet (P1) · EIP-712 / EIP-3009 / EIP-2612 signing      │
└───────┬───────────────────────────────┬───────────────────────────────┬──────────┘
        │ reads (HTTPS RPC)              │ signed requests                │ files/docs
        ▼                                ▼                                ▼
┌───────────────┐              ┌──────────────────┐             ┌──────────────────────┐
│ Aevum RPC     │              │ Relayer API      │             │ Supabase             │
│ rpc-test.qday │              │ (Next.js routes) │             │ Postgres + Storage   │
│ .info         │              │ simulate → send  │             │ terms docs, evidence,│
└──────▲────────┘              │ rate-limited     │             │ profiles, event cache│
       │                       └────────┬─────────┘             └──────────▲───────────┘
       │ logs (≤1,000 blocks/query)     │ legacy tx                          │
       │                                ▼                                    │
┌──────┴──────────────────────────────────────────────────┐   ┌────────────┴─────────┐
│ Aevum Testnet (chain 44005)                              │   │ Keeper               │
│  LeaseVault  ·  ERC2771Forwarder  ·  tUSD8 (EIP-3009/    │◄──┤ (cron + on-demand)   │
│  EIP-2612)                                               │   │ collect, finalise,   │
└──────────────────────────────────────────────────────────┘   │ sync event cache     │
                                                                └──────────────────────┘
```

**Principle:** the chain is the source of truth for money and state. The database holds only documents, evidence files, preferences and a rebuildable cache.

### 11.1 Technology stack

| Layer | Choice | Why |
|---|---|---|
| Contracts | Solidity 0.8.24, Foundry, **EVM version `shanghai`** | Aevum runs Shanghai; Cancun bytecode deploys then fails with invalid opcode |
| Libraries | OpenZeppelin Contracts **5.1.0** (SafeERC20, ReentrancyGuard, EIP712, ECDSA, ERC2771Context, ERC2771Forwarder) | Audited building blocks; pin the version and avoid any `*Transient` contract |
| Token | tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals; EIP-2612 permit; EIP-3009; EIP-712 domain name `tUSD8`, version `2`) | The challenge stablecoin |
| Frontend | Next.js (App Router), React, TypeScript, wagmi + viem, TanStack Query, Zod | Matches the official starter kit, so chain config and helpers are reusable |
| Styling | Tailwind with custom design tokens (section 10) or CSS variables | Fast, but tokens override all defaults |
| Chain helpers | `@aevum-kit/aevum` from the starter kit (chain config, ABIs, `getLogsChunked`) | Handles the 1,000-block log limit and typed-data helpers |
| Backend | Next.js route handlers on Vercel | Same repo, same deploy |
| Data | Supabase (Postgres + Storage) | Documents and evidence need off-chain storage |
| Rate limiting | Upstash Redis (shared store) | In-memory limits do not work across serverless instances |
| Scheduling | GitHub Actions cron plus an on-demand keeper endpoint | Vercel cron on free plans is too coarse for demo timing |
| Hosting | Vercel (app) and GitHub (repo) | As planned |
| Testing | Foundry (unit, fuzz, invariant, fork), Playwright (UI) | Section 21 |
| AI (P1) | A hosted LLM API called from a server route; Zod-validated structured output | Drafting only |
| PQ (P2) | `@noble/post-quantum` ML-DSA-65 in the browser | Optional seal |

### 11.2 Deliberately not used

| Feature | Reason |
|---|---|
| ERC-4337 accounts/paymaster | The starter kit states there is no officially supported bundler or paymaster; gasless is achieved with EIP-3009 + a relayer instead |
| ERC-8004 identity registry | No canonical registry is available on Aevum for this challenge |
| x402 | Not relevant to a rent flow |
| Upgradeable proxies / admin keys | Removes a trust assumption and a class of exploits; immutable by design |

---

## 12. Wallets and sign-in

**Decision:** support **standard wallets first**, add a **quick wallet** as a P1 convenience. Both produce the same signatures, so the rest of the system is identical.

### 12.1 Standard wallets (P0)

- Injected wallets (MetaMask, Rabby, OKX) and WalletConnect via wagmi connectors with a custom, on-brand connect sheet (not the default modal).
- One-tap **Add Aevum network** (chain 44005, RPC `https://rpc-test.qday.info`, currency tQDAY, explorer `https://explorer-test.qday.info`).
- **Sign-in with wallet** (EIP-4361 style message) to obtain a short session token used only for uploads and profile settings. Money actions never depend on the session; they depend on signatures.

### 12.2 Quick wallet (P1)

For tenants who have no wallet and need to get through the invite in under a minute:

- Generate a key in the browser (viem), show a **recovery phrase** once with a plain "Save this somewhere safe" step, and encrypt the key at rest with a passcode (WebCrypto PBKDF2 + AES-GCM) in IndexedDB.
- Signs silently, which also makes multi-signature flows (autopay permit, batched approvals) smooth.
- Clear limits stated in the UI: testnet, browser-bound, back up your phrase. A path to **export** and to **connect a standard wallet instead** is always visible.
- The signer is behind an interface (`Signer { address; signTypedData(...); signMessage(...) }`) with two implementations: wagmi (injected/WalletConnect) and local account.

### 12.3 Gas

Tenants and landlords never need tQDAY for normal actions: payments use EIP-3009 authorisations; other actions use signed forward requests (section 13.6). The relayer wallet holds a small tQDAY balance and sends legacy (type 0) transactions.

---

## 13. Smart contracts

Two contracts, no owner, no upgrade path:

- **`LeaseVault`** — all lease logic and the reserve.
- **`ERC2771Forwarder`** (OpenZeppelin) — verifies signed requests so users can perform non-payment actions without gas. `LeaseVault` trusts exactly this forwarder (immutable).

### 13.1 Storage (conceptual)

```solidity
enum Status { Proposed, Active, Ending, Disputed, Closed, Cancelled }

struct Lease {
  address landlord;
  address tenant;            // set at creation or claimed through invite
  address inviteSigner;      // address derived from the invite key (0 if tenant preset)
  address payout;            // where rent and settlements go (payee lock)
  uint128 rent;              // base units (6 decimals)
  uint128 reserveTarget;
  uint128 reserveHeld;
  uint128 contested;         // amount locked in a dispute
  uint40  start;             // set at acceptance
  uint32  period;            // seconds
  uint16  numPeriods;
  uint32  grace;
  uint32  cureWindow;
  uint32  claimWindow;
  uint32  responseWindow;
  uint32  hardTimeout;
  uint40  cureDeadline;      // set after a reserve claim creates a deficit
  uint40  moveOutAt;         // when Ending began
  bytes32 termsHash;         // keccak256 of the canonical terms document
  Status  status;
  bool    autopay;
}

struct Proposal { uint128 amount; bytes32 itemsHash; uint40 respondBy; }
struct Dispute  { uint128 tenantConceded; uint40 hardDeadline; uint128 proposedLandlordShare; address proposer; }

mapping(uint256 => Lease)     leases;
mapping(uint256 => uint256)   paidBitmap;      // periods paid by tenant
mapping(uint256 => uint256)   coveredBitmap;   // periods covered from reserve
mapping(uint256 => Proposal)  proposals;
mapping(uint256 => Dispute)   disputes;
mapping(address => uint256[]) landlordLeases;  // for dashboards without an indexer
mapping(address => uint256[]) tenantLeases;
```

### 13.2 Functions

All "caller" values refer to the logical user (`_msgSender()`, which resolves to the signer when going through the forwarder).

| Function | Caller | Preconditions | Effects |
|---|---|---|---|
| `createLease(params)` | Landlord | Values within bounds (8.3); `termsHash` ≠ 0 | New lease in **Proposed**; indexes by landlord; emits `LeaseCreated` |
| `cancelLease(id)` | Landlord | Proposed | **Cancelled** |
| `acceptLease(id, tenant, inviteSig, salt, validAfter, validBefore, v, r, s)` | Anyone (tenant's signatures inside) | Proposed; if invite-based, `inviteSig` is a valid signature by `inviteSigner` over `(id, tenant)`; nonce matches `keccak256(abi.encode("ACCEPT", vault, id, termsHash, salt))` | Pulls `reserveTarget + rent` from tenant via `receiveWithAuthorization`; pays `rent` to payout; holds reserve; sets `start`, period 0 paid, **Active**; emits `LeaseAccepted`, `RentPaid` |
| `payRent(id, period, salt, validAfter, validBefore, v, r, s)` | Anyone | Active; period unpaid and uncovered; not more than one period early; nonce binds `(id, period, salt)` | Pulls `rent` from tenant, forwards to payout; marks paid; emits `RentPaid` |
| `claimMissedRent(id, period)` | Landlord | Active; unpaid and uncovered; `now ≥ due + grace`; `reserveHeld ≥ rent` | Moves `rent` from reserve to payout; marks covered; if reserve below target sets `cureDeadline`; emits `RentClaimedFromReserve` |
| `topUpReserve(id, amount, salt, validAfter, validBefore, v, r, s)` | Anyone | Active; `amount ≤ target − held` | Pulls `amount` from tenant into reserve; clears `cureDeadline` when target met; emits `ReserveToppedUp` |
| `terminateForDefault(id)` | Landlord | Active; either (a) a due+grace period is unpaid and reserve cannot cover it, or (b) `cureDeadline` has passed with a deficit | **Ending**; `moveOutAt = now`; emits `DefaultTerminated` |
| `startMoveOut(id, checklistHash)` | Landlord | Active and `now ≥ lease end`, or already Ending | **Ending**; stores checklist hash; emits `MoveOutStarted` |
| `proposeDeductions(id, amount, itemsHash)` | Landlord | Ending; within `claimWindow` of `moveOutAt`; `amount ≤ reserveHeld` | Stores proposal; `respondBy = now + responseWindow`; if `amount == 0` settles at once; emits `DeductionsProposed` |
| `acceptDeductions(id)` | Tenant | Ending with a proposal | Pays `amount` to payout, remainder to tenant; **Closed**; emits `SettlementFinalized` |
| `counterDeductions(id, concededAmount, counterItemsHash)` | Tenant | Ending with a proposal; `concededAmount ≤ amount` | Pays `concededAmount` to payout; returns `reserveHeld − amount` to tenant; locks `amount − concededAmount` as `contested`; sets `hardDeadline`; **Disputed**; emits `DeductionsDisputed` |
| `proposeSplit(id, landlordShare)` / `confirmSplit(id, landlordShare)` | Either party / the other party | Disputed; `landlordShare ≤ contested`; confirm must match the proposer's value and come from the other party | Pays `landlordShare` to payout, rest to tenant; **Closed**; emits `SplitAgreed` |
| `finalizeSilent(id)` | Anyone | Ending with a proposal and `now > respondBy` | Executes the proposal as written; **Closed** |
| `finalizeTimeout(id)` | Anyone | Disputed and `now > hardDeadline` | Splits `contested` 50/50; **Closed** |
| `releaseIfLandlordSilent(id)` | Anyone | Ending with no proposal and `now > moveOutAt + claimWindow` | Returns full reserve to tenant; **Closed** |
| `enableAutopay(id, deadline, v, r, s)` | Anyone (tenant's permit inside) | Active | Calls `permit` for the remaining rent total (`try/catch` to tolerate front-running); sets `autopay = true` (P1) |
| `disableAutopay(id)` | Tenant | Active | `autopay = false` (P1) |
| `collect(id, period)` | Anyone | Autopay on; period due and unpaid; sufficient allowance and balance | Pulls exactly `rent` from tenant to payout; emits `RentPaid` or `CollectFailed` without reverting the keeper (P1) |
| `requestPayoutChange(id, newPayout)` / `approvePayoutChange(id)` | Landlord / Tenant | Active | Payout changes only after tenant approval (P1) |
| Views | — | — | `getLease`, `periodState(id, k)`, `dueAt(id, k)`, `nextDue(id)`, `deficit(id)`, `leasesOfLandlord(addr)`, `leasesOfTenant(addr)` |

### 13.3 Events

`LeaseCreated`, `LeaseCancelled`, `LeaseAccepted`, `RentPaid`, `RentClaimedFromReserve`, `ReserveToppedUp`, `DefaultTerminated`, `MoveOutStarted`, `DeductionsProposed`, `DeductionsDisputed`, `SplitProposed`, `SplitAgreed`, `SettlementFinalized`, `ReserveReleased`, `AutopayEnabled`, `AutopayDisabled`, `CollectFailed`, `PayoutChangeRequested`, `PayoutChangeApproved`. Every event carries the lease id and the data the UI needs to render a receipt.

### 13.4 Custom errors

Use custom errors (cheaper and decodable by the UI): `NotLandlord`, `NotTenant`, `WrongStatus`, `OutOfBounds`, `PeriodAlreadySettled`, `TooEarly`, `TooLate`, `InsufficientReserve`, `AmountExceedsReserve`, `BadNonce`, `BadInviteSignature`, `NothingToCollect`, `WindowNotElapsed`. The frontend maps each to a plain sentence.

### 13.5 Invariants (must hold, and are fuzz-tested)

1. Token balance of the vault is at least the sum of `reserveHeld + contested` across all non-closed leases.
2. Rent payments never leave tokens in the vault.
3. A period is paid or covered at most once.
4. The landlord's total receipts for a lease never exceed the sum of settled rent plus agreed or defaulted deductions.
5. A closed or cancelled lease holds zero.
6. No function can move funds to an address other than the lease's landlord/payout or tenant.

### 13.6 Gasless model

- **Payment-type functions** (`acceptLease`, `payRent`, `topUpReserve`) take an EIP-3009 authorisation signed by the tenant. Anyone may submit them; the relayer pays gas. The authorisation names the vault as the only recipient (`receiveWithAuthorization`), so a leaked signature cannot be redirected.
- **Action-type functions** (`createLease`, `claimMissedRent`, `proposeDeductions`, `acceptDeductions`, `counterDeductions`, etc.) go through the forwarder with a signed `ForwardRequest`. The relayer submits; the vault reads the real signer through ERC-2771.

### 13.7 Known sharp edges to handle in code

- tUSD8 can be paused by its administrator and may support blacklisting. If the token reverts, payment functions revert without changing lease state; the UI shows "Payments are temporarily unavailable" rather than a raw error.
- Tokens sent directly to the vault by mistake are not recoverable (stated in docs; no admin rescue exists by design).
- Use `block.timestamp` only for coarse windows (seconds), never for fine ordering.

---

## 14. Signature flows (tUSD8)

### 14.1 EIP-3009 `ReceiveWithAuthorization`

Typed-data domain (from the token): `{ name: "tUSD8", version: "2", chainId: 44005, verifyingContract: 0x4565…3483 }`.

```
ReceiveWithAuthorization(
  address from,       // tenant
  address to,         // LeaseVault
  uint256 value,      // exact amount
  uint256 validAfter,
  uint256 validBefore,
  bytes32 nonce       // bound to lease and action
)
```

**Nonce binding (consent by construction).** The contract recomputes the nonce from known values plus a client-chosen `salt`:

| Action | Nonce |
|---|---|
| Accept | `keccak256(abi.encode("ACCEPT", vault, leaseId, termsHash, salt))` |
| Rent | `keccak256(abi.encode("RENT", vault, leaseId, period, salt))` |
| Top-up | `keccak256(abi.encode("TOPUP", vault, leaseId, amount, salt))` |

Because the token verifies the signature over the nonce, a valid signature proves the tenant authorised **this amount, for this lease, for these exact terms**. The accept signature therefore doubles as the tenant's agreement to the terms hash. The `salt` lets a tenant re-sign if an earlier authorisation was cancelled, without nonce reuse.

**Validity window.** `validAfter = now − 60 s` and `validBefore = now + 30 min` by default, so a stale signature cannot linger.

**Cancelling.** The token standard defines `cancelAuthorization`; confirm it exists on tUSD8 in the fork tests before the UI offers it. Until confirmed, rely on short validity windows.

### 14.2 EIP-2612 `permit` (autopay, P1)

Tenant signs `Permit(owner, spender = vault, value = remaining rent total, nonce, deadline)` once. The vault only ever pulls one `rent` per due period, so the allowance cap is an upper bound, not a spending licence. Revocation: `disableAutopay` (stops the vault), plus the tenant's own `approve(vault, 0)` from any wallet.

### 14.3 Forward requests (non-payment actions)

Standard OpenZeppelin `ForwardRequest` typed data (from, to, value = 0, gas, nonce, deadline, data). The relayer wraps and submits; replay protection comes from the forwarder's per-signer nonce.

### 14.4 Invite claim signature

A small EIP-712 message `InviteClaim(leaseId, tenant)` signed by the invite key. Binding the tenant address prevents anyone who merely observes the transaction from swapping themselves in.

---

## 15. Backend

### 15.1 API routes

| Route | Method | Purpose | Protection |
|---|---|---|---|
| `/api/relay` | POST | Accept a signed action; simulate; submit | Allowlisted selectors and targets; schema validation; per-IP, per-address and per-lease rate limits (Upstash); daily gas cap |
| `/api/auth/nonce`, `/api/auth/verify` | GET/POST | Sign-in with wallet | Short-lived nonce; session cookie |
| `/api/leases/[id]/document` | GET/PUT | Terms document by lease id | PUT only by landlord; server recomputes the canonical hash and compares with the on-chain `termsHash` |
| `/api/leases/[id]/evidence` | GET/POST | Evidence files | Parties only; SHA-256 stored; manifest hash is what goes on-chain |
| `/api/events` | GET | Cached events for a lease/address | Public; rebuilt from chain |
| `/api/keeper/run` | POST | Collect due autopay, finalise silent/timeout windows, sync event cache | Secret token; also callable on-demand from the demo page |
| `/api/record/share` | POST/DELETE | Create or revoke a rent-record share token | Tenant session |
| `/api/ai/lease-draft` | POST | Draft structured terms from text (P1) | Session; rate-limited; validated output only |
| `/api/drip` | POST | (Optional) tiny tQDAY drip for quick-wallet users who want to send their own transactions | One per address; shared rate limit |

### 15.2 Relayer rails (copying the starter kit's discipline)

- Call only the vault and forwarder, only allowlisted function selectors.
- For payments, read the expected amount from chain state and refuse mismatches. Never relay arbitrary amounts.
- **Simulate before sending**; skip actions already applied.
- Refuse well-known public keys on any real network; keep only a small tQDAY balance in the relayer wallet.
- Limits live in a shared store, not memory.
- Send legacy (type 0) transactions.

### 15.3 Keeper

Runs on a GitHub Actions schedule and on demand. Tasks: sync new events in 900-block chunks from the last stored block; call `collect` for due autopay leases; call `finalizeSilent`, `finalizeTimeout` and `releaseIfLandlordSilent` when windows elapse. Every action is permissionless on-chain, so a failed keeper never blocks users: the UI also shows the same buttons to the parties.

### 15.4 Data model (Supabase)

| Table | Key columns |
|---|---|
| `lease_documents` | `lease_id`, `terms_hash`, `json`, `created_by`, `created_at` |
| `evidence_files` | `id`, `lease_id`, `uploader`, `kind` (checklist/photo/receipt/note), `sha256`, `storage_path`, `created_at` |
| `profiles` | `address`, `display_name`, `email` (optional, opt-in), `notify_flags` |
| `events_cache` | `tx_hash`, `log_index` (unique), `block`, `lease_id`, `name`, `args_json` |
| `sync_state` | `key`, `last_block` |
| `shared_records` | `token`, `address`, `scope`, `expires_at`, `revoked_at` |

Row-level security: documents and evidence readable only by the lease's landlord and tenant (verified by session address); shared records readable by token only.

### 15.5 Terms document

A canonical JSON document (RFC 8785 canonicalisation) containing property description, parties' display names, rent and schedule, reserve, house rules, inclusions, and the move-out rules in plain language. `termsHash = keccak256(canonicalJson)`. The UI recomputes and compares on every load and shows the verified badge. No personal data other than what the parties choose to include is placed on-chain.

---

## 16. Frontend implementation notes

- **State:** TanStack Query for chain reads with HTTPS polling (no WebSocket RPC); poll lease pages every ~15 s, faster during a pending transaction.
- **Logs:** always read in ≤ 900–1,000-block chunks from the stored deploy block; prefer the events cache and fall back to chain.
- **Transactions:** every action runs through one `useAction` hook: *preflight → show "You are about to…" → sign → relay → wait → success with receipt*. Errors decode through the custom-error map.
- **Time:** show local time with UTC on hover; due dates display as dates ("Due 6 Jan"); windows display as countdowns.
- **Money:** one formatting utility (6-decimals ↔ display). Never use floating point for amounts; use `bigint` throughout.
- **Network:** single supported chain; show a calm banner when the wallet is on another network with a one-tap switch.
- **Fonts:** self-host woff2 (the starter kit notes that Google font loading breaks its build setup); build with webpack as the kit does.
- **Printing:** receipts and statements have print stylesheets; no PDF library required for P0.
- **Analytics:** none by default. If added, exclude URL fragments so invite keys never leave the browser.

---

## 17. AI assistive layer (P1)

**Principle:** AI drafts; humans decide; chain enforces. The AI never signs, never submits, never touches funds, and no contract behaviour depends on it.

| Feature | Input | Output | Guardrails |
|---|---|---|---|
| **Fill from description** | Free text ("2-bed in Yaba, 85,000 a month, 12 months, water included, no pets") | Structured draft of lease fields | Zod schema; unknown fields stay empty; user reviews every field before signing |
| **Explain this lease** | The terms document | A plain-language summary at reading-age ~12, plus "what happens if I'm late" | Summary is clearly labelled as a summary; the source text is always one tap away |
| **Move-out helper** | Landlord's rough notes and photo captions | A draft itemised-deduction list with amount fields left blank for the landlord | Landlord sets all amounts; evidence must be attached per line |

UI placement is minimal: one inline "Draft from description" link in the wizard and one "Explain" link on the acceptance screen. No chat window, no sparkle icons. A feature flag disables the layer cleanly if the API is unavailable.

---

## 18. Optional: post-quantum lease seal (P2)

Leases outlive today's signature schemes, so a record signed only with elliptic curves may not stay trustworthy for decades. This is also where Aevum's post-quantum direction is relevant.

- Each party derives an **ML-DSA-65** key deterministically from a wallet signature over a fixed message (no new secret to store).
- Both sign the lease's `termsHash`. The two signatures (≈3.3 KB each) are stored off-chain; **only their hash is anchored on-chain** via `anchorSeal(leaseId, sealHash)`.
- The lease page shows "Sealed with post-quantum signatures" with a "Verify" action that checks the signatures in the browser.
- **Honest scope:** on testnet this is attestation and anchoring, not on-chain verification of the signatures. Native post-quantum signing on Aevum is on QDay's roadmap; do not claim otherwise.
- Because several other entries already include post-quantum attestation, treat this as polish, not the core story.

---

## 19. Demo page (`/demo`)

**Purpose:** let a judge experience the whole lifecycle in about three minutes, on the **real testnet**, without needing funds, while being honest that time is compressed.

### 19.1 Principles

- It uses the same contract and the same UI components as the real app. It is a guided scenario, not a mock.
- A clearly visible label: **"Demo mode — a month lasts 2 minutes. Test tokens only."**
- The recorded run uses 0.10 tUSD8 per period and a 0.20 tUSD8 reserve. The homepage’s naira figures illustrate the local rental context; they are not a conversion or a settlement currency.
- A **"Verified run"** tab shows a previously recorded full lifecycle with every transaction hash and explorer link, so the page still proves the product if the demo wallets run out of funds.

### 19.2 Scenario script

| Step | What happens | Who acts |
|---|---|---|
| 1 | "Chidi" (landlord) creates a 4-month lease | Demo landlord wallet |
| 2 | The visitor opens the invite as "Amaka" (tenant) and taps **Accept and fund** | Visitor's wallet or a demo tenant |
| 3 | Month 1 is paid at signing; the ribbon updates live | — |
| 4 | Month 2: visitor taps **Pay rent**; receipt appears | Tenant |
| 5 | Month 3: visitor **skips**; after grace, landlord taps **Claim from reserve**; the ribbon shows "covered" | Landlord |
| 6 | Tenant tops up the reserve | Tenant |
| 7 | Lease ends; landlord starts move-out and proposes a deduction with two itemised lines | Landlord |
| 8 | Visitor counters one line; the uncontested parts settle instantly; the contested amount is locked | Tenant |
| 9 | The parties agree a split; lease closes; the settlement statement renders | Both |

Each step shows the real transaction link and a one-line "what the contract just enforced". Controls: **Pause**, **Skip ahead** (jumps to the next window), **Reset** (new demo lease).

### 19.3 Implementation notes

- Demo wallets are server-held, testnet-only keys with strict spend caps, used only by `/api/demo/*` routes; never reuse them elsewhere.
- Demo lease parameters use the demo column of section 8.3; the contract's 60-second minimums permit this.
- The keeper endpoint is called by the page while open so silent windows finalise on time.

---

## 20. Security and threat model

| Threat | Mitigation |
|---|---|
| Landlord claims rent that isn't owed | Claims only after due + grace, only for unpaid/uncovered periods, one rent per claim, capped by reserve |
| Landlord stays silent at move-out | Anyone can return the full reserve after the claim window |
| Landlord inflates deductions | Capped at reserve; itemised with evidence hashes; tenant can counter; only contested amount is locked; hard-timeout split is pre-agreed |
| Tenant stalls to keep the deposit | Silence finalises the proposal after the response window |
| Tenant empties wallet / stops paying | Reserve covers missed months; default termination after cure window |
| Account hijack redirects rent | Payee lock: payout changes need tenant approval |
| Replay or redirect of a signed payment | EIP-3009 `receiveWithAuthorization` to the vault only; nonce bound to lease, action and terms; short validity |
| Someone observes an invite transaction and swaps in their address | Invite signature binds the tenant address |
| Relayer abuse | Allowlist, simulation, exact-amount checks, shared-store rate limits, daily cap, minimal balance |
| Forwarder misuse | OpenZeppelin forwarder verifies signatures; vault trusts only that instance; no value forwarded |
| Reentrancy | Checks-effects-interactions, `ReentrancyGuard`, `SafeERC20`, no callbacks to untrusted contracts |
| Token admin pauses or blacklists | Reverts safely; documented; UI explains |
| Time manipulation | Windows are coarse; validators' small skew is immaterial |
| Evidence tampering | Hash anchored on-chain at the time of proposal |
| Privacy | On-chain addresses and amounts are public; documents are access-controlled off-chain; shared records are opt-in and revocable. Stated plainly in the FAQ |
| Secret leakage | Invite key travels in the URL fragment and has a browser-only encrypted backup; session cookies are HttpOnly; no private keys in the repo |

**Not audited.** The docs and README say so.

---

## 21. Testing and verification

### 21.1 Contract tests (Foundry)

- **Unit tests** for every rule in sections 8 and 13, including each failure path and each custom error.
- **Fuzz tests:** amounts, timestamps, period indices, and orderings of claim/top-up/pay.
- **Invariant tests** (stateful handlers over many random actions) for the invariants in 13.5.
- **Fork tests against the real tUSD8** on a local fork of Aevum: confirm the EIP-712 domain, permit behaviour, `receiveWithAuthorization`, and whether `cancelAuthorization` exists.
- **Shanghai check** (starter kit's opcode scanner) in CI; compile with `evm_version = "shanghai"`; run any local anvil with `--hardfork shanghai`.

### 21.2 Application tests

- Playwright flows against a local fork (landlord creates → tenant accepts → pay → miss → claim → top up → move-out → dispute → settle).
- Relayer tests: allowlist, amount mismatch rejection, rate limit.
- Accessibility checks (axe) on the main screens; keyboard-only run-through.

### 21.3 Live evidence run

A scripted run on the real testnet that executes the full lifecycle and records every transaction hash, then **attempts abuse** and records the refusals: claiming before grace, double claim, claiming a paid period, replaying a payment signature, changing payout without approval, finalising before the window, wrong-actor calls. Output is written to `ONCHAIN-EVIDENCE.md` with explorer links and the exact commit hash. This directly supports the judging criteria for technical quality and safety.

### 21.4 Manual pre-submission checklist

Fresh browser profile on a phone; invite link opened in a private window; wrong-network wallet; zero-balance tenant; relayer low on gas; page reload mid-transaction; explorer links resolve; no console errors on main screens.

---

## 22. Hackathon compliance

### 22.1 Rules matrix

| Requirement (from the challenge page) | How Rentave satisfies it | Evidence artifact |
|---|---|---|
| One complete stablecoin payment flow on Aevum Testnet using tUSD8 | Full lease lifecycle: fund, pay monthly, claim, settle, all in tUSD8 | Live app + `ONCHAIN-EVIDENCE.md` |
| **All settlement and traffic on Aevum Testnet** | Single supported chain 44005; no other chain code paths | Contract addresses, tx hashes |
| Public GitHub repo with clean, readable code | Monorepo, documented structure, typed and tested; no dedicated web lint command | Repo URL |
| Permissive licence (MIT or Apache 2.0) | MIT | `LICENSE` |
| Credit reused code; list third-party licences | Starter kit (MIT, © PQA Labs), OpenZeppelin (MIT), others in `NOTICE.md`; header comments above borrowed snippets | `NOTICE.md`, README credits |
| Evidence of Aevum / QDay integration | Contracts on Aevum, tUSD8 EIP-3009/2612, starter-kit helpers, official explorer links | `ONCHAIN-EVIDENCE.md` |
| Live deployment, prototype interface or Docker image | Vercel deployment + demo page; `make fork` for local testing | Live app and recorded replay |
| Project documentation: problem, architecture, core workflows, technologies | This spec distilled into `docs/` and the README | `docs/` |
| Core building during the build window (16 Nov–11 Dec) | New repository; commit history inside the window; no pre-existing product | Git history |
| Adding tUSD8 to an existing product does not count | Not applicable: new product | — |
| Testnet and test tokens only; no tokens issued | No token, no promises, clear testnet badge | README, FAQ |
| Top 5 present a 3–5 minute live demo; at least one team member attends live (15 Dec, 06:00 UTC) | You attend live; demo script prepared (22.4) | Calendar |
| Submit on DoraHacks before **11 Dec 08:00 UTC** (09:00 your time) | Submission package ready earlier than the deadline | DoraHacks BUIDL |

The DoraHacks page rules override anything here; re-read them before submitting.

### 22.2 Judging map (100 points)

| Criterion | Points | What to show |
|---|---|---|
| Innovation and originality | 20 | A rent product that is neither a lender nor escrow-only: reserve-backed monthly rent, evidence-based deposit settlement, payee lock, shareable rent record |
| User experience and presentation | 15 | Designed look (section 10), one clear action per state, mobile-first, no jargon |
| Technical quality and platform integration | 15 | Gasless EIP-3009/712 flows, nonce-bound consent, Shanghai-safe contracts, chunked log reads, fork-tested against real tUSD8 |
| Real-world utility | 15 | Evidence from Nigerian and Indian rent markets; both landlord and tenant incentives; rent record |
| Safety, trust and controls | 15 | Caps, windows, payee lock, no admin keys, invariants, live attack-refusal evidence |
| Clear, well-structured demo | 10 | `/demo` compressed-clock scenario plus verified-run tab and a tight video |
| Documentation | 10 | README, architecture, security, judging map, evidence file |

### 22.3 Submission package

```
/README.md                 problem → solution → live link → how to run → addresses → credits
/LICENSE                   MIT
/NOTICE.md                 third-party code and licences; starter-kit credit
/docs/ARCHITECTURE.md      sections 11–16 of this spec
/docs/WORKFLOWS.md         journeys A–G with diagrams
/docs/SECURITY.md          threat model and limits
/docs/JUDGING.md           criteria → evidence (22.2)
/ONCHAIN-EVIDENCE.md       addresses, deploy txs, lifecycle txs, refused-abuse txs, exact commit
/contracts  /web  /keeper  /scripts  /packages/aevum
```

**README must include:** one-paragraph pitch; screenshot of the lease room; live URL; contract addresses with explorer links; the exact deployed commit; how to run locally against a fork; honest limitations; credits ("Based on Aevum Starter Kit (MIT, PQA Labs)"). The explorer's contract verification is not working on Aevum, so linking source and commit is the substitute.

**Repository hygiene:** no keys in git; `.env.example` only; MIT headers where required; clear commit messages inside the build window.

### 22.4 Demo video outline (3–5 minutes)

1. **The problem** (20 s): a year upfront vs a deposit that vanishes.
2. **Landlord creates a lease** (30 s): money summary, invite link.
3. **Tenant accepts with one signature** (30 s): verified-document badge, funded, first month paid.
4. **Pay rent; a missed month; claim from reserve; top-up** (60 s): the period ribbon changing.
5. **Move-out and dispute** (60 s): itemised proposal, counter, partial instant settlement, split.
6. **Proof** (30 s): receipts, explorer links, evidence file.
7. **Close** (20 s): who it helps; what's next on mainnet.

Keep narration plain; show the real app, not slides.

### 22.5 DoraHacks listing

**Track:** *Another business payment tool* (primary), with *Decentralized Payments* and *Invoice Payments* as relevant secondary framing in the description.
**One-line pitch:** *"Monthly rent. Protected reserves. Verifiable rental history."*
**Description:** problem (two sentences with the evidence), solution (the three promises), what runs on Aevum (lease vault, tUSD8 gasless flows), links (repo, live app, demo, video, evidence file).

---

## 23. Aevum and QDay checklist

| Item | Setting |
|---|---|
| Chain | QDay Aevum Testnet, ID 44005 (0xABE5) |
| RPC | `https://rpc-test.qday.info` — HTTPS only, **no WebSocket** |
| Explorer | `https://explorer-test.qday.info` |
| Gas token | tQDAY (18 decimals), ~1 gwei |
| Stablecoin | tUSD8, 6 decimals, EIP-2612 permit, EIP-3009; domain name `tUSD8`, version `2` |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |
| EVM | **Shanghai** — no `MCOPY`, `TSTORE`/`TLOAD`, blob opcodes |
| Transactions | Legacy (type 0) everywhere: `--legacy` in Forge, `type: "legacy"` in viem |
| Logs | `eth_getLogs` limited to 1,000 blocks per request; chunk and store the deploy block |
| Contract verification | Not available yet; publish addresses, source and exact commit instead |
| Faucet | Discord `/faucet <address>` (join, react in `#verify`) gives 1 tQDAY + 5 tUSD8 once per account and address; the web faucet at `faucet.qday.info` is challenge-protected. Faucet supply is small, so keep every demo amount in cents |
| Support | Builder Challenge Discord channels, Monday–Friday 10:00–18:00 HKT |
| Mainnet | Scheduled for Q1 2027; participants get a fast track into the builder program |

---

## 24. Honest limitations and roadmap

**Limitations to state openly in the docs:**

- **Currency:** tUSD8 is a dollar token; rents in Nigeria and many other markets are priced in local currency. On testnet the app is dollar-denominated. A real launch needs a local-currency stablecoin or conversion, plus on/off-ramps.
- **Law:** the contract enforces payment rules, not tenancy law. It does not evict anyone and is not legal advice.
- **Adoption:** the landlord must agree to a smaller reserve in exchange for monthly rent. The product's bet is that a two-month reserve is a better deal than a missed-rent lawsuit; this needs real-world validation.
- **Reserve burden:** two months is far lower than twelve but may still be hard for some tenants; the reserve multiple is adjustable down to 1×.
- **Centralised helpers:** the relayer and keeper are conveniences. Every action is also directly callable by the parties, so nothing depends on them for safety, only for convenience.
- **Token control:** tUSD8's issuer can pause it; mainnet stablecoins have similar controls.
- **Privacy:** on-chain data is public. Document and evidence access is controlled off-chain.
- **Unaudited testnet code.**

**Mainnet roadmap (post-challenge):** independent audit; local-currency stablecoin and display; off-ramp and landlord payout partners; per-jurisdiction lease templates; optional rent-default insurance partner; native post-quantum signing when Aevum supports it; renewal, co-tenants and early termination.

---

## 25. Open decisions and my defaults

| Decision | Default chosen here | Alternative |
|---|---|---|
| Wallet approach | Standard wallets in P0, quick wallet in P1 | Quick wallet first if you expect most judges to have no wallet |
| Reserve default | 2× monthly rent | 1× or 3× |
| Grace / cure / windows | 5 / 14 / 14 days (see 8.3) | Shorter for a more landlord-friendly product |
| Dispute default | 50/50 of the contested amount at 30 days | Named arbiter (P2) |
| Primary track | Another business payment tool | Invoice Payments |
| Currency display | Dollars | Add an indicative local-currency line later |
| Email reminders | Optional, opt-in | Skip for the hackathon |
| Name | "Rentave" placeholder | Your choice; one config constant |

---

## 26. Glossary

| Term | Meaning |
|---|---|
| **Reserve** | The small tenant-funded amount held by the vault as protection against a missed month and the tenant's refundable deposit |
| **Period** | One payment cycle (monthly in production) |
| **Grace** | Time after a due date before the landlord may claim |
| **Cure window** | Time the tenant has to restore the reserve after a claim |
| **Covered by reserve** | A period paid from the reserve because the tenant missed it |
| **Payee lock** | The landlord's payout address cannot change without the tenant's approval |
| **EIP-3009** | Token standard for signed, relayable transfers |
| **EIP-2612 (permit)** | Token standard for signed allowances |
| **EIP-712** | Standard for signing structured, human-readable data |
| **ERC-2771** | Standard that lets a trusted forwarder submit transactions on a user's behalf |
| **Keeper** | A service that triggers time-based, permissionless actions |
| **Terms hash** | A fingerprint of the exact lease document stored on-chain |

---

## 27. Sources

Research gathered 5–6 December 2026.

- **[S1]** Pulse Nigeria — "Monthly vs. annual rent in Nigeria: Which option is actually better in 2026?" https://www.pulse.ng/story/monthly-vs-annual-rent-nigeria-2026052809345131010
- **[S2]** African Arguments — "What will it take for monthly rent payment to work in Nigeria?" https://africanarguments.org/2022/07/what-will-it-take-for-monthly-rent-payment-to-work-in-nigeria/
- **[S3]** The Condia — "Why Africa's rent market resists monthly payments" https://thecondia.com/?p=23261
- **[S4]** Leadership Nigeria — "Rent default cases rise over hardship, cost of living" https://leadership.ng/rent-default-cases-rise-over-hardship-cost-of-living
- **[S5]** Business Today — "'The biggest scam in Bengaluru': Investment advisor calls out city's rental deposit trap" https://www.businesstoday.in/personal-finance/real-estate/story/the-biggest-scam-in-bengaluru-investment-advisor-calls-out-citys-rental-deposit-trap-472022-2025-04-15
- **[S6]** QDay — Aevum Builder Challenge #1 https://qday.io/builder-challenge
- **[S7]** QDay — Build on QDay https://qday.io/build
- **[S8]** QDay — Aevum Starter Kit (MIT, © PQA Labs) https://github.com/qday-io/aevum-starter-kit
- **[S9]** Design guidance on avoiding generic generated UI — https://github.com/Laith0003/ux-skill/wiki/How-to-detect-AI-slop-in-your-design and https://raw.studio/blog/how-wise-uses-3-transparency-first-ux-principles/
