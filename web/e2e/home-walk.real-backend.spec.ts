import { randomUUID } from 'node:crypto';
import { expect as baseExpect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import layout from '../public/pixel-ui/v1/scenes/home/layout.json';
import type { AvatarClass } from '../src/shared/avatar/avatar-classes';
import { requireBackend, signInWithApiSession, uniqueAccounts } from './fixtures/accounts';
test.use({ actionTimeout: 15_000 });
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

// The avatar walks on Home. Needs a local backend; 390 and 1280 pixels wide, each with classes of its own.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(Date.now());
type Variant = 'desktop' | 'phone';
type Place = readonly [number, number];
const sizes = [
  { variant: 'phone', width: 390, height: 844, classes: ['warrior', 'physician'] },
  { variant: 'desktop', width: 1280, height: 800, classes: ['mage', 'ranger'] },
] as const;
/** In scene pixels. `over`: just above Mimiku's head, for the nearest floor `behind` her; a tap on herself makes her speak. */
const places = {
  phone: { start: [96, 366], floor: [140, 418], beside: [232, 400], back: [150, 310], over: [290, 284], behind: [290, 300] },
  desktop: { start: [390, 366], floor: [200, 400], beside: [600, 405], back: [450, 310], over: [672, 256], behind: [672, 300] },
} as const satisfies Record<Variant, Record<string, Place>>;

async function start(page: Page, context: BrowserContext, info: TestInfo, avatarClass: AvatarClass) {
  const base = process.env.MIMIC_API_BASE_URL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('A local backend is required for this acceptance');
  await requireBackend();
  const session = await signInWithApiSession(context, uniqueAccounts(info).owner);
  const call = async <T,>(url: string, body: object, method = 'POST') => {
    const response = await fetch(`${base.replace(/\/+$/, '')}${url}`, { method,
      headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect(response.ok, `${url} ${response.status}`).toBe(true);
    return ((await response.json()) as { data: T }).data;
  };
  await call('/me', { avatar_class: avatarClass }, 'PATCH');
  const { id: space } = await call<{ id: string }>('/me/spaces', { name: '日常寶箱', mode: 'PERSONAL_EXPENSES', currency: 'TWD', timezone: 'Asia/Taipei' });
  // An older record: only one that is newer than it plays the animation.
  await call(`/spaces/${space}/personal-expenses`, { request_id: randomUUID(), title: '早餐', amount_minor: '6000', occurred_on: today });
  await page.goto('/app');
  await expect(page.locator('[data-home-scene]:visible [data-home-sheet="avatar"]')).toHaveAttribute('data-loaded', '');
  return { call, space };
}

function homeOf(page: Page, variant: Variant) {
  const scene = page.locator(`[data-home-scene="${variant}"]`);
  const avatar = scene.locator('[data-layer="avatar"]');
  const mimiku = scene.locator('[data-layer="mimiku"]');
  const slot = layout[variant].avatarSlots.warrior;
  const feet = () => avatar.evaluate((layer, [dx, dy]) =>
    [parseFloat(getComputedStyle(layer).left) + dx, parseFloat(getComputedStyle(layer).top) + dy], [slot.ground[0] - slot.x, slot.ground[1] - slot.y]);
  /** On the screen, for a point of the scene. */
  const point = async ([x, y]: Place) => {
    const box = (await scene.boundingBox())!;
    const scale = box.width / layout[variant].width;
    return [box.x + x * scale, box.y + y * scale] as const;
  };
  const tap = async (at: Place) => page.mouse.click(...await point(at));
  /** The pointer is on whole pixels of the screen, which are not those of a scaled scene. */
  const reaches = async ([x, y]: Place) => expect.poll(async () => {
    const [left, top] = await feet();
    return Math.max(Math.abs(left - x), Math.abs(top - y));
  }, { intervals: [100] }).toBeLessThanOrEqual(1);
  /** It has stopped: twice the same place, and no walking art. */
  const stops = async () => {
    let before = '';
    await expect.poll(async () => {
      const now = `${await feet()} ${await avatar.getAttribute('data-walk')}`;
      const still = now === before && !now.includes('walk-');
      before = now;
      return still;
    }, { intervals: [150] }).toBe(true);
    return feet();
  };
  const depth = (id: string) => scene.locator(`[data-layer="${id}"]`).evaluate((layer) => Number(getComputedStyle(layer).zIndex));
  return { scene, avatar, mimiku, feet, tap, reaches, stops, depth };
}
const speechOf = (page: Page) => page.locator('[data-mimiku-speech]');

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'Sets its own window sizes.'); });

