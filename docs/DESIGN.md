# Design system and redesign notes

This document preserves the original reference study and redesign decisions. Sections 2–7 are historical; the deployed build follows the later Ramp-inspired direction requested for Rentave.

**Current source of truth:** [`web/src/styles/tokens.css`](../web/src/styles/tokens.css), [`marketing.css`](../web/src/styles/marketing.css) and [`workspace.css`](../web/src/styles/workspace.css). The current product uses the supplied forest-and-gold mark, mineral-white surfaces, Instrument Sans, IBM Plex Mono for technical details, a left-hand desktop workspace, and responsive tabs on phones. The Lagos naira prices are illustrations; transactional screens use exact `tUSD8`. The replay is deliberately readable and read-only. See [SUBMISSION.md](SUBMISSION.md) for current verification and unresolved checks.

---

## 1. Method

1. Captured Ramp, Paddle and Mercury at 1440 px and 390 px with Playwright (installed Chrome),
   saving full page, header, first viewport and footer screenshots plus measured DOM values.
   Screenshots live in git-ignored `docs/design-refs/`; numbers are in `docs/design-refs/metrics.json`.
2. Captured the current Rentave screens the same way into `docs/design-refs/current/`.
3. Attempted Mobbin (see §3). Login-gated, so we did not scrape around it. Used public product
   sites (Wise, Monzo, Linear, Notion) as fallback pattern evidence.
4. Wrote the audit (§4) and this design system (§5–§7) before changing any code.

Reference screenshots are third-party material. `docs/design-refs/` is git-ignored and must never
be committed.

---

## 2. Reference study

Measured values are real DOM reads, not guesses. Where a value looked like a browser default
(e.g. `letter-spacing: normal`) it is reported as-is.

### 2.1 Ramp — structure, density, confidence

**Measured (desktop 1440):**
- Body sans `Lausanne, Arial` at 16 px / 24 px, near-black on white.
- Hero `h1` 64 px / 64 px, weight 400, tracking ≈ 0, copy "Time is money. Save both."
- Header 62 px tall, transparent, no border, nav links 14–16 px.
- Content widths: 1440 px section wrappers with an inner column near 1315 px.
- 9 sections, ~30 card-like blocks, 12 buttons, 32 images, 18 SVGs, 85 elements with a
  transition or animation.
- Footer 1488 px tall: 6 columns of links, dense legal paragraphs, an email capture, app badges.

**Layout top to bottom:** announcement/utility → compact header → oversized one-line black sans
headline → product UI as the hero visual → logo row → feature sections in tight multi-column
grids → metrics band → testimonials → dark closing CTA → very large structured footer.

**Header:** quiet, thin, left wordmark, centre nav, right "Sign in" + filled "Get started". No
shadow. The calm header lets the huge type carry the page.

**Hero:** one very large sans line, generous white space, then a real dashboard screenshot. The
product is the proof; copy is minimal.

**Section rhythm:** dense. Sections butt against each other with thin dividers and small gaps;
lots of information per screen. Cards are flat with hairline borders and 8–12 px radii.

**Type:** one sans family across the whole page, 400 for display, 500–600 for labels. Hierarchy
comes from size and weight, not colour.

**Colour:** white, black, one acid-lime accent used sparingly (buttons, highlights). No gradients.

**Premium factor:** scale + restraint. A few enormous elements, everything else tiny and precise.

**What we take:** the work-queue logic and information density; the compact, shadowless sticky
header; the "product UI is the hero" idea; flat cards with hairline borders; a single confident
accent; the six-column footer organisation.
**What we leave:** the acid-lime brand colour, the one-line 64 px sans headline (we use a serif),
the logo wall and metrics/testimonial bands (not allowed and not honest here), and the extremely
dense legal wall (we keep a short honest block).

### 2.2 Paddle — warm editorial, cream on ink

**Measured (desktop 1440):**
- Body `Inter Variable` 20 px / 30 px, ink `oklch(0.2182 0.0099 88.8)` on cream
  `oklch(0.9796 0.0017 67.8)` (a warm off-white).
