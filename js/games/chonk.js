// CHONK! The custom game. Hero: a round creature on the ground line that eats
// falling snacks and dodges everything else. Its size IS its score, so playing
// well makes the next dodge harder. Villain: be the sky.
import { Game, W, H, drawEnergy } from '../core/game.js';
import { Cursor } from '../core/input.js';
import { ball, blob, gradient, line, memo, ring, rock, sprite, stamp, stars } from '../core/gfx.js';
import { chance, clamp, lerp, pick, rand, randInt, wobble } from '../core/util.js';

const GROUND = H - 14, SPEED = 195, MAX_ENERGY = 8;

// Falling things. `v` scales the level's fall speed.
const HAZARDS = {
  icicle: { r: 5, v: 1 },
  anvil: { r: 9, v: 0.8 },
  fireball: { r: 6, v: 1.15 },
};
const SNACKS = {
  donut: { r: 7, points: 50 },
  burger: { r: 8, points: 100 },
  star: { r: 7, points: 50 },   // three seconds of invincibility
  heart: { r: 6, points: 25 },  // one life back
};

const art = memo((kind) => ({
  icicle: () => sprite(['ddddddd', 'dwbbbbd', 'dwbbbcd', '.dwbbd.', '.dwbcd.', '.dwbbd.', '..dbd..', '..dwd..', '..dbd..', '...d...', '...d...'], { d: '#1c2f8a', w: '#ffffff', b: '#58b0ff', c: '#3464d8' }),
  anvil: () => sprite(['dddddddddddddddddd', 'dwwggggggggggggggd', 'dgggggggggggggggdd', '.ddggggggggggddd..', '....dggggggd......', '.....dgggsd.......', '.....dggssd.......', '....dggggssd......', '..ddggggggssdd....', '..dgggggggsssd....', '..dddddddddddd....'], { d: '#14141e', w: '#f0f4ff', g: '#6a7088', s: '#34384a' }),
  fireball: () => ball(6, 'orange'),
  donut: () => { const c = blob(15, 13, 'pink'); const k = document.createElement('canvas'); k.width = 15; k.height = 13; const g = k.getContext('2d'); g.drawImage(blob(15, 13, 'brown'), 0, 0); g.drawImage(c, 1, 0, 13, 10); g.fillStyle = '#4e2818'; g.fillRect(5, 4, 5, 3); g.fillStyle = '#ffe04a'; g.fillRect(3, 3, 2, 1); g.fillRect(10, 7, 2, 1); g.fillStyle = '#58f0e0'; g.fillRect(9, 2, 2, 1); g.fillRect(4, 8, 2, 1); return k; },
  burger: () => sprite(['....dddddddd....', '..ddbbwbbwbbdd..', '.dbbwbbbbbbwbbd.', '.dbbbbbwbbbbbbd.', 'dggggggggggggggd', 'drrrrrrrrrrrrrrd', 'dkkkkkkkkkkkkkkd', 'dyyyykkyyyyykkyd', '.dbbbbbbbbbbbbd.', '..dddddddddddd..'], { d: '#24100c', b: '#e0a050', w: '#fff0a8', g: '#7ae05a', r: '#ff6a4d', k: '#6a3418', y: '#ffe04a' }),
  star: () => sprite(['......d......', '.....dyd.....', '.....dyd.....', 'ddddddyyddddd', 'dywyyyyyyyyyd', '.dyyyyyyyyyd.', '..dyyyyyyyd..', '..dyyyyyyyd..', '.dyyyydyyyyd.', '.dyydd.ddyyd.', '.ddd.....ddd.'], { d: '#a86c10', y: '#ffe04a', w: '#ffffff' }),
  heart: () => sprite(['.ddd...ddd.', 'dwrrd.drrrd', 'dwrrrdrrrrd', 'drrrrrrrrrd', 'drrrrrrrrrd', '.drrrrrrrd.', '..drrrrrd..', '...drrrd...', '....drd....', '.....d.....'], { d: '#7a1230', r: '#ff4a6a', w: '#ffd0e0' }),
}[kind]()));

const backdrop = memo(() => {
  const c = gradient(W, H, ['#1a1048', '#3a1c78', '#7a3098', '#d85a90', '#ffa07a']);
  const g = c.getContext('2d');
  stars(g, W, 90, 60, ['#fff', '#cc94ff', '#8a6ad0']);
  g.drawImage(ball(22, 'yellow'), 246, 24);
  for (let i = 0; i < 11; i++) { // sleeping town
    const h = 26 + (i * 37) % 44, x = i * 31 - 8;
    g.fillStyle = i % 2 ? '#3a1458' : '#2c1048'; g.fillRect(x, GROUND - h, 28, h);
    g.fillStyle = '#ffd07a';
    for (let k = 0; k < 8; k++) if ((i * 5 + k * 3) % 4 === 0) g.fillRect(x + 5 + k % 2 * 12, GROUND - h + 6 + (k >> 1) * 9, 4, 4);
  }
  return c;
});

