import { randomUUID } from 'node:crypto';
import { expect as baseExpect, test, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { createGroupByApi, requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// What Mimiku says. Needs a local backend; made-up entries.
const daysAgo = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(Date.now() - days * 86_400_000);
const today = () => daysAgo(0);
async function start(context: BrowserContext, testInfo: TestInfo, { title = '拉麵', amount = '28000', category = '', date = today() } = {}) {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for this acceptance');
  await requireBackend();
  const session = await signInWithApiSession(context, uniqueAccounts(testInfo).owner);
  const call = async <T,>(path: string, body?: object, method = 'POST') => {
    const response = await fetch(`${base.replace(/\/+$/, '')}${path}`, { method,
      headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    expect(response.ok, `${path} ${response.status}`).toBe(true);
    return ((await response.json()) as { data: T }).data;
  };
  await call('/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const me = (await call<{ id: string }>('/me', undefined, 'GET')).id;
  const group = await createGroupByApi(session, `說話 ${Date.now()}`);
  const own = await call<{ id: string }>('/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  const shared = await call<{ id: string }>(`/groups/${group.id}/spaces`, { name: '說話分帳', mode: 'SHARED_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  const term = category ? (await call<{ id: string }>('/me/taxonomy', { kind: 'CATEGORY', name: category })).id : undefined;
  await call(`/spaces/${own.id}/personal-expenses`, { request_id: randomUUID(), title, amount_minor: amount, occurred_on: date, ...(term && { category_id: term }) });
  await call(`/spaces/${shared.id}/shared-expenses`, { request_id: randomUUID(), title, amount_minor: amount, occurred_on: today(),
    payers: [{ user_id: me, amount_minor: amount }], allocations: [{ user_id: me, amount_minor: amount }] });
  return { own: `/app/personal?space=${own.id}`, shared: `/app/spaces/${shared.id}` };
}
const buddyOf = (page: Page) => page.locator('[data-mimiku-buddy]');
const speechOf = (page: Page) => page.locator('[data-mimiku-speech]');
const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
async function drag(page: Page, x: number, y: number) {
  const buddy = buddyOf(page);
  const box = await boxOf(buddy);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
  await page.mouse.up();
  await expect(buddy).toHaveAttribute('data-pose', 'idle');
}
async function expectInside(page: Page) {
  const box = await boxOf(speechOf(page));
  const { width, height } = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(8);
  expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
  expect(box.width).toBeLessThanOrEqual(236);
  return box;
}

test('says one sentence of the page at a tap, for 2.5 seconds', async ({ page, context }, testInfo) => {
  const { own } = await start(context, testInfo);
  await page.goto(own);
  const speech = speechOf(page);
  await expect(buddyOf(page)).toBeVisible();
  await expect(speech).toHaveAttribute('role', 'status');
  await expect(speech).toHaveAttribute('aria-live', 'polite');
  await expect(speech).toHaveText('');
  // How long it stands there, measured in the page.
  await speech.evaluate(node => {
    const w = window as unknown as { spoke: number; quiet: number };
    new MutationObserver(() => {
      const on = (node as HTMLElement).dataset.speaking === 'on';
      if (on && !w.spoke) w.spoke = performance.now();
      if (!on && w.spoke && !w.quiet) w.quiet = performance.now();
    }).observe(node, { attributes: true, attributeFilter: ['data-speaking'] });
  });
  await buddyOf(page).click();
  await expect(speech).toHaveText('這個月記了 1 筆');
  await expect(buddyOf(page)).toHaveAttribute('data-pose', 'happy');
  const box = await expectInside(page);
  const mimiku = await boxOf(buddyOf(page));
  expect(box.y + box.height).toBeLessThan(mimiku.y + 4);
  await expect(speech).toHaveText('');
  const shown = await page.evaluate(() => { const w = window as unknown as { spoke: number; quiet: number }; return w.quiet - w.spoke; });
  expect(shown).toBeGreaterThan(2450);
  expect(shown).toBeLessThan(2900);
  await buddyOf(page).click();
  await expect(speech).toHaveText(/^這個月.+最多$|^上一筆是今天的「拉麵」$/);
});

test('points at Mimiku from the other side on the right, and stops for a drag', async ({ page, context }, testInfo) => {
  const { own } = await start(context, testInfo);
  await page.goto(own);
  const { width } = page.viewportSize()!;
  await expect(buddyOf(page)).toBeVisible();
  await drag(page, width * 0.8, 320);
  await buddyOf(page).click();
  const speech = speechOf(page);
  await expect(speech).toHaveAttribute('data-speaking', 'on');
  await expect(speech).toHaveAttribute('data-side', 'right');
  await expectInside(page);
  const tail = await boxOf(speech.locator('svg'));
  const mimiku = await boxOf(buddyOf(page));
  expect(tail.x).toBeGreaterThanOrEqual(mimiku.x);
  expect(tail.x + tail.width).toBeLessThanOrEqual(mimiku.x + mimiku.width);
  await page.mouse.move(mimiku.x + 30, mimiku.y + 30);
  await page.mouse.down();
  await page.mouse.move(mimiku.x - 30, mimiku.y + 60, { steps: 4 });
  await expect(speech).toHaveText('', { timeout: 500 });
  await page.mouse.up();
});

test('says that a record is saved, unless that is switched off', async ({ page, context }, testInfo) => {
  const { own } = await start(context, testInfo);
  const record = async () => {
    await page.goto(own);
    await expect(buddyOf(page)).toBeVisible();
    await speechOf(page).evaluate(node => {
      const said: string[] = [];
      (window as unknown as { said: string[] }).said = said;
      new MutationObserver(() => { if (node.textContent) said.push(node.textContent); }).observe(node, { childList: true, subtree: true, characterData: true });
    });
    await page.getByRole('button', { name: '記一筆支出', exact: true }).last().click();
    const dialog = page.getByRole('dialog', { name: '記一筆支出' });
    await dialog.getByLabel('支出名稱').fill('咖啡');
    await dialog.getByLabel('金額（TWD）').fill('90');
    await dialog.getByRole('button', { name: '確認記帳' }).click();
    await expect(dialog).toBeHidden();
  };
  const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
  await record();
  await expect.poll(said).toEqual(['記好了！']);
  await expectInside(page);
  // The "saved" notice does not lie over it.
  const notice = page.locator('[data-pixel-toast][data-open="true"]');
  if (await notice.count()) await expect.poll(async () => {
    const [a, b] = [await boxOf(speechOf(page)), await notice.boundingBox()];
    return !b || b.y + b.height <= a.y || b.y >= a.y + a.height || b.x >= a.x + a.width || b.x + b.width <= a.x;
  }, { timeout: 2000 }).toBe(true);
  await page.goto('/app/settings');
  const box = page.getByRole('checkbox', { name: 'Mimiku 記好帳時說一句' });
  await expect(box).toBeChecked();
  await box.uncheck();
  await record();
  await expect(page.locator('[data-record-ledger-companion]')).toBeHidden();
  await expect(buddyOf(page)).toBeVisible();
  await page.waitForTimeout(2000);
  expect(await said()).toEqual([]);
});

test('is silent for a dialog, also when it opens in the middle of a sentence', async ({ page, context }, testInfo) => {
  const { own } = await start(context, testInfo);
  await page.goto(own);
  await expect(buddyOf(page)).toBeVisible();
  const mimiku = await boxOf(buddyOf(page));
  await buddyOf(page).click();
  await expect(speechOf(page)).toHaveAttribute('data-speaking', 'on');
  await page.getByRole('button', { name: '記一筆支出', exact: true }).last().click();
  await expect(page.getByRole('dialog', { name: '記一筆支出' })).toBeVisible();
  await expect(speechOf(page)).toHaveText('', { timeout: 500 });
  await page.mouse.click(mimiku.x + 30, mimiku.y + 30);
  await page.waitForTimeout(500);
  await expect(speechOf(page)).toHaveText('');
});

test('does not take the taps of what is under the sentence', async ({ page, context }, testInfo) => {
  const { own } = await start(context, testInfo);
  // With room below, so that the button can stand in the middle on every width.
  await page.goto(own);
  await expect(buddyOf(page)).toBeVisible();
  const button = page.locator('main').getByRole('button', { name: '管理類別與標籤', exact: true });
  await button.evaluate(node => {
    document.body.style.paddingBottom = '600px';
    node.scrollIntoView({ block: 'center' });
    const w = window as unknown as { taps: number };
    w.taps = 0;
    node.addEventListener('click', event => { w.taps += 1; event.preventDefault(); event.stopImmediatePropagation(); }, true);
  });
  const target = await boxOf(button);
  const size = await boxOf(buddyOf(page));
  // Mimiku right below the button: the sentence stands on it.
  const left = target.x + target.width / 2 < page.viewportSize()!.width / 2;
  await drag(page, left ? 60 : page.viewportSize()!.width * 0.8, Math.min(target.y + target.height / 2 + 40 + size.height / 2, page.viewportSize()!.height - 40));
  await buddyOf(page).click();
  await expect(speechOf(page)).toHaveAttribute('data-speaking', 'on');
  const bubble = await boxOf(speechOf(page));
  const x = (Math.max(bubble.x, target.x) + Math.min(bubble.x + bubble.width, target.x + target.width)) / 2;
  const y = (Math.max(bubble.y, target.y) + Math.min(bubble.y + bubble.height, target.y + target.height)) / 2;
  const boxes = JSON.stringify({ bubble, target });
  for (const [at, box] of [[x, [bubble.x, bubble.width, target.x, target.width]], [y, [bubble.y, bubble.height, target.y, target.height]]] as const) {
    expect(at, boxes).toBeGreaterThan(Math.max(box[0], box[2]));
    expect(at, boxes).toBeLessThan(Math.min(box[0] + box[1], box[2] + box[3]));
  }
  await page.mouse.click(x, y);
  await expect(speechOf(page)).toHaveAttribute('data-speaking', 'on');
  expect(await page.evaluate(() => (window as unknown as { taps: number }).taps)).toBe(1);
});

test('speaks on home through the Mimiku of the scene', async ({ page, context }, testInfo) => {
  await start(context, testInfo);
  await page.goto('/app');
  const mimiku = page.locator('[data-layer="mimiku"]:visible');
  await expect(mimiku).toBeVisible();
  await expect.poll(async () => {
    await mimiku.click();
    return speechOf(page).textContent();
  }).toMatch(/^今天記了 1 筆$/);
  await expectInside(page);
  await expect(speechOf(page)).toHaveText('');
});

for (const locale of ['en', 'ja'] as const) test(`keeps the longest sentences within two lines (${locale})`, async ({ page, context, baseURL }, testInfo) => {
  const { own, shared } = await start(context, testInfo, { title: '和朋友一起吃晚餐續攤又唱歌', amount: '999999999900', category: '家庭日用品與雜貨採買' });
  await context.addCookies([{ name: 'mimic-locale', value: locale, url: baseURL! }]);
  const seen = new Set<string>();
  for (const path of ['/app', own, shared, '/app/analysis', '/app/tasks', '/app/groups']) {
    await page.goto(path);
    const mimiku = path === '/app' ? page.locator('[data-layer="mimiku"]:visible') : buddyOf(page);
    await expect(mimiku).toBeVisible();
    await page.waitForLoadState('networkidle');
    for (let tap = 0; tap < 4; tap += 1) {
      await mimiku.click();
      const speech = speechOf(page);
      await expect(speech).toHaveAttribute('data-speaking', 'on');
      seen.add((await speech.textContent())!);
      await expectInside(page);
      const [lines, cut] = await speech.locator('span').evaluate(node => [node.clientHeight / parseFloat(getComputedStyle(node).lineHeight), node.scrollHeight - node.clientHeight]);
      expect(Math.round(lines), `${await speech.textContent()}`).toBeLessThanOrEqual(2);
      expect(cut, `${await speech.textContent()}`).toBeLessThanOrEqual(1);
      await page.waitForTimeout(700);
    }
  }
  console.log(locale, page.viewportSize()!.width, [...seen]);
  expect(seen.size).toBeGreaterThanOrEqual(7);
});

for (const [locale, dated, yesterday] of [
  ['zh-TW', /^上一筆是 \d+月\d+日 的「和朋友一起吃晚餐…」$/, '上一筆是昨天的「和朋友一起吃晚餐…」'],
  ['en', /^Last one: “和朋友一起吃晚餐…”, [A-Z][a-z]+ \d+$/, 'Last one: “和朋友一起吃晚餐…” yesterday'],
  ['ja', /^最後の記録は \d+月\d+日 の「和朋友一起吃晚餐…」$/, '最後の記録は昨日の「和朋友一起吃晚餐…」'],
] as const) test(`tells when the last record was (${locale})`, async ({ page, context, baseURL }, testInfo) => {
  test.skip(daysAgo(3).slice(0, 7) !== today().slice(0, 7), 'Mimiku only tells about the running month');
  await context.addCookies([{ name: 'mimic-locale', value: locale, url: baseURL! }]);
  for (const [days, expected] of [[3, dated], [1, yesterday]] as const) {
    const { own } = await start(context, testInfo, { title: '和朋友一起吃晚餐續攤又唱歌', date: daysAgo(days) });
    await page.goto(own);
    await expect(buddyOf(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    // Count, category, last record.
    for (let tap = 0; tap < 3; tap += 1) { await buddyOf(page).click(); await page.waitForTimeout(700); }
    await expect(speechOf(page)).toHaveText(expected);
    await expectInside(page);
    const [lines, cut] = await speechOf(page).locator('span').evaluate(node => [node.clientHeight / parseFloat(getComputedStyle(node).lineHeight), node.scrollHeight - node.clientHeight]);
    expect(Math.round(lines)).toBeLessThanOrEqual(2);
    expect(cut).toBeLessThanOrEqual(1);
  }
});
