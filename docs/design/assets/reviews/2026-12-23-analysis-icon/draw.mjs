// Draws nav-analysis.png (48 x 48, native pixels): three rising coin stacks on a bound wooden shelf. No lettering.
// Run from web/: node ../docs/design/assets/reviews/2026-12-23-analysis-icon/draw.mjs
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const { PNG } = createRequire(join(process.cwd(), "package.json"))("pngjs");
const png = new PNG({ width: 48, height: 48 });
const put = (x, y, hex) => { if (x < 0 || y < 0 || x > 47 || y > 47) return; const i = (y * 48 + x) * 4;
  png.data.set([1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)), i); png.data[i + 3] = 255; };
const rect = (x, y, w, h, hex) => { for (let a = x; a < x + w; a++) for (let b = y; b < y + h; b++) put(a, b, hex); };
const ink = "#0b0a10"; const light = "#ffe9a0"; const gold = "#f7c04a"; const mid = "#dd9a2c"; const deep = "#a5661a"; const edge = "#6f3f10";
// Shelf: plank, grain, brass corners.
rect(2, 37, 44, 9, ink); rect(3, 38, 42, 7, "#8c3e1f"); rect(3, 38, 42, 1, "#b8623a"); rect(3, 44, 42, 1, "#4b1b0f");
for (const [x, y, w] of [[12, 40, 7], [23, 42, 9], [27, 40, 5], [14, 43, 4]]) rect(x, y, w, 1, "#622615");
for (const x of [2, 39]) { rect(x, 36, 7, 11, ink); rect(x + 1, 37, 5, 9, gold); rect(x + 1, 37, 5, 1, light); rect(x + 1, 37, 1, 8, light);
  rect(x + 1, 45, 5, 1, deep); rect(x + 5, 38, 1, 8, mid); rect(x + 3, 40, 1, 1, edge); rect(x + 3, 43, 1, 1, edge); }
// Coin stacks: 12 px wide, 4 px per coin; some coins sit one pixel off.
function stack(x, shifts) {
  shifts.forEach((shift, index) => {
    const left = x + shift; const y = 33 - index * 4;
    rect(left, y, 12, 4, ink); rect(left + 1, y, 10, 3, gold); rect(left + 1, y, 3, 3, light); rect(left + 8, y, 3, 3, mid);
    rect(left + 10, y, 1, 3, deep); for (const n of [4, 6, 8]) put(left + n, y + 1, deep); rect(left + 1, y + 2, 10, 1, deep); rect(left + 1, y + 2, 3, 1, mid);
  });
  const left = x + shifts.at(-1); const y = 33 - (shifts.length - 1) * 4;
  rect(left + 1, y - 4, 10, 1, ink); rect(left, y - 3, 12, 3, ink); rect(left + 2, y - 3, 8, 1, light); rect(left + 1, y - 2, 10, 1, gold);
  rect(left + 1, y - 2, 2, 1, light); rect(left + 4, y - 2, 4, 1, mid); rect(left + 1, y - 1, 10, 1, mid); rect(left + 3, y - 1, 5, 1, gold);
}
stack(4, [0, 1]); stack(18, [0, -1, 0, 0]); stack(32, [0, 0, 1, 0, -1, 0, 0]);
// A glint by the tallest stack.
for (const [x, y] of [[26, 5], [26, 6], [26, 7], [25, 6], [27, 6]]) put(x, y, light);
writeFileSync(new URL("nav-analysis.png", import.meta.url), PNG.sync.write(png, { deflateLevel: 9 }));
