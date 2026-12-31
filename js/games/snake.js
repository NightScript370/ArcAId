// SNAKE. Hero: steer the snake. Villain: place apples so the snake traps itself.
import { Game, W, H } from '../core/game.js';
import { Cursor } from '../core/input.js';
import { ball, memo, plot, dither, rock, stamp } from '../core/gfx.js';
import { chance, clamp, lerp, pick, randInt, shuffle } from '../core/util.js';

const CELL = 16, COLS = W / CELL, ROWS = H / CELL;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const key = (x, y) => y * COLS + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

const lawn = memo(() => plot(W, H, (x, y) => {
  const tile = ((x >> 4) + (y >> 4)) % 2;
  const tuft = (x * 7 + y * 13 + (x >> 4) * 5) % 37 === 0;
  return dither(['#0a2a30', '#10404a', '#185a50', '#227048'], (tile ? 0.42 : 0.6) + (tuft ? 0.3 : 0), x, y, 0.5);
}));

export class Snake extends Game {
  startRound() {
    this.snake = [];
    for (let i = 0; i < 4; i++) this.snake.push({ x: 6 - i, y: 7 });
    this.prevTail = { x: 2, y: 7 };
    this.dir = DIRS.right;
    this.turns = [];
    this.grow = 0;
    this.eaten = 0;
    this.move = 0; // 0..1 progress to the next cell
    this.apples = [];
    this.rocks = [];
    this.cooldown = 0.4;
    this.careful = false;
    this.cursor ??= new Cursor(W / 2 + 8, H / 2 + 8);
    this.showLives = this.rules === 'villain';
    this.survivedText = 'SNAKE SURVIVED!';
    if (this.rules === 'villain') this.timer = 45;
  }

  get speed() {
    return this.rules === 'villain' ? Math.min(12, 8 + this.level * 0.4) : Math.min(13, 5.5 + this.level * 0.6);
  }

  update(dt, input) {
    if (this.heroHuman) this.steer(input);
    if (this.villainHuman) this.humanVillain(dt, input); else this.cpuVillain(dt);
    this.move += this.speed * dt;
    if (this.move >= 1) { this.move -= 1; this.advance(); }
  }

  // --- the snake -----------------------------------------------------------
  steer(input) {
    let want = Object.keys(DIRS).filter((d) => input.pressed[d]);
    if (input.ptr.pressed) { // tap or click: turn toward the pointer
      const h = this.snake[0];
      const dx = input.ptr.x - (h.x * CELL + 8), dy = input.ptr.y - (h.y * CELL + 8);
      const last = this.turns.at(-1) ?? this.dir;
      want = [last[0] ? (dy < 0 ? 'up' : 'down') : (dx < 0 ? 'left' : 'right')];
    }
    for (const w of want) {
      const last = this.turns.at(-1) ?? this.dir;
      const d = DIRS[w];
      const straight = d[0] === last[0] && d[1] === last[1];
      const reverse = d[0] === -last[0] && d[1] === -last[1];
      if (!straight && !reverse && this.turns.length < 2) this.turns.push(d);
    }
  }

  /** Solid cells for the next move. The tail counts as free if it will move. */
  solid() {
    const s = new Set(this.rocks.map((r) => key(r.x, r.y)));
    const n = this.snake.length - (this.grow > 0 ? 0 : 1);
    for (let i = 0; i < n; i++) s.add(key(this.snake[i].x, this.snake[i].y));
    return s;
  }

  advance() {
    this.dir = this.heroHuman ? this.turns.shift() ?? this.dir : this.think();
    const x = this.snake[0].x + this.dir[0], y = this.snake[0].y + this.dir[1];
    if (!inside(x, y) || this.solid().has(key(x, y))) { this.crash(); return; }
    this.snake.unshift({ x, y });
    if (this.grow > 0) { this.grow--; this.prevTail = { ...this.snake.at(-1) }; } else this.prevTail = this.snake.pop();
    const i = this.apples.findIndex((a) => a.x === x && a.y === y);
    if (i >= 0) this.eat(i);
  }

