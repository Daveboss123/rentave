import { handle } from "@/server/http";
import { relay } from "@/server/relay";
import { services } from "@/server/services";

export const runtime = "nodejs";
export async function POST(request: Request) { return handle(() => relay(request, services())); }
