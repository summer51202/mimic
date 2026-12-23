import { expect as baseExpect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// Import P2.1 (spec §7): recording by sentence from the expense dialog, by keyboard only. The backend must run with
// MIMIC_LLM_PROVIDER=fake (fixed answers, no network). Made-up entries.
async function tabTo(page: Page, name: string | RegExp) {
  for (let step = 0; step < 80; step += 1) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active ? (active.getAttribute('aria-label') ?? (active.tagName === 'TEXTAREA' ? 'textarea' : active.textContent) ?? '').trim() : '';
    });
    if (typeof name === 'string' ? label === name : name.test(label)) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}
const press = async (page: Page, name: string | RegExp) => { await tabTo(page, name); await page.keyboard.press('Enter'); };
const month = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit' }).format(new Date());

async function chest(page: Page, context: BrowserContext, testInfo: TestInfo) {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for this acceptance');
  await requireBackend();
  await signInWithApiSession(context, uniqueAccounts(testInfo).owner);
  await page.goto('/app/personal');
  const id = await page.evaluate(async () => {
    const { token } = await (await fetch('/api/auth/csrf')).json() as { token: string };
    const response = await fetch('/api/app/me/spaces', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify({ name: '一段話記一筆', mode: 'PERSONAL_EXPENSES', timezone: 'Asia/Taipei' }) });
    return ((await response.json()) as { data: { id: string } }).data.id;
  });
  const status = await page.evaluate(async space => (await (await fetch(`/api/app/spaces/${space}/personal-imports/ai-status`)).json()) as { data: { available: boolean } }, id);
  if (!status.data.available) throw new Error('Start the backend with MIMIC_LLM_PROVIDER=fake');
  return id;
}
function countParses(page: Page) {
  const sent: string[] = [];
  page.on('request', request => { if (request.url().endsWith('/parse-text')) sent.push(request.url()); });
  return sent;
}
async function openSentence(page: Page, id: string) {
  await page.goto(`/app/personal?space=${id}`);
  await tabTo(page, '記一筆支出');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: '記一筆支出' })).toBeVisible();
  await press(page, /^用一段話/);
  await tabTo(page, 'textarea');
}

test('one expense from a sentence fills the form and is recorded the usual way', async ({ page, context }, testInfo) => {
  const id = await chest(page, context, testInfo);
  await openSentence(page, id);
  await page.keyboard.type('今天午餐拉麵 280');
  await press(page, '我知道了');
  await press(page, '整理');
  const dialog = page.getByRole('dialog', { name: '記一筆支出' });
  await expect(dialog.getByLabel('支出名稱')).toHaveValue('午餐拉麵');
  await expect(dialog.getByLabel('金額（TWD）')).toHaveValue('280.00');
  await expect(dialog.getByRole('button', { name: '填表格' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: testInfo.outputPath('filled.png') });

  const companion = page.locator('[data-record-ledger-companion]');
  await page.evaluate(() => {
    const target = document.querySelector('[data-record-ledger-companion]')!;
    new MutationObserver(() => { if (!target.hasAttribute('hidden')) document.documentElement.dataset.companionSeen = 'true'; }).observe(target, { attributes: true });
  });
  await expect(companion).toBeHidden();
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${id}/personal-expenses`) && response.request().method() === 'POST');
  await press(page, '確認記帳');
  expect((await write).ok()).toBe(true);
  await expect(dialog).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-companion-seen', 'true');
  await expect(page.getByRole('button', { name: '編輯 午餐拉麵', exact: true })).toBeVisible();
});

test('several expenses go through the review list with one AI request', async ({ page, context }, testInfo) => {
  const id = await chest(page, context, testInfo);
  const parses = countParses(page);
  await openSentence(page, id);
  await page.keyboard.type('今天午餐拉麵 280，今天電影 600');
  await press(page, '我知道了');
  await press(page, '整理');
  await expect(page.getByText('整理出 2 筆，到確認清單檢查後一次匯入。')).toBeVisible();
  await press(page, '到確認清單');
  await expect(page).toHaveURL(new RegExp(`/app/personal/import\\?space=${id}&mode=text$`));
  await expect(page.getByRole('heading', { name: '要匯入的帳目' })).toBeFocused();
  await expect(page.getByText('已恢復上次還沒匯入的清單。')).toHaveCount(0);
  await press(page, '匯入');
  await expect(page.getByRole('heading', { name: '已匯入 2 筆帳目' })).toBeFocused();
  expect(parses).toHaveLength(1);
  await page.goto(`/app/personal?space=${id}&month=${month()}`);
  await expect(page.getByRole('button', { name: '編輯 午餐拉麵', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '編輯 電影', exact: true })).toBeVisible();
});

test('the app shortcut opens the sentence with the cursor in the box, also after the access cookie expired', async ({ page, context }, testInfo) => {
  const id = await chest(page, context, testInfo);
  const manifest = await (await page.request.get('/manifest.webmanifest')).json() as { shortcuts: { name: string; url: string }[] };
  expect(manifest.shortcuts).toHaveLength(1);
  // A second, newer chest is the one used last; the shortcut has to pick it over the default.
  const last = await page.evaluate(async () => {
    const { token } = await (await fetch('/api/auth/csrf')).json() as { token: string };
    const response = await fetch('/api/app/me/spaces', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify({ name: '最近用的', mode: 'PERSONAL_EXPENSES', timezone: 'Asia/Taipei' }) });
    return ((await response.json()) as { data: { id: string } }).data.id;
  });
  for (const recent of [last, id]) {
    await page.evaluate(space => window.localStorage.setItem('mimic_recent_expense_spaces', JSON.stringify([space])), recent);
    await context.clearCookies({ name: 'mimic_access' });
    await page.goto(manifest.shortcuts[0].url);
    await expect(page).toHaveURL(/\/app\/personal\?.*entry=text/);
    await expect(page.getByRole('textbox', { name: '花了什麼、花了多少' })).toBeFocused();
    await expect(page.getByRole('combobox', { name: '目前寶箱', includeHidden: true })).toHaveValue(recent);
  }
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/entry=text|quick=1/);
});
