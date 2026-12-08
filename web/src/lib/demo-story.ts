// The human story behind the recorded transaction list. Recorded sample data only.
// Each entry lines up with the same index in demoEvidence.transactions.

import { formatTusd8 } from "./format";

export const demoScenario = {
  landlord: "Chidi",
  tenant: "Amaka",
  property: "Two-bedroom apartment, Lagos",
  rentBaseUnits: 100_000n,
  reserveBaseUnits: 200_000n,
  periods: 3,
} as const;

const rent = formatTusd8(demoScenario.rentBaseUnits);
const reserve = formatTusd8(demoScenario.reserveBaseUnits);

export type DemoStage = "Move-in" | "Monthly rent" | "Missed month" | "Move-out" | "Settlement";

export const demoStages: DemoStage[] = ["Move-in", "Monthly rent", "Missed month", "Move-out", "Settlement"];

export const demoSteps: {
  stage: DemoStage;
  actor: string;
  enforced: string;
}[] = [
  {
    stage: "Move-in",
    actor: "Demo funder",
    enforced: "Test tUSD8 reaches Amaka's wallet. Nothing has been deposited in the reserve yet.",
  },
  {
    stage: "Move-in",
    actor: "Chidi (landlord)",
    enforced:
      "The vault records the rent, the reserve target, three periods and the hash of the signed terms. No money moves.",
  },
  {
    stage: "Move-in",
    actor: "Amaka (tenant)",
    enforced:
      `One signed authorisation moves ${reserve} into the vault reserve and ${rent} straight to Chidi. The lease becomes Active.`,
  },
  {
    stage: "Monthly rent",
    actor: "Amaka (tenant)",
    enforced:
      `Period 2 is marked paid. The full ${rent} goes to Chidi in the same transaction; the vault holds none of it.`,
  },
  {
    stage: "Missed month",
    actor: "Chidi (landlord)",
    enforced:
      `After grace, the vault sends one period’s rent to Chidi. The reserve falls to ${rent}, and the window to top it up begins.`,
  },
  {
    stage: "Missed month",
    actor: "Amaka (tenant)",
    enforced:
      `Amaka tops up the reserve to ${reserve}. At the target, the vault clears the deadline.`,
  },
  {
    stage: "Move-out",
    actor: "Chidi (landlord)",
    enforced:
      "The lease enters Ending and fixes a single deadline for a deduction proposal. The move-out clock cannot be restarted.",
  },
  {
    stage: "Move-out",
    actor: "Chidi (landlord)",
    enforced:
      "The vault records a proposal for 0.08 tUSD8 in itemised deductions and sets a response deadline. No tokens move yet.",
  },
  {
    stage: "Move-out",
    actor: "Amaka (tenant)",
    enforced:
      "Amaka accepts 0.03 tUSD8 in deductions and contests 0.05 tUSD8. Chidi receives the accepted amount, and 0.12 tUSD8 returns to Amaka. Only the disputed amount stays locked.",
  },
  {
    stage: "Settlement",
    actor: "Chidi (landlord)",
    enforced:
      "With 0.05 tUSD8 still disputed, Chidi proposes keeping 0.02 tUSD8. Nothing moves until Amaka confirms.",
  },
  {
    stage: "Settlement",
    actor: "Amaka (tenant)",
    enforced:
      "Amaka confirms the split. Chidi receives 0.02 tUSD8, Amaka gets back 0.03 tUSD8, and the lease closes with no tokens left in the vault for this lease.",
  },
];
