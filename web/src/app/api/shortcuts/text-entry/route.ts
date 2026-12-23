import { redirect } from "next/navigation";

import { requireSession } from "@/shared/auth/require-session";

const target = "/app/personal?quick=1&entry=text";

/**
 * Import P2.1: where the installed app's shortcut starts. The `/app` layout always sends an expired session back to
 * `/app`, and the access cookie lasts 15 minutes, so a shortcut straight to the dialog would mostly end on Home.
 * This route refreshes the session with the dialog as the return address. Under `/api/` the service worker never caches it.
 */
export async function GET(): Promise<never> {
  await requireSession(target);
  redirect(target);
}
