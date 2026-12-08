import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

it('gives the expense dialogs one fixed width that page max-widths clamp on phones', () => {
  expect(css('src/features/expense-form/expense-form.css')).toMatch(/\.expense-dialog \{ width: 40rem; \}/);
  // The clamps that make phones use the full width minus the existing margins.
  expect(css('src/app/globals.css')).toMatch(/\.pixel-dialog \{[^}]*max-width: min\(calc\(100vw - 2rem\), 40rem\)/);
  expect(css('src/features/shared-expenses/shared.css')).toMatch(/\.shared-page \.pixel-dialog \{[^}]*max-width: calc\(100vw - 1rem\)/);
  expect(css('src/features/pooled-funds/pooled.css')).toMatch(/\.pooled-page \.pixel-dialog \{[^}]*max-width: calc\(100vw - 1rem\)/);
});
