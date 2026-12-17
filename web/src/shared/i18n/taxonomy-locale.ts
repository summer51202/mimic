import 'server-only';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';

/**
 * Fix round 4: system categories and tags follow the interface language, not the account's stored locale.
 * The taxonomy API already accepts `locale`; user-made terms come back unchanged.
 */
export async function taxonomyLocaleParam(): Promise<string> {
  return `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
}
