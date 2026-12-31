// Base class: everything the seven games have in common.
//
// Every game has a HERO (snake, ship, bug...) and a VILLAIN (whatever is trying
// to stop it). Either can be human or CPU, and there are two rule sets:
//   'hero'    - endless run for a high score that keeps getting harder.
//   'villain' - rounds. Beat the hero before the clock runs out to face a
//               smarter one; let it survive and you lose one of three lives.
import { Effects } from './fx.js';
import { text } from './font.js';
import { panel, sprite, memo } from './gfx.js';

export const W = 320;
export const H = 224; // playfield below the score strip
export const HUD = 16;
export const STEP = 1 / 60;

const heart = memo((c) => sprite(['.#.#.', '#####', '#####', '.###.', '..#..'], { '#': c }));

export class Game {
  constructor({ rules = 'hero', heroHuman = true, villainHuman = false, sfx = () => {}, overlay = null } = {}) {
    Object.assign(this, { rules, heroHuman, villainHuman, sfx, overlay });
    this.fx = new Effects();
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.showLives = true;
    this.timer = null; // seconds left in a villain round; null = no clock
    this.over = false;
    this.clock = 0;
    this.banner = null;
  }

  /** 0 at level 1, approaching but never reaching 1. Drives every CPU skill. */
  get skill() { return 1 - Math.exp(-(this.level - 1) * 0.22); }

  begin() {
    this.startRound();
    this.say(this.rules === 'villain' ? `ROUND ${this.level}` : 'READY!', '', 1.2);
  }

  /** Freeze play behind a message, then optionally run `then`. */
  say(title, sub = '', time = 1.6, then = null) { this.banner = { title, sub, time, then }; }

  addScore(points, x, y) {
    this.score += points;
    if (x !== undefined) this.fx.label(x, y, points);
  }

  roundWon(title) {
    const bonus = 500 * this.level + Math.ceil(this.timer ?? 0) * 10;
    this.score += bonus;
    this.level++;
    this.sfx('win');
    this.say(title, `BONUS ${bonus}  -  NEXT: ROUND ${this.level}`, 2.2, () => this.startRound());
  }

  roundLost(title) {
    this.lives--;
    if (this.lives <= 0) { this.end(title); return; }
    this.sfx('lose');
    this.say(title, 'TRY AGAIN', 2, () => this.startRound());
  }

  end(reason) { this.over = true; this.reason = reason; this.sfx('over'); }

  step(dt, input) {
    this.clock += dt;
    this.fx.update(dt);
    if (this.over) return;
    if (this.banner) {
      this.banner.time -= dt;
      if (this.banner.time <= 0) {
        const { then } = this.banner;
        this.banner = null;
        then?.();
      }
      return;
    }
    if (this.timer !== null) {
      const before = Math.ceil(this.timer);
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer < 5 && Math.ceil(this.timer) < before) this.sfx('tick');
      if (this.timer === 0) { this.roundLost(this.survivedText ?? 'IT SURVIVED!'); return; }
    }
    input.ptr.y -= HUD; // games work in playfield coordinates
    this.update(dt, input);
    input.ptr.y += HUD;
  }

  draw(g, hiscore = 0) {
    const [sx, sy] = this.fx.offset();
    g.save();
    g.translate(sx, HUD + sy);
    this.render(g);
    this.fx.draw(g);
    g.restore();
    this.drawHud(g, hiscore);
    if (this.banner && !this.over) {
      const { title, sub } = this.banner;
      const w = Math.max(title.length * 12, sub.length * 6) + 24;
      panel(g, 160 - w / 2, 98, w, sub ? 44 : 32, 'purple');
      text(g, title, 161, 106, { scale: 2, align: 'center', color: ['#fffcc8', '#ffe04a', '#ff9a3c'] });
      if (sub) text(g, sub, 160, 126, { align: 'center', color: '#d0f4ff' });
    }
  }

  drawHud(g, hiscore) {
    g.fillStyle = '#0a0618'; g.fillRect(0, 0, W, HUD);
    g.fillStyle = '#4a1c80'; g.fillRect(0, HUD - 1, W, 1);
    text(g, String(this.score).padStart(6, '0'), 4, 4, { color: '#fffcc8' });
    if (this.timer !== null) {
      const low = this.timer < 10 && this.clock % 0.5 < 0.25;
      text(g, `TIME ${Math.ceil(this.timer)}`, 160, 4, { align: 'center', color: low ? '#ff6a4d' : '#58f0e0' });
    } else {
      text(g, `HI ${String(Math.max(hiscore, this.score)).padStart(6, '0')}`, 160, 4, { align: 'center', color: '#cc7cff' });
    }
    text(g, `LV${this.level}`, 316, 4, { align: 'right', color: '#7ae05a' });
    if (this.showLives) for (let i = 0; i < this.lives; i++) g.drawImage(heart('#ff6a8a'), 280 - i * 7, 5);
  }

  /** Overridden by games that hold resources (network, DOM). */
  dispose() {}
}

/** Energy bar used by the villain sides that throw things. */
export function drawEnergy(g, value, max, x = 4, y = 4) {
  for (let i = 0; i < max; i++) {
    g.fillStyle = '#08041a'; g.fillRect(x + i * 8, y, 7, 6);
    g.fillStyle = value >= i + 1 ? '#58f0e0' : '#0c5c6c';
    g.fillRect(x + i * 8 + 1, y + 1, Math.round(5 * Math.max(0, Math.min(1, value - i))), 4);
  }
}
