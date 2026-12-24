/**
 * The text an amount field starts with: "281" for 28100 TWD and "33.30" for 3330, like amounts elsewhere on the page.
 * What is typed or sent is not touched.
 */
export function minorToInput(minor: string, currency: string): string {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
  if (!digits) return minor;
  const raw = minor.padStart(digits + 1, '0');
  const fraction = raw.slice(-digits);
  return /[1-9]/.test(fraction) ? `${raw.slice(0, -digits)}.${fraction}` : raw.slice(0, -digits);
}
