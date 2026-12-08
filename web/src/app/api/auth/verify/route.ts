import { verifyChallenge } from "@/server/auth";
import { handle } from "@/server/http";
import { services } from "@/server/services";

export const runtime = "nodejs";
export async function POST(request: Request) { return handle(() => verifyChallenge(request, services())); }
