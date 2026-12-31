// SPLAT. Hero: flap a fat bug through the gaps. Villain: lay the columns.
import { Game, W, H } from '../core/game.js';
import { Cursor } from '../core/input.js';
import { blob, dither, gradient, memo, plot, RAMPS } from '../core/gfx.js';
import { clamp, lerp, rand, wobble } from '../core/util.js';

const FLOOR = H - 16, BUG_X = 80, R = 6, COL_W = 30;
const GRAVITY = 620, FLAP = -190, MAX_FALL = 270;
const CLIMB = 112; // px/s a flapping bug can reliably gain; keeps gaps possible

const sky = memo(() => gradient(W, H, ['#3464d8', '#5a90f0', '#8cc4ff', '#ffd0c0', '#ffb090']));
const hills = memo((seed, base, amp, a, b) => plot(W, H, (x, y) => {
  const k = x / W * Math.PI * 2;
  const top = base + Math.sin(k * 2 + seed) * amp + Math.sin(k * 5 + seed * 2) * amp * 0.4;
  return y < top ? null : dither([a, b], clamp((y - top) / 40, 0, 1), x, y);
}));
const cloud = memo(() => plot(48, 20, (x, y) => {
  const puff = [[13, 13, 9], [24, 9, 9], [35, 13, 8]].some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);
  return puff && y < 18 ? dither(['#8cb4f0', '#c4dcff', '#ffffff', '#ffffff'], 1.1 - y / 18, x, y) : null;
}));
const pillar = memo(() => plot(COL_W, H, (x, y) => {
  const joint = y % 24 === 0 || (x + (Math.floor(y / 24) % 2) * 14) % 28 === 0;
  const v = 0.85 - Math.abs(x / COL_W - 0.32) * 1.15;
  return x === 0 || x === COL_W - 1 ? RAMPS.purple[0] : dither(RAMPS.purple, v - (joint ? 0.25 : 0), x, y);
}));

export class Splat extends Game {
  startRound() {
    this.bug = { y: H / 2 - 20, vy: 0, cool: 0 };
    this.columns = [];
    this.passed = 0;
    this.travel = 0;
    this.notice = 0;
    this.cursor ??= new Cursor(W - 20, H / 2);
    this.showLives = this.rules === 'villain';
    this.survivedText = 'THE BUG MADE IT!';
    this.nextGap = H / 2 - 10;
    if (this.rules === 'villain') this.timer = 30;
  }

  get speed() { return this.rules === 'villain' ? Math.min(108, 90 + this.level * 3) : Math.min(150, 82 + this.level * 7); }
  get gap() { return this.rules === 'villain' ? Math.min(70, 58 + this.level * 1.5) : Math.max(52, 80 - this.level * 3); }
  get spacing() { return this.rules === 'villain' ? 112 : Math.max(118, 160 - this.level * 5); }

  /** Highest and lowest gap centre a perfect bug could still reach. */
  band() {
    const half = this.gap / 2 + 10;
    const last = this.columns.at(-1);
    if (!last) return [half, FLOOR - half];
    const time = Math.max(0.2, (W - last.x - COL_W - R * 2) / this.speed);
    const slack = this.gap / 2 - R - 8;
    return [Math.max(half, last.gapY - CLIMB * time - slack), Math.min(FLOOR - half, last.gapY + 165 * time + slack)];
  }

  get ready() { return !this.columns.length || this.columns.at(-1).x < W - this.spacing; }

  update(dt, input) {
    if (this.villainHuman) this.humanVillain(dt, input); else this.cpuVillain();
    const flap = this.heroHuman ? input.pressed.a || input.pressed.up || input.ptr.pressed : this.cpuBug(dt);
    this.moveBug(dt, flap);
  }

  moveBug(dt, flap) {
    const { bug } = this;
    if (flap) { bug.vy = FLAP; bug.cool = 0.16; this.sfx('flap'); }
    bug.cool -= dt;
    bug.vy = Math.min(MAX_FALL, bug.vy + GRAVITY * dt);
    bug.y += bug.vy * dt;
    if (bug.y < R) { bug.y = R; bug.vy = 0; }
    this.travel += this.speed * dt;
    for (const c of this.columns) {
      c.x -= this.speed * dt;
      if (!c.done && c.x + COL_W < BUG_X - R) this.pass(c);
    }
    this.columns = this.columns.filter((c) => c.x > -COL_W);
    const hit = this.columns.some((c) => {
      if (BUG_X + R <= c.x || BUG_X - R >= c.x + COL_W) return false;
      return bug.y - R < c.gapY - c.gap / 2 || bug.y + R > c.gapY + c.gap / 2;
    });
    if (hit || bug.y + R > FLOOR) this.splat();
  }

  pass(c) {
    c.done = true;
    this.passed++;
    this.notice = lerp(0.34, 0.06, this.skill); // CPU takes a beat to look at the next gap
    if (this.rules === 'villain') return;
    this.addScore(100, BUG_X, this.bug.y - 16);
    this.sfx('eat');
    if (this.passed % 6 === 0) { this.level++; this.sfx('power'); }
  }

  splat() {
    this.dead = true;
    this.fx.burst(BUG_X, this.bug.y, ['#7ae05a', '#e0ffa8', '#ffe04a', '#28a048'], 50, 130);
    this.fx.shake(6);
    this.sfx('splat');
    if (this.rules === 'villain') this.roundWon('SPLAT!');
    else this.end(`SPLAT AFTER ${this.passed} COLUMNS`);
  }

