export const dynamic = "force-dynamic";

import { getDashboardRealtimeData } from "@/lib/dashboard-realtime";
import { ensureWebUser } from "@/lib/guards";
import { jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  const guard = ensureWebUser(request);
  if ("error" in guard) return guard.error;

  return jsonOk(getDashboardRealtimeData(guard.auth));
}
