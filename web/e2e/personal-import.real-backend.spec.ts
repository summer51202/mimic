import path from 'node:path';
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// Import P1 (spec §10): CSV files from e2e/fixtures (fake data) → mapping → review → import → month list → undo.
const fixture = (name: string) => path.join(__dirname, 'fixtures', name);

async function clickHydrated(locator: Locator) {
  await expect.poll(() => locator.evaluate(node => Object.keys(node).some(key => key.startsWith('__reactProps')))).toBe(true);
  await locator.click();
}

// Keyboard only: Tab until the named control has focus, then press Enter.
async function tabTo(page: Page, name: string) {
  for (let step = 0; step < 80; step += 1) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active ? (active.getAttribute('aria-label') ?? active.textContent ?? '').trim() : '';
    });
    if (label === name) return;
  }
  throw new Error(`Tab never reached "${name}"`);
}

function monthList(page: Page, spaceId: string) {
  return page.goto(`/app/personal?space=${spaceId}&month=2026-11`);
}

test('CSV import writes a batch to the month list and undo removes it', async ({ page, context }, testInfo) => {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for import acceptance');
  await requireBackend();
  const accounts = uniqueAccounts(testInfo);
  await signInWithApiSession(context, accounts.owner);
  await page.goto('/app/personal');
  await page.getByRole('button', { name: '新增寶箱', exact: true }).click();
  await page.getByLabel('寶箱名稱').fill('匯入測試');
  const created = page.waitForResponse(response => response.url().endsWith('/api/app/me/spaces') && response.request().method() === 'POST');
  await clickHydrated(page.getByRole('button', { name: '建立個人寶箱', exact: true }));
  expect((await created).ok()).toBe(true);
  await expect(page).toHaveURL(/space=/);
  const spaceId = await page.getByLabel('目前寶箱').inputValue();

  // UTF-8 (BOM, title row above the header, quoted thousands, embedded newline, deposit and refund rows).
  await page.getByRole('link', { name: '匯入帳目', exact: true }).click();
  await expect(page.getByRole('heading', { name: '匯入帳目', level: 1 })).toBeVisible();
  await expect(page.getByText('還沒有匯入紀錄。')).toBeVisible();
  await expect.poll(() => page.getByTestId('import-file').evaluate(node => Object.keys(node).some(key => key.startsWith('__reactProps')))).toBe(true);
  await page.getByTestId('import-file').setInputFiles(fixture('import-utf8.csv'));
  await expect(page.getByRole('heading', { name: 'import-utf8.csv' })).toBeVisible();
  await expect(page.getByText('編碼 UTF-8')).toBeVisible();
  await expect(page.getByRole('combobox', { name: '表頭在第幾列' })).toHaveValue('1');
  await expect(page.getByRole('combobox', { name: '存入金額（略過）' })).toHaveValue('3');
  await page.getByRole('button', { name: '整理成清單', exact: true }).click();
  await expect(page.getByRole('heading', { name: '要匯入的帳目' })).toBeVisible();
  await expect(page.getByLabel('匯入「全家便利商店 測試店」')).toBeChecked();
  await expect(page.getByLabel('匯入「退款 測試商店」')).not.toBeChecked();
  await expect(page.getByLabel('匯入「薪資轉入」')).not.toBeChecked();
  await expect(page.getByText('名稱有「全家」')).toBeVisible();
  const bar = page.getByRole('region', { name: '匯入摘要' });
  await expect(bar).toContainText('已選 3 筆');
  await expect(bar).toContainText('$1,835');
  await page.screenshot({ path: testInfo.outputPath('import-review.png'), fullPage: true });
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${spaceId}/personal-imports`) && response.request().method() === 'POST');
  await clickHydrated(bar.getByRole('button', { name: '匯入', exact: true }));
  const writeResult = await write;
  expect(writeResult.ok(), await writeResult.text()).toBe(true);
  await expect(page.getByRole('heading', { name: '已匯入 3 筆帳目' })).toBeVisible();
  await expect(page.locator('#import-history')).toContainText('目前還有 3 筆');

  await monthList(page, spaceId);
  await expect(page.getByRole('button', { name: '編輯 全家便利商店 測試店', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '編輯 捷運儲值', exact: true })).toBeVisible();

  // Undo from the history list: two presses.
  await page.goto(`/app/personal/import?space=${spaceId}`);
  const undoButton = page.getByRole('button', { name: /^復原 .*匯入的「import-utf8\.csv」$/ });
  await clickHydrated(undoButton);
  await expect(page.getByText('這次匯入的 3 筆帳目都會刪除，包括你之後改過的。')).toBeVisible();
  const undo = page.waitForResponse(response => response.url().includes(`/spaces/${spaceId}/personal-imports/`) && response.url().endsWith('/undo'));
  await page.getByRole('button', { name: '再按一次確認復原', exact: true }).click();
  expect((await undo).ok()).toBe(true);
  await expect(page.locator('#import-history')).toContainText('已復原');
  await monthList(page, spaceId);
  await expect(page.getByRole('button', { name: '編輯 全家便利商店 測試店', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '編輯 捷運儲值', exact: true })).toHaveCount(0);

  // Big5 with ROC years, driven by the keyboard only.
  await page.goto(`/app/personal/import?space=${spaceId}`);
  await expect.poll(() => page.getByTestId('import-file').evaluate(node => Object.keys(node).some(key => key.startsWith('__reactProps')))).toBe(true);
  const chooser = page.waitForEvent('filechooser');
  await tabTo(page, '選擇檔案');
  await page.keyboard.press('Enter');
  await (await chooser).setFiles(fixture('import-big5-roc.csv'));
  await expect(page.getByRole('heading', { name: 'import-big5-roc.csv' })).toBeFocused();
  await expect(page.getByText('編碼 Big5')).toBeVisible();
  await expect(page.getByText('日期是民國年，已換算成西元')).toBeVisible();
  await tabTo(page, '整理成清單');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '要匯入的帳目' })).toBeFocused();
  await expect(page.getByLabel('匯入「測試書店」')).not.toBeChecked();
  await expect(page.getByRole('region', { name: '匯入摘要' })).toContainText('已選 2 筆');
  await expect(page.locator('li', { hasText: '測試早餐店' })).toContainText('11月4日');
  const write2 = page.waitForResponse(response => response.url().endsWith(`/spaces/${spaceId}/personal-imports`) && response.request().method() === 'POST');
  await tabTo(page, '匯入');
  await page.keyboard.press('Enter');
  expect((await write2).ok()).toBe(true);
  await expect(page.getByRole('heading', { name: '已匯入 2 筆帳目' })).toBeFocused();
  await monthList(page, spaceId);
  await expect(page.getByRole('button', { name: '編輯 測試早餐店', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '編輯 測試加油站', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '編輯 測試書店', exact: true })).toHaveCount(0);
});

// Fix round 4: a whole batch the server refuses marks the refused rows, unticks them and scrolls to the first one.
test('a refused batch marks the rows that need fixing', async ({ page, context }, testInfo) => {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for import acceptance');
  await requireBackend();
  await signInWithApiSession(context, uniqueAccounts(testInfo).owner);
  await page.goto('/app/personal');
  await page.getByRole('button', { name: '新增寶箱', exact: true }).click();
  await page.getByLabel('寶箱名稱').fill('匯入失敗測試');
  await clickHydrated(page.getByRole('button', { name: '建立個人寶箱', exact: true }));
  await expect(page).toHaveURL(/space=/);
  const spaceId = await page.getByLabel('目前寶箱').inputValue();
  const call = (path: string, body: unknown) => page.evaluate(async ({ path, body }) => {
    const { token } = await (await fetch('/api/auth/csrf')).json() as { token: string };
    const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify(body) });
    return (await response.json()) as { data: { id: string; version: number } };
  }, { path, body });
  const term = (await call('/api/app/me/taxonomy', { kind: 'CATEGORY', name: '暫用類別' })).data;

  await page.goto(`/app/personal/import?space=${spaceId}`);
  await expect.poll(() => page.getByTestId('import-file').evaluate(node => Object.keys(node).some(key => key.startsWith('__reactProps')))).toBe(true);
  await page.getByTestId('import-file').setInputFiles(fixture('import-utf8.csv'));
  await page.getByRole('button', { name: '整理成清單', exact: true }).click();
  await expect(page.getByLabel('匯入「捷運儲值」')).toBeChecked();
  await page.getByRole('button', { name: '修改「捷運儲值」', exact: true }).click();
  await page.locator('.import-item__editor').getByLabel('類別').selectOption(term.id);
  await page.getByRole('button', { name: '修改「捷運儲值」', exact: true }).click();
  await call(`/api/app/me/taxonomy/${term.id}/archive`, { version: term.version });

  const bar = page.getByRole('region', { name: '匯入摘要' });
  const write = page.waitForResponse(response => response.url().endsWith(`/spaces/${spaceId}/personal-imports`) && response.request().method() === 'POST');
  await clickHydrated(bar.getByRole('button', { name: '匯入', exact: true }));
  expect((await write).status()).toBe(400);
  await expect(bar.getByRole('alert')).toHaveText('有 1 筆需要修正。標成紅色的帳目已取消勾選，修改後再匯入。');
  const refused = page.locator('li.import-item', { hasText: '捷運儲值' });
  await expect(refused).toHaveAttribute('data-rejected', 'true');
  await expect(refused.getByText('沒通過匯入檢查，請修改這筆')).toBeVisible();
  await expect(page.getByLabel('匯入「捷運儲值」')).not.toBeChecked();
  await expect(page.getByLabel('匯入「捷運儲值」')).toBeDisabled();
  await expect(page.getByLabel('匯入「全家便利商店 測試店」')).toBeChecked();
  await expect(refused).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('import-refused.png'), fullPage: true });

  // Fixing the row (back to uncategorized) clears the mark; the rest imports.
  await page.getByRole('button', { name: '修改「捷運儲值」', exact: true }).click();
  await page.locator('.import-item__editor').getByLabel('類別').selectOption({ label: '未分類' });
  await expect(refused).not.toHaveAttribute('data-rejected');
  await page.getByLabel('匯入「捷運儲值」').check();
  const retry = page.waitForResponse(response => response.url().endsWith(`/spaces/${spaceId}/personal-imports`) && response.request().method() === 'POST');
  await clickHydrated(bar.getByRole('button', { name: '匯入', exact: true }));
  expect((await retry).ok()).toBe(true);
  await expect(page.getByRole('heading', { name: '已匯入 3 筆帳目' })).toBeVisible();
});
