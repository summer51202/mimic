/** The API's system "Uncategorized" category (backend/src/modules/taxonomy/system-taxonomy.ts UNCATEGORIZED_ID). */
export const UNCATEGORIZED_CATEGORY_ID = '20000000-0000-4000-8000-000000000016';

/** True when the category is a real choice: neither empty nor the system "Uncategorized" fallback every record carries. */
export function isChosenCategory(categoryId: string | null | undefined): boolean {
  return Boolean(categoryId) && categoryId !== UNCATEGORIZED_CATEGORY_ID;
}

/** "More" opens by itself when any of category, tags or note already has a value. */
export function hasMoreValues(value: { category_id?: string | null; tag_ids?: readonly string[]; note?: string | null } | undefined): boolean {
  return Boolean(value && (isChosenCategory(value.category_id) || (value.tag_ids?.length ?? 0) > 0 || value.note?.trim()));
}
