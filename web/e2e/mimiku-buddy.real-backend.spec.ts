import { expect as baseExpect, test, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { createGroupByApi, requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// docs/superpowers/specs/2026-12-25-phase-mimiku-buddy-design.md §8. Needs a local backend; made-up entries.
async function home(context: BrowserContext, testInfo: TestInfo) {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for this acceptance');
  await requireBackend();
  const session = await signInWithApiSession(context, uniqueAccounts(testInfo).owner);
  const call = async <T,>(path: string, body: object, method = 'POST') => {
    const response = await fetch(`${base.replace(/\/+$/, '')}${path}`, { method,
      headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect(response.ok, `${path} ${response.status}`).toBe(true);
    return ((await response.json()) as { data: T }).data;
  };
  await call('/me', { avatar_prompt_dismissed: true }, 'PATCH');
  const group = await createGroupByApi(session, `小幫手 ${Date.now()}`);
  const own = await call<{ id: string }>('/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  const shared = await call<{ id: string }>(`/groups/${group.id}/spaces`, { name: '小幫手分帳', mode: 'SHARED_EXPENSES', timezone: 'Asia/Taipei' });
  return { group: group.id, own: `/app/personal?space=${own.id}`, shared: `/app/spaces/${shared.id}` };
}
const buddyOf = (page: Page) => page.locator('[data-mimiku-buddy]');
const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
/** The place, without the sway of the body. */
const nearly = (value: number) => ({ from: value - 1.5, to: value + 1.5 });
async function expectAt(buddy: Locator, x: number, y?: number) {
  await expect.poll(async () => { const box = await boxOf(buddy); return box.x >= nearly(x).from && box.x <= nearly(x).to; }).toBe(true);
  if (y !== undefined) expect(Math.abs((await boxOf(buddy)).y - y)).toBeLessThanOrEqual(1.5);
}
async function drag(page: Page, buddy: Locator, x: number, y: number, release = true) {
  const box = await boxOf(buddy);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
  if (release) await page.mouse.up();
}
const poses = (page: Page) => page.evaluate(() => (window as unknown as { poses: string[] }).poses);
/** Notes every pose, so that a short one is not missed. */
const notePoses = (page: Page) => page.evaluate(() => {
  const buddy = document.querySelector<HTMLElement>('[data-mimiku-buddy]')!;
  const seen: string[] = [];
  (window as unknown as { poses: string[] }).poses = seen;
  new MutationObserver(() => { if (!buddy.hidden && seen.at(-1) !== buddy.dataset.pose) seen.push(buddy.dataset.pose!); })
    .observe(buddy, { attributes: true, attributeFilter: ['data-pose', 'hidden'] });
});

test('keeps company on the app pages, but not on home and the form pages', async ({ page, context }, testInfo) => {
  const { group, own, shared } = await home(context, testInfo);
  for (const path of [own, shared, '/app/tasks', '/app/groups', `/app/groups/${group}`, '/app/analysis', own.replace('?', '/import?')]) {
    await page.goto(path);
    await expect(buddyOf(page), path).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
  for (const path of ['/app', '/app/settings', '/app/groups/new', '/app/groups/join', `/app/groups/${group}/invite`]) {
    await page.goto(path);
    await expect(page.locator('main h1, main h2').first(), path).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(buddyOf(page), path).toHaveCount(0);
  }
});

test('stands level with the record button on a phone, and at the foot of the menu on a desktop', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.goto(own);
  const { width, height } = page.viewportSize()!;
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  const box = await boxOf(buddy);
  const record = await boxOf(page.getByRole('button', { name: '記一筆支出', exact: true }).last());
  if (width < 768) {
    expect([box.width, box.height, box.x]).toEqual([64, 67, 8]);
    await expectAt(buddy, 8, record.y + record.height - 67);
    expect(box.x + box.width).toBeLessThan(record.x);
  } else {
    expect([box.width, box.height]).toEqual([118, 123]);
    await expectAt(buddy, 61, height - 16 - 123);
  }
});

test('steps aside for the record dialog, its sentence tab included', async ({ page, context }, testInfo) => {
  const { shared } = await home(context, testInfo);
  await page.goto(shared);
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  const before = await boxOf(buddy);
  await page.getByRole('button', { name: '記一筆支出', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: '新增共同支出' });
  await expect(dialog).toBeVisible();
  await expect(buddy).toBeHidden();
  await dialog.getByRole('button', { name: /^用一段話/ }).click();
  await expect(dialog.getByRole('textbox', { name: '花了什麼、花了多少' })).toBeVisible();
  await expect(buddy).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(buddy).toBeVisible();
  await expectAt(buddy, before.x, before.y);
});

test('is dragged to a side and stays there after a reload', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.goto(own);
  const { width } = page.viewportSize()!;
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  const scrolled = await page.evaluate(() => scrollY);
  await drag(page, buddy, width * 0.7, 260, false);
  await expect(buddy).toHaveAttribute('data-pose', 'held');
  await page.mouse.up();
  const size = (await boxOf(buddy)).width;
  await expectAt(buddy, width - 8 - size);
  const { y } = await boxOf(buddy);
  expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  await page.reload();
  await expect(buddy).toBeVisible();
  await expectAt(buddy, width - 8 - size, y);
  // Lowest at the right: 12px above the record button.
  await drag(page, buddy, width * 0.8, page.viewportSize()!.height - 5);
  await expectAt(buddy, width - 8 - size);
  const record = await boxOf(page.getByRole('button', { name: '記一筆支出', exact: true }).last());
  await expect.poll(async () => { const box = await boxOf(buddy); return Math.abs(box.y + box.height + 12 - record.y); }).toBeLessThanOrEqual(1.5);
  // Back to its usual place at the left.
  await drag(page, buddy, 40, 300);
  await expectAt(buddy, width < 768 ? 8 : 61);
});

test('hides behind the edge when pulled out, and comes out at a tap', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.goto(own);
  const { width } = page.viewportSize()!;
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  const size = (await boxOf(buddy)).width;
  await drag(page, buddy, width - 1, 300);
  await expect(buddy).toHaveAttribute('data-pose', 'peeking');
  await expectAt(buddy, width - Math.round(size * 0.4));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await notePoses(page);
  await page.mouse.click(width - 8, 300);
  await expectAt(buddy, width - 8 - size);
  expect(await poses(page)).toContain('peekaboo');
});

test('looks at taps without taking them, and takes its own', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.goto(own);
  const { width, height } = page.viewportSize()!;
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  await drag(page, buddy, width * 0.8, height * 0.6);
  await expect(buddy).toHaveAttribute('data-pose', 'idle');
  const box = await boxOf(buddy);
  await page.mouse.click(box.x - 150, box.y - 140);
  await expect(buddy).toHaveAttribute('data-look', 'up-left');
  await expect(buddy).toHaveAttribute('data-look', 'center');
  await page.evaluate(() => { const w = window as unknown as { clicks: number }; w.clicks = 0; document.addEventListener('click', () => { w.clicks += 1; }); });
  await buddy.click();
  await expect(buddy).toHaveAttribute('data-pose', 'happy');
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(0);
  expect(await buddy.evaluate(node => node.contains(document.activeElement))).toBe(false);
});

test('falls asleep after 15 seconds and is startled awake', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.clock.install();
  await page.goto(own);
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  await page.clock.runFor(14_000);
  await expect(buddy).not.toHaveAttribute('data-pose', 'sleep');
  await page.clock.runFor(2_000);
  await expect(buddy).toHaveAttribute('data-pose', 'sleep');
  await page.mouse.click(page.viewportSize()!.width / 2, 90);
  await expect(buddy).toHaveAttribute('data-pose', 'startled');
});

test('is happy about a saved record, after its animation', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.goto(own);
  await expect(buddyOf(page)).toBeVisible();
  await notePoses(page);
  await page.getByRole('button', { name: '記一筆支出', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: '記一筆支出' });
  await dialog.getByLabel('支出名稱').fill('拉麵');
  await dialog.getByLabel('金額（TWD）').fill('280');
  await dialog.getByRole('button', { name: '確認記帳' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => poses(page)).toContain('recorded');
  await expect(page.locator('[data-record-ledger-companion]')).toBeHidden();
});

test('is switched off for this device in the settings', async ({ page, context }, testInfo) => {
  await home(context, testInfo);
  await page.goto('/app/settings');
  const box = page.getByRole('checkbox', { name: '在這台裝置顯示 Mimiku 小幫手' });
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.goto('/app/tasks');
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(buddyOf(page)).toHaveCount(0);
  await page.goto('/app/settings');
  await expect(box).not.toBeChecked();
  await box.check();
  await page.goto('/app/tasks');
  await expect(buddyOf(page)).toBeVisible();
});

test('does not move with reduced motion', async ({ page, context }, testInfo) => {
  const { own } = await home(context, testInfo);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(own);
  const { width } = page.viewportSize()!;
  const buddy = buddyOf(page);
  await expect(buddy).toBeVisible();
  // Every place Mimiku is drawn at, one entry for each change.
  await buddy.evaluate(node => {
    const places: string[] = [node.style.transform];
    (window as unknown as { places: string[] }).places = places;
    new MutationObserver(() => { if (places.at(-1) !== node.style.transform) places.push(node.style.transform); }).observe(node, { attributes: true, attributeFilter: ['style'] });
  });
  const places = () => page.evaluate(() => (window as unknown as { places: string[] }).places.length);
  await buddy.click();
  await expect(buddy).toHaveAttribute('data-pose', 'happy');
  await expect(buddy).toHaveAttribute('data-pose', 'idle');
  await page.waitForTimeout(1500);
  expect(await places()).toBe(1);
  expect(await buddy.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
  const box = await boxOf(buddy);
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(width * 0.7, 300);
  const held = await places();
  await page.mouse.up();
  await expect(buddy).toHaveAttribute('data-pose', 'concerned');
  // Straight to the side.
  expect(await places()).toBe(held + 1);
  await expectAt(buddy, width - 8 - box.width);
});

test('leaves the last button of a page free at its end', async ({ page, context }, testInfo) => {
  const { own, shared } = await home(context, testInfo);
  const { width, height } = page.viewportSize()!;
  for (const side of ['left', 'right'] as const) for (const [path, name] of [[own, '管理類別與標籤'], [shared, '封存共同分帳寶箱']] as const) {
    await page.goto(path);
    const buddy = buddyOf(page);
    await expect(buddy).toBeVisible();
    await drag(page, buddy, side === 'left' ? 60 : width * 0.8, height - 5);
    await expect(buddy).toHaveAttribute('data-pose', 'idle');
    await expect(buddy).toHaveAttribute('data-side', side);
    const button = page.locator('main').getByRole('button', { name, exact: true });
    await button.evaluate(node => {
      const w = window as unknown as { corners: number };
      w.corners = 0;
      // Counted, and nothing opens.
      node.addEventListener('click', event => { w.corners += 1; event.preventDefault(); event.stopImmediatePropagation(); }, true);
    });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const box = await boxOf(button);
    for (const x of [box.x + 5, box.x + box.width - 5]) for (const y of [box.y + 5, box.y + box.height - 5]) await page.mouse.click(x, y);
    expect(await page.evaluate(() => (window as unknown as { corners: number }).corners), `${name} ${side}`).toBe(4);
    await page.screenshot({ path: testInfo.outputPath(`end-${name}-${side}.png`) });
  }
});
