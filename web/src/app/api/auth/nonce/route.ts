import { issueChallenge } from "@/server/auth";
import { handle } from "@/server/http";
import { services } from "@/server/services";

export const runtime = "nodejs";
export async function GET(request: Request) { return handle(() => issueChallenge(request, services())); }
