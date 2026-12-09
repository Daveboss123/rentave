import { leaseVaultAbi } from "@aevum-kit/aevum";
import { readLease } from "@/server/chain";
import { stageEvidence, viewEvidence, type EvidenceContext } from "@/server/evidence";
import { handle } from "@/server/http";
import { services } from "@/server/services";
import { leaseId, validate } from "@/server/shape";

export const runtime = "nodejs";
type Path = { params: Promise<{ id: string }> };

function context(): EvidenceContext {
  const base = services();
  return {
    ...base,
    readLease: (id) => readLease(base, id),
    readAnchors: async (id) => {
      const call = { address: base.config.vault, abi: leaseVaultAbi, args: [id] } as const;
      const [checklist, proposal, dispute] = await Promise.all([
        base.client.readContract({ ...call, functionName: "moveOutChecklistHash" }),
        base.client.readContract({ ...call, functionName: "proposals" }),
        base.client.readContract({ ...call, functionName: "disputes" }),
      ]);
      return [
        { kind: "checklist", hash: checklist, amount: null },
        { kind: "deductions", hash: proposal[1], amount: proposal[0] },
        { kind: "counter", hash: dispute[4], amount: dispute[0] },
      ];
    },
  };
}

export async function GET(request: Request, path: Path) {
  return handle(async () => viewEvidence(request, validate(leaseId, (await path.params).id), context()));
}

export async function POST(request: Request, path: Path) {
  return handle(async () => stageEvidence(request, validate(leaseId, (await path.params).id), context()));
}
