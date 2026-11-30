const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../../..');
const { PNG } = require(path.join(root, 'web/node_modules/pngjs'));

const states = ['serious', 'reminder', 'concerned', 'working'];
const sizes = ['desktop', 'phone'];
const read = (file) => PNG.sync.read(fs.readFileSync(path.join(root, file)));
const save = (name, image) => fs.writeFileSync(path.join(__dirname, name), PNG.sync.write(image));
const blank = (width, height) => new PNG({ width, height });
const actor = Object.fromEntries(sizes.map((size) => [size,
  read('web/public/pixel-ui/v1/scenes/home/actors/mimiku-' + size + '.png')]));
const approved = Object.fromEntries(states.map((state) => [state,
  read('docs/design/assets/approved/page-visual-v1/mimiku/state-' + state + '.png')]));

// Local color targets from the approved G1 appearance.
const approvedColors = (
  '0c0b20 1a1424 312020 4b2921 643a26 7c482b 92592e a66a36 ' +
  'b8793d cb904a e3ac58 8a5522 ac6c1c d29420 edaf16 fcc528 ' +
  'ffda55 ffe576 fff0a3 898064 b7aa86 dbccaa efdfb9 f7eccb ' +
  'fff8eb ffffff 671c20 a1251f d75032 90a9a6 d5e9e1'
).split(' ').map((hex) => [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)));

function nearestColor([r, g, b], colors) {
  let bestDistance = Infinity;
  let bestColor;
  for (const color of colors) {
    const distance = 2 * (r - color[0]) ** 2 + 3 * (g - color[1]) ** 2 + (b - color[2]) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestColor = color;
    }
  }
  return bestColor;
}

const actorColors = Object.fromEntries(sizes.map((size) => {
  const colors = new Map();
  const { data } = actor[size];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) colors.set(data.readUInt32BE(i), data.subarray(i, i + 4));
  }
  return [size, colors];
}));

function applyActorColors(target, mask, size) {
  const colors = [...actorColors[size].values()];
  const matches = new Map(approvedColors.map((color) => [color, nearestColor(color, colors)]));
  for (let pixel = 0; pixel < mask.length; pixel++) {
    if (!mask[pixel]) continue;
    const i = pixel * 4;
    const color = nearestColor(target.data.subarray(i, i + 3), approvedColors);
    target.data.set(matches.get(color), i);
  }
}

function inside(x, y, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[j];
    const [c, d] = points[i];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) hit = !hit;
  }
  return hit;
}

// Paint a local, hand-traced patch. Coordinates on the destination use
// the 118×123 grid; the phone is sampled directly on its own 96×100 grid.
function patch(target, mask, source, from, to, outline, exterior = false) {
  const [sx, sy, sw, sh] = from;
  const [dx, dy, dw, dh] = to;
  for (let y = 0; y < target.height; y++) {
    for (let x = 0; x < target.width; x++) {
      const u = ((x + 0.5) * 118 / target.width - dx) / dw;
      const v = ((y + 0.5) * 123 / target.height - dy) / dh;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const px = sx + u * sw;
      const py = sy + v * sh;
      if (!inside(px, py, outline)) continue;
      const j = (Math.floor(py) * source.width + Math.floor(px)) * 4;
      const i = (y * target.width + x) * 4;
      if (source.data[j + 3] < 128 || (!exterior && !target.data[i + 3])) continue;
      mask[i / 4] = 1;
      target.data.set(source.data.subarray(j, j + 4), i);
    }
  }
}

function face(target, mask, source, from, to) {
  const [x, y, w, h] = from;
  // The diagonal cut at the bottom preserves the actor's gold lid trim.
  const eye = [[0, 0], [0, 0.94], [0.8, 0.94], [1, 0.83], [1, 0]]
    .map(([u, v]) => [x + u * w, y + v * h]);
  patch(target, mask, source, from, to, eye);
}

function paint(target, mask, outline, index) {
  for (let y = 0; y < target.height; y++) {
    for (let x = 0; x < target.width; x++) {
      if (inside((x + 0.5) * 118 / target.width, (y + 0.5) * 123 / target.height, outline)) {
        const pixel = y * target.width + x;
        mask[pixel] = 1;
        target.data.set([...approvedColors[index], 255], pixel * 4);
      }
    }
  }
}

