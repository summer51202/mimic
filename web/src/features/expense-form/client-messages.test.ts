import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// Unit tests render with the full catalogs; the app only sends the namespaces the root layout lists to the client.
it('sends the expenseForm namespace to client components', () => {
  const layout = readFileSync(resolve(process.cwd(), 'src/app/layout.tsx'), 'utf8');
  const provider = layout.slice(layout.indexOf('<NextIntlClientProvider'), layout.indexOf('</NextIntlClientProvider>'));
  expect(layout).toMatch(/const \{[^}]*\bexpenseForm\b[^}]*\} = messages;/);
  expect(provider).toMatch(/\bexpenseForm\b/);
});
