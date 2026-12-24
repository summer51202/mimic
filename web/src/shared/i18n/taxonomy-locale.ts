import 'server-only';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { taxonomyTermSchema } from '@/shared/api/taxonomy-contracts';

/**
 * Fix round 4: system categories and tags follow the interface language, not the account's stored locale.
 * The taxonomy API already accepts `locale`; user-made terms come back unchanged.
 */
export async function taxonomyLocaleParam(): Promise<string> {
  return `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
}

/** Category names by id in the interface language, for answers that carry an id with the account's name, or no name. Empty when they cannot be read. */
export async function loadCategoryNames(): Promise<Record<string, string>> {
  try {
    const terms = taxonomyTermSchema.array().parse(await authenticatedServerApi(
      `/me/taxonomy?kind=CATEGORY&include_inactive=true${await taxonomyLocaleParam()}`, { method: 'GET' }));
    return Object.fromEntries(terms.map(term => [term.id, term.name]));
  } catch { return {}; }
}