function draw(state, size) {
  const source = approved[state];
  const base = actor[size];
  const target = blank(base.width, base.height);
  base.data.copy(target.data);
  const mask = new Uint8Array(base.width * base.height);
  switch (state) {
    case 'serious':
      face(target, mask, source, [169, 92, 87, 79], [35, 19, 23, 19]);
      face(target, mask, source, [303, 74, 82, 79], [74, 11, 21, 20]);
      break;
    case 'reminder':
      face(target, mask, source, [176, 121, 76, 60], [35, 19, 23, 20]);
      face(target, mask, source, [304, 88, 71, 65], [74, 11, 21, 20]);
      // Three short rays from the approved state, traced on the native grid.
      paint(target, mask, [[29, 5], [31, 4], [36, 7], [35, 9], [32, 8]], 0);
      paint(target, mask, [[37, 1], [39, 0], [42, 5], [41, 7], [39, 6]], 0);
      paint(target, mask, [[49, 1], [51, 2], [48, 7], [46, 7], [46, 5]], 0);
      paint(target, mask, [[29, 5], [31, 4], [32, 5], [30, 6]], 20);
      paint(target, mask, [[37, 1], [39, 0], [40, 2], [38, 2]], 20);
      paint(target, mask, [[49, 1], [51, 2], [50, 3], [48, 3]], 20);
      break;
    case 'concerned':
      face(target, mask, source, [149, 91, 108, 88], [30, 17, 28, 22]);
      face(target, mask, source, [303, 65, 80, 95], [74, 9, 21, 22]);
      patch(target, mask, source, [429, 87, 50, 68], [109, 16, 9, 16],
        [[429, 87], [479, 87], [479, 155], [429, 155]], true);
      break;
    case 'working':
      face(target, mask, source, [176, 110, 79, 70], [35, 19, 23, 19]);
      face(target, mask, source, [315, 87, 70, 69], [74, 11, 21, 20]);
      // The tongue curls out of the mouth behind the quill collar.
      paint(target, mask, [[36, 65], [39, 64], [42, 68], [44, 69], [47, 68], [49, 70],
        [48, 75], [43, 77], [39, 74], [36, 70]], 0);
      paint(target, mask, [[37, 66], [39, 66], [42, 70], [44, 71], [47, 69], [48, 71],
        [46, 74], [43, 75], [40, 73], [37, 69]], 27);
      // Feather, collar and point. The collar meets the tongue.
      patch(target, mask, source, [82, 185, 117, 142], [13, 42, 36, 43], [
        [82, 190], [98, 185], [121, 191], [139, 203], [153, 226],
        [169, 257], [178, 278], [186, 282], [191, 291], [198, 322],
        [194, 326], [175, 304], [158, 302], [152, 294], [135, 281],
        [113, 272], [100, 260], [91, 239], [91, 227], [84, 215],
      ], true);
      // The cutout stops at the coin so the Home actor's rim stays in front.
      patch(target, mask, source, [118, 304, 218, 90], [23, 74, 62, 26], [
        [119, 346], [132, 334], [145, 326], [167, 321], [194, 322],
        [218, 326], [228, 315], [251, 306], [278, 304], [284, 317],
        [299, 335], [318, 347], [334, 354], [335, 372], [320, 377],
        [283, 375], [260, 382], [246, 386], [225, 382], [205, 387],
        [154, 394], [142, 389],
      ]);
      break;
  }
  applyActorColors(target, mask, size);
  return { target, mask };
}

function bounds(image, threshold = 128) {
  let left = image.width;
  let top = image.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3] < threshold) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  return { left, top, right, bottom };
}

function thumbnail(source, height) {
  const { left, right, top, bottom } = bounds(source);
  const width = Math.round((right - left + 1) * height / (bottom - top + 1));
  const thumb = blank(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = left + Math.floor((x + 0.5) * (right - left + 1) / width);
      const sy = top + Math.floor((y + 0.5) * (bottom - top + 1) / height);
      const i = (sy * source.width + sx) * 4;
      thumb.data.set(source.data.subarray(i, i + 4), (y * width + x) * 4);
    }
  }
  return thumb;
}

