// The human story behind the recorded transaction list. Recorded sample data only.
// Each entry lines up with the same index in demoEvidence.transactions.

export const demoScenario = {
  landlord: "Chidi",
  tenant: "Amaka",
  property: "Two-bedroom apartment, Lagos",
  rent: "$0.10 tUSD8",
  reserve: "$0.20 tUSD8",
  periods: "Three rent periods",
  clock: "two minutes each on testnet, one month each in production",
} as const;

export type DemoStage = "Move-in" | "Monthly rent" | "Missed month" | "Move-out" | "Settlement";

export const demoStages: DemoStage[] = ["Move-in", "Monthly rent", "Missed month", "Move-out", "Settlement"];

export const demoSteps: {
  stage: DemoStage;
  actor: string;
  enforced: string;
}[] = [
  {
    stage: "Move-in",
    actor: "Test faucet",
    enforced: "Test tUSD8 reaches Amaka's wallet. Nothing is staked yet.",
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
      "One signed authorisation moves $0.20 into the vault reserve and $0.10 straight to Chidi. The lease becomes Active.",
  },
  {
    stage: "Monthly rent",
    actor: "Amaka (tenant)",
    enforced:
      "Period 2 is marked paid. The full $0.10 goes to Chidi in the same transaction; the vault holds none of it.",
  },
  {
    stage: "Missed month",
    actor: "Chidi (landlord)",
    enforced:
      "Only after the grace period, the vault moves exactly one month's rent to Chidi. The reserve falls to $0.10 and a cure deadline opens.",
  },
  {
    stage: "Missed month",
    actor: "Amaka (tenant)",
    enforced:
      "Amaka tops the reserve back to $0.20. The vault clears the cure deadline when the reserve reaches its target.",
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
      "The vault accepts an itemised $0.08 proposal with a response window. The reserve stays locked; no money moves yet.",
  },
  {
    stage: "Move-out",
    actor: "Amaka (tenant)",
    enforced:
      "Amaka accepts $0.03 and contests the remaining $0.05. Chidi is paid $0.03 and $0.12 returns to Amaka immediately. Only $0.05 stays locked.",
  },
  {
    stage: "Settlement",
    actor: "Chidi (landlord)",
    enforced:
      "With $0.05 still disputed, Chidi proposes that he keeps $0.02 of it. Nothing is paid until the other side confirms.",
  },
  {
    stage: "Settlement",
    actor: "Amaka (tenant)",
    enforced:
      "Amaka confirms the split. $0.02 goes to Chidi, $0.03 returns to her, and the lease closes with the vault holding $0.00.",
  },
];
