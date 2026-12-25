import { expect as baseExpect, test, type Page } from '@playwright/test';
import { PrismaClient } from '../../backend/node_modules/@prisma/client';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';

// The API runs with MIMIC_FX_PROVIDER=fake: a dollar is 32, a yen 0.2, dinars have no rate, January 2025 is slow and February 2025 fails.
test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 30_000 });
type Session = { access_token: string };

async function data<T>(session: Session, path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL!.replace(/\/+$/, '')}${path}`, { method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${session.access_token}`, ...(body ? { 'content-type': 'application/json' } : {}) } });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBeTruthy();
  return (JSON.parse(text) as { data: T }).data;
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
/** The rates of a month are fetched once and kept; this makes them missing again. */
async function forgetRates(from: string, to: string) {
  const url = new URL(process.env.MIMIC_RUNTIME_DATABASE_URL!);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('A loopback database is required');
  const prisma = new PrismaClient({ datasourceUrl: url.href });
  const rateDate = { gte: new Date(from), lte: new Date(to) };
  try { await prisma.exchangeRate.deleteMany({ where: { rateDate } }); await prisma.exchangeRateDay.deleteMany({ where: { rateDate } }); }
  finally { await prisma.$disconnect(); }
}
/** Page loads of the analysis page: the document, and what the router fetches when it is opened by a link. */
function countLoads(page: Page) {
  const loads: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname === '/app/analysis' && !request.headers()['next-router-prefetch']) loads.push(url.search);
  });
  return loads;
}
const openFromMenu = (page: Page) => page.locator('nav[data-app-navigation]:visible').getByRole('link', { name: '分析', exact: true }).click();
async function chest(owner: Session, currency: string, expenses: Array<[title: string, amount: string, on?: string]>) {
  const { id } = await data<{ id: string }>(owner, '/me/spaces', { name: `${currency} 寶箱`, mode: 'PERSONAL_EXPENSES', currency, timezone: 'Asia/Taipei' });
  for (const [title, amount_minor, occurred_on = today()] of expenses) {
    await data(owner, `/spaces/${id}/personal-expenses`, { request_id: crypto.randomUUID(), title, amount_minor, occurred_on });
  }
}
const text = async (page: Page, id: string) => (await page.getByTestId(id).innerText()).replaceAll('\u00a0', ' ');
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test('adds every currency up in the main one', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const menu = page.getByRole('combobox', { name: '幣別' });
  const total = page.getByTestId('analysis-total');

  await chest(owner, 'TWD', [['便當', '10000'], ['電影', '20000']]);
  await page.goto('/app/analysis');
  await expect(total).toHaveText('$300');
  await expect(menu).toHaveCount(0);

  await chest(owner, 'JPY', [['拉麵', '5000']]);
  await chest(owner, 'KWD', [['椰棗', '5000']]);
  await page.reload();
  // 300 + 5,000 × 0.2; dinars have no rate.
  await expect(total).toHaveText('約 $1,300');
  await expect(menu).toHaveValue('CONVERTED');
  await expect(menu.locator('option').first()).toHaveText('全部換算成 TWD（約）');
  await expect(page.getByText('外幣依每筆支出當天的市場參考匯率換算，僅供參考')).toBeVisible();
  expect(await text(page, 'analysis-unconverted')).toBe('另有 1 筆無法換算，沒有算進去（KWD 5）');
  await noOverflow(page);

  await page.getByRole('button', { name: /未分類/ }).first().click();
  await page.getByRole('link', { name: /看明細/ }).click();
  const list = page.getByRole('dialog');
  await expect(list.getByRole('link', { name: /拉麵/ })).toContainText('≈ $1,000');
  await expect(list.getByRole('link', { name: /便當/ })).not.toContainText('≈');
  await noOverflow(page);
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();

  // One currency stays picked, and so does converting.
  await menu.selectOption('JPY');
  await expect(page).toHaveURL(/currency=JPY/);
  await expect(total).toContainText('5,000');
  await expect(page.getByText('僅供參考')).toHaveCount(0);
  await page.goto('/app/analysis');
  await expect(menu).toHaveValue('JPY');
  await menu.selectOption('CONVERTED');
  await expect(total).toHaveText('約 $1,300');
  await page.goto('/app/analysis');
  await expect(menu).toHaveValue('CONVERTED');
  await page.getByRole('link', { name: '年', exact: true }).click();
  await expect(page).toHaveURL(/period=year.*prefer=CONVERTED/);
  await expect(menu).toHaveValue('CONVERTED');

  await page.goto('/app/settings');
  const main = page.getByRole('combobox', { name: '我的主要幣別' });
  await expect(main).toHaveValue('TWD');
  await main.selectOption('USD');
  await page.getByRole('button', { name: '儲存變更' }).click();
  await expect(page.getByText('已儲存個人資料。')).toBeVisible();
  await noOverflow(page);
  await page.goto('/app/analysis');
  // 100 / 32 = 3.125 → 3.13, 200 / 32 = 6.25, 1,000 / 32 = 31.25: 40.63, shown in whole units
  await expect(total).toHaveText('約 US$41');
  await expect(menu.locator('option').first()).toHaveText('全部換算成 USD（約）');
  await page.goto('/app/settings');
  await expect(main).toHaveValue('USD');
});

