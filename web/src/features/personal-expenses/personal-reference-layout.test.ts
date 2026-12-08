import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = () => readFileSync(resolve(process.cwd(), 'src/features/personal-expenses/personal.css'), 'utf8');

it('keeps private reference tickets and controls usable at narrow widths', () => {
  const source = css();
  expect(source).toContain('.personal-source-badge');
  expect(source).toMatch(/\.personal-source-badge[^}]*border[^}]*dashed/);
  // Private tags use the shared tag chips (expense-form.css); the old checkbox rows are gone.
  expect(source).not.toContain('.personal-reference-tags');
  expect(readFileSync(resolve(process.cwd(), 'src/features/expense-form/expense-form.css'), 'utf8'))
    .toMatch(/\.taxonomy-tag-chip \{[^}]*min-height:\s*2\.75rem/);

  expect(source).toMatch(/\.personal-reference-form[^}]*min-width:\s*0/);
});
