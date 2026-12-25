import { readFileSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';
import { registerByApi, requireBackend, uniqueAccounts } from './fixtures/accounts';

// Fix round 8: a phone that kept the first small Mimiku must get the second one. Needs a local backend and a production
// build of the web (the service worker). A server in front of the web answers with the first art until `released`.
const served = '/pixel-ui/v1/mimiku/buddy/';
const names = ['concerned', 'happy', 'held', 'idle', 'lookbase', 'sleep'];
const review = path.resolve(__dirname, '../../docs/design/assets/reviews/2026-12-25-mimiku-buddy-small');
const first = (name: string) => readFileSync(path.join(review, `mimiku-${name}-small-v1.png`));
const second = (name: string) => readFileSync(path.join(__dirname, '../public', served, `${name}-small.png`));
const eyes = JSON.parse(readFileSync(path.join(__dirname, '../public', served, 'eyes.json'), 'utf8')) as
  { small: { eyes: { bounds: number[] }[] }; images: Record<string, string> };
const cacheName = 'mimic-page-visual-v1';

let released: boolean;
let front: Server;
let origin: string;
test.beforeEach(async ({ baseURL }) => {
  released = false;
  const web = new URL(baseURL!);
  front = createServer((incoming, answer) => {
    const name = /^\/pixel-ui\/v1\/mimiku\/buddy\/([a-z]+)-small\.png(?:\?|$)/.exec(incoming.url!)?.[1];
    if (name && !released) {
      answer.writeHead(200, { 'content-type': 'image/png' }).end(first(name));
      return;
    }
    const forward = request({ hostname: web.hostname, port: web.port, path: incoming.url, method: incoming.method, headers: incoming.headers },
      (response) => { answer.writeHead(response.statusCode!, response.headers); response.pipe(answer); });
    forward.on('error', () => answer.destroy());
    incoming.pipe(forward);
  });
  await new Promise<void>((ready) => front.listen(0, 'localhost', ready));
  origin = `http://localhost:${(front.address() as AddressInfo).port}`;
});
test.afterEach(async () => {
  front.closeAllConnections();
  await new Promise((closed) => front.close(closed));
});

/** Where the looking Mimiku differs from the first frame of a picture; null while it does something else. */
const differsFrom = (page: Page, picture: Buffer) => page.evaluate(async (source) => {
  const image = new Image();
  image.src = source;
  await image.decode();
  const buddy = document.querySelector<HTMLElement>('[data-mimiku-buddy="small"]');
  if (!buddy || buddy.hidden || buddy.dataset.face !== 'look') return null;
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 67 });
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const expected = context.getImageData(0, 0, 64, 67).data;
  const drawn = buddy.querySelector('canvas')!.getContext('2d')!.getImageData(0, 0, 64, 67).data;
  const points: number[][] = [];
  for (let at = 0; at < drawn.length; at += 4) {
    if ([0, 1, 2, 3].some((channel) => drawn[at + channel] !== expected[at + channel])) points.push([(at / 4) % 64, Math.floor(at / 4 / 64)]);
  }
  return points;
}, `data:image/png;base64,${picture.toString('base64')}`);
const base64At = (page: Page, address: string) => page.evaluate(async (url) =>
  btoa(String.fromCharCode(...new Uint8Array(await (await fetch(url)).arrayBuffer()))), address);
const kept = (page: Page) => page.evaluate(async (name) =>
  (await (await caches.open(name)).keys()).map(({ url }) => new URL(url)).map(({ pathname, search }) => pathname + search), cacheName);

test('a phone that kept the first art gets the new art with the next visit', async ({ context, page }, info) => {
  test.skip(info.project.name !== 'phone', 'The small art is for phones.');
  await requireBackend();
  const session = await registerByApi(uniqueAccounts(info).owner);
  await context.addCookies([['mimic_access', session.access_token], ['mimic_refresh', session.refresh_token]]
    .map(([name, value]) => ({ name, value, url: origin, httpOnly: true, sameSite: 'Lax' as const })));

  await page.goto(`${origin}/app/tasks`);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 60_000 });
  // The addresses of the release before this one, kept by the service worker.
  for (const name of names) await base64At(page, `${served}${name}-small.png`);
  await expect.poll(async () => (await kept(page)).filter((url) => /-small\.png$/.test(url)).length).toBe(names.length);

  // New code, but the server still answers with the first art: a whole picture, never the new pupils on the old face.
  await page.reload();
  await expect.poll(() => differsFrom(page, first('idle'))).toEqual([]);
  const versioned = names.map((name) => `${served}${name}-small.png?v=${eyes.images[`mimiku/buddy/${name}-small.png`].slice(0, 8)}`);
  expect((await kept(page)).filter((url) => url.includes('?v=') && url.includes('-small'))).toEqual([]);

  released = true;
  // What the phone showed: the old address still gives the first art.
  expect(await base64At(page, `${served}lookbase-small.png`)).toBe(first('lookbase').toString('base64'));
  await page.reload();
  await expect.poll(async () => (await differsFrom(page, second('lookbase')))?.length ?? 0).toBeGreaterThan(0);
  const pupils = (await differsFrom(page, second('lookbase')))!;
  expect(pupils.filter(([x, y]) => !eyes.small.eyes.some(({ bounds: [left, top, right, bottom] }) =>
    x >= left && x <= right && y >= top && y <= bottom))).toEqual([]);

  // And it is kept from now on, under the new addresses.
  await expect.poll(async () => (await kept(page)).filter((url) => versioned.includes(url)).length).toBe(names.length);
  for (const [index, name] of names.entries()) expect(await base64At(page, versioned[index])).toBe(second(name).toString('base64'));
});
