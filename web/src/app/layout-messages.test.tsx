import type { ReactElement } from 'react';
import { expect, it, vi } from 'vitest';
import RootLayout from './layout';

vi.mock('@/shared/pwa/register-service-worker', () => ({ RegisterServiceWorker: () => null }));

type Element = ReactElement<{ children?: unknown; messages?: Record<string, unknown> }>;

it('sends the Phase milestones namespaces to client components (overlay in the app shell, adventure log)', async () => {
  const html = await RootLayout({ children: null }) as Element;
  const body = html.props.children as Element;
  const provider = (Array.isArray(body.props.children) ? body.props.children[0] : body.props.children) as Element;
  const messages = provider.props.messages!;
  expect(Object.keys(messages)).toEqual(expect.arrayContaining(['celebration', 'adventureLog', 'routeState', 'home', 'settings', 'analysis']));
  expect(messages.celebration).toMatchObject({ continue: '繼續冒險', skip: '略過' });
  expect(messages.buddy).toMatchObject({ say: { idle: '我在這裡陪你記帳' } });
  expect(messages.adventureLog).toMatchObject({ title: '冒險日誌', link: '冒險日誌 →' });
});
