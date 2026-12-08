import { readLease } from "@/server/chain";
import { encryptedInvitePreview } from "@/server/documents";
import { handle } from "@/server/http";
import { services } from "@/server/services";
import { leaseId, validate } from "@/server/shape";

export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const context = services();
    return encryptedInvitePreview(validate(leaseId, (await params).id), { ...context, readLease: (id) => readLease(context, id) });
  });
}