- Hero `h1` 64 px / 64 px, weight 400, tracking −0.64 px, two centred serif lines.
- Header 100 px tall, 24 px vertical padding, semi-transparent cream.
- Content max ~1248 px.
- Footer 766 px, dark ink `oklch(0.2182 …)` with a utility strip above it, 6 columns, logo + socials,
  bottom legal row.
- 29 motion elements; mostly hover and reveal, no looping decoration.

**Layout:** announcement bar → tall calm header → centred serif headline + subhead + two buttons →
logo row → large product panel (cream card with a phone/UI composite) → customer-story cards →
metrics row → feature grid with small icons → full-bleed yellow CTA → dark three-column "Explore /
Pricing / Get started" band → dark six-column footer.

**Header:** tall and airy, logo left, plain nav centre, outlined "Get started" + filled dark
"Book a demo" right. The announcement bar is a thin dark strip.

**Hero:** serif, centred, two short lines, lots of cream. Reads like an editorial masthead, not a
SaaS template. Subhead is large (20 px) and comfortable.

**Section rhythm:** generous but not empty; large cream panels alternate with a dark band and one
bold accent block. Sections are separated by tone, not borders.

**Type:** serif display (looks like a transitional serif) + Inter body. Serif carries emotion;
sans carries detail. Very few sizes.

**Colour:** warm cream base, near-black ink, one saturated accent block (yellow) and dark ink
bands. Green only in a status dot.

**Premium factor:** paper-like warmth, tall header, editorial serif, and the confidence to leave
space.

**What we take:** the warm paper base and cream panels; serif display headlines; a tall, calm
header; the light/dark alternation; the "paper on slate" dark bands; the footer utility strip with
a status dot; comfortable body leading.
**What we leave:** Inter (forbidden), the exact cream/yellow palette, centred two-line hero
composition, the customer-story and metric cards (not honest for us), and the logo/social rows.

### 2.3 Mercury — calm, spacious, product-first

**Measured (desktop 1440):**
- Body `arcadia` 16 px / 24 px, black on transparent (dark hero behind).
- Hero `h1` ≈ 49.3 px / 54.3 px, weight 480, "Radically different banking".
- No semantic `<header>` element; navigation is a fixed custom bar (so no header metrics).
- Content widths: 1440 px wrappers with a 1024 px inner column.
- 14 sections, 28 buttons, 25 images, 42 SVGs, 90 motion elements.
- Footer 709 px, dark, legal-heavy.

**Layout:** dark photographic hero with a short calm headline → product dashboard as the visual →
feature story sections with real UI → trust/security → pricing/CTA → dark footer.

**Header:** floats over the hero, minimal, logo left, a few links, "Log in" + filled CTA.

**Hero:** short headline, one supporting line, a real product screenshot. No hard sell. The
restraint is the message.

**Section rhythm:** very spacious. Large vertical gaps, wide margins, one idea per section.

**Type:** one geometric-ish sans, medium weight for display, normal weight for body. Low contrast
between heading sizes; hierarchy comes from space and imagery.

**Colour:** dark slate hero, white product surfaces, one purple CTA (which we must avoid). Muted
neutrals.

**Premium factor:** space, real product UI, and a dark/light contrast that feels like a private
bank, not a startup.

**What we take:** the product-first hero with real UI; spacious section rhythm; a dark inset band
for contrast; short calm headlines; the idea that the interface itself is the marketing.
**What we leave:** the photographic hero, the purple accent (forbidden), the near-invisible
hierarchy, and the legal-wall footer.

### 2.4 Synthesis — one coherent direction

We are not mashing three sites together. The system takes:

- **Paddle's material:** warm paper, cream panels, serif display, paper-on-slate dark bands.
- **Mercury's composition:** product UI as the hero, calm spacing, dark inset contrast.
- **Ramp's structure:** compact sticky header, work-queue density inside the app, six-column
  footer organisation, flat hairline cards.

The result is "a tenancy agreement, set like a private-bank statement": editorial at the top,
instrument-panel dense inside the app, one deep-green accent, money always in mono.

---

## 3. Mobbin research

**Status: blocked.** `https://mobbin.com/explore` stops at "Log in or join for free to continue
browsing". Full search, flows and screen images require a paid plan, and agent access is via the
Mobbin MCP on Pro/Team/Enterprise. Per the brief we did not scrape around the login wall.

