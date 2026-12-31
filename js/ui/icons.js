// Small animated scenes for the menu tiles (64x44).
import { ball, bevel, blob, gradient, memo, rock, stamp, stars } from '../core/gfx.js';

const bg = memo((a, b, c) => { const k = gradient(64, 44, [a, b, c]); stars(k.getContext('2d'), 64, 30, 10, ['#ffffff88']); return k; });

const SCENES = {
  snake(g, t) {
    g.drawImage(bg('#0a2a30', '#185a50', '#227048'), 0, 0);
    stamp(g, ball(5, 'red'), 52, 14);
    for (let i = 8; i >= 0; i--) stamp(g, ball(i ? 5 : 6, i % 2 ? 'teal' : 'green'), 42 - i * 5, 25 + Math.sin(t * 4 - i * 0.7) * 6);
    const y = Math.round(25 + Math.sin(t * 4) * 6);
    g.fillStyle = '#fff'; g.fillRect(43, y - 4, 3, 3); g.fillRect(43, y + 1, 3, 3);
  },
  breakout(g, t) {
    g.drawImage(bg('#1a0a3c', '#241056', '#0a0a24'), 0, 0);
    ['red', 'orange', 'green'].forEach((r, y) => { for (let x = 0; x < 5; x++) if ((x + y * 2) % 7 !== 3) bevel(g, 2 + x * 12, 4 + y * 6, 12, 6, r); });
    const x = 32 + Math.sin(t * 2) * 20;
    stamp(g, ball(2, 'gray'), x, 30 - Math.abs(Math.sin(t * 4)) * 6);
    bevel(g, Math.round(x) - 9, 37, 18, 4, 'teal');
  },
  splat(g, t) {
    g.drawImage(bg('#3464d8', '#8cc4ff', '#ffd0c0'), 0, 0);
    const x = Math.round(64 - t * 20 % 78);
    bevel(g, x, -2, 12, 16, 'purple'); bevel(g, x, 34, 12, 12, 'purple');
    const y = Math.round(23 + Math.sin(t * 5) * 3);
    stamp(g, blob(8, 6, 'blue'), 21, y - (t * 12 % 2 < 1 ? 7 : 3));
    stamp(g, blob(15, 12, 'yellow'), 24, y);
    g.fillStyle = '#fff'; g.fillRect(26, y - 4, 4, 4); g.fillStyle = '#000'; g.fillRect(28, y - 3, 2, 2);
  },
  asteroids(g, t) {
    g.drawImage(bg('#0a0620', '#1e0e44', '#060414'), 0, 0);
    stamp(g, rock(10, 1, 'gray'), 48 + Math.sin(t) * 4, 14);
    stamp(g, rock(6, 5, 'brown'), 14, 12 + Math.cos(t) * 4);
    g.fillStyle = '#aab0c4'; for (let i = 0; i < 10; i++) g.fillRect(28 - (i >> 1), 24 + i, (i >> 1) * 2 + 2, 1);
    g.fillStyle = '#ff6a4d'; if (t * 10 % 2 < 1) g.fillRect(27, 35, 4, 4);
    g.fillStyle = '#ff94c4'; g.fillRect(28, 20 - Math.floor(t * 30 % 20), 2, 3);
  },
  missile(g, t) {
    g.drawImage(bg('#1c0c44', '#a02c60', '#ffb060'), 0, 0);
    g.fillStyle = '#24100c'; g.fillRect(0, 39, 64, 5);
    for (const x of [6, 18, 42, 54]) { g.fillStyle = '#1c2f8a'; g.fillRect(x, 32, 4, 7); g.fillRect(x + 4, 29, 3, 10); g.fillStyle = '#ffe04a'; g.fillRect(x + 1, 34, 1, 1); g.fillRect(x + 5, 32, 1, 1); }
    const p = t * 0.5 % 1;
    g.fillStyle = '#ff6a4d'; for (let i = 0; i < p * 20; i++) g.fillRect(10 + i, i, 1, 1);
    if (p > 0.6) stamp(g, ball(Math.max(1, Math.round(Math.sin((p - 0.6) / 0.4 * Math.PI) * 9)), 'orange'), 30, 20);
  },
  imitation(g, t) {
    g.drawImage(bg('#04141c', '#0c2a3c', '#0a1430'), 0, 0);
    stamp(g, blob(24, 26, 'orange'), 18, 24);
    bevel(g, 36, 12, 24, 24, 'gray');
    g.fillStyle = '#14141e'; g.fillRect(12, 20, 3, 4); g.fillRect(20, 20, 3, 4); g.fillRect(14, 29, 7, 1);
    g.fillStyle = t % 2 < 1.8 ? '#ff4a6a' : '#3b0a1e'; g.fillRect(41, 19, 4, 4); g.fillRect(51, 19, 4, 4);
    g.fillStyle = '#14141e'; for (let i = 0; i < 5; i++) g.fillRect(41 + i * 3, 28, 2, 3);
  },
  chonk(g, t) {
    g.drawImage(bg('#1a1048', '#7a3098', '#ffa07a'), 0, 0);
    const s = Math.round(Math.sin(t * 5) * 1.5), w = 32 + s, h = 24 - s;
    stamp(g, blob(8, 10, 'pink'), 23, 20 + s); stamp(g, blob(8, 10, 'pink'), 41, 20 + s);
    g.drawImage(blob(w, h, 'pink'), 32 - (w >> 1), 42 - h);
    g.fillStyle = '#fff'; g.fillRect(24, 26, 5, 5); g.fillRect(35, 26, 5, 5);
    g.fillStyle = '#1e0a3c'; g.fillRect(26, 27, 2, 3); g.fillRect(37, 27, 2, 3); g.fillRect(29, 34, 6, 2);
    stamp(g, ball(4, 'orange'), 56, t * 25 % 50 - 4); stamp(g, ball(3, 'blue'), 8, (t * 20 + 20) % 50 - 4);
  },
  deltarun(g, t) { // a doorway to somewhere else
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 44);
    for (let i = 0; i < 6; i++) {
      const s = (i * 8 + t * 14) % 48;
      g.fillStyle = ['#1c2f8a', '#3464d8', '#58b0ff'][Math.min(2, Math.floor(s / 16))];
      for (let k = 0; k < s; k++) { // nested triangles rushing outward
        const y = Math.round(22 - s * 0.5 + k), half = Math.round(k * 0.6);
        g.fillRect(32 - half, y, 1, 1); g.fillRect(32 + half, y, 1, 1);
        if (k === Math.floor(s) - 1) g.fillRect(32 - half, y, half * 2, 1);
      }
    }
  },
};

export function drawIcon(g, id, x, y, t) {
  g.save();
  g.translate(x, y);
  g.beginPath(); g.rect(0, 0, 64, 44); g.clip();
  SCENES[id](g, t);
  g.restore();
}
