import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { cacheKeys, registerByApi, requireBackend, uniqueAccounts, type TestAccount } from './fixtures/accounts';

// Fix round 7: an access token that runs out is renewed without the reader seeing it. The backend must run with
// MIMIC_TEST_ACCESS_TOKEN_SECONDS (for example 5); give the same number to this spec.
const accessSeconds = Number(process.env.MIMIC_TEST_ACCESS_TOKEN_SECONDS ?? 0);
// Optional, and only for the test of the login page: with a short refresh token the session really runs out there;
// without one the test puts a token in its place that the backend refuses.
const refreshSeconds = Number(process.env.MIMIC_TEST_REFRESH_TOKEN_SECONDS ?? 0);
type Session = { access_token: string; refresh_token: string };
async function data<T>(session: Session, path: string, body: object, method = 'POST'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL}${path}`, {
    method, headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return JSON.parse(text).data;
}
const recordDialog = (page: Page) => page.getByRole('dialog', { name: '記一筆支出' });
const errorShown = (page: Page) => page.evaluate(() => (window as unknown as { errorShown?: string }).errorShown ?? null);
const expire = (page: Page) => page.waitForTimeout(accessSeconds * 1000 + 700);
/** The cookie goes after 15 minutes too; here the token inside it runs out first. Both must work. */
const dropAccessCookie = (context: BrowserContext) => context.clearCookies({ name: 'mimic_access' });
const cookie = async (context: BrowserContext, name: string) => (await context.cookies()).find((item) => item.name === name)?.value;

let account: TestAccount; let session: Session; let chest: string;
test.beforeEach(async ({ baseURL, context, page }, info) => {
  test.skip(info.project.name !== 'phone', 'The floating button is for phones; nothing here depends on the size.');
  test.skip(!(accessSeconds > 0 && accessSeconds <= 30), 'Needs a backend with a short access token.');
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A loopback backend is required');
  await requireBackend();
  account = uniqueAccounts(info).owner;
  session = await registerByApi(account);
  await data(session, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  chest = (await data<{ id: string }>(session, '/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' })).id;
  await context.addCookies([['mimic_access', session.access_token], ['mimic_refresh', session.refresh_token]]
    .map(([name, value]) => ({ name, value, url: baseURL!, httpOnly: true, sameSite: 'Lax' as const })));
  // Remembers an error state that is on screen for a moment only.
  await page.addInitScript(() => new MutationObserver(() => {
    const text = document.querySelector('main')?.textContent ?? '';
    if (/發生錯誤|暫時無法/.test(text)) (window as unknown as { errorShown?: string }).errorShown ??= text.slice(0, 80);
  }).observe(document, { childList: true, subtree: true }));
});

for (const how of ['the token has run out', 'the cookie is gone'] as const) {
  test(`moving between pages when ${how}`, async ({ context, page }) => {
    await page.goto('/app/tasks');
    const before = await cookie(context, 'mimic_refresh');
    await expire(page);
    if (how === 'the cookie is gone') await dropAccessCookie(context);
    await page.locator('nav a[href="/app/analysis"]:visible').click();
    await expect(page).toHaveURL(/\/app\/analysis$/);
    await expect(page.locator('.analysis-filters')).toBeVisible();
    expect(await errorShown(page)).toBeNull();
    expect(await cookie(context, 'mimic_access')).toBeTruthy();
    expect(await cookie(context, 'mimic_refresh')).not.toBe(before);

    // A reload stays on the page; it used to end on Home.
    await expire(page);
    if (how === 'the cookie is gone') await dropAccessCookie(context);
    await page.reload();
    await expect(page).toHaveURL(/\/app\/analysis$/);
    await expect(page.locator('.analysis-filters')).toBeVisible();
    expect(await errorShown(page)).toBeNull();
  });
}

test('the floating record button after the token has run out', async ({ page }) => {
  await page.goto('/app/tasks');
  await expire(page);
  await page.getByRole('link', { name: '記一筆支出', exact: true }).click();
  await expect(recordDialog(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/personal\\?space=${chest}`));
  expect(await errorShown(page)).toBeNull();
});

test('saving a record that was being written when the token ran out', async ({ context, page }) => {
  await page.goto(`/app/personal?space=${chest}&quick=1`);
  const dialog = recordDialog(page);
  await dialog.getByLabel('支出名稱').fill('過期後的晚餐');
  await dialog.getByLabel(/金額/).fill('345');
  await expire(page);
  await dropAccessCookie(context);
  await expect(dialog.getByLabel('支出名稱')).toHaveValue('過期後的晚餐');
  const posts: number[] = [];
  page.on('response', (response) => { if (response.request().method() === 'POST' && response.url().endsWith('/personal-expenses')) posts.push(response.status()); });
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('過期後的晚餐').first()).toBeVisible();
  expect(posts).toEqual([200]);
  expect(await errorShown(page)).toBeNull();
});

test('a session that cannot be renewed goes to the login page and comes back', async ({ baseURL, context, page }) => {
  const endSession = async () => {
    if (refreshSeconds) return page.waitForTimeout(refreshSeconds * 1000 + 700);
    await dropAccessCookie(context);
    await context.addCookies([{ name: 'mimic_refresh', value: 'aaa.bbb.ccc', url: baseURL!, httpOnly: true, sameSite: 'Lax' }]);
  };
  const logIn = async () => {
    await page.locator('input[name="email"]').fill(account.email);
    await page.locator('input[name="password"]').fill(account.password);
    await page.locator('button[type="submit"]').click();
  };
  await page.goto('/app/tasks');
  await endSession();
  await page.locator('nav a[href="/app/analysis"]:visible').click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fapp%2Fanalysis$/);
  expect(await errorShown(page)).toBeNull();
  await logIn();
  await expect(page).toHaveURL(/\/app\/analysis$/);
  await expect(page.locator('.analysis-filters')).toBeVisible();
  // Nothing of the ended session is left in the router: the other pages open as usual.
  await page.locator('nav a[href="/app/tasks"]:visible').click();
  await expect(page).toHaveURL(/\/app\/tasks$/);
  await page.locator('nav a[href="/app/analysis"]:visible').click();
  await expect(page.locator('.analysis-filters')).toBeVisible();

  // In the middle of a record: the way back leads to the same chest, and the draft is still there.
  await page.goto(`/app/personal?space=${chest}`);
  await page.getByRole('button', { name: '記一筆支出' }).first().click();
  const dialog = recordDialog(page);
  await dialog.getByLabel('支出名稱').fill('登出前的晚餐');
  await dialog.getByLabel(/金額/).fill('678');
  await endSession();
  await dialog.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/login\\?returnTo=%2Fapp%2Fpersonal%3Fspace%3D${chest}`));
  await logIn();
  await expect(page).toHaveURL(new RegExp(`/app/personal\\?space=${chest}`));
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).toContain('登出前的晚餐');
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toMatch(/eyJ[\w-]+\.eyJ/);
});

test('the service worker keeps no private page, answer or login page', async ({ context, page }) => {
  await page.goto('/app/tasks');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 60_000 });
  await expire(page);
  await page.reload();
  await page.locator('nav a[href="/app/analysis"]:visible').click();
  await expect(page.locator('.analysis-filters')).toBeVisible();
  await context.clearCookies({ name: /mimic_(access|refresh)/ });
  await page.reload();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fapp%2Fanalysis$/);
  const paths = (await cacheKeys(page)).map((url) => new URL(url).pathname);
  expect(paths.filter((path) => /^\/(?:app|api|login)(?:\/|$)/.test(path))).toEqual([]);
});
