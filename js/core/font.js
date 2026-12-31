// 5x7 bitmap font. Each glyph is five column bytes, lowest bit at the top.
import { makeCanvas } from './gfx.js';

const HEX =
  '0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0008070300 ' +
  '001c224100 0041221c00 2a1c7f1c2a 08083e0808 0080703000 0808080808 0000606000 2010080402 ' +
  '3e5149453e 00427f4000 7249494946 2141494d33 1814127f10 2745454539 3c4a494931 4121110907 ' +
  '3649494936 464949291e 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 ' +
  '3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173 ' +
  '7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e ' +
  '7f09090906 3e4151215e 7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f ' +
  '6314081463 0304780403 6159494d43 007f414141 0204081020 004141417f 0402010204 4040404040 ' +
  '0003070800 2054547840 7f28444438 3844444428 384444287f 3854545418 00087e0902 18a4a49c78 ' +
  '7f08040478 00447d4000 2040403d00 7f10284400 00417f4000 7c04780478 7c08040478 3844444438 ' +
  'fc18242418 18242418fc 7c08040408 4854545424 04043f4424 3c4040207c 1c2040201c 3c4030403c ' +
  '4428102844 4c9090907c 4464544c44 0008364100 0000770000 0041360800 0201020402';
const GLYPHS = HEX.split(' ').map((g) => [0, 2, 4, 6, 8].map((i) => parseInt(g.slice(i, i + 2), 16)));

const cache = new Map();

function render(str, scale, colors, shadow) {
  const c = makeCanvas(str.length * 6 * scale + scale, 9 * scale);
  const g = c.getContext('2d');
  const pass = (off, color) => {
    for (let i = 0; i < str.length; i++) {
      const glyph = GLYPHS[str.charCodeAt(i) - 32] ?? GLYPHS[31]; // unknown -> "?"
      for (let cx = 0; cx < 5; cx++) {
        for (let cy = 0; cy < 8; cy++) {
          if (!(glyph[cx] >> cy & 1)) continue;
          g.fillStyle = color ?? colors[Math.min(colors.length - 1, Math.floor(cy / 7 * colors.length))];
          g.fillRect((i * 6 + cx) * scale + off, cy * scale + off, scale, scale);
        }
      }
    }
  };
  if (shadow) pass(scale, shadow);
  pass(0, null);
  return c;
}

/**
 * Draw text. `color` may be one colour or an array for a vertical gradient.
 * Rendered strings are cached because most text repeats every frame.
 */
export function text(g, str, x, y, { color = '#fff', scale = 1, align = 'left', shadow = '#08041a' } = {}) {
  str = String(str);
  if (!str) return;
  const key = `${str}|${scale}|${color}|${shadow}`;
  let img = cache.get(key);
  if (!img) {
    if (cache.size > 600) cache.clear();
    img = render(str, scale, [].concat(color), shadow);
    cache.set(key, img);
  }
  const w = str.length * 6 * scale;
  g.drawImage(img, Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x), Math.round(y));
}

/** Greedy word wrap to `cols` characters; long words are split. */
export function wrap(str, cols) {
  const lines = [];
  let cur = '';
  for (let word of str.split(' ')) {
    while (word.length > cols) {
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(word.slice(0, cols));
      word = word.slice(cols);
    }
    if (cur && cur.length + 1 + word.length > cols) { lines.push(cur); cur = word; }
    else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) lines.push(cur);
  return lines;
}
