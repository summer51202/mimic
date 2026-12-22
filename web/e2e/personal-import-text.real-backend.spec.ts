import { expect as baseExpect, test, type Page } from '@playwright/test';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// Import P2 (spec §9): a sentence → review → import → month list → undo, by keyboard only. The backend must run with
// MIMIC_LLM_PROVIDER=fake (fixed answers, no network). Made-up entries.
async function tabTo(page: Page, name: string) {
  for (let step = 0; step < 80; step += 1) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active ? (active.getAttribute('aria-label') ?? (active.tagName === 'TEXTAREA' ? 'textarea' : active.textContent) ?? '').trim() : '';
    });
    if (label === name) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}
const press = async (page: Page, name: string) => { await tabTo(page, name); await page.keyboard.press('Enter'); };

test('a sentence becomes a reviewed batch that can be undone, by keyboard only', async ({ page, context }, testInfo) => {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for import acceptance');
  await requireBackend();
  await signInWithApiSession(context, uniqueAccounts(testInfo).owner);
  await page.goto('/app/personal');
  const spaceId = await page.evaluate(async () => {
    const { token } = await (await fetch('/api/auth/csrf')).json() as { token: string };
    const response = await fetch('/api/app/me/spaces', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token },
      body: JSON.stringify({ name: '一段話測試', mode: 'PERSONAL_EXPENSES', timezone: 'Asia/Taipei' }) });
    return ((await response.json()) as { data: { id: string } }).data.id;
  });
  const status = await page.evaluate(async id => (await (await fetch(`/api/app/spaces/${id}/personal-imports/ai-status`)).json()) as { data: { available: boolean } }, spaceId);
  if (!status.data.available) throw new Error('Start the backend with MIMIC_LLM_PROVIDER=fake');

  await page.goto(`/app/personal/import?space=${spaceId}`);
  await expect(page.getByText('還沒有匯入紀錄。')).toBeVisible();
  await press(page, '開始寫');
  await expect(page.getByRole('heading', { name: '用一段話記帳', level: 2 })).toBeFocused();
  await expect(page.getByText('今天還可以用 20 次')).toBeVisible();
  await tabTo(page, 'textarea');
  await page.keyboard.type('今天午餐拉麵 280，晚上全聯買牛奶 95、雞蛋 120，今天不明物 40，咖啡退款 50');

  // The draft survives a reload, and mode=text opens the step directly.
  await page.goto(`/app/personal/import?space=${spaceId}&mode=text`);
  await expect(page.getByRole('textbox')).toHaveValue(/^今天午餐拉麵 280/);
  await press(page, '我知道了');
  await press(page, '整理成清單');
  await expect(page.getByRole('heading', { name: '要匯入的帳目' })).toBeFocused();
  const market = page.locator('li.import-item', { hasText: '全聯' });
  await expect(market).toContainText('$215');
  await expect(market.getByText('日期請確認')).toBeVisible();
  await expect(market.getByRole('checkbox')).toBeChecked();
  await expect(page.locator('li.import-item', { hasText: '咖啡退款' }).getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByRole('region', { name: '匯入摘要' })).toContainText('已選 3 筆');

  // One name stays uncategorized; the fake model has no category for it, and the button then goes away.
  await press(page, '用 AI 補類別（1 筆）');
  await expect(page.getByText('AI 沒有找到合適的類別，請自己選。')).toBeVisible();
  await expect(page.getByRole('button', { name: /用 AI 補類別/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('text-review.png'), fullPage: true });

  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${spaceId}/personal-imports`) && response.request().method() === 'POST');
  await press(page, '匯入');
  const written = await write;
  expect(written.ok(), await written.text()).toBe(true);
  await expect(page.getByRole('heading', { name: '已匯入 3 筆帳目' })).toBeFocused();
  const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit' }).format(new Date());
  await page.goto(`/app/personal?space=${spaceId}&month=${month}`);
  await expect(page.getByRole('button', { name: /^編輯 .*全聯/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '編輯 午餐拉麵', exact: true })).toBeVisible();

  await page.goto(`/app/personal/import?space=${spaceId}`);
  await expect(page.locator('#import-history')).toContainText('今天午餐拉麵 280');
  await page.getByRole('button', { name: /^復原 .*匯入的「今天午餐拉麵 280/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '再按一次確認復原', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#import-history')).toContainText('已復原');
  await page.goto(`/app/personal?space=${spaceId}&month=${month}`);
  await expect(page.getByRole('button', { name: /^編輯 .*全聯/ })).toHaveCount(0);
});