  // --- CPU bug: same physics, imperfect eye, limited flap rate -------------
  cpuBug(dt) {
    this.notice -= dt;
    const c = this.columns.find((k) => k.x + COL_W > BUG_X - R);
    if (c && this.notice <= 0) this.focus = c;
    if (this.focus && this.focus.x + COL_W < BUG_X - R) this.focus = null;
    let target = FLOOR / 2;
    if (this.focus) {
      this.focus.misread ??= wobble() * lerp(17, 7, this.rules === 'villain' ? this.skill : 0.8);
      target = this.focus.gapY + this.focus.misread;
    }
    return this.bug.cool <= 0 && this.bug.y > target + 13 && this.bug.vy > -60;
  }

  // --- the columns ---------------------------------------------------------
  addColumn(y) {
    this.columns.push({ x: W, gapY: y, gap: this.gap });
    if (this.villainHuman) this.sfx('place');
  }

  humanVillain(dt, input) {
    this.cursor.update(dt, input, { step: 6, speed: 190 });
    const [lo, hi] = this.band();
    this.aim = clamp(this.cursor.y, lo, hi);
    if (this.ready && (input.held.a || input.ptr.down || input.pressed.a || input.ptr.pressed)) this.addColumn(this.aim);
  }

  cpuVillain() {
    if (!this.ready) return;
    const [lo, hi] = this.band();
    const last = this.columns.at(-1)?.gapY ?? H / 2;
    const reach = lerp(0.35, 0.9, this.skill); // later gaps stray further from the last
    this.addColumn(lerp(last, rand(lo, hi), reach));
  }

  render(g) {
    g.drawImage(sky(), 0, 0);
    const layer = (img, speed) => {
      const x = -Math.floor(this.travel * speed % W);
      g.drawImage(img, x, 0); g.drawImage(img, x + W, 0);
    };
    for (let i = 0; i < 4; i++) {
      const x = ((i * 97 + 40 - this.travel * 0.08) % 380 + 380) % 380 - 40;
      g.drawImage(cloud(), Math.round(x), 14 + i * 17 % 40);
    }
    layer(hills(1, 132, 16, '#6a5cc0', '#4a3c9a'), 0.2);
    layer(hills(4, 164, 12, '#2a8a78', '#186058'), 0.45);
    for (const c of this.columns) this.drawColumn(g, c.x, c.gapY, c.gap);
    g.fillStyle = '#4e2818'; g.fillRect(0, FLOOR, W, 16);
    g.fillStyle = '#7ae05a'; g.fillRect(0, FLOOR, W, 4);
    g.fillStyle = '#28a048';
    for (let x = -Math.floor(this.travel % 8); x < W; x += 8) g.fillRect(x, FLOOR + 2, 4, 3);
    if (!this.dead || this.rules === 'villain') this.drawBug(g);

    if (this.villainHuman) {
      const [lo, hi] = this.band();
      const y = clamp(this.cursor.y, lo, hi);
      g.fillStyle = this.ready ? '#fffcc8' : '#8a3cc8';
      for (const e of [y - this.gap / 2, y + this.gap / 2]) g.fillRect(W - 34, Math.round(e), 34, 2);
      g.fillStyle = '#ffffff40'; g.fillRect(W - 3, Math.round(lo), 3, Math.round(hi - lo));
      if (this.cursor.y !== y) { g.fillStyle = '#ff6a4d'; g.fillRect(W - 34, Math.round(clamp(this.cursor.y, 2, FLOOR)), 34, 1); }
    }
  }

  drawColumn(g, cx, gapY, gap) {
    const x = Math.round(cx), top = Math.round(gapY - gap / 2), bot = Math.round(gapY + gap / 2);
    const img = pillar();
    g.drawImage(img, 0, H - top, COL_W, top, x, 0, COL_W, top);
    g.drawImage(img, 0, 0, COL_W, FLOOR - bot, x, bot, COL_W, FLOOR - bot);
    for (const y of [top - 8, bot]) {
      g.fillStyle = '#1e0a3c'; g.fillRect(x - 2, y, COL_W + 4, 8);
      g.fillStyle = '#cc7cff'; g.fillRect(x - 1, y + 1, COL_W + 2, 6);
      g.fillStyle = '#f8d8ff'; g.fillRect(x, y + 2, 9, 2);
      g.fillStyle = '#8a3cc8'; g.fillRect(x - 1, y + 5, COL_W + 2, 2);
    }
  }

  drawBug(g) {
    const { y, vy } = this.bug;
    const up = vy < 0 ? this.clock * 20 % 2 < 1 : false;
    const by = Math.round(y);
    g.drawImage(blob(11, 9, 'blue'), BUG_X - 9, by - (up ? 13 : 7));
    g.drawImage(blob(17, 14, 'yellow'), BUG_X - 9, by - 7);
    g.fillStyle = '#3b1408'; g.fillRect(BUG_X - 4, by - 5, 2, 11); g.fillRect(BUG_X, by - 6, 2, 12);
    g.fillStyle = '#fff'; g.fillRect(BUG_X + 3, by - 5, 5, 5);
    g.fillStyle = '#14141e'; g.fillRect(BUG_X + 6, by - (vy > 100 ? 2 : 4), 2, 2);
    g.drawImage(blob(9, 7, 'teal'), BUG_X - 9, by - (up ? 11 : 3));
  }
}
