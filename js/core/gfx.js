// Procedural pixel art. The 16-bit look comes from 5-step colour ramps with
// ordered (Bayer) dithering, so there are no image files to load.
import { TAU } from './util.js';

/** Every ramp runs dark -> light. */
export const RAMPS = {
  red: ['#3b0a1e', '#7a1230', '#c22a3a', '#ff6a4d', '#ffd0a0'],
  orange: ['#4a1a08', '#9a3c0c', '#e07818', '#ffb43c', '#fff0a8'],
  yellow: ['#5a3408', '#a86c10', '#e8b020', '#ffe04a', '#fffcc8'],
  green: ['#06281e', '#0f5a34', '#28a048', '#7ae05a', '#e0ffa8'],
  teal: ['#04283a', '#0c5c6c', '#18a0a0', '#58f0e0', '#d8fff4'],
  blue: ['#0a1240', '#1c2f8a', '#3464d8', '#58b0ff', '#d0f4ff'],
  purple: ['#1e0a3c', '#4a1c80', '#8a3cc8', '#cc7cff', '#f8d8ff'],
  pink: ['#3c0a34', '#8a1c60', '#e0489a', '#ff94c4', '#ffe4f0'],
  gray: ['#14141e', '#34384a', '#6a7088', '#aab0c4', '#f0f4ff'],
  brown: ['#24100c', '#4e2818', '#8a5030', '#c48850', '#f0cc90'],
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Cache a drawing function by its (primitive) arguments. */
export function memo(fn) {
  const cache = new Map();
  return (...args) => {
    const key = args.join('|');
    if (!cache.has(key)) cache.set(key, fn(...args));
    return cache.get(key);
  };
}

const rgb = memo((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

/** Build a canvas by asking `shade(x, y)` for a hex colour (or null) per pixel. */
export function plot(w, h, shade) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const hex = shade(x, y);
      if (!hex) continue;
      const i = (y * c.width + x) * 4;
      const [r, gr, b] = rgb(hex);
      img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Pick a dithered ramp colour; `v` is brightness from 0 to 1. */
export function dither(ramp, v, x, y, amount = 0.9) {
  const i = Math.round(v * (ramp.length - 1) + bayer(x, y) * amount);
  return ramp[Math.max(0, Math.min(ramp.length - 1, i))];
}

/** Vertical dithered gradient as a canvas. */
export const gradient = (w, h, colors) =>
  plot(w, h, (x, y) => dither(colors, y / (h - 1), x, y, 1));

/** Shaded ellipsoid with a dark rim: apples, slimes, joystick tops... */
export const blob = memo((w, h, rampName) => {
  const ramp = RAMPS[rampName];
  return plot(w, h, (x, y) => {
    const nx = (x + 0.5) / w * 2 - 1;
    const ny = (y + 0.5) / h * 2 - 1;
    const d = nx * nx + ny * ny;
    if (d > 1) return null;
    if (d > 1 - 5 / Math.max(w, h)) return ramp[0];
    const light = -nx * 0.45 - ny * 0.62 + Math.sqrt(1 - d) * 0.65;
    return dither(ramp, 0.2 + light * 0.75, x, y);
  });
});
export const ball = (r, rampName) => blob(r * 2, r * 2, rampName);

/** Lumpy cratered asteroid; `seed` picks the shape. */
export const rock = memo((r, seed, rampName) => {
  const ramp = RAMPS[rampName];
  const size = Math.ceil(r * 2.3);
  const mid = size / 2;
  const edge = (a) => r * (0.94 + 0.1 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 5 + seed * 2.3));
  const craters = [0, 1, 2].map((i) => {
    const a = seed * 1.7 + i * 2.2;
    return [mid + Math.cos(a) * r * 0.45, mid + Math.sin(a) * r * 0.45, r * (0.16 + 0.07 * i)];
  });
  return plot(size, size, (x, y) => {
    const dx = x + 0.5 - mid, dy = y + 0.5 - mid;
    const d = Math.hypot(dx, dy), e = edge(Math.atan2(dy, dx));
    if (d > e) return null;
    if (d > e - 1.2) return ramp[0];
    let v = 0.5 - dx / e * 0.32 - dy / e * 0.42;
    for (const [cx, cy, cr] of craters) {
      const cd = Math.hypot(x - cx, y - cy);
      if (cd < cr) v -= 0.28 - ((x - cx) + (y - cy)) / cr * 0.16;
    }
    return dither(ramp, v, x, y);
  });
});

/** Sprite from rows of characters. Each palette key maps to a colour. */
export const sprite = (rows, palette) =>
  plot(Math.max(...rows.map((r) => r.length)), rows.length, (x, y) => palette[rows[y][x]] ?? null);

/** Raised block: bricks, buttons and panels. */
export function bevel(g, x, y, w, h, rampName) {
  const ramp = RAMPS[rampName];
  g.fillStyle = ramp[0]; g.fillRect(x, y, w, h);
  g.fillStyle = ramp[2]; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = ramp[3]; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
  g.fillStyle = ramp[1]; g.fillRect(x + 1, y + h - 2, w - 2, 1); g.fillRect(x + w - 2, y + 1, 1, h - 2);
  g.fillStyle = ramp[4]; g.fillRect(x + 2, y + 2, Math.min(5, w - 4), 1);
}

/** Dark inset window used by menus and banners. */
export function panel(g, x, y, w, h, rampName = 'blue') {
  const ramp = RAMPS[rampName];
  g.fillStyle = ramp[4]; g.fillRect(x, y, w, h);
  g.fillStyle = ramp[2]; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#0a0618'; g.fillRect(x + 2, y + 2, w - 4, h - 4);
}

/** Draw a canvas centred on a point, snapped to whole pixels. */
export const stamp = (g, img, x, y) =>
  g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));

/** Pixel-snapped line (canvas lines would be anti-aliased). */
export function line(g, x0, y0, x1, y1, color, dash = 0) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    if (dash && Math.floor(i / dash) % 2) continue;
    g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
  }
}

/** Pixel circle outline. */
export function ring(g, x, y, r, color) {
  g.fillStyle = color;
  const n = Math.max(8, Math.ceil(r * 6));
  for (let i = 0; i < n; i++) {
    g.fillRect(Math.round(x + Math.cos(i / n * TAU) * r), Math.round(y + Math.sin(i / n * TAU) * r), 1, 1);
  }
}

/** Repeatable star positions for backgrounds. */
export function stars(g, w, h, count, colors) {
  for (let i = 0; i < count; i++) {
    const a = Math.sin(i * 127.1) * 43758.5, b = Math.sin(i * 311.7) * 24634.6;
    g.fillStyle = colors[i % colors.length];
    g.fillRect(Math.floor((a - Math.floor(a)) * w), Math.floor((b - Math.floor(b)) * h), 1, 1);
  }
}
