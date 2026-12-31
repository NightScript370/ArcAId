// ASTEROIDS. Hero: fly the ship. Villain: throw the rocks.
import { Game, W, H, drawEnergy } from '../core/game.js';
import { Cursor } from '../core/input.js';
import { gradient, line, memo, ring, rock, stars, stamp } from '../core/gfx.js';
import { TAU, angleDiff, clamp, lerp, rand, wobble } from '../core/util.js';
import { text } from '../core/font.js';

// size: 1 small, 2 medium, 3 large
const RADIUS = [0, 7, 12, 19], POINTS = [0, 100, 50, 20], SPEED = [0, 62, 46, 32];
const SHIP_R = 5, TURN = 4.4, BULLET = 250, MAX_ENERGY = 8, MAX_ROCKS = 26;
const wrap = (v, size) => ((v % size) + size) % size;
/** Shortest offset on a wrapping axis. */
const near = (d, size) => wrap(d + size / 2, size) - size / 2;

const space = memo(() => {
  const c = gradient(W, H, ['#0a0620', '#140a34', '#1e0e44', '#120a30', '#060414']);
  const g = c.getContext('2d');
  stars(g, W, H, 150, ['#fff', '#6a7cc0', '#cc7cff', '#4a4a7a', '#4a4a7a']);
  g.globalAlpha = 0.45; // far away
  g.drawImage(rock(34, 2, 'purple'), 232, 20);
  g.globalAlpha = 1;
  return c;
});

export class Asteroids extends Game {
  startRound() {
    this.ship = this.newShip();
    this.rocks = [];
    this.bullets = [];
    this.energy = 4;
    this.size = 3;
    this.sendTimer = 0.5;
    this.cpu = { think: 0, plan: {} };
    this.cursor ??= new Cursor(W / 2, 20);
    this.survivedText = 'THE SHIP ESCAPED!';
    this.shipLives = 3;
    if (this.rules === 'villain') this.timer = 50; else this.queueWave();
  }

  newShip() { return { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2, fire: 0, jump: 0 }; }

  /** The rock thrower's energy per second; a smarter ship meets a leaner supply. */
  get regen() { return Math.max(1.25, 1.64 - this.level * 0.045); }

  queueWave() { this.toSend = Math.min(9, 2 + this.level); }

  update(dt, input) {
    this.flyShip(dt, this.heroHuman ? this.humanControls(input) : this.cpuControls(dt));
    if (this.villainHuman) this.humanVillain(dt, input); else this.cpuVillain(dt);
    for (const o of [...this.rocks, ...this.bullets]) {
      o.x = wrap(o.x + o.vx * dt, W);
      o.y = wrap(o.y + o.vy * dt, H);
    }
    for (const b of this.bullets) b.life -= dt;
    this.bullets = this.bullets.filter((b) => b.life > 0);
    this.collide();
  }

  // --- the ship: humans and the CPU both produce the same four controls ----
  humanControls(input) {
    const c = { left: input.held.left, right: input.held.right, thrust: input.held.up, fire: input.held.a, jump: input.pressed.b || input.ptr.alt };
    if (input.ptr.down) { // mouse / touch: aim at the pointer and shoot
      const d = angleDiff(this.ship.a, Math.atan2(input.ptr.y - this.ship.y, input.ptr.x - this.ship.x));
      c.left = d < -0.06; c.right = d > 0.06; c.fire = true;
    }
    return c;
  }

  flyShip(dt, c) {
    const s = this.ship;
    s.safe -= dt; s.fire -= dt; s.jump -= dt;
    s.a += ((c.right ? 1 : 0) - (c.left ? 1 : 0)) * TURN * dt;
    s.thrusting = !!c.thrust;
    if (c.thrust) {
      s.vx += Math.cos(s.a) * 170 * dt; s.vy += Math.sin(s.a) * 170 * dt;
      if (Math.floor(this.clock * 12) !== Math.floor((this.clock - dt) * 12)) this.sfx('thrust');
    }
    const drag = Math.exp(-0.7 * dt), v = Math.hypot(s.vx, s.vy), cap = v > 170 ? 170 / v : 1;
    s.vx *= drag * cap; s.vy *= drag * cap;
    s.x = wrap(s.x + s.vx * dt, W); s.y = wrap(s.y + s.vy * dt, H);
    if (c.fire && s.fire <= 0 && this.bullets.length < 5) {
      s.fire = 0.2;
      this.bullets.push({ x: s.x + Math.cos(s.a) * 8, y: s.y + Math.sin(s.a) * 8, vx: s.vx + Math.cos(s.a) * BULLET, vy: s.vy + Math.sin(s.a) * BULLET, life: 0.75 });
      this.sfx('shoot');
    }
    if (c.jump && s.jump <= 0) { // hyperspace: random spot, long recharge
      this.fx.burst(s.x, s.y, ['#58f0e0', '#fff'], 14);
      Object.assign(s, { x: rand(20, W - 20), y: rand(20, H - 20), vx: 0, vy: 0, jump: 5, safe: 0.5 });
      this.sfx('warp');
    }
  }