**What is needed to proceed with Mobbin:** one of —
- Mobbin MCP access (Pro+) configured for this agent, or
- 15 exported screenshots placed in `docs/design-refs/mobbin/` covering: a fintech dashboard with a
  next action, a payment confirmation, a status timeline, a document/signing review, an empty
  state, a mobile bottom-sheet nav, and a settings screen.

**Fallback used (public product sites, captured locally):** Wise, Monzo, Linear, Notion. These are
public marketing pages that show real app UI, captured at 1440 and 390 px into
`docs/design-refs/patterns/`.

### Mobbin-derived patterns

Attribution is honest: "observed" means we captured the public product site; "known pattern"
means it is a widely shipped pattern we did not capture, and it is flagged as such.

| Pattern | Source | Where it applies |
|---|---|---|
| Product UI as the hero visual | Mercury, Linear, Wise (observed) | Landing hero: a real lease-room panel, not an illustration |
| Work-queue dashboard, one next action per row | Linear (observed); Mercury/Ramp (observed) | `/app` dashboard: one row per lease with a single primary action |
| Numbered onboarding stepper | Monzo "Apply in 10 minutes" (observed) | New-lease wizard and invite acceptance |
| Dark ink inset CTA band | Wise "Meet money without borders", Monzo hero (observed) | Landing closing CTA and footer |
| Exact-amount payment confirmation + receipt | Wise transfer widget (observed) | Pay screen and receipt: amount, fee "none", destination |
| Giant wordmark footer | Monzo, Paddle (observed) | Footer base line |
| Status timeline with timestamps and receipts | Ramp/Mercury activity (observed) | Lease room activity feed |
| Document review with verified badge + parties + hash | DocuSign-style (known pattern) | Invite screen and lease-room document header |
| Empty state = one sentence + one action | Linear, Mercury (observed) | Dashboard, activity, settings |
| Mobile bottom-sheet navigation | iOS fintech apps (known pattern) | Header sheet menu on mobile |

We adapt these, we do not recreate another company's screen.

---

## 4. Current problems

Screenshots: `docs/design-refs/current/*-{desktop,mobile}.png` (git-ignored). Measured from the
live app at 1440 and 390 px.

### 4.1 Structure

1. **No app shell.** `/app`, `/app/settings`, `/app/leases/new`, `/pay` and `/moveout` all reuse the
   marketing header and drop content into the page. There is no product navigation, no page-header
   pattern, and no persistent sense of "inside the app".
2. **Dashboard is a marketing empty state.** With no wallet it is a heading, two lines and two
   buttons, followed by ~600 px of empty paper. It does not look like a work queue.
3. **Lease room has no focal action.** The "next action" card exists but is visually a bordered box
   with a status chip; the eye goes to the large empty "Lease in progress" panel instead.
4. **Landing is a thin one-pager.** It is missing the problem statement, audience paths
   (landlord/tenant), a real reserve explainer, receipts/evidence, a trust block, an FAQ and a
   closing CTA band. It reads as a spec summary, not a launch page.

### 4.2 Type

5. **No single scale.** Measured `h1` sizes across screens: 30.4, 32, 38.4, 42.4, 49.6, 51.2 px.
   Micro sizes are 0.82/0.76/0.72 rem (≈13.1/12.2/11.5 px). These are ad-hoc, not a scale.
6. **Hero wrapping is bad.** At 1440 the landing headline breaks into five ragged lines inside a
   1.08fr column while the preview sits in a narrow right rail with dead space.
7. **Hierarchy is flat.** Section headings, card titles and body all cluster around the same weight;
   the serif is used for nearly every heading, so nothing feels like an instrument label.

### 4.3 Spacing and layout

8. **Large dead areas.** Dashboard empty state, landing mid-page, and the footer's right two-thirds
   are empty. Section padding is inconsistent (hero 72/64, sections 56, footer 88 top).
9. **Footer is unbalanced.** Three columns in a 1180 px container, leaving ~50% empty; no dark band,
   no product/resources/contracts grouping, no legal depth.
