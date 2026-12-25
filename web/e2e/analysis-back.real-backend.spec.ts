import { expect as baseExpect, test, type Page } from '@playwright/test';
import { acceptInviteByApi, createGroupByApi, createInviteByApi, requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';

// Going back to the analysis page right after a record was changed must show the new total (spec 2026-12-25 fx, fix round §4).
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 20_000 });
type Session = { access_token: string };

async function data<T>(session: Session, path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL!.replace(/\/+$/, '')}${path}`, { method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${session.access_token}`, ...(body ? { 'content-type': 'application/json' } : {}) } });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBeTruthy();
  return (JSON.parse(text) as { data: T }).data;
}

/** What the page asked for, to tell a missing refresh from a wrong answer. */
function record(page: Page) {
  const start = Date.now(); const lines: string[] = [];
  const add = (text: string) => lines.push(`${Date.now() - start} ${text}`);
  page.on('request', request => { const url = new URL(request.url()); if (url.pathname.startsWith('/app') || url.pathname.startsWith('/api')) add(`> ${request.method()} ${url.pathname}${url.search}`); });
  page.on('requestfinished', request => { const url = new URL(request.url()); if (url.pathname.startsWith('/app') || url.pathname.startsWith('/api')) add(`< ${url.pathname}`); });
  page.on('requestfailed', request => add(`x ${new URL(request.url()).pathname} ${request.failure()?.errorText}`));
  return { add, lines };
}

async function changeAndGoBack(page: Page, open: RegExp, change: () => Promise<void>, before: string, after: string, log: ReturnType<typeof record>) {
  const total = page.getByTestId('analysis-total');
  await page.goto('/app');
  await page.locator('nav[data-app-navigation]:visible').getByRole('link', { name: '分析', exact: true }).click();
  await expect(total).toHaveText(before);
  await page.locator('.analysis-category').first().click();
  await page.getByRole('link', { name: /看明細/ }).click();
  await page.getByRole('dialog').getByRole('link', { name: open }).click();
  await change();
  log.add('back');
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeVisible();
  try { await expect(total).toHaveText(after); }
  catch (error) {
    log.add(`shown ${JSON.stringify(await total.allInnerTexts())}`);
    console.log(log.lines.slice(-40).join('\n')); throw error; }
}

test('shows the new total after a personal record was changed', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const own = await data<{ id: string; opened_on: string }>(owner, '/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  await data(owner, `/spaces/${own.id}/personal-expenses`, { request_id: crypto.randomUUID(), title: '咖啡', amount_minor: '5000', occurred_on: own.opened_on });
  const log = record(page);
  await changeAndGoBack(page, /咖啡/, async () => {
    const edit = page.locator('dialog[open]');
    await expect(edit.getByRole('textbox', { name: '名稱' })).toHaveValue('咖啡');
    await edit.getByRole('textbox', { name: /金額/ }).fill('70');
    await page.keyboard.press('Enter');
    await expect(edit).toHaveCount(0);
  }, '$50', '$70', log);
});

test('shows the new total when the change is saved only after going back', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const own = await data<{ id: string; opened_on: string }>(owner, '/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  await data(owner, `/spaces/${own.id}/personal-expenses`, { request_id: crypto.randomUUID(), title: '咖啡', amount_minor: '5000', occurred_on: own.opened_on });
  await page.route('**/personal-expenses/*', async route => {
    if (route.request().method() === 'PATCH') await new Promise(resolve => setTimeout(resolve, 2500));
    await route.continue();
  });
  const log = record(page);
  await changeAndGoBack(page, /咖啡/, async () => {
    const edit = page.locator('dialog[open]');
    await expect(edit.getByRole('textbox', { name: '名稱' })).toHaveValue('咖啡');
    await edit.getByRole('textbox', { name: /金額/ }).fill('70');
    const sent = page.waitForRequest(request => request.method() === 'PATCH');
    await page.keyboard.press('Enter'); await sent;
  }, '$50', '$70', log);
});

test('shows the new total after a shared record was changed', async ({ page, context, browser }, info) => {
  await requireBackend();
  const accounts = uniqueAccounts(info);
  const partnerContext = await browser.newContext();
  const owner = await signInWithApiSession(context, accounts.owner);
  const partner = await signInWithApiSession(partnerContext, accounts.partner);
  await partnerContext.close();
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const [ownerId, partnerId] = await Promise.all([owner, partner].map(async session => (await data<{ id: string }>(session, '/me')).id));
  const group = await createGroupByApi(owner, `返回 ${info.project.name}`);
  await acceptInviteByApi(partner, (await createInviteByApi(owner, group.id, accounts.partner.email)).inviteCode);
  const food = await data<{ id: string }>(owner, `/groups/${group.id}/taxonomy`, { kind: 'CATEGORY', name: '共同餐飲' });
  const shared = await data<{ id: string; opened_on: string }>(owner, `/groups/${group.id}/spaces`, { name: '旅行分帳', mode: 'SHARED_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  await data(owner, `/spaces/${shared.id}/participants`, { user_id: partnerId, version: 1 });
  await data(owner, `/spaces/${shared.id}/shared-expenses`, { request_id: crypto.randomUUID(), title: '晚餐', occurred_on: shared.opened_on, amount_minor: '100000', category_id: food.id,
    payers: [{ user_id: ownerId, amount_minor: '100000' }], allocations: [{ user_id: ownerId, amount_minor: '50000' }, { user_id: partnerId, amount_minor: '50000' }] });
  const log = record(page);
  await changeAndGoBack(page, /晚餐/, async () => {
    const button = page.getByRole('button', { name: '編輯 晚餐' });
    await expect(button).toBeFocused();
    await button.click();
    const edit = page.getByRole('dialog', { name: '編輯共同支出' });
    await edit.getByRole('textbox', { name: /金額/ }).first().fill('2000');
    await edit.getByRole('button', { name: '儲存修改' }).click();
    await expect(edit).toBeHidden();
  }, '$500', '$1,000', log);
});
