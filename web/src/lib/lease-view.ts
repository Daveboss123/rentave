import type { PeriodView, Lease } from "./chain";
import { formatDate, formatTusd8 } from "./format";

export type Role = "landlord" | "tenant" | "observer";
export type NextAction = { title: string; description: string; href?: string; cta?: string; tone: "accent" | "due" | "late" | "paid" | "neutral"; label: string };

export function roleOf(lease: Lease, address?: string | null): Role {
  if (!address) return "observer";
  if (lease.landlord.toLowerCase() === address.toLowerCase()) return "landlord";
  if (lease.tenant.toLowerCase() === address.toLowerCase()) return "tenant";
  return "observer";
}

export function nextAction(lease: Lease, id: bigint, role: Role, periods: PeriodView[], now: bigint): NextAction {
  const unsettled = periods.find((period) => period.state !== "paid" && period.state !== "covered");
  const overdue = unsettled?.state === "overdue";
  const deficit = BigInt(lease.reserveTarget) - BigInt(lease.reserveHeld);
  if (lease.status === 0) {
    return role === "tenant"
      ? { label: "Invitation", title: "Review the terms and move in", description: "Check the document hash, then sign once for the reserve and first month.", href: `/app/leases/${id}`, cta: "Review", tone: "accent" }
      : { label: "Waiting", title: "The lease is waiting for its tenant", description: "Share the invitation link. The first month and reserve arrive together when it is accepted.", tone: "neutral" };
  }
  if (lease.status === 1) {
    if (role === "tenant") {
      if (unsettled && (unsettled.state === "due" || unsettled.state === "overdue")) {
        return { label: unsettled.state === "overdue" ? "Overdue" : "Due", title: `Pay ${formatTusd8(lease.rent)} in rent`, description: `Period ${unsettled.period + 1} was due ${formatDate(unsettled.due)}. One signature sends it straight to the landlord.`, href: `/app/leases/${id}/pay?period=${unsettled.period}`, cta: "Pay rent", tone: unsettled.state === "overdue" ? "late" : "due" };
      }
      if (deficit > 0n) {
        return { label: "Reserve", title: "Top up the reserve", description: `The reserve is ${formatTusd8(lease.reserveHeld)} of ${formatTusd8(lease.reserveTarget)}. Reaching the target clears the cure deadline.`, href: `/app/leases/${id}`, cta: "Top up", tone: "due" };
      }
      return { label: "Active", title: "Rent is up to date", description: unsettled ? `The next rent is due ${formatDate(unsettled.due)}.` : "Every period is settled. The lease is waiting for move-out.", tone: "paid" };
    }
    if (role === "landlord") {
      if (overdue && BigInt(lease.reserveHeld) >= BigInt(lease.rent)) {
        return { label: "Missed rent", title: "Claim the missed month", description: `Period ${unsettled!.period + 1} is past grace. The reserve can cover exactly one month.`, href: `/app/leases/${id}`, cta: "Open lease", tone: "late" };
      }
      if (deficit > 0n && lease.cureDeadline > 0) {
        return { label: "Cure window", title: "The tenant is topping up the reserve", description: "If the reserve is not restored before the cure deadline, you can end the lease for default.", href: `/app/leases/${id}`, cta: "Open lease", tone: "due" };
      }
      return { label: "Active", title: "Rent is up to date", description: unsettled ? `The next rent is due ${formatDate(unsettled.due)}.` : "Every period is settled. Start move-out when the lease ends.", tone: "paid" };
    }
    return { label: "Active", title: "Lease in progress", description: "This wallet is not a party to the lease.", tone: "neutral" };
  }
  if (lease.status === 2) {
    return role === "landlord"
      ? { label: "Move-out", title: "Propose itemised deductions", description: "List what was damaged or left behind. The reserve covers only the itemised amount.", href: `/app/leases/${id}/moveout`, cta: "Start proposal", tone: "due" }
      : role === "tenant"
        ? { label: "Move-out", title: "Respond to the deduction proposal", description: "Accept the proposal, or counter with the amount you agree is fair.", href: `/app/leases/${id}/moveout`, cta: "Review proposal", tone: "due" }
        : { label: "Move-out", title: "Lease ending", description: "The parties are settling the reserve.", tone: "neutral" };
  }
  if (lease.status === 3) {
    return role === "observer"
      ? { label: "Dispute", title: "The parties are resolving a dispute", description: "The disputed amount is held until they agree or the hard timeout passes.", tone: "late" }
      : { label: "Dispute", title: "Resolve the disputed amount", description: "Propose a split, or confirm the other side's proposal. If nobody agrees, the hard timeout splits it equally.", href: `/app/leases/${id}/moveout`, cta: "Open dispute", tone: "late" };
  }
  if (lease.status === 4) {
    return { label: "Closed", title: "The lease is closed", description: "The reserve is fully settled and the vault holds nothing for this lease.", tone: "paid" };
  }
  return { label: "Cancelled", title: "This lease was cancelled", description: "No money moved for this lease.", tone: "neutral" };
}

export function statusLabel(lease: Lease) {
  return ["Proposed", "Active", "Move-out", "Disputed", "Closed", "Cancelled"][lease.status] ?? "Unknown";
}
export function statusTone(lease: Lease): "paid" | "due" | "late" | "accent" | "neutral" {
  if (lease.status === 1) return "paid";
  if (lease.status === 2 || lease.status === 3) return "due";
  if (lease.status === 4) return "paid";
  if (lease.status === 5) return "neutral";
  return "accent";
}