10. **Mobile header breaks.** At 390 px the links wrap into a row above the wordmark and the
    Testnet chip + Connect button crowd a second row — visible in `landing-mobile.png`.

### 4.4 Components

11. **Buttons look default.** 44 px tall, 2 px radius, one sage green; primary/secondary/danger are
    distinguished only by fill. Disabled is pale sage with no clear reason. No spinner state.
12. **Inputs are placeholder-led.** Labels are 0.82 rem, examples live only in placeholders, no
    inline error styling, no helper text pattern.
13. **Chips are inconsistent.** "Testnet" (amber outline), "Sample" (rotated stamp), "Active" (dot),
    period states (dot) all use different treatments.
14. **Data viz is too thin.** Period bars are 14 px, the reserve track is 10 px, with no scale
    labels or target annotation beyond a 2 px tick.
15. **Receipts are developer-facing.** They print raw event args (`leaseId: 2`,
    `tenant: 0x…`) with no human summary, no amount block and no restrained stamp.
16. **Demo step card collapses.** In `demo-desktop.png` the step text wraps one word per line in a
    narrow column.

### 4.5 Colour, motion, states

17. **Flat colour.** One cream value everywhere; no tonal layering, no dark band, muted green.
18. **Contrast risks.** Muted `#5b544a` on `#f5f0e6` is borderline for small text; the amber
    "Testnet" text and some status text are low-contrast.
19. **Motion is accidental.** Only a skeleton shimmer and a gauge width transition; no purposeful
    state transitions, sheet motion or accordion easing.
20. **States are uneven.** Public pages have no loading skeletons; error boxes are bare; success is
    a left border; empty states are text only.

---

## 5. Design system

### 5.1 Concept

**"The tenancy agreement, set like a bank statement."** Warm paper, ink, hairline rules, mono for
money, one deep-green accent, restrained stamps only on receipts. Editorial on the marketing side;
instrument-panel dense inside the app.

### 5.2 Colour

One primary accent (deep green). Status colours only for status. No purple/indigo/violet. No
gradients. Neutrals are warm, not grey.

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F6F1E7` | page background |
| `--paper-raised` | `#FBF7EF` | cards, inputs |
| `--paper-sunken` | `#EDE5D6` | wells, code, inset panels |
| `--ink` | `#17140F` | primary text, dark bands |
| `--ink-2` | `#4A443B` | secondary text |
| `--ink-3` | `#6B6357` | meta text (AA on paper) |
| `--ink-inverse` | `#F6F1E7` | text on ink |
| `--rule` | `#D8CFBD` | hairline borders |
| `--rule-strong` | `#17140F` | document rules |
| `--accent` | `#174A3A` | primary action, focus, brand |
| `--accent-hover` | `#0F3A2D` | hover |
| `--accent-soft` | `#DCE6DE` | accent tint |
| `--paid` | `#2F6B4F` | status: paid |
| `--due` | `#8A5A12` | status: due / testnet |
| `--late` | `#A33A2B` | status: overdue / destructive |
| `--on-dark-rule` | `rgba(246,241,231,0.18)` | rules on ink |

Dark bands use `--ink` background with `--ink-inverse` text; this is the Paddle/Mercury
"paper on slate" move.

### 5.3 Typography

Open-licensed, self-hosted (already in `web/public/fonts/`), no runtime Google fetch.
- Display serif: **Fraunces** (variable, opsz) — headlines and document titles.
- UI/body sans: **Instrument Sans** (variable) — navigation, labels, body.
- Mono: **IBM Plex Mono** (400/500, tabular numerals) — money, hashes, timestamps, receipts.

**One modular scale. No other sizes.**

| Token | Size / line-height | Tracking | Use |
|---|---|---|---|
| `--text-xs` | 12 / 16 | +0.01em | micro labels, table meta |
| `--text-sm` | 14 / 20 | 0 | helper text, nav, table body |
| `--text-base` | 16 / 26 | 0 | body |
| `--text-md` | 18 / 28 | 0 | lede, larger body |
| `--text-lg` | 24 / 30 | −0.01em | card titles, section subheads |
| `--text-xl` | 32 / 36 | −0.015em | page titles |
| `--text-2xl` | 48 / 50 | −0.02em | section headings |
| `--text-3xl` | 64 / 62 | −0.025em | hero (desktop) |
| `--text-4xl` | 80 / 76 | −0.03em | display (wide hero only) |

