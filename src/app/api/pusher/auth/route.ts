import { getCurrentUser } from "@/modules/auth/current-user";
import { authorizeChannel } from "@/modules/realtime/server";

// Pusher asks here before the browser may listen on the private channel (spec 15.1). The
// session is checked on the server, like every other request: a member who is signed out,
// or whose email is no longer allowed, gets 403.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const result = authorizeChannel(
    await getCurrentUser(),
    form?.get("socket_id"),
    form?.get("channel_name"),
  );
  return Response.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
