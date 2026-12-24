import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test';
import { acceptInviteByApi, createGroupByApi, createInviteByApi, requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';

test.describe.configure({ timeout: 240_000 });
const expect = baseExpect.configure({ timeout: 30_000 });
type Session = { access_token: string; refresh_token: string };

async function data<T>(session: Session, path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(`${process.env.MIMIC_API_BASE_URL!.replace(/\/+$/, '')}${path}`, { method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${session.access_token}`, ...(body ? { 'content-type': 'application/json' } : {}) } });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBeTruthy();
  return (JSON.parse(text) as { data: T }).data;
}

/** Tab forward until `target` has the focus: the whole test uses the keyboard only. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < 80; step += 1) {
    if (await target.evaluate(node => node === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('The target cannot be reached with Tab');
}
async function press(page: Page, target: Locator) { await tabTo(page, target); await page.keyboard.press('Enter'); }
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test('adds up this month from every chest, and leads back to the records', async ({ page, context, browser }, info) => {
  for (const url of [process.env.MIMIC_API_BASE_URL, process.env.MIMIC_RUNTIME_DATABASE_URL]) {
    if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('A loopback backend and database are required');
  }
  await requireBackend();
  const accounts = uniqueAccounts(info);
  const partnerContext = await browser.newContext();
  const owner = await signInWithApiSession(context, accounts.owner);
  const partner = await signInWithApiSession(partnerContext, accounts.partner);
  await partnerContext.close();
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const [ownerId, partnerId] = await Promise.all([owner, partner].map(async session => (await data<{ id: string }>(session, '/me')).id));
  const request_id = () => crypto.randomUUID();

  const own = await data<{ id: string; opened_on: string }>(owner, '/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  const today = own.opened_on;
  const food = await data<{ id: string }>(owner, '/me/taxonomy', { kind: 'CATEGORY', name: '測試飲食' });
  for (const [title, amount_minor] of [['便當', '12000'], ['便當', '8000'], ['咖啡', '5000']]) {
    await data(owner, `/spaces/${own.id}/personal-expenses`, { request_id: request_id(), title, amount_minor, occurred_on: today, category_id: food.id });
  }

  const group = await createGroupByApi(owner, `分析驗收 ${info.project.name}`);
  await acceptInviteByApi(partner, (await createInviteByApi(owner, group.id, accounts.partner.email)).inviteCode);
  const groupFood = await data<{ id: string }>(owner, `/groups/${group.id}/taxonomy`, { kind: 'CATEGORY', name: '共同餐飲' });
  const shared = await data<{ id: string }>(owner, `/groups/${group.id}/spaces`, { name: '旅行分帳', mode: 'SHARED_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  await data(owner, `/spaces/${shared.id}/participants`, { user_id: partnerId, version: 1 });
  const dinner = await data<{ record: { id: string } }>(owner, `/spaces/${shared.id}/shared-expenses`, { request_id: request_id(), title: '共同晚餐', occurred_on: today,
    amount_minor: '100000', category_id: groupFood.id, payers: [{ user_id: ownerId, amount_minor: '100000' }],
    allocations: [{ user_id: ownerId, amount_minor: '40000' }, { user_id: partnerId, amount_minor: '60000' }] });
  // The same dinner linked into the own chest must not count twice.
  await data(owner, `/spaces/${own.id}/personal-references`, { request_id: request_id(), source_expense_id: dinner.record.id });

  const pooled = await data<{ id: string }>(owner, `/groups/${group.id}/spaces`, { name: '旅行基金', mode: 'POOLED_FUND', currency: 'TWD', timezone: 'Asia/Taipei' });
  await data(owner, `/spaces/${pooled.id}/pooled-funds/commitments`, { request_id: request_id(), version: 1, name: '本期投入', cadence: 'MONTHLY', interval: 1,
    starts_on: today, ends_on: today, generate_through: today, default_amount_minor: '30000', overrides: [] });
  const workspace = await data<{ commitments: Array<{ occurrences: Array<{ id: string; version: number; participant_user_id: string }> }> }>(owner, `/spaces/${pooled.id}/pooled-funds/workspace`);
  const mine = workspace.commitments[0].occurrences.find(item => item.participant_user_id === ownerId)!;
  await data(owner, `/spaces/${pooled.id}/pooled-funds/occurrences/${mine.id}/confirm`, { request_id: request_id(), version: mine.version });

  await page.goto('/app');
  await press(page, page.locator('nav[data-app-navigation]:visible').getByRole('link', { name: '分析', exact: true }));
  await expect(page.getByRole('heading', { level: 1, name: '花費分析' })).toBeVisible();
  const total = page.getByTestId('analysis-total');
  await expect(total).toHaveText('$650');
  await expect(page.locator('.analysis-split')).toContainText('我的寶箱 $250');
  await expect(page.locator('.analysis-split')).toContainText('共同分攤 $400');
  await expect(page.locator('.analysis-summary dl')).toContainText('4 筆');
  await expect(page.locator('.analysis-card--pools')).toContainText('旅行基金$300');
  await expect(page.locator('.analysis-note')).toContainText('1 筆');
  await expect(page.locator('.analysis-rows').first()).toContainText('便當 2 次');
  await expect(page.getByTestId('analysis-compare')).toContainText(Number(today.slice(8)) === 1 ? '比上個月同期（1 日）多 $650' : '比上個月同期（1–');
  // This page is for reading: the shell's floating record button is not on it.
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByRole('link', { name: '記一筆支出' })).toHaveCount(0);
  await noOverflow(page);
  if (info.project.name === 'phone-small') {
    // Period, scope, total and comparison belong to the first screen, above the bottom menu.
    const menu = (await page.locator('nav[data-app-navigation]:visible').boundingBox())!;
    for (const part of [page.getByRole('group', { name: '期間' }), page.getByRole('group', { name: '範圍' }), total, page.getByTestId('analysis-compare')]) {
      const box = (await part.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(64);
      expect(box.y + box.height).toBeLessThanOrEqual(menu.y);
    }
  }

  await press(page, page.getByRole('link', { name: '共同分攤', exact: true }));
  await expect(total).toHaveText('$400');
  await expect(page).toHaveURL(/scope=shared/);
  await press(page, page.getByRole('link', { name: '年', exact: true }));
  await expect(page).toHaveURL(/period=year.*scope=shared/);
  await page.reload();
  await expect(total).toHaveText('$400');
  await press(page, page.getByRole('link', { name: '上一期' }));
  await expect(total).toHaveText('$0');
  await expect(page.getByText('這期還沒有帳目')).toBeVisible();
  await press(page, page.getByRole('link', { name: '下一期' }));
  await expect(total).toHaveText('$400');
  await expect(page.getByRole('button', { name: '下一期' })).toBeDisabled();
  await press(page, page.getByRole('link', { name: '月', exact: true }));
  await press(page, page.getByRole('link', { name: '全部', exact: true }));
  await expect(total).toHaveText('$650');

  // A personal record opens in its own edit dialog; the change shows on the way back.
  await press(page, page.getByRole('button', { name: /測試飲食/ }));
  await press(page, page.getByRole('link', { name: /看明細/ }));
  const list = page.getByRole('dialog', { name: /^測試飲食 · / });
  await expect(list.getByRole('link')).toHaveCount(3);
  await noOverflow(page);
  await press(page, list.getByRole('link', { name: /咖啡/ }));
  await expect(page).toHaveURL(new RegExp(`/app/personal\\?space=${own.id}`));
  const edit = page.locator('dialog[open]');
  await expect(edit.getByRole('textbox', { name: '名稱' })).toHaveValue('咖啡');
  const amount = edit.getByRole('textbox', { name: /金額/ });
  await tabTo(page, amount);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('70');
  await page.keyboard.press('Enter');
  await expect(edit).toHaveCount(0);
  await page.goBack();
  await expect(list).toBeVisible();
  await expect(total).toHaveText('$670');
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(page).not.toHaveURL(/category=/);

  // A shared one leads to its row in the group chest.
  await press(page, page.getByRole('button', { name: /共同餐飲/ }));
  await press(page, page.getByRole('link', { name: /看明細/ }));
  const sharedRow = page.getByRole('dialog', { name: /^共同餐飲 · / }).getByRole('link', { name: /共同晚餐/ });
  await expect(sharedRow).toContainText('我的分攤 $400／總額 $1,000');
  await press(page, sharedRow);
  await expect(page).toHaveURL(new RegExp(`/app/spaces/${shared.id}`));
  await expect(page.getByRole('button', { name: '編輯 共同晚餐' })).toBeFocused();

  await press(page, page.getByRole('banner').getByRole('link', { name: '設定' }));
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible();
});

test('comes back to the currency picked last', async ({ page, context }, info) => {
  await requireBackend();
  const owner = await signInWithApiSession(context, uniqueAccounts(info).owner);
  await data(owner, '/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const food = await data<{ id: string }>(owner, '/me/taxonomy', { kind: 'CATEGORY', name: '測試飲食' });
  for (const [currency, amounts] of [['TWD', ['10000', '20000']], ['JPY', ['5000']]] as const) {
    const chest = await data<{ id: string; opened_on: string }>(owner, '/me/spaces', { name: `${currency} 寶箱`, mode: 'PERSONAL_EXPENSES', currency, timezone: 'Asia/Taipei' });
    for (const amount_minor of amounts) {
      await data(owner, `/spaces/${chest.id}/personal-expenses`, { request_id: crypto.randomUUID(), title: '午餐', amount_minor, occurred_on: chest.opened_on, category_id: food.id });
    }
  }
  const currency = page.getByRole('combobox', { name: '幣別' });
  // Two currencies in the period: converted first (see analysis-converted.real-backend.spec.ts).
  await page.goto('/app/analysis');
  await expect(currency).toHaveValue('CONVERTED');
  await page.goto('/app/analysis?currency=TWD');
  await expect(currency).toHaveValue('TWD');
  await expect(page.getByTestId('analysis-total')).toHaveText('$300');
  await tabTo(page, currency);
  await page.keyboard.type('JPY');
  await expect(page).toHaveURL(/currency=JPY/);
  await expect(page.getByTestId('analysis-total')).toContainText('5,000');
  await page.reload();
  await expect(currency).toHaveValue('JPY');
  // The address has no currency here: the device remembers it.
  await page.goto('/app');
  await press(page, page.locator('nav[data-app-navigation]:visible').getByRole('link', { name: '分析', exact: true }));
  await expect(currency).toHaveValue('JPY');
  await press(page, page.getByRole('link', { name: '年', exact: true }));
  await expect(page).toHaveURL(/period=year/);
  await expect(currency).toHaveValue('JPY');
});
