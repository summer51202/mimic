import { expect, test, type Page } from "@playwright/test";
import zh from "../src/i18n/messages/zh-TW.json";
import { acceptInviteByApi, createGroupByApi, createInviteByApi, requireBackend,
  signInWithApiSession, uniqueAccounts } from "./fixtures/accounts";

// Phase milestones §5.1 and §7 against a real candidate API (with /me/milestones) and database.
test.use({ serviceWorkers: "block" });

type Session = { access_token: string };

async function api<T>(session: Session, path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL}${path}`, {
    method, headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return JSON.parse(text).data;
}

/** Waits for the overlay's own read of `pending` after a navigation, so "no dialog" is a real answer. */
async function visit(page: Page, path: string) {
  const pending = page.waitForResponse((response) => response.url().endsWith("/api/app/me/milestones/pending"));
  await page.goto(path);
  return (await pending).json() as Promise<{ data: { total: number } }>;
}

test.beforeEach(async ({}, info) => {
  test.skip(!["desktop", "phone-small"].includes(info.project.name), "Celebration flow runs on the widest and narrowest projects");
  await requireBackend();
});

test("celebrates a completed round for the operator at once, for the other participant on the next visit, and only once", async ({ browser }, info) => {
  const accounts = uniqueAccounts(info);
  const ownerContext = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const partnerContext = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const owner = await signInWithApiSession(ownerContext, accounts.owner);
  const partner = await signInWithApiSession(partnerContext, accounts.partner);
  const ownerId = (await api<{ id: string }>(owner, "/me")).id;
  const partnerId = (await api<{ id: string }>(partner, "/me")).id;
  // The first-time class picker is a dialog of its own; keep it out of this flow.
  for (const session of [owner, partner]) await api(session, "/me", { avatar_prompt_dismissed: true }, "PATCH");
  const group = await createGroupByApi(owner, `Milestones ${Date.now()}`);
  const invite = await createInviteByApi(owner, group.id, accounts.partner.email);
  await acceptInviteByApi(partner, invite.inviteCode);

  const space = await api<{ id: string; opened_on: string; version: number }>(owner, `/groups/${group.id}/spaces`, { name: "營火旅行", mode: "SHARED_EXPENSES" });
  await api(owner, `/spaces/${space.id}/participants`, { user_id: partnerId, version: space.version });
  await api(owner, `/spaces/${space.id}/shared-expenses`, {
    request_id: crypto.randomUUID(), title: "晚餐", occurred_on: space.opened_on, amount_minor: "600",
    payers: [{ user_id: ownerId, amount_minor: "600" }],
    allocations: [{ user_id: ownerId, amount_minor: "300" }, { user_id: partnerId, amount_minor: "300" }],
  });
  const current = await api<{ version: number }>(owner, `/spaces/${space.id}`);
  const batch = await api<{ id: string; transfers: Array<{ id: string; version: number }> }>(owner, `/spaces/${space.id}/shared-settlements`,
    { request_id: crypto.randomUUID(), version: current.version, period_end: space.opened_on });
  await api(partner, `/spaces/${space.id}/shared-settlements/${batch.id}/transfers/${batch.transfers[0].id}/sent`,
    { request_id: crypto.randomUUID(), version: batch.transfers[0].version });

  // The operator completes the round in the UI and sees the celebration on the spot.
  const ownerPage = await ownerContext.newPage();
  expect((await visit(ownerPage, `/app/spaces/${space.id}`)).data.total).toBe(0);
  await expect(ownerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);
  await ownerPage.getByRole("button", { name: zh.settlement.round.confirmReceipt }).click();
  const dialog = ownerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(zh.celebration.body.settlementRound.replace("{chest}", "營火旅行"));
  await expect(dialog.getByRole("button", { name: zh.celebration.continue })).toBeFocused();
  await dialog.getByRole("button", { name: zh.celebration.continue }).click();
  await expect(ownerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);
  await expect.poll(async () => (await api<{ total: number }>(owner, "/me/milestones/pending")).total).toBe(0);
  expect((await visit(ownerPage, "/app")).data.total).toBe(0);
  await expect(ownerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);

  // The other participant sees it on their next visit to the app, once.
  const partnerPage = await partnerContext.newPage();
  expect((await visit(partnerPage, "/app/tasks")).data.total).toBe(1);
  const partnerDialog = partnerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound });
  await expect(partnerDialog).toBeVisible();
  await partnerPage.keyboard.press("Escape");
  await expect(partnerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);
  await expect.poll(async () => (await api<{ total: number }>(partner, "/me/milestones/pending")).total).toBe(0);
  expect((await visit(partnerPage, "/app")).data.total).toBe(0);
  await expect(partnerPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);
  // A fresh visit (new browser context, same account) does not show it again either.
  const again = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  await again.addCookies(await partnerContext.cookies());
  const againPage = await again.newPage();
  expect((await visit(againPage, "/app")).data.total).toBe(0);
  await expect(againPage.getByRole("dialog", { name: zh.celebration.title.settlementRound })).toHaveCount(0);

  // Both find it in the adventure log, linked to the chest.
  await ownerPage.goto("/app/adventure-log");
  await expect(ownerPage.getByRole("link", { name: "營火旅行" })).toHaveAttribute("href", `/app/spaces/${space.id}`);
  await Promise.all([ownerContext.close(), partnerContext.close(), again.close()]);
});
