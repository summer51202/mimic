import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const locale = vi.hoisted(() => ({ value: 'ja' }));
vi.mock('next-intl/server', () => ({ getLocale: async () => locale.value }));
import { taxonomyLocaleParam } from './taxonomy-locale';

describe('taxonomyLocaleParam', () => {
  it('asks the taxonomy API for the interface language', async () => {
    locale.value = 'ja';
    expect(await taxonomyLocaleParam()).toBe('&locale=ja');
    locale.value = 'en';
    expect(await taxonomyLocaleParam()).toBe('&locale=en');
  });
  it('falls back to zh-TW for a language the app does not offer', async () => {
    locale.value = 'fr';
    expect(await taxonomyLocaleParam()).toBe('&locale=zh-TW');
  });
});