function blit(target, source, left, top, scale = 1) {
  for (let y = 0; y < source.height * scale; y++) {
    for (let x = 0; x < source.width * scale; x++) {
      const i = (Math.floor(y / scale) * source.width + Math.floor(x / scale)) * 4;
      const j = ((y + top) * target.width + x + left) * 4;
      target.data.set(source.data.subarray(i, i + 4), j);
    }
  }
}

function sheet(name, rows, zoom) {
  const cell = 138;
  const height = (row) => Math.max(...row.map((image) => image.height)) + 20;
  const groupHeight = rows.reduce((sum, row) => sum + height(row), 0);
  const output = blank(rows[0].length * cell * zoom, groupHeight * (1 + zoom) + 20);
  for (let i = 0; i < output.data.length; i += 4) output.data.set([47, 49, 61, 255], i);
  let top = 0;
  for (const scale of [1, zoom]) {
    for (const row of rows) {
      row.forEach((image, column) => {
        const x = column * cell * scale + Math.floor((cell - image.width) * scale / 2);
        const y = top + (height(row) - 10 - image.height) * scale;
        const tile = blank(image.width, image.height);
        image.data.copy(tile.data);
        for (let i = 0; i < tile.data.length; i += 4) {
          const alpha = tile.data[i + 3] / 255;
          for (let c = 0; c < 3; c++) {
            tile.data[i + c] = Math.round(tile.data[i + c] * alpha + [47, 49, 61][c] * (1 - alpha));
          }
          tile.data[i + 3] = 255;
        }
        blit(output, tile, x, y, scale);
      });
      top += height(row) * scale;
    }
    top += 20;
  }
  save(name, output);
}

function verify(sprite, base, mask, size, name) {
  const [width, height] = size === 'desktop' ? [118, 123] : [96, 100];
  const fail = (reason) => { throw Error(name + ': ' + reason); };
  if (sprite.width !== width || sprite.height !== height ||
      base.width !== width || base.height !== height) fail('Unexpected dimensions');
  const foot = (height - 1) * width * 4;
  if (!sprite.data.subarray(foot).equals(base.data.subarray(foot))) fail('Bottom row differs');
  const extent = bounds(sprite);
  const original = bounds(base);
  if (extent.left + extent.right !== original.left + original.right ||
      extent.bottom !== original.bottom) fail('Alignment mismatch');

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let insideChanged = 0;
  let outsideChanged = 0;
  for (let pixel = 0; pixel < mask.length; pixel++) {
    const i = pixel * 4;
    const alpha = sprite.data[i + 3];
    if (alpha !== 0 && alpha !== 255) fail('Non-binary alpha');
    const rgba = sprite.data.readUInt32BE(i);
    const changed = rgba !== base.data.readUInt32BE(i);
    if (!mask[pixel]) {
      if (changed) outsideChanged++;
      continue;
    }
    if (!actorColors[size].has(rgba)) fail('Mask uses a color absent from the actor');
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
    if (changed) insideChanged++;
  }
  if (outsideChanged) fail(outsideChanged + ' RGBA differences outside mask');
  if (!insideChanged) fail('No RGBA differences inside mask');
  console.log('| ' + [name, '(' + left + ', ' + top + ')–(' + right + ', ' + bottom + ')',
    insideChanged, outsideChanged].join(' | ') + ' |');
}

const sprites = Object.fromEntries(states.map((state) => [state, {}]));
for (const state of states) {
  for (const size of sizes) {
    const { target, mask } = draw(state, size);
    const name = 'mimiku-' + state + '-' + size + '.png';
    const encoded = PNG.sync.write(target);
    const sprite = PNG.sync.read(encoded);
    verify(sprite, actor[size], mask, size, name);
    fs.writeFileSync(path.join(__dirname, name), encoded);
    sprites[state][size] = sprite;
  }
}
sheet('compare.png', states.map((state) => [
  actor.desktop, thumbnail(approved[state], 123), sprites[state].desktop, sprites[state].phone,
]), 4);
sheet('family.png', sizes.map((size) => [
  actor[size], ...states.map((state) => sprites[state][size]),
]), 3);