export class Chonk extends Game {
  startRound() {
    this.x = W / 2;
    this.vx = 0;
    this.items = [];
    this.fed = this.rules === 'villain' ? 400 : 0; // points that count toward size
    this.w = this.bodyWidth;
    this.safe = 1.2;
    this.star = 0;
    this.time = 0;
    this.spawn = 0.8;
    this.snack = 1;
    this.energy = 4;
    this.cpu = { think: 0, to: W / 2 };
    this.lane = [rand(0, 6), rand(0, 6)];
    this.cursor ??= new Cursor(W / 2, 20);
    this.hp = 3; // the CPU chonk's hearts in villain rules
    this.survivedText = 'CHONK SURVIVED!';
    if (this.rules === 'villain') this.timer = 40;
  }

  /** Grows fast at first, then levels off: huge, but never wall to wall. */
  get bodyWidth() { return 18 + 94 * (1 - Math.exp(-this.fed / 2200)); }
  get h() { return this.w * 0.78; }
  get fallSpeed() { return this.rules === 'villain' ? Math.min(165, 104 + this.level * 6) : Math.min(215, 66 + this.level * 11); }

  update(dt, input) {
    this.time += dt;
    this.safe -= dt;
    this.star = Math.max(0, this.star - dt);
    this.w = lerp(this.w, this.bodyWidth, 0.1);
    this.walk(dt, this.heroHuman ? this.humanWalk(input) : this.cpuWalk(dt));
    if (this.villainHuman) this.humanVillain(dt, input); else this.cpuVillain(dt);
    this.dropSnacks(dt);
    this.moveItems(dt);
    if (this.rules === 'hero' && this.time > this.level * 13) { this.level++; this.sfx('tick'); }
  }

  // --- chonk ---------------------------------------------------------------
  humanWalk(input) {
    const d = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
    if (d) { this.follow = false; return d; }
    if (input.ptr.moved || input.ptr.down) this.follow = true;
    return this.follow ? clamp((input.ptr.x - this.x) / 8, -1, 1) : 0;
  }

  walk(dt, dir) {
    this.vx = lerp(this.vx, dir * SPEED, 1 - Math.exp(-16 * dt)); // a touch of weight
    this.x = clamp(this.x + this.vx * dt, this.w / 2, W - this.w / 2);
  }

  /** Scores a row of spots by the danger met on the way there, plus snacks. */
  cpuWalk(dt) {
    const skill = this.rules === 'villain' ? this.skill : 0.8;
    this.cpu.think -= dt;
    if (this.cpu.think <= 0) {
      this.cpu.think = lerp(0.26, 0.07, skill);
      const seen = this.items.filter((o) => o.age > lerp(0.45, 0.1, skill));
      let best = Infinity;
      for (let to = this.w / 2; to <= W - this.w / 2; to += 8) {
        let cost = Math.abs(to - this.x) * 0.03 + Math.abs(to - W / 2) * 0.01;
        for (const o of seen) {
          const t = (GROUND - this.h * 0.6 - o.y) / o.vy;
          if (t < -0.25) continue;
          const me = this.x + clamp(to - this.x, -SPEED * Math.max(0, t), SPEED * Math.max(0, t));
          const gap = Math.abs(o.x + o.vx * Math.max(0, t) - me) - this.w / 2 - o.r;
          if (HAZARDS[o.kind]) { if (gap < 5 && !this.star) cost += 90 / (0.4 + Math.max(0, t)); }
          else if (gap < 0) cost -= lerp(26, 14, skill) / (0.5 + Math.max(0, t));
        }
        if (cost < best) { best = cost; this.cpu.to = to; }
      }
      this.cpu.to += wobble() * lerp(16, 2, skill);
    }
    return clamp((this.cpu.to - this.x) / 8, -1, 1);
  }

  // --- the sky -------------------------------------------------------------
  drop(kind, x, vx = 0) {
    const h = HAZARDS[kind];
    this.items.push({ kind, x, y: -8, vx, vy: h ? this.fallSpeed * h.v : 62 + this.level * 3, r: (h ?? SNACKS[kind]).r, age: 0 });
  }

  /**
   * A moving safe lane, always wide enough for the current body and slower than
   * the player. CPU hazards that would land in it are cancelled, so there is
   * always a way through no matter how big you get.
   */
  laneAt(t) {
    const swing = (W - this.w - 34) / 2;
    return W / 2 + swing * (0.7 * Math.sin(t * 0.31 + this.lane[0]) + 0.3 * Math.sin(t * 0.83 + this.lane[1]));
  }