  /** Dodge whatever will hit soonest; otherwise lead a shot at a rock. */
  cpuControls(dt) {
    const s = this.ship, skill = this.rules === 'villain' ? this.skill : 0.7;
    this.cpu.think -= dt;
    if (this.cpu.think <= 0) {
      this.cpu.think = lerp(0.42, 0.05, skill); // reaction time
      let danger = null, prey = null;
      for (const r of this.rocks) {
        const dx = near(r.x - s.x, W), dy = near(r.y - s.y, H), vx = r.vx - s.vx, vy = r.vy - s.vy;
        const t = clamp(-(dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, lerp(0.55, 1.5, skill));
        const cx = dx + vx * t, cy = dy + vy * t;
        if (Math.hypot(cx, cy) < RADIUS[r.size] + SHIP_R + 7 && (!danger || t < danger.t)) danger = { t, cx, cy, vx, vy };
        const lead = Math.hypot(dx, dy) / BULLET;
        const aim = Math.atan2(dy + vy * lead, dx + vx * lead);
        const cost = Math.hypot(dx, dy) / 60 + Math.abs(angleDiff(s.a, aim));
        if (!prey || cost < prey.cost) prey = { cost, aim: aim + wobble() * lerp(0.26, 0.05, skill) };
      }
      if (danger && s.safe < 0.3) {
        // Leave sideways across the rock's path, on the side we already favour.
        const side = danger.vx * danger.cy - danger.vy * danger.cx > 0 ? -1 : 1;
        this.cpu.plan = { a: Math.atan2(danger.vx * side, -danger.vy * side), thrust: true };
      } else this.cpu.plan = prey ? { a: prey.aim, fire: true } : {};
    }
    const { a, thrust, fire } = this.cpu.plan;
    const d = a === undefined ? 0 : angleDiff(s.a, a);
    return { left: d < -0.05, right: d > 0.05, thrust: thrust && Math.abs(d) < 0.9, fire: Math.abs(d) < (fire ? 0.12 : 0.3) && this.rocks.length > 0 && a !== undefined };
  }

  // --- the rocks -----------------------------------------------------------
  launch(x, y, a, size) {
    const v = SPEED[size] * (this.rules === 'villain' ? 1.05 : 1 + Math.min(0.5, this.level * 0.05));
    this.rocks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, seed: Math.floor(rand(0, 8)) });
  }

  /** Nearest point on the screen edge to the cursor. */
  edge(x, y) {
    const d = [x, W - x, y, H - y], i = d.indexOf(Math.min(...d));
    return [{ x: 0, y }, { x: W - 1, y }, { x, y: 0 }, { x, y: H - 1 }][i];
  }

  aimFor(x0, y0, x1, y1) {
    const from = this.edge(x0, y0), dragged = Math.hypot(x1 - x0, y1 - y0) > 10;
    const to = dragged ? { x: x1, y: y1 } : this.ship;
    return { ...from, a: Math.atan2(to.y - from.y, to.x - from.x) };
  }

  canLaunch(p) {
    return this.energy >= this.size && this.rocks.length < MAX_ROCKS
      && Math.hypot(near(p.x - this.ship.x, W), near(p.y - this.ship.y, H)) > 60;
  }

  humanVillain(dt, input) {
    this.energy = Math.min(MAX_ENERGY, this.energy + this.regen * dt);
    this.cursor.update(dt, input);
    if (input.pressed.b || input.ptr.alt) { this.size = this.size % 3 + 1; this.sfx('move'); }
    const { shot } = this.cursor;
    if (!shot) return;
    const p = this.aimFor(shot.x0, shot.y0, shot.x1, shot.y1);
    if (!this.canLaunch(p)) { this.sfx('deny'); return; }
    this.energy -= this.size;
    this.launch(p.x, p.y, p.a, this.size);
    this.sfx('launch');
  }

  cpuVillain(dt) {
    this.sendTimer -= dt;
    if (this.rules === 'villain') { this.energy = Math.min(MAX_ENERGY, this.energy + this.regen * dt); this.size = 3; }
    if (this.sendTimer > 0) return;
    const p = this.edge(rand(0, W), rand(0, H));
    const far = Math.hypot(near(p.x - this.ship.x, W), near(p.y - this.ship.y, H)) > 90;
    if (!far) return; // never spawn on top of the ship
    const a = Math.atan2(this.ship.y - p.y, this.ship.x - p.x) + rand(-1, 1) * lerp(1.2, 0.3, this.skill);
    if (this.rules === 'villain') {
      if (!this.canLaunch(p)) return;
      this.energy -= 3;
      this.launch(p.x, p.y, a, 3);
    } else if (this.toSend > 0) {
      this.toSend--;
      this.launch(p.x, p.y, a, 3);
      this.sendTimer = lerp(1.6, 0.5, this.skill);
    } else if (!this.rocks.length) {
      this.level++;
      this.addScore(250);
      this.sfx('win');
      this.say(`WAVE ${this.level}`, '', 1.2, () => this.queueWave());
    }
  }

  collide() {
    const s = this.ship;
    for (const r of [...this.rocks]) {
      const b = this.bullets.find((k) => Math.hypot(near(k.x - r.x, W), near(k.y - r.y, H)) < RADIUS[r.size] + 1);
      if (b) { this.bullets.splice(this.bullets.indexOf(b), 1); this.split(r); continue; }
      if (s.safe <= 0 && Math.hypot(near(s.x - r.x, W), near(s.y - r.y, H)) < RADIUS[r.size] + SHIP_R - 1) {
        this.split(r, true);
        this.shipHit();
        return;
      }
    }
  }

  split(r, crash = false) {
    this.rocks.splice(this.rocks.indexOf(r), 1);
    this.fx.burst(r.x, r.y, ['#c48850', '#f0cc90', '#8a5030'], 6 + r.size * 5, 60);
    this.sfx('boom');
    if (this.rules === 'hero' && !crash) this.addScore(POINTS[r.size], r.x, r.y);
    if (r.size === 1) return;
    const a = Math.atan2(r.vy, r.vx);
    for (const side of [-1, 1]) this.launch(r.x, r.y, a + side * rand(0.4, 1), r.size - 1);
  }

  shipHit() {
    this.fx.burst(this.ship.x, this.ship.y, ['#fff', '#58f0e0', '#ffb43c', '#ff6a4d'], 45, 120);
    this.fx.shake(6);
    this.sfx('bigboom');
    if (this.rules === 'villain') {
      this.addScore(200, this.ship.x, this.ship.y);
      if (--this.shipLives <= 0) { this.roundWon('SHIP DESTROYED!'); return; }
    } else if (--this.lives <= 0) { this.end('SHIP DESTROYED'); return; }
    this.ship = this.newShip();
  }

  render(g) {
    g.drawImage(space(), 0, 0);
    for (const r of this.rocks) {
      const img = rock(RADIUS[r.size], r.seed, r.seed % 2 ? 'brown' : 'gray'), m = RADIUS[r.size];
      for (const ox of r.x < m ? [0, W] : r.x > W - m ? [0, -W] : [0]) {
        for (const oy of r.y < m ? [0, H] : r.y > H - m ? [0, -H] : [0]) stamp(g, img, r.x + ox, r.y + oy);
      }
    }
    for (const b of this.bullets) {
      g.fillStyle = '#ff94c4'; g.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 2, 4, 4);
      g.fillStyle = '#fff'; g.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);
    }
    if (!this.over && (this.ship.safe <= 0 || this.clock * 10 % 2 < 1)) this.drawShip(g);
    if (this.rules === 'villain') text(g, `SHIP ${'*'.repeat(Math.max(0, this.shipLives))}`, 316, 4, { align: 'right', color: '#58f0e0' });
    if (this.villainHuman) this.drawLauncher(g);
    else if (this.heroHuman) {
      g.fillStyle = '#0c5c6c'; g.fillRect(4, H - 6, 40, 3);
      g.fillStyle = '#58f0e0'; g.fillRect(4, H - 6, Math.round(40 * clamp(1 - this.ship.jump / 5, 0, 1)), 3);
    }
  }

  /** Filled per pixel in ship space, so it rotates without anti-aliasing. */
  drawShip(g) {
    const { x, y, a, thrusting } = this.ship, c = Math.cos(a), s = Math.sin(a);
    for (let py = -11; py <= 11; py++) {
      for (let px = -11; px <= 11; px++) {
        const u = px * c + py * s, v = -px * s + py * c; // u forward, v to the side
        const half = (9 - u) * 0.42;
        let color = null;
        if (u < 9 && u > -6 && Math.abs(v) < half && !(u < -3 && Math.abs(v) < 2)) {
          color = u > 0 && u < 4 && Math.abs(v) < 1.6 ? '#58f0e0' : half - Math.abs(v) < 1.3 ? '#34384a' : v < 0 ? '#f0f4ff' : '#aab0c4';
        } else if (thrusting && u <= -4 && u > -7 - this.clock * 30 % 4 && Math.abs(v) < 2) color = u > -7 ? '#fff0a8' : '#ff6a4d';
        if (color) { g.fillStyle = color; g.fillRect(Math.round(x) + px, Math.round(y) + py, 1, 1); }
      }
    }
  }

  drawLauncher(g) {
    drawEnergy(g, this.energy, MAX_ENERGY);
    const { x, y, drag } = this.cursor;
    const p = drag ? this.aimFor(drag.x, drag.y, x, y) : this.aimFor(x, y, x, y);
    const ok = this.canLaunch(p);
    line(g, p.x, p.y, p.x + Math.cos(p.a) * 60, p.y + Math.sin(p.a) * 60, ok ? '#ffe04a' : '#7a1230', 3);
    ring(g, p.x, p.y, RADIUS[this.size], ok ? '#ffe04a' : '#c22a3a');
    ring(g, x, y, 3, '#fff');
  }
}