Fluid hero: `clamp(48px, 6vw, 80px)` between the 2xl and 4xl steps. Mobile page titles use
`--text-xl`. Money always uses `font-variant-numeric: tabular-nums`.

### 5.4 Spacing, grid, radii, elevation

- **Spacing (8-pt, 4 micro):** 4, 8, 12, 16, 24, 32, 48, 64, 80, 96, 128.
- **Containers:** reading 720, content 1120, wide 1280. Gutters 24 desktop / 16 mobile.
- **Grid:** 12 columns desktop, 4 mobile, 24 px gap desktop / 16 mobile.
- **Section padding:** marketing 96 top/bottom desktop, 64 mobile; app 24–32.
- **Radii:** `--radius-sm: 4px` (inputs, chips, buttons), `--radius-md: 10px` (cards, sheets).
- **Elevation:** hairline borders + tonal contrast. One soft shadow token `--shadow-sheet` for
  modals/sheets only.

### 5.5 Component inventory

Buttons (primary, secondary, quiet, destructive; sm/md; loading, disabled), inputs, selects,
checkboxes, toggles, form groups (label, helper, error), cards/panels, tables/lists, tabs,
badges/chips, countdown chip, period ribbon, reserve gauge, document header with verified badge,
receipt, toast, modal/sheet, empty state, skeleton, stepper, accordion.

Each component is defined in `web/src/styles/tokens.css` (variables) and `web/src/app/globals.css`
(classes), and reused across screens. No screen invents its own spacing or colour.

### 5.6 Motion

- Durations: 120 ms (hover), 180 ms (state), 240 ms (sheet/accordion).
- Easing: `cubic-bezier(0.2, 0.7, 0.2, 1)` (ease-out).
- Purpose only: button/press feedback, chip state change, accordion height, sheet slide, money
  count-up, skeleton shimmer. No looping decoration.
- `prefers-reduced-motion: reduce` disables transforms and shortens durations to 0.01 ms.

### 5.7 Accessibility and responsive

- WCAG AA contrast; `--ink-3` chosen to pass on paper for small text.
- Visible focus: 2 px `--accent` ring, 2 px offset, on every interactive element.
- 44 px minimum target.
- Status never by colour alone: dot + text label + shape (e.g. overdue uses a doubled bar).
- Correct heading order; landmarks; `aria-live` for async status.
- Mobile-first, verified at 360 and 390 px; no horizontal overflow.
- Fonts preloaded and `font-display: swap` to avoid layout shift.

---

## 6. What we take / what we leave (summary)

**Take**
- Warm paper + cream panels + serif display (Paddle).
- Product UI as the hero and calm spacing (Mercury).
- Compact sticky header, work-queue density, six-column footer (Ramp).
- Dark ink inset bands for contrast and closing CTAs (Paddle/Mercury/Wise).
- One deep-green accent, mono money, hairline rules, restrained stamps.

**Leave**
- Inter and any proprietary/paid typeface.
- Purple/indigo/violet, acid lime, exact brand palettes.
- Gradients, glassmorphism, blobs, stock photos, emoji, fake metrics/logos/testimonials.
- Any copied copy, icon, illustration or pixel-for-pixel section.
- Photographic heroes and legal-wall footers.

---

## 7. Rollout plan and approval gate

1. **Now:** tokens (`web/src/styles/tokens.css`), global component styles, header, footer, landing,
   lease room. Screenshot before/after at 1440 and 390 px. **Stop for approval.**
2. After approval, one screen at a time with a commit each:
   `style(web): redesign dashboard`, `…new lease`, `…invite`, `…pay`, `…move-out`, `…receipt`,
   `…settings`, `…demo`, `…docs`.
3. Final sweep: token audit (no hard-coded colour/size), accessibility, mobile at 360/390,
   Lighthouse on `/`, `pnpm typecheck`, `pnpm build --webpack`, Playwright lifecycle.

Behaviour, transaction logic, contract calls and routes do not change. This is a visual and UX pass.