  blocksLane(kind, x, vx) {
    const h = HAZARDS[kind], vy = this.fallSpeed * h.v;
    return [GROUND - this.h, GROUND].some((y) => {
      const t = (y + 8) / vy;
      return Math.abs(x + vx * t - this.laneAt(this.time + t)) < this.w / 2 + h.r + 10;
    });
  }

  cpuVillain(dt) {
    this.spawn -= dt;
    if (this.spawn > 0) return;
    if (this.rules === 'villain') { this.spawn = 0.62; this.drop('icicle', clamp(this.x + rand(-50, 50), 8, W - 8)); return; }
    this.spawn = Math.max(0.17, 0.85 * 0.87 ** (this.level - 1)) * rand(0.7, 1.3);
    const kind = pick(['icicle', 'icicle', ...(this.level >= 2 ? ['anvil'] : []), ...(this.level >= 4 ? ['fireball', 'fireball'] : [])]);
    let x = rand(8, W - 8), vx = 0;
    if (kind === 'fireball') { // aimed, from the side
      const time = GROUND / (this.fallSpeed * HAZARDS.fireball.v);
      vx = clamp((this.x - x) / time, -70, 70);
    } else if (chance(0.4)) x = clamp(this.x + rand(-1, 1) * (this.w / 2 + 20), 8, W - 8);
    if (!this.blocksLane(kind, x, vx)) this.drop(kind, x, vx);
  }

  dropSnacks(dt) {
    this.snack -= dt;
    if (this.snack > 0) return;
    this.snack = this.rules === 'villain' ? 1.9 : rand(1, 1.9);
    const roll = Math.random();
    this.drop(roll < 0.05 && this.rules === 'hero' ? 'star' : roll < 0.1 && this.rules === 'hero' ? 'heart' : roll < 0.4 ? 'burger' : 'donut', randInt(14, W - 14));
  }

  humanVillain(dt, input) {
    this.energy = Math.min(MAX_ENERGY, this.energy + 1.6 * dt);
    this.cursor.update(dt, input, { speed: 220 });
    const bait = input.pressed.b || input.ptr.alt;
    const { shot } = this.cursor;
    if (!shot && !bait) return;
    if (this.energy < 1) { this.sfx('deny'); return; }
    this.energy -= 1;
    if (bait) this.drop('burger', clamp(this.cursor.x, 8, W - 8));
    else this.drop(Math.abs(shot.x1 - shot.x0) < 8 ? 'anvil' : 'fireball', shot.x0, this.slant(shot));
    this.sfx('launch');
  }

  /** Sideways speed for a dragged throw; a plain click drops straight down. */
  slant({ x0, x1 }) { return Math.abs(x1 - x0) < 8 ? 0 : clamp((x1 - x0) * 1.3, -110, 110); }

