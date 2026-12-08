import { eventFeed } from "@/server/events";
import { handle } from "@/server/http";
import { services } from "@/server/services";

export const runtime = "nodejs";
export async function GET(request: Request) { return handle(() => eventFeed(request, services())); }
