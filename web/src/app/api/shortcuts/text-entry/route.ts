import { redirect } from "next/navigation";

import { requireSession } from "@/shared/auth/require-session";

const target = "/app/personal?quick=1&entry=text";

/**
 * Import P2.1: where the installed app's shortcut starts. The proxy renews an old session; without one the login page
 * gets the dialog as its return address. Under `/api/` the service worker never caches it.
 */
export async function GET(): Promise<never> {
  await requireSession(target);
  redirect(target);
}
