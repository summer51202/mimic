import { expect, test, type Page } from '@playwright/test';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';

// Fix round 6: the total on the smallest screen, and the record button with one chest, several or none, against a local backend.
type Session = { access_token: string };
async function data<T>(session: Session, path: string, body: object, method = 'POST'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL}${path}`, {
    method, headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return JSON.parse(text).data;
}
const chest = (session: Session, name: string, currency = 'TWD') =>
  data<{ id: string; opened_on: string }>(session, '/me/spaces', { name, mode: 'PERSONAL_EXPENSES', currency, timezone: 'Asia/Taipei' });
const recordDialog = (page: Page) => page.getByRole('dialog', { name: '記一筆支出' });
const picker = (page: Page) => page.getByRole('dialog', { name: '要記在哪個寶箱？' });
const fromTasks = async (page: Page) => {
  await page.goto('/app/tasks');
  await page.getByRole('link', { name: '記一筆支出', exact: true }).click();
};
const homeSeen = (page: Page) => page.evaluate(() => (window as unknown as { homeSeen?: boolean }).homeSeen === true);

test.use({ serviceWorkers: 'block' });
let session: Session;
test.beforeEach(async ({ context, page }, info) => {
  test.skip(info.project.name !== 'phone', 'The floating button is for phones; the sizes that matter are set by the test.');
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A loopback backend is required');
  await requireBackend();
  session = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(session, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  await page.addInitScript(() => new MutationObserver(() => {
    if (document.querySelector('[data-home-dialogue]')) (window as unknown as { homeSeen?: boolean }).homeSeen = true;
  }).observe(document, { childList: true, subtree: true }));
});

test('with one chest the record button opens its dialog without showing Home', async ({ page }) => {
  const { id } = await chest(session, '日常寶箱');
  await fromTasks(page);
  await expect(recordDialog(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/personal\\?space=${id}&quick=1$`));
  expect(await homeSeen(page)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(recordDialog(page)).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/app\/tasks$/);

  // A group without a chest to record in changes nothing; the group's own page asks for the same chest.
  const group = await data<{ id: string }>(session, '/groups', { name: '旅伴', group_type: 'group', default_currency: 'TWD' });
  await page.goto(`/app/groups/${group.id}`);
  await page.getByRole('link', { name: '記一筆支出', exact: true }).click();
  await expect(recordDialog(page)).toBeVisible();
  expect(await homeSeen(page)).toBe(false);

  // The installed app's shortcut.
  await page.goto('/api/shortcuts/text-entry');
  await expect(recordDialog(page)).toBeVisible();
  expect(await homeSeen(page)).toBe(false);
});

test('with two chests Home still asks which one', async ({ page }) => {
  await chest(session, '日常寶箱');
  const group = await data<{ id: string }>(session, '/groups', { name: '旅伴', group_type: 'group', default_currency: 'TWD' });
  await data(session, `/groups/${group.id}/spaces`, { name: '旅行分帳', mode: 'SHARED_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  await fromTasks(page);
  await expect(picker(page).getByRole('link', { name: /日常寶箱/ })).toBeVisible();
  await expect(picker(page).getByRole('link', { name: /旅行分帳/ })).toBeVisible();
  await expect(page).toHaveURL(/\/app\?quick=1$/);
});

test('without a chest Home offers to make the first one', async ({ page }) => {
  await fromTasks(page);
  await expect(page).toHaveURL(/\/app\?quick=1$/);
  await expect(page.locator('[data-home-dialogue]').getByRole('link')).toHaveAttribute('href', '/app/personal');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('at 320x568 the total ends above the bottom menu in every language', async ({ page, context, baseURL }, info) => {
  for (const [currency, amount] of [['TWD', '123456700'], ['JPY', '98000']]) {
    const { id, opened_on } = await chest(session, `${currency} 寶箱`, currency);
    await data(session, `/spaces/${id}/personal-expenses`, { request_id: crypto.randomUUID(), title: '晚餐', amount_minor: amount, occurred_on: opened_on });
    if (currency !== 'TWD') continue;
    // One category more and one less than last month gives the summary above the total its full length.
    const month = opened_on.slice(0, 7); const before = new Date(Date.parse(`${month}-01`) - 864e5).toISOString().slice(0, 7);
    const response = await fetch(`${process.env.MIMIC_API_BASE_URL}/me/taxonomy?kind=CATEGORY`, { headers: { authorization: `Bearer ${session.access_token}` } });
    const terms = (await response.json() as { data: Array<{ id: string; name: string }> }).data;
    const [up, down] = ['日用品', '娛樂'].map(name => terms.find(term => term.name === name)!.id);
    for (const [category_id, date, amount_minor] of [[up, `${month}-01`, '2000400'], [down, `${before}-01`, '1004700']]) {
      await data(session, `/spaces/${id}/personal-expenses`, { request_id: crypto.randomUUID(), title: '用品', amount_minor, occurred_on: date, category_id });
    }
  }
  await page.setViewportSize({ width: 320, height: 568 });
  for (const locale of ['zh-TW', 'en', 'ja']) {
    await context.addCookies([{ name: 'mimic-locale', value: locale, url: baseURL! }]);
    await page.goto('/app/analysis');
    await expect(page.locator('.analysis-filters select')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const total = (await page.getByTestId('analysis-total').boundingBox())!;
    const menu = (await page.locator('nav[data-app-navigation]:visible').boundingBox())!;
    console.log(locale, 'total', Math.round(total.x), Math.round(total.y), Math.round(total.y + total.height), 'menu', Math.round(menu.y));
    await page.screenshot({ path: info.outputPath(`analysis-${locale}.png`) });
    expect(total.y + total.height, locale).toBeLessThanOrEqual(menu.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), locale).toBeLessThanOrEqual(0);
  }
});
