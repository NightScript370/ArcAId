// The room and the cabinet around the screen, drawn at art resolution on one
// canvas. The joystick and buttons are live: they follow every input device and
// can be used by touch.
import { RAMPS, ball, bevel, blob, dither, makeCanvas, plot, rock, stamp } from '../core/gfx.js';
import { text } from '../core/font.js';
import { clamp } from '../core/util.js';

const CAB_W = 360, SCREEN_W = 320, SCREEN_H = 240;
const MARQUEE = 38, BEZEL = 8, MIN_PANEL = 60;
const MIN_H = 4 + MARQUEE + BEZEL + SCREEN_H + BEZEL + MIN_PANEL;

export class Cabinet {
  constructor(canvas, monitor, input) {
    Object.assign(this, { canvas, monitor, input });
    this.g = canvas.getContext('2d');
    this.touches = new Map(); // pointerId -> control
    this.layout();
    addEventListener('resize', () => this.layout());
    this.attach();
  }

  layout() {
    const vw = innerWidth, vh = innerHeight;
    const s = this.scale = Math.min(vw / CAB_W, vh / MIN_H);
    const w = this.w = Math.ceil(vw / s), h = this.h = Math.ceil(vh / s);
    this.canvas.width = w; this.canvas.height = h;
    this.canvas.style.width = `${w * s}px`; this.canvas.style.height = `${h * s}px`;
    const spare = h - MIN_H;
    this.x = Math.floor((w - CAB_W) / 2);
    this.top = Math.floor(Math.min(spare * 0.25, 40));
    this.sx = this.x + (CAB_W - SCREEN_W) / 2;
    this.sy = this.top + 4 + MARQUEE + BEZEL;
    this.py = this.sy + SCREEN_H + BEZEL;
    this.panelH = Math.round(clamp(MIN_PANEL + (spare - this.top) * 0.7, MIN_PANEL, 150));
    const cy = this.py + Math.round(this.panelH * 0.5), big = this.panelH > 90;
    const r = big ? 24 : 15;
    this.controls = {
      stick: { x: this.x + (big ? 66 : 62), y: cy, r: big ? 40 : 28 },
      a: { x: this.x + (big ? 256 : 262), y: cy + 6, r, label: 'A', ramp: 'red' },
      b: { x: this.x + (big ? 316 : 308), y: cy - 6, r, label: 'B', ramp: 'yellow' },
      back: { x: this.x + 136, y: cy, r: 11, label: 'EXIT', ramp: 'gray' },
      pause: { x: this.x + 173, y: cy, r: 11, label: 'PAUSE', ramp: 'gray' },
      mute: { x: this.x + 210, y: cy, r: 11, label: 'SOUND', ramp: 'gray' },
    };
    Object.assign(this.monitor.style, {
      left: `${this.sx * s}px`, top: `${this.sy * s}px`, width: `${SCREEN_W * s}px`, height: `${SCREEN_H * s}px`,
    });
    document.documentElement.style.setProperty('--px', `${s}px`);
    this.backdrop = this.paint();
  }

