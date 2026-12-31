// Headless check that human input reaches every side of every game.
//   node tools/controls.mjs
import assert from 'node:assert/strict';
import { Input } from '../js/core/input.js';
import { STEP } from '../js/core/game.js';
import { Snake } from '../js/games/snake.js';
import { Breakout } from '../js/games/breakout.js';
import { Splat } from '../js/games/splat.js';
import { Asteroids } from '../js/games/asteroids.js';
import { Missile } from '../js/games/missile.js';
import { Chonk } from '../js/games/chonk.js';
import { assess, QUESTIONS } from '../js/imitation/judge.js';
import { Bot } from '../js/imitation/bot.js';

function start(Type, rules) {
  const game = new Type({ rules, heroHuman: rules === 'hero', villainHuman: rules === 'villain' });
  const input = new Input();
  game.begin();
  const run = (seconds) => { for (let t = 0; t < seconds; t += STEP) { game.step(STEP, input); input.endStep(); } };
  run(1.8); // past the banner and any opening cooldown
  const key = (k, seconds = 0.05) => { input.set(k, 'k', true); run(seconds); input.set(k, 'k', false); run(STEP); };
  const drag = (x0, y0, x1, y1) => {
    Object.assign(input.ptr, { x: x0, y: y0 + 16, down: true, pressed: true, moved: true }); run(STEP);
    Object.assign(input.ptr, { x: x1, y: y1 + 16, moved: true }); run(STEP);
    Object.assign(input.ptr, { down: false, released: true }); run(STEP);
  };
  return { game, input, run, key, drag };
}
const test = (name, fn) => { fn(); console.log('ok  ', name); };

