import { expect, it } from 'vitest';
import { minorToInput } from './minor-to-input';

it.each([['5', 'USD', '0.05'], ['1250', 'USD', '12.50'], ['3330', 'TWD', '33.30'], ['28100', 'TWD', '281'], ['0', 'TWD', '0'], ['900', 'JPY', '900']])(
  'starts an amount field for %s %s with %s', (minor, currency, text) => { expect(minorToInput(minor, currency)).toBe(text); });
