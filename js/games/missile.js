// MISSILE COMMAND. Hero: defend six cities. Villain: be the bombardment.
import { Game, W, H, drawEnergy } from '../core/game.js';
import { Cursor } from '../core/input.js';
import { ball, dither, gradient, line, memo, plot, ring, stars, RAMPS } from '../core/gfx.js';
import { chance, lerp, pick, rand, wobble } from '../core/util.js';

const GROUND = H - 16, SHOT = 250, BLAST = 21, MAX_ENERGY = 8;
const CITY_X = [52, 86, 120, 200, 234, 268], BASE_X = [16, 160, 304];

const dusk = memo(() => {
  const c = gradient(W, H, ['#0a0620', '#1c0c44', '#4a1660', '#a02c60', '#f06a4c', '#ffb060']);
  stars(c.getContext('2d'), W, 100, 80, ['#fff', '#cc7cff', '#6a5cc0']);
  return c;
});
const city = memo((seed) => plot(26, 18, (x, y) => {
  const tower = Math.floor(x / 5), h = 6 + ((tower * 7 + seed * 5) % 11);
  if (y < 18 - h || x % 5 === 4) return null;
  if (x % 5 !== 0 && x % 5 !== 3 && y % 3 === 1 && (x * 3 + y + seed) % 4) return '#ffe04a';
  return dither(RAMPS.blue, 0.25 + (1 - x % 5 / 5) * 0.35, x, y, 0.4);
}));

export class Missile extends Game {
  startRound() {
    if (this.rules === 'villain' || !this.cities) this.cities = CITY_X.map((x) => ({ x, alive: true }));
    this.missiles = [];
    this.shots = [];
    this.blasts = [];
    this.energy = 4;
    this.cursor ??= new Cursor(W / 2, 90);
    this.showLives = this.rules === 'villain';
    this.survivedText = 'CITIES DEFENDED!';
    this.cpu = { cool: 0.5 };
    const ammo = this.rules === 'villain' ? Math.min(20, 11 + this.level * 1.5 | 0) : 10 + Math.min(8, this.level);
    this.bases = BASE_X.map((x) => ({ x, ammo, full: ammo }));
    this.toSend = 6 + this.level * 2;
    this.sendTimer = 0.5;
    if (this.rules === 'villain') this.timer = 50;
  }

  get fallSpeed() { return this.rules === 'villain' ? Math.min(52, 34 + this.level * 2) : Math.min(62, 18 + this.level * 4); }

  update(dt, input) {
    if (this.heroHuman) this.humanDefence(dt, input); else this.cpuDefence(dt);
    if (this.villainHuman) this.humanVillain(dt, input); else this.cpuVillain(dt);
    this.moveShots(dt);
    this.moveMissiles(dt);
    if (this.rules === 'hero') this.checkWave();
    else if (!this.cities.some((c) => c.alive)) this.roundWon('CITIES FLATTENED!');
  }

  // --- defence -------------------------------------------------------------
  fire(x, y) {
    y = Math.min(y, GROUND - 14);
    const base = this.bases.filter((b) => b.ammo > 0).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    if (!base) { this.sfx('deny'); return null; }
    base.ammo--;
    const from = { x: base.x, y: GROUND - 8 }, d = Math.hypot(x - from.x, y - from.y) || 1;
    const shot = { ...from, sx: from.x, sy: from.y, tx: x, ty: y, left: d / SHOT, vx: (x - from.x) / d * SHOT, vy: (y - from.y) / d * SHOT };
    this.shots.push(shot);
    this.sfx('shoot');
    return shot;
  }

  humanDefence(dt, input) {
    this.cursor.update(dt, input, { speed: 230, step: 6 });
    if (input.pressed.a || input.ptr.pressed) this.fire(this.cursor.x, this.cursor.y);
  }

