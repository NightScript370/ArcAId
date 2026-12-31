// BREAKOUT. Hero: classic wall-smashing. Villain rules: a duel - the wall sits
// mid-screen and the CPU guards the far side.
import { Game, W, H } from '../core/game.js';
import { ball, bevel, gradient, memo, stamp, stars } from '../core/gfx.js';
import { clamp, chance, lerp, pick, rand, wobble } from '../core/util.js';
import { text } from '../core/font.js';

const BW = 30, BH = 10, COLS = 10, LEFT = 10, R = 3;
const COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];
const POWERS = { W: 'blue', M: 'pink', S: 'green', '+': 'red' };
const LAYOUTS = [
  () => true,
  (c, r) => (c + r) % 2 === 0,
  (c, r) => r < 6 && c >= r - 1 && c <= 10 - r,
  (c) => c % 3 !== 2,
  (c, r) => Math.abs(c - 4.5) + Math.abs(r - 2.5) < 4.6,
  (c, r) => r % 2 === 0 || c === 0 || c === 9,
];

const backdrop = memo((duel) => {
  const c = gradient(W, H, duel ? ['#2a0a34', '#120a2c', '#0a0a24', '#0a1a3c'] : ['#1a0a3c', '#241056', '#141048', '#0a0a24']);
  const g = c.getContext('2d');
  stars(g, W, H, 90, ['#4a3c8a', '#6a5cc0', '#34306a']);
  g.fillStyle = '#ffffff0a';
  for (let x = 0; x < W; x += 20) g.fillRect(x, 0, 1, H);
  for (let y = 4; y < H; y += 20) g.fillRect(0, y, W, 1);
  return c;
});

export class Breakout extends Game {
  get duel() { return this.rules === 'villain'; }
  get ballSpeed() { return Math.min(215, (this.duel ? 118 : 125) + this.level * 9); }

  startRound() {
    this.paddles = [{ x: W / 2, y: H - 14, w: 44, dir: -1, human: this.heroHuman || this.villainHuman, vx: 0 }];
    if (this.duel) this.paddles.push({ x: W / 2, y: 14, w: 44, dir: 1, human: false, vx: 0 });
    this.cpuLives = 3;
    this.drops = [];
    this.balls = [];
    this.wide = this.slow = 0;
    this.buildWall();
    this.serve(this.paddles[0]);
    if (this.duel && this.level >= 2) this.serve(this.paddles[1]);
  }