  // --- contact -------------------------------------------------------------
  moveItems(dt) {
    this.items = this.items.filter((o) => {
      o.age += dt;
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < o.r || o.x > W - o.r) o.vx *= -1;
      const hazard = HAZARDS[o.kind];
      // Ellipse test. Hazards must overlap properly; snacks are generous.
      const grace = hazard ? -2 : 4;
      const nx = (o.x - this.x) / (this.w / 2 + o.r + grace), ny = (o.y - GROUND + this.h / 2) / (this.h / 2 + o.r + grace);
      if (nx * nx + ny * ny < 1) {
        if (!hazard) { this.eat(o); return false; }
        if (this.star) { this.addScore(25, o.x, o.y); this.fx.burst(o.x, o.y, ['#ffe04a', '#fff'], 12); this.sfx('boom'); return false; }
        if (this.safe <= 0) { this.hurt(o); return false; }
      }
      if (o.y < GROUND - o.r) return true;
      this.fx.burst(o.x, GROUND - 2, hazard ? ['#fff', '#d0f4ff', '#aab0c4'] : ['#f0cc90', '#ff94c4'], 6, 45);
      return false;
    });
  }

  eat(o) {
    const { points } = SNACKS[o.kind];
    this.fed += this.rules === 'villain' ? points * 2.5 : points;
    if (this.rules === 'hero') this.addScore(points, o.x, GROUND - this.h - 12);
    if (o.kind === 'star') this.star = 3.5;
    if (o.kind === 'heart') this.lives = Math.min(5, this.lives + 1);
    this.chomp = this.clock + 0.25;
    this.fx.burst(o.x, o.y, ['#ff94c4', '#ffe04a', '#fff'], 8, 50);
    this.sfx(o.kind === 'star' || o.kind === 'heart' ? 'power' : 'eat');
  }

  hurt(o) {
    this.safe = 1.4;
    this.fx.burst(o.x, o.y, ['#fff', '#ff6a4d', '#ff94c4'], 26, 100);
    this.fx.shake(5);
    this.sfx('splat');
    if (this.rules === 'villain') {
      this.addScore(150, this.x, GROUND - this.h - 12);
      if (--this.hp <= 0) this.roundWon('CHONK BONKED!');
    } else if (--this.lives <= 0) this.end(`FINAL WEIGHT: ${Math.round(this.w * this.w / 12)} KG`);
  }

  render(g) {
    g.drawImage(backdrop(), 0, 0);
    g.fillStyle = '#24100c'; g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = '#cc7cff'; g.fillRect(0, GROUND, W, 2);
    g.fillStyle = '#4a1c80'; for (let x = 0; x < W; x += 16) g.fillRect(x, GROUND + 4, 8, 3);
    for (const o of this.items) this.drawItem(g, o);
    if (this.safe <= 0 || this.clock * 12 % 2 < 1 || this.banner) this.drawChonk(g);
    if (this.rules === 'villain') for (let i = 0; i < this.hp; i++) stamp(g, art('heart'), 310 - i * 13, 10);
    if (!this.villainHuman) return;
    drawEnergy(g, this.energy, MAX_ENERGY);
    const { x, y, drag } = this.cursor, color = this.energy >= 1 ? '#ffe04a' : '#7a1230';
    const shot = { x0: drag?.x ?? x, x1: x };
    const reach = GROUND / (this.fallSpeed * (this.slant(shot) ? HAZARDS.fireball.v : HAZARDS.anvil.v));
    line(g, shot.x0, 0, shot.x0 + this.slant(shot) * reach, GROUND, color, 4);
    ring(g, x, y, 3, '#fff');
  }

  drawItem(g, o) {
    if (o.kind === 'fireball') {
      for (let i = 3; i > 0; i--) stamp(g, ball(6 - i, 'red'), o.x - o.vx * i * 0.035 + Math.sin(this.clock * 30 + i), o.y - o.vy * i * 0.035);
    }
    const bob = SNACKS[o.kind] ? Math.sin(this.clock * 7 + o.x) * 1.5 : 0;
    stamp(g, art(o.kind), o.x + bob, o.y);
  }

  drawChonk(g) {
    const squash = Math.sin(this.clock * (5 + Math.abs(this.vx) / 20)) * 0.035;
    const w = Math.round(this.w * (1 + squash) / 2) * 2, h = Math.round(this.h * (1 - squash) / 2) * 2;
    const x = Math.round(this.x), top = GROUND - h, s = Math.max(1, w / 26);
    const ramp = this.star ? pick(['yellow', 'teal', 'pink', 'green']) : 'pink';
    const foot = blob(Math.round(w * 0.3), Math.max(4, Math.round(h * 0.2)), 'purple');
    const stride = Math.abs(this.vx) > 20 ? Math.round(Math.sin(this.clock * 22) * s) : 0;
    g.drawImage(blob(Math.round(w * 0.26), Math.round(h * 0.42), ramp), Math.round(x - w * 0.4), Math.round(top - h * 0.06));
    g.drawImage(blob(Math.round(w * 0.26), Math.round(h * 0.42), ramp), Math.round(x + w * 0.14), Math.round(top - h * 0.06));
    g.drawImage(blob(w, h, ramp), x - w / 2, top);
    g.drawImage(foot, Math.round(x - w * 0.36), GROUND - foot.height + 1 - Math.max(0, stride));
    g.drawImage(foot, Math.round(x + w * 0.06), GROUND - foot.height + 1 - Math.max(0, -stride));
    const look = clamp(this.vx / 60, -1, 1) * s * 1.5, eye = Math.round(4 * s), px = Math.max(1, Math.round(s * 2));
    for (const side of [-1, 1]) {
      const ex = Math.round(x + side * w * 0.17 + look), ey = Math.round(top + h * 0.32);
      g.fillStyle = '#fff'; g.fillRect(ex - (eye >> 1), ey, eye, eye);
      g.fillStyle = '#1e0a3c'; g.fillRect(Math.round(ex - px / 2 + look * 0.5), ey + 1, px, Math.max(2, eye - 2));
    }
    const open = this.clock < (this.chomp ?? 0);
    const mw = Math.round(w * (open ? 0.24 : 0.16));
    g.fillStyle = '#5a0c34'; g.fillRect(Math.round(x + look - mw / 2), Math.round(top + h * 0.6), mw, Math.max(1, Math.round(h * (open ? 0.17 : 0.05))));
  }
}