  eat(i) {
    const { x, y } = this.apples[i];
    this.apples.splice(i, 1);
    this.eaten++;
    this.careful = chance(lerp(0.12, 0.88, this.skill)); // CPU re-rolls its focus per apple
    this.fx.burst(x * CELL + 8, y * CELL + 8, ['#ff6a4d', '#ffd0a0', '#7ae05a'], 12);
    this.sfx('eat');
    if (this.rules === 'villain') { this.grow += 2; return; }
    this.grow += 2;
    this.addScore(50 + this.level * 10, x * CELL + 8, y * CELL);
    if (this.eaten % 5 === 0) {
      this.level++;
      this.sfx('power');
      if (this.level >= 3 && this.rocks.length < 12) this.addRock();
    }
  }

  crash() {
    for (const s of this.snake) this.fx.burst(s.x * CELL + 8, s.y * CELL + 8, ['#7ae05a', '#28a048', '#e0ffa8'], 4);
    this.fx.shake(5);
    this.sfx('bigboom');
    if (this.rules === 'villain') this.roundWon('SNAKE CRASHED!');
    else this.end('THE SNAKE CRASHED');
  }

  // --- CPU snake: shortest path, plus a "will I be trapped?" check --------
  think() {
    const solid = this.solid();
    const head = this.snake[0];
    const open = Object.values(DIRS).filter(([dx, dy]) =>
      inside(head.x + dx, head.y + dy) && !solid.has(key(head.x + dx, head.y + dy)));
    if (!open.length) return this.dir;
    const route = this.path(head, solid);
    const room = (d) => this.region(head.x + d[0], head.y + d[1], solid).size;
    if (route && (!this.careful || this.escapes(head, route, solid))) return route;
    if (this.careful) { // stall by taking the longest way round that stays safe
      const safe = open.filter((d) => this.escapes(head, d, solid));
      const tail = this.snake.at(-1), far = (d) => Math.abs(head.x + d[0] - tail.x) + Math.abs(head.y + d[1] - tail.y);
      if (safe.length) return safe.sort((a, b) => far(b) - far(a))[0];
    }
    const best = Math.max(...open.map(room));
    const roomy = open.filter((d) => room(d) === best);
    return roomy.includes(this.dir) && !chance(0.08) ? this.dir : pick(roomy);
  }

  /** After stepping `d`, can the head still follow its own tail out? */
  escapes(head, d, solid) {
    const tail = this.snake.at(-1), reach = this.region(head.x + d[0], head.y + d[1], solid);
    return Object.values(DIRS).some(([dx, dy]) => inside(tail.x + dx, tail.y + dy) && reach.has(key(tail.x + dx, tail.y + dy)));
  }

