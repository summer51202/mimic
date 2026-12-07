import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasMoreValues, isChosenCategory, UNCATEGORIZED_CATEGORY_ID } from './more-values';

describe('more values', () => {
  it('uses the API uncategorized id', () => {
    const source = readFileSync(resolve(process.cwd(), '../backend/src/modules/taxonomy/system-taxonomy.ts'), 'utf8');
    expect(source).toContain(`export const UNCATEGORIZED_ID = '${UNCATEGORIZED_CATEGORY_ID}';`);
  });
  it('ignores an empty or uncategorized category', () => {
    expect(isChosenCategory('')).toBe(false);
    expect(isChosenCategory(null)).toBe(false);
    expect(isChosenCategory(UNCATEGORIZED_CATEGORY_ID)).toBe(false);
    expect(isChosenCategory('20000000-0000-4000-8000-000000000001')).toBe(true);
  });
  it('opens for any category, tag or note value', () => {
    expect(hasMoreValues(undefined)).toBe(false);
    expect(hasMoreValues({ category_id: UNCATEGORIZED_CATEGORY_ID, tag_ids: [], note: '  ' })).toBe(false);
    expect(hasMoreValues({ category_id: '20000000-0000-4000-8000-000000000001', tag_ids: [] })).toBe(true);
    expect(hasMoreValues({ category_id: UNCATEGORIZED_CATEGORY_ID, tag_ids: ['x'] })).toBe(true);
    expect(hasMoreValues({ category_id: '', tag_ids: [], note: '加蛋' })).toBe(true);
  });
});
