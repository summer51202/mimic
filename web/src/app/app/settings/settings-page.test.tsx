import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { render } from '@/test/render-with-intl';
import SettingsPage from './page';

vi.mock('@/features/settings/settings-queries', () => ({ getSettingsProfile: vi.fn().mockResolvedValue({}) }));
vi.mock('@/shared/api/money-preferences', () => ({ readMainCurrency: vi.fn().mockResolvedValue('TWD') }));
vi.mock('@/features/settings/settings-form', () => ({ SettingsForm: () => <form aria-label="settings form" /> }));
afterEach(cleanup);

it('links the adventure log below the settings form (Phase milestones §5.2)', async () => {
  render(await SettingsPage());
  const link = screen.getByRole('link', { name: '冒險日誌 →' });
  expect(link).toHaveAttribute('href', '/app/adventure-log');
  expect(screen.getByRole('form', { name: 'settings form' }).compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