for (const { variant, width, height, classes } of sizes) for (const avatarClass of classes) test.describe(`${avatarClass} at ${width}`, () => {
  test.use({ viewport: { width, height } });
  const at = places[variant];

  test('walks to a tap, stops beside the fire and stands there after a reload', async ({ page, context }, info) => {
    const art: string[] = [];
    page.on('request', (request) => { if (/motion\/walk|mimiku\/home|lookbase/.test(request.url())) art.push(request.url()); });
    await start(page, context, info, avatarClass);
    const home = homeOf(page, variant);
    await page.waitForLoadState('networkidle');
    expect(art).toEqual([]);
    expect(await home.feet()).toEqual([...at.start]);
    await home.tap(at.floor);
    await expect(home.avatar).toHaveAttribute('data-walk', /^walk-/);
    // She watches it go to her left.
    await expect(home.mimiku).toHaveAttribute('data-looking', /^[36]$/);
    await home.reaches(at.floor);
    await expect(home.mimiku).not.toHaveAttribute('data-looking');
    expect(new Set(art).size).toBe(6);
    expect(art.filter((url) => !/\?v=[0-9a-f]{8}$/.test(url))).toEqual([]);

    const { center, radius } = layout[variant].walk.blockers.find(({ id }) => id === 'fire') as { center: number[]; radius: number[] };
    await home.tap([center[0], center[1]]);
    const [x, y] = await home.stops();
    const reach = Math.hypot((x - center[0]) / radius[0], (y - center[1]) / radius[1]);
    expect(reach).toBeGreaterThanOrEqual(1);
    expect(reach).toBeLessThan(1.1);
    await expect(home.avatar).not.toHaveAttribute('data-walk', { timeout: 6000 });
    await page.reload();
    await home.reaches([x, y]);
  });

  test('goes behind Mimiku, who hides its feet and looks up at it', async ({ page, context }, info) => {
    await start(page, context, info, avatarClass);
    const home = homeOf(page, variant);
    await page.waitForLoadState('networkidle');
    await home.tap(at.back);
    await home.reaches(at.back);
    await home.tap(at.over);
    await home.reaches(at.behind);
    await expect(home.mimiku).toHaveAttribute('data-looking', '1');
    const [front, back] = await Promise.all([home.mimiku, home.avatar].map((layer) => layer.boundingBox()));
    expect(back!.y + back!.height).toBeGreaterThan(front!.y);
    expect(await home.depth('avatar')).toBeLessThan(await home.depth('mimiku'));
  });

  test('is greeted once when it stops beside Mimiku', async ({ page, context }, info) => {
    await start(page, context, info, avatarClass);
    const home = homeOf(page, variant);
    await page.waitForLoadState('networkidle');
    await home.tap(at.beside);
    await expect(speechOf(page)).toHaveText('今天記了 1 筆');
    await home.reaches(at.beside);
    await expect(home.mimiku).toHaveAttribute('data-happy', '');
    expect(await home.depth('avatar')).toBeGreaterThan(await home.depth('mimiku'));
    await expect(speechOf(page)).toHaveText('');
    await home.tap([at.beside[0] + 4, at.beside[1] + 5]);
    await home.reaches([at.beside[0] + 4, at.beside[1] + 5]);
    await page.waitForTimeout(500);
    await expect(speechOf(page)).toHaveText('');
    // A tap on her is answered as before, and moves nobody.
    const before = await home.feet();
    await home.mimiku.click();
    await expect(speechOf(page)).not.toHaveText('');
    expect(await home.feet()).toEqual(before);
  });

  test('stays while the record animation plays or a dialog is open', async ({ page, context }, info) => {
    await start(page, context, info, avatarClass);
    const home = homeOf(page, variant);
    await home.scene.evaluate((scene) => { (scene as HTMLElement).dataset.ledger = ''; });
    await home.tap(at.floor);
    await page.waitForTimeout(500);
    expect(await home.feet()).toEqual([...at.start]);
    await home.scene.evaluate((scene) => { delete (scene as HTMLElement).dataset.ledger; });
    await home.tap(at.floor);
    await expect(home.avatar).toHaveAttribute('data-walk', /^walk-/);
    await page.evaluate(() => { const dialog = document.createElement('dialog'); dialog.id = 'cover'; document.body.append(dialog); dialog.showModal(); });
    const stopped = await home.stops();
    expect(stopped).not.toEqual([...at.floor]);
    await page.waitForTimeout(400);
    expect(await home.feet()).toEqual(stopped);
  });
});

