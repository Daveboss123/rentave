import { endSession, sessionWallet } from "@/server/auth";
import { handle, json } from "@/server/http";
import { services } from "@/server/services";

export const runtime = "nodejs";
export async function GET(request: Request) { return handle(async () => json({ address: await sessionWallet(request, services()) })); }
export async function DELETE(request: Request) { return handle(() => endSession(request, services())); }
