import { handle } from "@/server/http";
import { runKeeper } from "@/server/keeper";
import { services } from "@/server/services";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) { return handle(() => runKeeper(request, services())); }