test.describe('the keys at 1280', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('walk while the scene has the focus, and only then', async ({ page, context }, info) => {
    await start(page, context, info, 'bard');
    const home = homeOf(page, 'desktop');
    const viewport = page.locator('[data-home-viewport="desktop"]');
    await page.keyboard.press('ArrowLeft', { delay: 300 });
    expect(await home.feet()).toEqual([390, 366]);
    for (let tab = 0; tab < 40 && !await viewport.evaluate((node) => node === document.activeElement); tab += 1) await page.keyboard.press('Tab');
    await expect(viewport).toBeFocused();
    await expect(viewport).toHaveAccessibleName('首頁');
    expect(await viewport.evaluate((node) => getComputedStyle(node, '::after').outlineStyle)).toBe('solid');
    const scrolled = await page.evaluate(() => scrollY);
    await page.keyboard.press('ArrowLeft', { delay: 500 });
    const [left] = await home.stops();
    expect(left).toBeLessThan(360);
    expect(left).toBeGreaterThan(300);
    await page.keyboard.press('s', { delay: 300 });
    const [, down] = await home.stops();
    expect(down).toBeGreaterThan(385);
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
    // A tap on the floor gives it the focus as well.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await home.tap([left, down]);
    await expect(viewport).toBeFocused();
    await home.stops();
    // A field keeps its arrows.
    await page.evaluate(() => { const field = document.createElement('input'); field.id = 'field'; field.value = 'abc'; document.querySelector('main')!.prepend(field); field.focus(); });
    const before = await home.feet();
    await page.keyboard.press('ArrowLeft', { delay: 300 });
    await page.keyboard.press('d', { delay: 200 });
    expect(await home.feet()).toEqual(before);
    expect(await page.locator('#field').evaluate((field: HTMLInputElement) => field.value)).toBe('abdc');
  });
});

test.describe('without motion', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('is there at once', async ({ page, context }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, context, info, 'rogue');
    const home = homeOf(page, 'phone');
    await home.tap([40, 340]);
    expect(await home.feet()).toEqual([48, 340]);
    await expect(home.avatar).toHaveAttribute('data-walk', 'stand-side');
    await expect(home.avatar).toHaveAttribute('data-mirrored', '');
  });

  test('stays while Mimiku really writes down a new record', async ({ page, context }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { call, space } = await start(page, context, info, 'alchemist');
    const home = homeOf(page, 'phone');
    // Without motion the finished record shows for a second and a half.
    await call(`/spaces/${space}/personal-expenses`, { request_id: randomUUID(), title: '拉麵', amount_minor: '28000', occurred_on: today });
    await page.reload();
    await expect(home.scene).toHaveAttribute('data-ledger', '');
    await home.tap([40, 340]);
    expect(await home.feet()).toEqual([96, 366]);
    await expect(home.scene).not.toHaveAttribute('data-ledger');
    await home.tap([40, 340]);
    expect(await home.feet()).toEqual([48, 340]);
  });
});
