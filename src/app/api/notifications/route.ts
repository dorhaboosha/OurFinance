import { getCurrentUser } from "@/modules/auth/current-user";
import { listNotifications } from "@/modules/notifications/notifications";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /api/notifications: the signed-in member's notifications from the last 30 days, the
 * newest first (spec 14.3). The bell loads it when opened. Only their own.
 */
export async function GET() {
  // Reading the session also makes this run on every request (never prerendered).
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  return Response.json(await listNotifications(user.key), { headers: NO_STORE });
}