  /** Breadth-first search; returns the first step toward the nearest apple. */
  path(from, solid) {
    const goals = new Set(this.apples.map((a) => key(a.x, a.y)));
    const seen = new Set([key(from.x, from.y)]);
    const queue = [{ x: from.x, y: from.y, first: null }];
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      if (c.first && goals.has(key(c.x, c.y))) return c.first;
      for (const d of Object.values(DIRS)) {
        const x = c.x + d[0], y = c.y + d[1], k = key(x, y);
        if (!inside(x, y) || solid.has(k) || seen.has(k)) continue;
        seen.add(k);
        queue.push({ x, y, first: c.first ?? d });
      }
    }
    return null;
  }

  /** All cells reachable from a point. */
  region(x, y, solid) {
    const seen = new Set([key(x, y)]);
    const queue = [[x, y]];
    for (let i = 0; i < queue.length; i++) {
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = queue[i][0] + dx, ny = queue[i][1] + dy, k = key(nx, ny);
        if (inside(nx, ny) && !solid.has(k) && !seen.has(k)) { seen.add(k); queue.push([nx, ny]); }
      }
    }
    return seen;
  }

  // --- the apples ----------------------------------------------------------
  canPlace(x, y) {
    const h = this.snake[0];
    return this.cooldown <= 0 && this.apples.length < 3 && inside(x, y)
      && Math.abs(x - h.x) + Math.abs(y - h.y) > 3
      && ![...this.snake, ...this.apples, ...this.rocks].some((c) => c.x === x && c.y === y);
  }

  place(x, y) {
    this.apples.push({ x, y });
    this.cooldown = 0.7;
    this.sfx('place');
  }

  humanVillain(dt, input) {
    this.cooldown -= dt;
    this.cursor.update(dt, input, { step: CELL, speed: 180 });
    if (!input.pressed.a && !input.ptr.pressed) return;
    const x = Math.floor(this.cursor.x / CELL), y = Math.floor(this.cursor.y / CELL);
    if (this.canPlace(x, y)) this.place(x, y); else this.sfx('deny');
  }

  /** Samples legal cells and picks a nastier one as the level climbs. */
  cpuVillain(dt) {
    this.cooldown -= dt;
    if (this.cooldown > 0 || this.apples.length >= (this.rules === 'villain' ? 3 : 1)) return;
    const h = this.snake[0], solid = this.solid();
    const reach = [...this.region(h.x, h.y, solid)].map((k) => ({ x: k % COLS, y: Math.floor(k / COLS) }));
    const legal = shuffle(reach.filter((c) => this.canPlace(c.x, c.y))).slice(0, 14);
    if (!legal.length) return;
    const nasty = (c) => Math.abs(c.x - h.x) + Math.abs(c.y - h.y)
      + 5 * Object.values(DIRS).filter(([dx, dy]) => !inside(c.x + dx, c.y + dy) || solid.has(key(c.x + dx, c.y + dy))).length;
    legal.sort((a, b) => nasty(a) - nasty(b));
    const c = legal[Math.round((legal.length - 1) * clamp(this.skill, 0, 0.9))];
    this.place(c.x, c.y);
  }

  /** Rocks never touch each other or a wall, so they cannot make dead ends. */
  addRock() {
    for (let tries = 0; tries < 60; tries++) {
      const x = randInt(2, COLS - 3), y = randInt(2, ROWS - 3), h = this.snake[0];
      const near = (c, d) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) < d;
      if (near(h, 5) || this.rocks.some((r) => near(r, 2)) || this.apples.some((a) => near(a, 2))) continue;
      if (this.snake.some((s) => s.x === x && s.y === y)) continue;
      this.rocks.push({ x, y });
      return;
    }
  }

  render(g) {
    g.drawImage(lawn(), 0, 0);
    for (const r of this.rocks) stamp(g, rock(7, r.x * 3 + r.y, 'gray'), r.x * CELL + 8, r.y * CELL + 8);
    for (const a of this.apples) {
      const x = a.x * CELL + 8, y = a.y * CELL + 9 + Math.round(Math.sin(this.clock * 6 + a.x));
      g.fillStyle = '#08202a'; g.fillRect(x - 5, a.y * CELL + 14, 10, 1);
      stamp(g, ball(6, 'red'), x, y);
      g.fillStyle = '#8a5030'; g.fillRect(x, y - 8, 1, 3);
      g.fillStyle = '#7ae05a'; g.fillRect(x + 1, y - 8, 3, 2);
    }

    // Slide every segment between its last cell and the next one.
    const at = this.snake.map((s, i) => {
      const from = this.snake[i + 1] ?? this.prevTail;
      return { x: lerp(from.x, s.x, this.move) * CELL + 8, y: lerp(from.y, s.y, this.move) * CELL + 8 };
    });
    for (let i = at.length - 1; i >= 0; i--) {
      const r = i > at.length - 3 ? 5 : 7;
      const ramp = Math.floor(i / 2) % 2 ? 'green' : 'teal';
      if (at[i + 1]) stamp(g, ball(r, ramp), (at[i].x + at[i + 1].x) / 2, (at[i].y + at[i + 1].y) / 2);
      stamp(g, ball(i === 0 ? 8 : r, i === 0 ? 'green' : ramp), at[i].x, at[i].y);
    }
    const [dx, dy] = this.dir;
    for (const side of [-1, 1]) {
      const ex = Math.round(at[0].x + dx * 3 + dy * side * 4), ey = Math.round(at[0].y + dy * 3 + dx * side * 4);
      g.fillStyle = '#fff'; g.fillRect(ex - 2, ey - 2, 4, 4);
      g.fillStyle = '#14141e'; g.fillRect(ex - 1 + dx, ey - 1 + dy, 2, 2);
    }

    if (this.villainHuman) {
      const x = Math.floor(this.cursor.x / CELL), y = Math.floor(this.cursor.y / CELL);
      g.strokeStyle = this.canPlace(x, y) ? '#e0ffa8' : '#ff6a4d';
      g.lineWidth = 1;
      g.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
      for (let i = 0; i < 3 - this.apples.length; i++) stamp(g, ball(4, 'red'), 8 + i * 10, 8);
    }
  }
}
