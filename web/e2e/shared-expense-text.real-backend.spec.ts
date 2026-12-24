import { expect as baseExpect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { acceptInviteByApi, createGroupByApi, createInviteByApi, requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// docs/superpowers/specs/2026-12-25-phase-shared-text-entry-design.md §7. The backend must run with MIMIC_LLM_PROVIDER=fake
// (fixed answers, no network). Made-up entries.
async function chest(page: Page, context: BrowserContext, testInfo: TestInfo) {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for this acceptance');
  await requireBackend();
  const accounts = uniqueAccounts(testInfo);
  const partnerContext = await context.browser()!.newContext();
  const partner = await signInWithApiSession(partnerContext, accounts.partner);
  await partnerContext.close();
  const owner = await signInWithApiSession(context, accounts.owner);
  const group = await createGroupByApi(owner, `一段話 ${Date.now()}`);
  await acceptInviteByApi(partner, (await createInviteByApi(owner, group.id, accounts.partner.email)).inviteCode);
  const call = async <T,>(token: string, path: string, body?: object) => {
    const response = await fetch(`${base.replace(/\/+$/, '')}${path}`, { method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    expect(response.ok, `${path} ${response.status}`).toBe(true);
    return ((await response.json()) as { data: T }).data;
  };
  const partnerId = (await call<{ id: string }>(partner.access_token, '/me')).id;
  const space = (await call<{ id: string }>(owner.access_token, `/groups/${group.id}/spaces`, { name: '一段話分帳', mode: 'SHARED_EXPENSES', timezone: 'Asia/Taipei' })).id;
  await call(owner.access_token, `/spaces/${space}/participants`, { user_id: partnerId, version: 1 });
  const status = await call<{ available: boolean }>(owner.access_token, `/spaces/${space}/shared-expenses/ai-status`);
  if (!status.available) throw new Error('Start the backend with MIMIC_LLM_PROVIDER=fake');
  return { space, partnerId, partnerName: accounts.partner.displayName };
}
async function organize(page: Page, space: string, sentence: string) {
  await page.goto(`/app/spaces/${space}`);
  await page.getByRole('button', { name: '記一筆支出', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增共同支出' });
  await dialog.getByRole('button', { name: /^用一段話/ }).click();
  await dialog.getByRole('textbox', { name: '花了什麼、花了多少' }).fill(sentence);
  const acknowledge = dialog.getByRole('button', { name: '我知道了' });
  if (await acknowledge.isVisible()) await acknowledge.click();
  await dialog.getByRole('button', { name: '整理', exact: true }).click();
  return dialog;
}

test('one shared expense from a sentence fills the form and is recorded the usual way', async ({ page, context }, testInfo) => {
  const { space } = await chest(page, context, testInfo);
  const dialog = await organize(page, space, '今天午餐拉麵 280');
  await expect(dialog.getByLabel('支出名稱')).toHaveValue('午餐拉麵');
  await expect(dialog.getByRole('button', { name: '填表格' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText('已照你寫的填好，請檢查後再儲存。')).toBeVisible();
  await expect(dialog.getByText(/付款人：|付款人先填你/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('filled.png') });
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${space}/shared-expenses`) && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: '確認記帳' }).click();
  expect((await write).ok()).toBe(true);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: '編輯 午餐拉麵', exact: true })).toBeVisible();
  // Editing is by form only.
  await page.getByRole('button', { name: '編輯 午餐拉麵', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '編輯共同支出' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^用一段話/ })).toHaveCount(0);
});

test('a named member becomes the payer, an unknown name does not', async ({ page, context }, testInfo) => {
  const { space, partnerId, partnerName } = await chest(page, context, testInfo);
  let dialog = await organize(page, space, '今天 小華先付 早餐 90');
  await expect(dialog.getByText('找不到「小華」這位成員，付款人先填你')).toBeVisible();
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('mimic:expense-draft')) localStorage.removeItem(key); });
  dialog = await organize(page, space, '今天 Partner paid 晚餐 900');
  await expect(dialog.getByText(`付款人：${partnerName}（照你寫的）`)).toBeVisible();
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${space}/shared-expenses`) && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: '確認記帳' }).click();
  const { data } = await (await write).json() as { data: { record: { payers: unknown; allocations: Array<{ amount_minor: string }> } } };
  expect(data.record.payers).toEqual([{ user_id: partnerId, amount_minor: '90000' }]);
  expect(data.record.allocations.map(row => row.amount_minor)).toEqual(['45000', '45000']);
});

test('an amount in another currency is left empty with a note', async ({ page, context }, testInfo) => {
  const { space } = await chest(page, context, testInfo);
  const dialog = await organize(page, space, '今天 晚餐 50 美金');
  await expect(dialog.getByText('幣別和寶箱不同')).toBeVisible();
  await expect(dialog.getByLabel('支出名稱')).toHaveValue(/晚餐/);
  await expect(dialog.getByLabel('總金額（TWD）')).toHaveValue('');
  await page.screenshot({ path: testInfo.outputPath('currency.png') });
  await dialog.getByLabel('總金額（TWD）').fill('1600');
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${space}/shared-expenses`) && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: '確認記帳' }).click();
  const { data } = await (await write).json() as { data: { record: { amount_minor: string } } };
  expect(data.record.amount_minor).toBe('160000');
});

test('several expenses stay in the sentence', async ({ page, context }, testInfo) => {
  const { space } = await chest(page, context, testInfo);
  const dialog = await organize(page, space, '今天早餐 90，今天電影 600');
  await expect(dialog.getByText('一次只能記一筆，請分開寫（這段有 2 筆）')).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: '花了什麼、花了多少' })).toHaveValue('今天早餐 90，今天電影 600');
  await dialog.getByRole('button', { name: '填表格' }).click();
  await expect(dialog.getByLabel('支出名稱')).toHaveValue('');
});
