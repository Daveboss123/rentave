import { readLease } from "@/server/chain";
import { documentForParty, saveDocument } from "@/server/documents";
import { handle } from "@/server/http";
import { services } from "@/server/services";
import { leaseId, validate } from "@/server/shape";

export const runtime = "nodejs";
type Path = { params: Promise<{ id: string }> };
function context() {
  const base = services();
  return { ...base, readLease: (id: bigint) => readLease(base, id) };
}
export async function GET(request: Request, path: Path) {
  return handle(async () => documentForParty(request, validate(leaseId, (await path.params).id), context()));
}
export async function PUT(request: Request, path: Path) {
  return handle(async () => saveDocument(request, validate(leaseId, (await path.params).id), context()));
}