  /** Solves for the meeting point, then adds reaction delay and aim error. */
  cpuDefence(dt) {
    const skill = this.rules === 'villain' ? this.skill : 0.8;
    this.cpu.cool -= dt;
    if (this.cpu.cool > 0) return;
    const threats = this.missiles.filter((m) => !m.handled && m.age > lerp(0.9, 0.25, skill) && m.y > 12
      && this.cities.some((c) => c.alive && Math.abs(c.x - this.landing(m)) < 18))
      .sort((a, b) => (GROUND - a.y) / a.vy - (GROUND - b.y) / b.vy);
    const m = threats[0];
    if (!m) return;
    const base = this.bases.filter((b) => b.ammo > 0).sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0];
    if (!base) return;
    let t = 0.5;
    for (let i = 0; i < 6; i++) t = Math.hypot(m.x + m.vx * t - base.x, m.y + m.vy * t - GROUND + 8) / SHOT + 0.18;
    const err = lerp(24, 9, skill);
    this.fire(m.x + m.vx * t + wobble() * err, m.y + m.vy * t + wobble() * err);
    m.handled = true; // look again later if it survives
    m.recheck = m.age + lerp(2.2, 1.2, skill);
    this.cpu.cool = lerp(0.65, 0.3, skill);
  }

  landing(m) { return m.x + m.vx * (GROUND - m.y) / m.vy; }

  // --- attack --------------------------------------------------------------
  drop(x0, x1, mirv = false, y0 = 0) {
    const d = Math.hypot(x1 - x0, GROUND - y0), v = this.fallSpeed;
    this.missiles.push({ x: x0, y: y0, sx: x0, sy: y0, vx: (x1 - x0) / d * v, vy: (GROUND - y0) / d * v, age: 0, mirv, splitY: rand(60, 95) });
  }

  /** Aim along the drag; a plain click falls straight down. */
  aimX({ x0, y0, x1, y1 }) {
    const dy = Math.max(12, y1 - y0);
    return Math.hypot(x1 - x0, y1 - y0) < 8 ? x0 : Math.max(0, Math.min(W, x0 + (x1 - x0) * GROUND / dy));
  }

  humanVillain(dt, input) {
    this.energy = Math.min(MAX_ENERGY, this.energy + 1.05 * dt);
    this.cursor.update(dt, input);
    const mirv = input.pressed.b || input.ptr.alt;
    const shot = this.cursor.shot ?? (mirv ? { x0: this.cursor.x, y0: 0, x1: this.cursor.x, y1: 0 } : null);
    if (!shot) return;
    const cost = mirv ? 3 : 1;
    if (this.energy < cost) { this.sfx('deny'); return; }
    this.energy -= cost;
    this.drop(shot.x0, this.aimX(shot), mirv);
    this.sfx('launch');
  }

  cpuVillain(dt) {
    this.sendTimer -= dt;
    if (this.sendTimer > 0) return;
    const target = pick([...this.cities.filter((c) => c.alive), ...this.bases]);
    if (this.rules === 'villain') this.sendTimer = 0.95;
    else {
      if (this.toSend <= 0) return;
      this.toSend--;
      this.sendTimer = rand(0.5, 1.5) * lerp(1.7, 0.6, this.skill);
    }
    this.drop(rand(10, W - 10), target.x, this.rules === 'hero' && this.level >= 3 && chance(0.05 + this.skill * 0.25));
  }

  // --- simulation ----------------------------------------------------------
  moveShots(dt) {
    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.left -= dt; if (s.left <= 0) this.blast(s.tx, s.ty); }
    this.shots = this.shots.filter((s) => s.left > 0);
    for (const b of this.blasts) { b.age += dt; b.r = b.size * Math.sin(Math.min(1, b.age / 0.95) * Math.PI) ** 0.6; }
    this.blasts = this.blasts.filter((b) => b.age < 0.95);
  }

  blast(x, y, size = BLAST) { this.blasts.push({ x, y, age: 0, r: 0, size }); this.sfx('boom'); }

  moveMissiles(dt) {
    for (const m of [...this.missiles]) {
      m.x += m.vx * dt; m.y += m.vy * dt; m.age += dt;
      if (m.handled && m.age > m.recheck) m.handled = false;
      if (m.mirv && m.y > m.splitY) {
        m.mirv = false;
        for (let i = 0; i < 2; i++) this.drop(m.x, pick([...this.cities, ...this.bases]).x, false, m.y);
        this.sfx('launch');
      }
      if (this.blasts.some((b) => Math.hypot(b.x - m.x, b.y - m.y) < b.r)) {
        this.missiles.splice(this.missiles.indexOf(m), 1);
        this.blast(m.x, m.y, 12); // chain reactions reward good timing
        if (this.rules === 'hero') this.addScore(25 * Math.min(6, 1 + Math.floor(this.level / 2)), m.x, m.y);
      } else if (m.y >= GROUND) this.impact(m);
    }
  }

  impact(m) {
    this.missiles.splice(this.missiles.indexOf(m), 1);
    this.fx.burst(m.x, GROUND - 4, ['#ffb43c', '#ff6a4d', '#fff0a8', '#6a7088'], 26, 100);
    this.fx.shake(4);
    this.sfx('bigboom');
    for (const c of this.cities) {
      if (!c.alive || Math.abs(c.x - m.x) > 16) continue;
      c.alive = false;
      if (this.rules === 'villain') this.addScore(150, c.x, GROUND - 20);
    }
    for (const b of this.bases) if (Math.abs(b.x - m.x) < 13) b.ammo = Math.max(0, b.ammo - 5);
  }

  checkWave() {
    const alive = this.cities.filter((c) => c.alive).length;
    if (!alive) { this.end('ALL CITIES LOST'); return; }
    if (this.toSend > 0 || this.missiles.length) return;
    const bonus = alive * 100 + this.bases.reduce((n, b) => n + b.ammo, 0) * 5;
    this.addScore(bonus);
    this.level++;
    const ruin = this.cities.find((c) => !c.alive);
    const rebuilt = this.level % 2 === 1 && ruin; // a lifeline every other wave
    if (rebuilt) ruin.alive = true;
    this.sfx('win');
    this.say(`WAVE ${this.level}`, `BONUS ${bonus}${rebuilt ? '  -  CITY REBUILT' : ''}`, 2, () => this.startRound());
  }

  render(g) {
    g.drawImage(dusk(), 0, 0);
    g.fillStyle = '#24100c'; g.fillRect(0, GROUND, W, 16);
    g.fillStyle = '#8a5030'; g.fillRect(0, GROUND, W, 2);
    this.cities.forEach((c, i) => {
      if (c.alive) g.drawImage(city(i), c.x - 13, GROUND - 17);
      else { g.fillStyle = '#14141e'; for (let k = 0; k < 6; k++) g.fillRect(c.x - 12 + k * 4, GROUND - 2 - (k * 5 + i) % 4, 3, 5); }
    });
    for (const b of this.bases) {
      g.fillStyle = '#4e2818'; for (let k = 0; k < 8; k++) g.fillRect(b.x - 15 + k, GROUND - k, 30 - k * 2, 1);
      g.drawImage(ball(5, b.ammo ? 'teal' : 'gray'), b.x - 5, GROUND - 13);
      for (let k = 0; k < b.ammo; k++) { g.fillStyle = '#58f0e0'; g.fillRect(b.x - 14 + k % 10 * 3, GROUND + 5 + Math.floor(k / 10) * 5, 2, 3); }
    }
    for (const m of this.missiles) {
      line(g, m.sx, m.sy, m.x, m.y, m.mirv ? '#cc7cff' : '#ff6a4d');
      g.fillStyle = '#fff'; g.fillRect(Math.round(m.x) - 1, Math.round(m.y) - 1, 3, 3);
    }
    for (const s of this.shots) {
      line(g, s.sx, s.sy, s.x, s.y, '#58b0ff');
      line(g, s.tx - 2, s.ty - 2, s.tx + 2, s.ty + 2, '#d0f4ff'); line(g, s.tx + 2, s.ty - 2, s.tx - 2, s.ty + 2, '#d0f4ff');
    }
    const flash = ['#fff', '#ffe04a', '#ff6a4d', '#58f0e0'];
    for (const b of this.blasts) {
      for (let y = -Math.floor(b.r); y <= b.r; y++) {
        const half = Math.sqrt(b.r * b.r - y * y);
        g.fillStyle = flash[Math.floor(this.clock * 20 + Math.abs(y) / 5) % 4];
        g.fillRect(Math.round(b.x - half), Math.round(b.y + y), Math.round(half * 2), 1);
      }
    }
    if (this.villainHuman) this.drawAttackAim(g);
    if (this.heroHuman) {
      const { x, y } = this.cursor;
      ring(g, x, y, 5, '#fff');
      line(g, x - 8, y, x + 8, y, '#fff', 3); line(g, x, y - 8, x, y + 8, '#fff', 3);
    }
  }

  drawAttackAim(g) {
    drawEnergy(g, this.energy, MAX_ENERGY);
    const { x, y, drag } = this.cursor;
    const shot = drag ? { x0: drag.x, y0: drag.y, x1: x, y1: y } : { x0: x, y0: y, x1: x, y1: y };
    const to = this.aimX(shot), color = this.energy >= 1 ? '#ffe04a' : '#7a1230';
    line(g, shot.x0, 0, to, GROUND, color, 4);
    ring(g, to, GROUND, 5, color);
    ring(g, x, y, 3, '#fff');
  }
}

