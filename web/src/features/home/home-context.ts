import { selectGroupId } from '@/features/groups/group-selection';

/**
 * V2: the Home context last shown ("personal" or a group id). Separate from `mimic_group`, which only
 * quick expense reads, so quick expense keeps its own behaviour.
 */
export const homeContextCookie = 'mimic_home_context';
export const personalHomeContext = 'personal';

interface SelectableGroup { id: string; status?: string | null }

/**
 * The group Home shows, or `null` for the personal context.
 * - `?group=` wins (unchanged: an unknown group falls back to the first active group).
 * - `?quick=1` without a group keeps using `mimic_group` (unchanged).
 * - Otherwise the remembered Home context; first use, "personal", or a group that is no longer
 *   accessible all mean the personal context.
 */
export function resolveHomeGroup({ urlGroup, quick, quickGroup, homeContext, groups }: {
  urlGroup?: string; quick: boolean; quickGroup?: string; homeContext?: string; groups: SelectableGroup[];
}): string | null {
  if (urlGroup) return selectGroupId(urlGroup, undefined, groups);
  if (quick) return selectGroupId(undefined, quickGroup, groups);
  if (!homeContext || homeContext === personalHomeContext) return null;
  const active = groups.some((group) => group.id === homeContext
    && (group.status === undefined || group.status === null || group.status === 'active'));
  return active ? homeContext : null;
}

/** Remembers the Home context in the browser (read by the next `/app` render on the server). */
export function rememberHomeContext(value: string) {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${homeContextCookie}=${encodeURIComponent(value)}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`;
}