  buildWall() {
    this.bricks = [];
    const rows = this.duel ? 4 : Math.min(8, 4 + Math.floor(this.level / 2));
    const layout = this.duel ? LAYOUTS[this.level % 2] : LAYOUTS[(this.level - 1) % LAYOUTS.length];
    const top = this.duel ? H / 2 - rows * BH / 2 : 28;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!layout(c, r)) continue;
        const tough = !this.duel && this.level >= 3 && r < Math.min(3, this.level - 2);
        this.bricks.push({ x: LEFT + c * BW, y: top + r * BH, hp: tough ? 2 : 1, tough, ramp: COLORS[r % 8] });
      }
    }
  }

  serve(paddle) { this.balls.push({ x: paddle.x, y: paddle.y + paddle.dir * 9, vx: 0, vy: 0, stuck: 1.6, owner: paddle, last: paddle, heat: 1 }); }

  update(dt, input) {
    this.wide = Math.max(0, this.wide - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.paddles[0].w = lerp(this.paddles[0].w, this.wide ? 68 : 44, 0.2);
    for (const p of this.paddles) p.human ? this.humanPaddle(p, dt, input) : this.cpuPaddle(p, dt);
    for (const b of [...this.balls]) this.moveBall(b, dt, input);
    this.moveDrops(dt);
    if (this.duel) this.checkDuel(); else this.checkClassic();
  }

  movePaddle(p, x, dt, speed) {
    const to = clamp(x, p.w / 2 + 2, W - p.w / 2 - 2);
    const step = clamp(to - p.x, -speed * dt, speed * dt);
    p.x += step;
    p.vx = step / dt;
  }

  humanPaddle(p, dt, input) {
    const dir = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
    if (dir) { this.movePaddle(p, p.x + dir * 99, dt, 230); p.mouse = null; return; }
    if (input.ptr.moved) p.mouse = input.ptr.x;
    this.movePaddle(p, p.mouse ?? p.x, dt, 420);
  }

  /** Predicts wall bounces, but with a speed limit and an aiming error. */
  cpuPaddle(p, dt) {
    const skill = p.skill ?? (this.duel ? this.skill : 0.75);
    const coming = this.balls.filter((b) => !b.stuck && b.vy * p.dir < 0)
      .sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0];
    let target = W / 2;
    if (coming) {
      if (coming.seenBy !== p) { coming.seenBy = p; coming.guess = wobble() * lerp(38, 15, skill); }
      const x = coming.x + coming.vx * Math.abs((p.y - coming.y) / coming.vy);
      const span = W - R * 2, m = (((x - R) % (span * 2)) + span * 2) % (span * 2); // unfold wall bounces
      target = R + (m > span ? span * 2 - m : m) + coming.guess;
    }
    if (Math.abs(target - p.x) > 3) this.movePaddle(p, target, dt, lerp(100, 185, skill)); else p.vx = 0;
  }

  moveBall(b, dt, input) {
    if (b.stuck) {
      b.x = b.owner.x;
      b.y = b.owner.y + b.owner.dir * 9;
      const waits = b.owner.human;
      if (!waits) b.stuck = Math.max(0, b.stuck - dt);
      if (waits ? input.pressed.a || input.ptr.pressed : b.stuck === 0) {
        b.stuck = 0;
        const a = rand(-0.6, 0.6);
        b.vx = Math.sin(a); b.vy = Math.cos(a) * b.owner.dir;
        this.sfx('paddle');
      }
      return;
    }
    b.seenBy = b.vy * (b.seenBy?.dir ?? 0) < 0 ? b.seenBy : null;
    const speed = this.ballSpeed * b.heat * (this.slow ? 0.65 : 1);
    const mag = Math.hypot(b.vx, b.vy);
    b.vx *= speed / mag; b.vy *= speed / mag;
    const n = Math.ceil(speed * dt / 2); // small sub-steps so nothing is tunnelled through
    for (let i = 0; i < n; i++) {
      b.x += b.vx * dt / n;
      this.hitBricks(b, 'x');
      b.y += b.vy * dt / n;
      this.hitBricks(b, 'y');
      if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
      if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
      if (!this.duel && b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
      for (const p of this.paddles) this.hitPaddle(b, p);
    }
  }

  hitPaddle(b, p) {
    if (b.vy * p.dir > 0 || Math.abs(b.y - p.y) > R + 4 || Math.abs(b.x - p.x) > p.w / 2 + R) return;
    const a = clamp((b.x - p.x) / (p.w / 2), -1, 1) * 1.05;
    const speed = Math.hypot(b.vx, b.vy);
    b.vx = Math.sin(a) * speed; b.vy = Math.cos(a) * speed * p.dir;
    b.last = p;
    b.heat = Math.min(1.35, b.heat + 0.012);
    this.sfx('paddle');
  }

  hitBricks(b, axis) {
    const i = this.bricks.findIndex((k) => b.x + R > k.x && b.x - R < k.x + BW && b.y + R > k.y && b.y - R < k.y + BH);
    if (i < 0) return;
    const k = this.bricks[i];
    if (axis === 'x') { b.x = b.vx > 0 ? k.x - R : k.x + BW + R; b.vx *= -1; }
    else { b.y = b.vy > 0 ? k.y - R : k.y + BH + R; b.vy *= -1; }
    this.sfx('brick');
    if (--k.hp > 0) return;
    this.bricks.splice(i, 1);
    this.fx.burst(k.x + BW / 2, k.y + BH / 2, ['#fff', '#ffe04a', '#ff94c4'], 9, 60);
    if (b.last === this.paddles[0]) this.score += k.tough ? 40 : 20;
    if (!this.duel && chance(0.13)) this.drops.push({ x: k.x + BW / 2, y: k.y, kind: pick(['W', 'M', 'S', 'W', 'M', 'S', '+']) });
  }

  moveDrops(dt) {
    const p = this.paddles[0];
    this.drops = this.drops.filter((d) => {
      d.y += 55 * dt;
      if (Math.abs(d.y - p.y) > 9 || Math.abs(d.x - p.x) > p.w / 2 + 6) return d.y < H + 8;
      this.sfx('power');
      this.addScore(100, d.x, d.y - 10);
      if (d.kind === 'W') this.wide = 14;
      if (d.kind === 'S') this.slow = 8;
      if (d.kind === '+') this.lives = Math.min(5, this.lives + 1);
      const live = this.balls.find((b) => !b.stuck);
      if (d.kind === 'M' && live) for (const s of [-0.5, 0.5]) {
        this.balls.push({ ...live, vx: live.vx * Math.cos(s) - live.vy * Math.sin(s), vy: live.vx * Math.sin(s) + live.vy * Math.cos(s) });
      }
      return false;
    });
    // Never let a ball settle into an endless sideways bounce.
    for (const b of this.balls) {
      const min = Math.hypot(b.vx, b.vy) * 0.28;
      if (!b.stuck && Math.abs(b.vy) < min) b.vy = min * (b.vy < 0 ? -1 : 1);
    }
  }

  checkClassic() {
    this.balls = this.balls.filter((b) => b.y < H + 6);
    if (!this.bricks.length) {
      this.addScore(500 * this.level);
      this.level++;
      this.sfx('win');
      this.say('WALL SMASHED!', `LEVEL ${this.level}`, 1.8, () => this.startRound());
    } else if (!this.balls.length) {
      this.drops = [];
      this.fx.shake(4);
      if (--this.lives <= 0) this.end('OUT OF BALLS');
      else { this.sfx('lose'); this.serve(this.paddles[0]); }
    }
  }

  checkDuel() {
    for (const b of [...this.balls]) {
      const lost = b.y > H + 6 ? 0 : b.y < -6 ? 1 : -1;
      if (lost < 0) continue;
      this.balls.splice(this.balls.indexOf(b), 1);
      this.fx.shake(4);
      if (lost === 0) {
        if (--this.lives <= 0) { this.end('THE COMPUTER WINS'); return; }
        this.sfx('lose');
      } else {
        this.addScore(250, b.x, 24);
        if (--this.cpuLives <= 0) {
          this.lives = Math.min(5, this.lives + 1);
          this.roundWon('CPU BEATEN!');
          return;
        }
        this.sfx('win');
      }
      this.serve(this.paddles[lost]);
    }
  }

  render(g) {
    g.drawImage(backdrop(this.duel), 0, 0);
    for (const k of this.bricks) {
      bevel(g, k.x, k.y, BW, BH, k.tough ? 'gray' : k.ramp);
      if (k.tough && k.hp === 1) { g.fillStyle = '#14141e'; g.fillRect(k.x + 12, k.y + 2, 1, 4); g.fillRect(k.x + 13, k.y + 5, 5, 1); g.fillRect(k.x + 17, k.y + 5, 1, 4); }
    }
    for (const d of this.drops) {
      bevel(g, Math.round(d.x) - 8, Math.round(d.y) - 5, 16, 11, POWERS[d.kind]);
      text(g, d.kind, Math.round(d.x) - 2, Math.round(d.y) - 3);
    }
    this.paddles.forEach((p, i) => {
      const x = Math.round(p.x - p.w / 2), w = Math.round(p.w);
      bevel(g, x, p.y - 4, w, 8, i ? 'red' : 'teal');
      bevel(g, x, p.y - 4, 7, 8, 'gray');
      bevel(g, x + w - 7, p.y - 4, 7, 8, 'gray');
    });
    for (const b of this.balls) stamp(g, ball(R + 1, b.last === this.paddles[1] ? 'orange' : 'gray'), b.x, b.y);
    if (this.duel) text(g, `CPU ${'*'.repeat(this.cpuLives)}`, 4, 2, { color: '#ff94c4' });
    if (this.balls.some((b) => b.stuck && b.owner.human) && !this.banner) {
      text(g, 'PRESS A TO SERVE', 160, 172, { align: 'center', color: this.clock % 0.8 < 0.5 ? '#fff' : '#6a5cc0' });
    }
  }
}