test('offers one currency when there are no rates', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  await chest(owner, 'TWD', [['便當', '10000', '2025-02-10'], ['早餐', '5000', '2025-02-11']]);
  await chest(owner, 'JPY', [['拉麵', '1000', '2025-02-10']]);
  await page.goto('/app/analysis?period=month&anchor=2025-02-10');
  await expect(page.getByText('現在拿不到匯率，請稍後再試')).toBeVisible();
  await expect(page.getByRole('combobox', { name: '幣別' })).toHaveValue('CONVERTED');
  await expect(page.getByTestId('analysis-total')).toHaveCount(0);
  await noOverflow(page);
  await page.getByRole('link', { name: '改看單一幣別' }).click();
  await expect(page.getByTestId('analysis-total')).toHaveText('$150');
  await expect(page.getByRole('combobox', { name: '幣別' })).toHaveValue('TWD');
});

test('is loaded once, with the usual currency and without', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  await chest(owner, 'TWD', [['便當', '10000']]); await chest(owner, 'JPY', [['拉麵', '5000']]);
  const loads = countLoads(page); const menu = page.getByRole('combobox', { name: '幣別' });
  const enter = async (value: string) => {
    await page.goto('/app'); loads.length = 0;
    await openFromMenu(page);
    await expect(menu).toHaveValue(value);
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(1000);
    expect(loads).toHaveLength(1);
  };
  await enter('CONVERTED');
  await menu.selectOption('JPY'); await expect(page).toHaveURL(/currency=JPY/);
  await enter('JPY');
  // The choice of before the cookie is moved to it.
  const { id } = await data<{ id: string }>(owner, '/me');
  await context.clearCookies({ name: 'mimic.analysis.currency' });
  await page.evaluate(key => localStorage.setItem(key, 'TWD'), `mimic.analysis.currency.${id}`);
  await page.goto('/app/analysis');
  await expect(menu).toHaveValue('TWD');
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), `mimic.analysis.currency.${id}`)).toBeNull();
  await enter('TWD');
});

test('says that rates are still coming in, looks again, and then stays as it is', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'phone', 'The rates of January 2025 can be missing for one run at a time.');
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  await chest(owner, 'TWD', [['便當', '10000', '2025-01-05']]);
  await chest(owner, 'USD', Array.from({ length: 28 }, (_, index) => ['咖啡', '1000', `2025-01-${String(index + 1).padStart(2, '0')}`]));
  await forgetRates('2024-12-20', '2025-01-31');
  const loads = countLoads(page); const total = page.getByTestId('analysis-total');
  await page.goto('/app/analysis?period=month&anchor=2025-01-31');
  await expect(page.getByTestId('analysis-pending')).toHaveText('還在取得部分匯率，數字可能再變動');
  // 100 + 28 × 10 × 32
  await expect(total).toHaveText('約 $9,060');
  await expect(page.getByTestId('analysis-pending')).toHaveCount(0);
  const looked = loads.length;
  expect(looked).toBeGreaterThan(1); expect(looked).toBeLessThanOrEqual(4);
  await page.waitForTimeout(4000);
  expect(loads).toHaveLength(looked);
  for (let visit = 0; visit < 3; visit += 1) { await page.reload(); await expect(total).toHaveText('約 $9,060'); }
});