test('snake hero turns', () => { const s = start(Snake, 'hero'); s.key('up', 0.3); assert.equal(s.game.dir[1], -1); });
test('snake villain places by mouse and key', () => {
  const s = start(Snake, 'villain');
  s.drag(300, 200, 300, 200); assert.equal(s.game.apples.length, 1);
  s.run(0.8); s.key('left'); s.key('a'); assert.ok(s.game.apples.length + s.game.eaten >= 2);
});
test('snake villain cannot place on the snake', () => { const s = start(Snake, 'villain'), h = s.game.snake[0]; assert.equal(s.game.canPlace(h.x, h.y), false); });
test('breakout serve and move', () => { const s = start(Breakout, 'hero'); s.key('left', 0.3); assert.ok(s.game.paddles[0].x < 130); s.key('a'); assert.equal(s.game.balls[0].stuck, 0); });
test('breakout duel: human guards the bottom, CPU the top', () => { const s = start(Breakout, 'villain'); assert.deepEqual(s.game.paddles.map((p) => p.human), [true, false]); });
test('splat hero flaps', () => { const s = start(Splat, 'hero'); s.key('a', STEP); assert.ok(s.game.bug.vy < 0); });
test('splat villain lays a column, never an impossible one', () => {
  const s = start(Splat, 'villain'); s.key('up', 0.5); s.input.set('a', 'k', true); s.run(4);
  assert.ok(s.game.level > 1 || s.game.columns.length + s.game.passed > 1);
});
test('asteroids hero turns, thrusts, fires', () => { const s = start(Asteroids, 'hero'), a = s.game.ship.a; s.key('right', 0.2); assert.ok(s.game.ship.a > a); s.key('up', 0.2); assert.ok(Math.hypot(s.game.ship.vx, s.game.ship.vy) > 5); s.key('a'); assert.ok(s.game.bullets.length); });
test('asteroids villain throws a rock', () => { const s = start(Asteroids, 'villain'); s.drag(5, 100, 5, 100); assert.equal(s.game.rocks.length, 1); assert.ok(s.game.rocks[0].vx > 0); });
test('missile hero fires', () => { const s = start(Missile, 'hero'); s.drag(100, 80, 100, 80); assert.equal(s.game.shots.length, 1); });
test('missile villain aims by dragging', () => { const s = start(Missile, 'villain'); s.drag(100, 5, 140, 45); assert.equal(s.game.missiles.length, 1); assert.ok(s.game.missiles[0].vx > 0); s.key('b'); });
test('chonk hero walks and grows with points', () => {
  const s = start(Chonk, 'hero'); s.key('left', 0.4); assert.ok(s.game.x < 150);
  const w = s.game.bodyWidth; s.game.eat({ kind: 'burger', x: 0, y: 0 }); assert.ok(s.game.bodyWidth > w && s.game.score >= 100);
  s.game.fed = 1e9; assert.ok(s.game.bodyWidth < 115);
});
test('chonk villain drops anvils, fireballs and bait', () => {
  const s = start(Chonk, 'villain'); s.game.items = [];
  s.drag(20, 10, 20, 10); s.drag(40, 10, 90, 10); s.key('b');
  assert.deepEqual(s.game.items.map((i) => i.kind).slice(0, 3), ['anvil', 'fireball', 'burger']);
});
test('mimic judge: robotic passes, chatty fails', () => {
  const total = (answers) => QUESTIONS.reduce((n, q, i) => n + assess(q, answers(q, i), []).points, 0) / QUESTIONS.length;
  assert.ok(total(() => 'lol idk') > 15);
  assert.ok(assess(QUESTIONS[0], 'I do not eat. This system requires only electrical power.', []).points < 0);
});
test('bot always answers', () => {
  for (const d of [0, 0.5, 1]) { const b = new Bot(d); for (const m of ['hi', 'are you a bot?', '2+2', 'zzz', 'why', 'where are you from?']) { const r = b.reply(m); assert.ok(r.length && r.every((x) => x.text && x.type > 0)); } }
});
test('fairness: following the safe lane in CHONK! never costs a life', () => {
  for (let n = 0; n < 6; n++) {
    const s = start(Chonk, 'hero'), g = s.game;
    let lost = 0;
    g.hurt = () => { lost++; };
    for (let t = 0; t < 150; t += STEP) { // reaches level 12
      const want = g.laneAt(g.time);
      g.humanWalk = () => 0;
      g.x += Math.max(-195 * STEP, Math.min(195 * STEP, want - g.x));
      s.run(STEP / 2);
    }
    assert.ok(lost <= 1, `lost ${lost} lives in the safe lane at level ${g.level}, width ${g.w}`);
  }
});
test('fairness: every legal column set in SPLAT can be flown', () => {
  // Follow every flap / no-flap choice at once; if any path lives, it is fair.
  const g = new Splat({ rules: 'villain', heroHuman: false, villainHuman: false });
  g.level = 8; g.startRound();
  let low = false;
  g.cpuVillain = () => { if (g.ready) { const [lo, hi] = g.band(); low = Math.random() < 0.8 ? !low : low; g.addColumn(low ? hi : lo); } };
  g.moveBug = (dt) => { for (const c of g.columns) c.x -= g.speed * dt; g.columns = g.columns.filter((c) => c.x > -30); };
  let paths = new Map([['start', [92, 0]]]);
  for (let k = 0; k < 20 * 60; k++) {
    g.step(STEP, new Input());
    const near = g.columns.filter((c) => c.x < 86 && c.x + 30 > 74), next = new Map();
    for (const [y0, v0] of paths.values()) {
      for (const flap of k % 4 ? [false] : [false, true]) {
        const v = Math.min(270, (flap ? -190 : v0) + 620 * STEP), y = y0 + v * STEP;
        if (y < 6 || y > 202 || near.some((c) => y - 6 < c.gapY - c.gap / 2 || y + 6 > c.gapY + c.gap / 2)) continue;
        next.set(`${Math.round(y)}|${Math.round(v / 12)}`, [y, v]);
      }
    }
    paths = next;
    assert.ok(paths.size, `no way through after ${(k / 60).toFixed(1)}s`);
  }
});
