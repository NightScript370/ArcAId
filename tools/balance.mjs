// Headless balance check: plays thousands of game-seconds, CPU against CPU.
//   node tools/balance.mjs [runs] [Game]
// Nothing is drawn; the games run the same rules the browser runs.
import { Snake } from '../js/games/snake.js';
import { Breakout } from '../js/games/breakout.js';
import { Splat } from '../js/games/splat.js';
import { Asteroids } from '../js/games/asteroids.js';
import { Missile } from '../js/games/missile.js';
import { Chonk } from '../js/games/chonk.js';
import { STEP } from '../js/core/game.js';

const N = Number(process.argv[2] ?? 40);
const idle = () => ({ held: {}, pressed: {}, released: {}, ptr: {} });
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/** Share of villain rounds won by a simple automatic villain at one level. */
function villainRound(Type, level) {
  const game = new Type({ rules: 'villain', heroHuman: false, villainHuman: false });
  game.level = level;
  game.startRound();
  if (Type === Breakout) Object.assign(game.paddles[0], { human: false, skill: 0.6 }); // stands in for a decent player
  let result = null, t = 0;
  game.roundWon = () => { result ??= 1; };
  game.roundLost = () => { result ??= 0; };
  game.end = () => { result ??= 0; };
  while (result === null && t < 400) { game.step(STEP, idle()); t += STEP; }
  return { won: result ?? 0, t };
}

function heroRun(Type) {
  const game = new Type({ rules: 'hero', heroHuman: false, villainHuman: false });
  game.begin();
  if (Type === Breakout) game.paddles[0].human = false;
  let t = 0;
  while (!game.over && t < 600) {
    game.step(STEP, idle());
    if (Type === Breakout) game.paddles[0].human = false;
    t += STEP;
  }
  return { t, score: game.score, level: game.level };
}

for (const Type of [Snake, Breakout, Splat, Asteroids, Missile, Chonk]) {
  if (process.argv[3] && Type.name !== process.argv[3]) continue;
  const rates = [1, 2, 4, 7, 12].map((lv) => {
    const runs = Array.from({ length: N }, () => villainRound(Type, lv));
    return `L${lv} ${Math.round(mean(runs.map((r) => r.won)) * 100)}% ${Math.round(mean(runs.map((r) => r.t)))}s`;
  });
  const runs = Array.from({ length: Math.ceil(N / 4) }, () => heroRun(Type));
  console.log(`${Type.name.padEnd(10)} villain wins: ${rates.join(' | ')}`);
  console.log(`${''.padEnd(10)} CPU hero:     ${Math.round(mean(runs.map((r) => r.t)))}s, level ${mean(runs.map((r) => r.level)).toFixed(1)}, score ${Math.round(mean(runs.map((r) => r.score)))}`);
}
