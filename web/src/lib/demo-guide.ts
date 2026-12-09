import { demoEvidence } from "./demo-evidence";
import { demoScenario } from "./demo-story";
import { formatTusd8 } from "./format";

type RecordedTransaction = (typeof demoEvidence.transactions)[number];
type GuideState = {
  status: string;
  landlordReceived: bigint;
  vaultHeld: bigint;
  tenantReturned: bigint;
};

type GuideStep = {
  role: "landlord" | "tenant";
  title: string;
  prompt: string;
  action: string;
  result: string;
  receipts: readonly RecordedTransaction[];
  after: GuideState;
};

const { landlord, tenant, rentBaseUnits: rent, reserveBaseUnits: reserve, periods } = demoScenario;
const [, created, accepted, paid, claimed, toppedUp, movedOut, deductions, countered, split, closed] = demoEvidence.transactions;
const settlement = demoEvidence.settlement;

export const initialGuideState: GuideState = { status: "Not created yet", landlordReceived: 0n, vaultHeld: 0n, tenantReturned: 0n };
const activeAfter = (landlordReceived: bigint, vaultHeld: bigint): GuideState => ({ status: "Active", landlordReceived, vaultHeld, tenantReturned: 0n });
const finalGuideState: GuideState = {
  status: settlement.status,
  landlordReceived: BigInt(settlement.landlordTusd8BaseUnits),
  vaultHeld: BigInt(settlement.reserveHeldBaseUnits) + BigInt(settlement.contestedBaseUnits),
  tenantReturned: BigInt(settlement.tenantTusd8BaseUnits),
};

export const demoGuide: readonly GuideStep[] = [
  {
    role: "landlord",
    title: "Set the rent and reserve",
    prompt: `${landlord} set ${formatTusd8(rent)} rent per period and a ${formatTusd8(reserve)} reserve for a lease in Lagos.`,
    action: "Show lease creation",
    result: "The lease is ready for a private invitation. No tokens moved.",
    receipts: [created],
    after: { ...initialGuideState, status: "Awaiting tenant" },
  },
  {
    role: "tenant",
    title: "Review and accept the lease",
    prompt: `${tenant} checked the terms. One payment of ${formatTusd8(rent + reserve)} covered first rent and the reserve.`,
    action: "Show move-in payment",
    result: `${formatTusd8(rent)} went straight to ${landlord}. ${formatTusd8(reserve)} stayed in the vault as the reserve.`,
    receipts: [accepted],
    after: activeAfter(rent, reserve),
  },
  {
    role: "tenant",
    title: "Pay the next rent",
    prompt: `${tenant} paid the next ${formatTusd8(rent)} in rent. The reserve stayed where it was.`,
    action: "Show the rent payment",
    result: `The full payment went to ${landlord}. Period two is marked paid.`,
    receipts: [paid],
    after: activeAfter(2n * rent, reserve),
  },
  {
    role: "landlord",
    title: "Cover a missed rent payment",
    prompt: `${tenant} missed period three. Once the grace period ended, ${landlord} could claim one rent payment from the reserve.`,
    action: "Show the reserve claim",
    result: `The vault paid ${landlord} ${formatTusd8(rent)}. The reserve fell to ${formatTusd8(reserve - rent)}.`,
    receipts: [claimed],
    after: activeAfter(3n * rent, reserve - rent),
  },
  {
    role: "tenant",
    title: "Refill the reserve",
    prompt: `${tenant} replaced the ${formatTusd8(rent)} used to cover missed rent.`,
    action: "Show the top-up",
    result: `The reserve is back to ${formatTusd8(reserve)}. This top-up stayed in the vault.`,
    receipts: [toppedUp],
    after: activeAfter(3n * rent, reserve),
  },
  {
    role: "landlord",
    title: "Propose deductions at move-out",
    prompt: `When the lease ended, ${landlord} started move-out and requested ${formatTusd8(80_000n)} in itemised deductions.`,
    action: "Show the deduction proposal",
    result: `${tenant} could accept or counter. The proposal did not move any tokens.`,
    receipts: [movedOut, deductions],
    after: { ...activeAfter(3n * rent, reserve), status: "Move-out" },
  },
  {
    role: "tenant",
    title: "Agree on the final split",
    prompt: `${tenant} countered, so the vault returned the uncontested portion. ${landlord} offered to split what remained, and ${tenant} confirmed.`,
    action: "Show the final split",
    result: `${landlord} received ${formatTusd8(finalGuideState.landlordReceived - BigInt(periods) * rent)} in total deductions. ${tenant} got back ${formatTusd8(finalGuideState.tenantReturned)}. Nothing is left held for this lease.`,
    receipts: [countered, split, closed],
    after: finalGuideState,
  },
];
