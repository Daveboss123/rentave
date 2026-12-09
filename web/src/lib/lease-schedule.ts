export type PeriodView = { period: number; state: "paid" | "covered" | "overdue" | "due" | "upcoming"; due: bigint };
type Schedule = { status: number; start: number | bigint; period: number; numPeriods: number; grace: number };

export function leaseHasStarted(lease: Schedule) {
  return lease.status !== 0 && lease.status !== 5;
}

export function leaseEndAt(lease: Schedule) {
  return leaseHasStarted(lease) ? BigInt(lease.start) + BigInt(lease.period) * BigInt(lease.numPeriods) : 0n;
}

export function rentSchedule(lease: Schedule, now: bigint, paid = 0n, covered = 0n): PeriodView[] {
  const started = leaseHasStarted(lease);
  const start = BigInt(lease.start);
  const length = BigInt(lease.period);
  const grace = BigInt(lease.grace);
  return Array.from({ length: lease.numPeriods }, (_, period): PeriodView => {
    const index = BigInt(period);
    const bit = 1n << index;
    // This is LeaseVault._dueAt. Only the settlement bitmaps need separate RPC reads.
    const due = started ? start + length * index : 0n;
    const state = !started ? "upcoming"
      : paid & bit ? "paid" : covered & bit ? "covered"
      // Show overdue only once a claim is allowed, including the exact grace boundary.
      : now >= due + grace ? "overdue" : now >= due ? "due" : "upcoming";
    return { period, state, due };
  });
}
