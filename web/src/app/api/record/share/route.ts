import { handle } from "@/server/http";
import { services } from "@/server/services";
import { createShare, readShare, revokeShare } from "@/server/share";

export const runtime = "nodejs";
export async function GET(request: Request) { return handle(() => readShare(request, services())); }
export async function POST(request: Request) { return handle(() => createShare(request, services())); }
export async function DELETE(request: Request) { return handle(() => revokeShare(request, services())); }