  // --- touch ---------------------------------------------------------------
  attach() {
    const at = (e) => ({ x: e.clientX / this.scale, y: e.clientY / this.scale });
    const stick = (id, p) => {
      const c = this.controls.stick, dx = p.x - c.x, dy = p.y - c.y, far = Math.hypot(dx, dy) > 6;
      const on = (v, other) => far && v > 0 && v > Math.abs(other) * 0.45; // eight-way
      this.input.set('right', id, on(dx, dy)); this.input.set('left', id, on(-dx, dy));
      this.input.set('down', id, on(dy, dx)); this.input.set('up', id, on(-dy, dx));
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.input.onGesture();
      const p = at(e);
      const hit = Object.entries(this.controls).find(([, c]) => Math.hypot(p.x - c.x, p.y - c.y) < c.r + 5);
      if (!hit) return;
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, hit[0]);
      if (hit[0] === 'stick') stick(`p${e.pointerId}`, p); else this.input.set(hit[0], `p${e.pointerId}`, true);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.touches.get(e.pointerId) === 'stick') stick(`p${e.pointerId}`, at(e));
    });
    const up = (e) => {
      const name = this.touches.get(e.pointerId);
      if (!name) return;
      this.touches.delete(e.pointerId);
      for (const a of name === 'stick' ? ['up', 'down', 'left', 'right'] : [name]) this.input.set(a, `p${e.pointerId}`, false);
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  // --- static art, repainted only on resize --------------------------------
  paint() {
    const c = makeCanvas(this.w, this.h), g = c.getContext('2d');
    this.paintRoom(g);
    this.paintCabinet(g);
    return c;
  }

  paintRoom(g) {
    const { w, h } = this, floor = this.floor = Math.round(Math.max(h * 0.76, h - 110));
    g.drawImage(plot(w, floor, (x, y) => {
      const glow = Math.max(0, 1 - Math.hypot((x - w / 2) / 330, (y - 120) / 190));
      const tile = x % 32 === 0 || y % 32 === 0 ? -0.09 : 0;
      return dither(['#0a0618', '#150a30', '#241046', '#3c1864', '#5c2080'], 0.14 + glow * 0.75 + tile, x, y);
    }), 0, 0);
    g.drawImage(plot(w, Math.max(1, h - floor), (x, y) => { // arcade carpet in perspective
      const depth = 14 / (y + 14), u = Math.floor((x - w / 2) * depth / 5 + 500), v = Math.floor(depth * 60);
      const n = (u * 73 + v * 151) % 23;
      if (n === 0) return '#58f0e0'; if (n === 5) return '#ff94c4'; if (n === 11) return '#e8b020';
      return dither(['#0a0618', '#1a0c3c', '#2c1458'], 0.2 + y / 90, x, y);
    }), 0, floor);
    g.fillStyle = '#e0489a'; g.fillRect(0, floor - 1, w, 1);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) this.paintNeighbour(g, side, i, floor);
    }
  }

  paintNeighbour(g, side, i, floor) {
    const w = 72, gap = 14;
    const x = side < 0 ? this.x - 34 - (i + 1) * (w + gap) + gap : this.x + CAB_W + 34 + i * (w + gap);
    if (x > this.w || x + w < 0) return;
    const ramp = RAMPS[['blue', 'red', 'green', 'purple', 'orange', 'teal'][(i * 2 + (side > 0 ? 1 : 0)) % 6]];
    const top = floor - 158, bottom = floor + 14;
    g.fillStyle = '#05030c'; g.fillRect(x - 2, top - 2, w + 4, bottom - top + 4);
    g.drawImage(plot(w, bottom - top, (px, y) => dither(ramp, 0.2 - y / 900 + (px < 4 ? 0.2 : 0), px, y)), x, top);
    g.fillStyle = ramp[3]; g.fillRect(x + 4, top + 5, w - 8, 15);
    g.fillStyle = ramp[1]; for (let k = 0; k < 6; k++) g.fillRect(x + 12 + k * 8, top + 9, 5, 7);
    g.fillStyle = '#05030c'; g.fillRect(x + 6, top + 27, w - 12, 52);
    g.fillStyle = ramp[2]; for (let k = 0; k < 14; k++) g.fillRect(x + 10 + k * 17 % 50, top + 32 + k * 23 % 42, 3, 2);
    g.fillStyle = ramp[1]; g.fillRect(x, top + 86, w, 12);
    g.fillStyle = '#ff6a4d'; g.fillRect(x + 46, top + 89, 4, 4); g.fillStyle = '#ffe04a'; g.fillRect(x + 54, top + 89, 4, 4);
    g.fillStyle = '#14141e'; g.fillRect(x + 20, top + 114, 32, 34);
    g.fillStyle = '#c22a3a'; g.fillRect(x + 27, top + 120, 5, 7); g.fillRect(x + 40, top + 120, 5, 7);
  }

  paintCabinet(g) {
    const { x, top, sx, sy, py, panelH, h } = this;
    g.fillStyle = '#05030c'; g.fillRect(x - 6, top - 2, CAB_W + 12, h);
    // Side panels with diagonal stripes and bright edge trim.
    g.drawImage(plot(CAB_W + 8, h - top, (px, y) => {
      const e = Math.min(px, CAB_W + 7 - px);
      if (e < 2) return '#ffe04a'; if (e === 2) return '#a86c10';
      const band = Math.floor((px + y) / 14) % 6;
      return dither(band === 0 ? RAMPS.pink : band === 1 ? RAMPS.orange : RAMPS.purple, 0.42 - e * 0.012, px, y, 0.6);
    }), x - 4, top);
    // Marquee box; the lit sign itself is animated in draw().
    g.fillStyle = '#05030c'; g.fillRect(x + 6, top + 4, CAB_W - 12, MARQUEE);
    // Bezel, darker toward the glass so the screen looks recessed.
    g.fillStyle = '#14141e'; g.fillRect(x + 8, sy - BEZEL + 2, CAB_W - 16, SCREEN_H + BEZEL * 2 - 2);
    ['#2a2c3e', '#20222f', '#181a24', '#0c0c14', '#06060a'].forEach((c, i) => {
      g.fillStyle = c; g.fillRect(sx - 6 + i, sy - 6 + i, SCREEN_W + 12 - i * 2, SCREEN_H + 12 - i * 2);
    });
    // Control panel.
    g.drawImage(plot(CAB_W + 8, panelH, (px, y) => {
      if (y < 2) return '#ffe04a'; if (y > panelH - 5) return y > panelH - 3 ? '#5a3408' : '#a86c10';
      const wave = Math.sin(px / 38) * 9 + y - panelH / 2;
      const stripe = Math.abs(wave) < 3 ? 0.5 : Math.abs(wave - 9) < 2 ? 0.35 : 0;
      return dither(stripe ? RAMPS.teal : RAMPS.blue, (stripe || 0.3) + (1 - y / panelH) * 0.18, px, y, 0.7);
    }), x - 4, py);
    // Coin door, visible when there is room below the panel.
    const dy = py + panelH + 12;
    if (h - dy < 30) return;
    bevel(g, x + 120, dy, 120, h, 'gray');
    for (const cx of [x + 140, x + 196]) {
      bevel(g, cx, dy + 12, 24, 30, 'red');
      g.fillStyle = '#05030c'; g.fillRect(cx + 11, dy + 18, 2, 12);
    }
  }

  // --- animated parts --------------------------------------------------------
  draw(t, { muted }) {
    const { g, x, top } = this;
    g.drawImage(this.backdrop, 0, 0);
    // Marquee.
    const mx = x + 10, my = top + 7, mw = CAB_W - 20, mh = MARQUEE - 6;
    g.drawImage(this.sign ??= plot(mw, mh, (px, y) => dither(['#1e0a3c', '#4a1c80', '#8a1c60', '#e0489a'], y / mh + Math.sin(px / 30) * 0.08, px, y)), mx, my);
    for (let i = 0; i < 7; i++) stamp(g, i % 2 ? rock(5, i, 'gray') : ball(4, 'yellow'), mx + 14 + i * 13, my + 16 + Math.sin(t * 2 + i) * 5);
    stamp(g, blob(26, 20, 'pink'), mx + mw - 56, my + 18 + Math.sin(t * 3));
    g.fillStyle = '#fff'; g.fillRect(mx + mw - 63, my + 13, 4, 4); g.fillRect(mx + mw - 54, my + 13, 4, 4);
    g.fillStyle = '#1e0a3c'; g.fillRect(mx + mw - 62, my + 14, 2, 3); g.fillRect(mx + mw - 53, my + 14, 2, 3);
    for (const [ox, color, shadow] of [[1, '#1e0a3c', '#1e0a3c'], [-1, '#1e0a3c', '#1e0a3c'], [0, ['#fff', '#d8fff4', '#58f0e0', '#58b0ff'], null], [1, ['#fff', '#d8fff4', '#58f0e0', '#58b0ff'], null]]) {
      text(g, 'ARCAID', x + CAB_W / 2 + ox * 2, my + 2, { scale: 4, align: 'center', color, shadow }); // doubled up for a bold sign
    }
    for (let i = 0; i < mw / 8; i++) { // chasing bulbs
      g.fillStyle = (i + Math.floor(t * 6)) % 3 ? '#a86c10' : '#fffcc8';
      g.fillRect(mx + 3 + i * 8, my, 2, 2); g.fillRect(mx + 3 + i * 8, my + mh - 2, 2, 2);
    }
    this.drawControls(g, t, muted);
  }

  drawControls(g, t, muted) {
    const { held } = this.input, { stick, ...buttons } = this.controls;
    const big = stick.r > 30, k = big ? 1.5 : 1;
    const dx = ((held.right ? 1 : 0) - (held.left ? 1 : 0)) * 8 * k, dy = ((held.down ? 1 : 0) - (held.up ? 1 : 0)) * 7 * k;
    stamp(g, blob(Math.round(44 * k), Math.round(30 * k), 'gray'), stick.x, stick.y + 6);
    stamp(g, blob(Math.round(18 * k), Math.round(12 * k), 'purple'), stick.x, stick.y + 5);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = '#aab0c4'; g.fillRect(Math.round(stick.x - 2 + dx * i / 10), Math.round(stick.y + 5 + (dy - 14 * k) * i / 10), 4, 3);
    }
    stamp(g, ball(Math.round(10 * k), 'red'), stick.x + dx, stick.y - 11 * k + dy);
    for (const [name, b] of Object.entries(buttons)) {
      const small = b.r < 13, r = small ? 7 : b.r - 3, down = held[name] ? 2 : 0;
      stamp(g, blob(r * 2 + 6, r * 2 + 4, 'gray'), b.x, b.y + 2);
      const lit = name === 'mute' ? (muted ? 'red' : 'green') : b.ramp;
      stamp(g, blob(r * 2, r * 2 - 2, lit), b.x, b.y - 2 + down);
      if (small) text(g, b.label, b.x, b.y + 12, { align: 'center', color: '#d0f4ff' });
      else text(g, b.label, b.x + 1, b.y - 6 + down, { align: 'center', color: '#fff', shadow: '#00000088' });
    }
    const dyDoor = this.py + this.panelH + 12;
    if (this.h - dyDoor > 60 && t % 1 < 0.6) text(g, 'FREE PLAY', this.x + 180, dyDoor + 48, { align: 'center', color: '#ffe04a' });
  }
}
