import { expect, test, type Page } from '@playwright/test';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';

// Fix round 5: the record address, the floating button, the bottom menu and whole amounts, against a local backend.
type Session = { access_token: string };
async function data<T>(session: Session, path: string, body: object, method = 'POST'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL}${path}`, {
    method, headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return JSON.parse(text).data;
}
const nav = (page: Page) => page.locator('nav[data-app-navigation]:visible');

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context }, info) => {
  test.skip(!['phone', 'phone-small'].includes(info.project.name), 'The floating button and the bottom menu are for phones.');
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A loopback backend is required');
  await requireBackend();
  const session = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(session, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const chest = await data<{ id: string; opened_on: string }>(session, '/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  for (let index = 0; index < 14; index += 1) {
    await data(session, `/spaces/${chest.id}/personal-expenses`, { request_id: crypto.randomUUID(), title: `支出 ${index}`, amount_minor: index ? '12000' : '3330', occurred_on: chest.opened_on });
  }
});

test('closing the record dialog clears the address at once, also offline, and it opens again', async ({ page, context }) => {
  await page.goto('/app/tasks');
  await page.getByRole('link', { name: '記一筆支出', exact: true }).click();
  // The button leads to Home, which leads on to the chest.
  await page.locator('[data-home-dialogue]').getByRole('link', { name: '記一筆支出', exact: true }).click();
  await page.waitForURL(/\/app\/personal.*quick=1/);
  const dialog = page.getByRole('dialog', { name: '記一筆支出' });
  await expect(dialog).toBeVisible();
  await context.setOffline(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(page.url()).not.toContain('quick=1');
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/app\/personal/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The floating button opens the dialog again right away, without the network.
  await page.getByRole('button', { name: '記一筆支出', exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('the floating button steps aside while the page scrolls down and comes back', async ({ page }) => {
  await page.goto('/app/personal');
  const button = page.getByRole('button', { name: '記一筆支出', exact: true });
  const top = async () => (await button.boundingBox())!.y;
  await expect(button).toBeVisible();
  await page.waitForLoadState('networkidle');
  const rest = await top();
  const height = page.viewportSize()!.height;
  await page.evaluate(async () => { for (let step = 0; step < 6; step += 1) { window.scrollBy(0, 40); await new Promise(resolve => setTimeout(resolve, 60)); } });
  await expect.poll(top, { intervals: [30] }).toBeGreaterThan(height - 72);
  await expect.poll(top).toBeCloseTo(rest, 0);
});

test('menu labels are never cut off at 320 to 390 pixels in any language', async ({ page, context, baseURL }) => {
  for (const locale of ['zh-TW', 'en', 'ja']) {
    await context.addCookies([{ name: 'mimic-locale', value: locale, url: baseURL! }]);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/app/analysis');
      const cut = await nav(page).locator('a').evaluateAll(links => links.map(link => {
        const label = link.querySelector<HTMLElement>('[class*="label"]')!;
        const range = document.createRange(); range.selectNodeContents(label);
        const text = range.getBoundingClientRect(); const box = link.getBoundingClientRect();
        return { text: label.textContent, bad: label.scrollWidth > label.clientWidth + 1 || text.left < box.left - 1 || text.right > box.right + 1 || text.bottom > window.innerHeight };
      }).filter(item => item.bad));
      expect(cut, `${locale} ${width}`).toEqual([]);
    }
  }
});

test('the edit form shows whole amounts without decimals and one choice for no category', async ({ page }) => {
  await page.goto('/app/personal');
  for (const [title, shown] of [['支出 1', '120'], ['支出 0', '33.30']]) {
    await page.getByRole('button', { name: `編輯 ${title}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '編輯支出' });
    await expect(dialog.getByLabel('金額（TWD）')).toHaveValue(shown);
    await expect(dialog.locator('select option', { hasText: '未分類' })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});
