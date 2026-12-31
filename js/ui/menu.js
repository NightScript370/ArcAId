// The two screens shown before a game: pick a game, then pick a side.
import { GAMES } from '../games/index.js';
import { bevel, gradient, memo, panel, stars } from '../core/gfx.js';
import { text } from '../core/font.js';
import { load } from '../core/storage.js';
import { drawIcon } from './icons.js';

const TILE_W = 74, TILE_H = 66, tileX = (i) => 12 + i % 4 * TILE_W, tileY = (i) => 48 + Math.floor(i / 4) * TILE_H;
const inBox = (p, x, y, w, h) => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
const sky = memo(() => gradient(320, 240, ['#0a0620', '#1a0c4a', '#3c1470', '#6a1c78', '#1a0c4a']));

function backdrop(g, t) {
  g.drawImage(sky(), 0, 0);
  g.save(); g.translate(0, Math.floor(t * 6) % 240 - 240);
  g.drawImage(starfield(), 0, 0); g.drawImage(starfield(), 0, 240);
  g.restore();
}
const starfield = memo(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; stars(c.getContext('2d'), 320, 240, 70, ['#fff', '#cc7cff', '#58b0ff', '#6a5cc0']); return c; });

export class GameMenu {
  constructor(index = 0) { this.i = index; this.t = 0; }

  /** Returns the chosen game, or null. */
  step(dt, { pressed, ptr }, sfx) {
    this.t += dt;
    const before = this.i;
    if (pressed.right) this.i = (this.i + 1) % 8;
    if (pressed.left) this.i = (this.i + 7) % 8;
    if (pressed.up || pressed.down) this.i = (this.i + 4) % 8;
    const over = GAMES.findIndex((_, i) => inBox(ptr, tileX(i), tileY(i), TILE_W, TILE_H));
    if ((ptr.moved || ptr.pressed) && over >= 0) this.i = over;
    if (this.i !== before) sfx('move');
    return pressed.a || (ptr.pressed && over >= 0) ? GAMES[this.i] : null;
  }

  draw(g) {
    backdrop(g, this.t);
    text(g, 'SELECT A GAME', 160, 12, { scale: 2, align: 'center', color: ['#fffcc8', '#ffe04a', '#ff9a3c', '#ff6a4d'] });
    text(g, 'EVERY GAME PLAYS FROM BOTH SIDES', 160, 33, { align: 'center', color: '#cc7cff' });
    GAMES.forEach((game, i) => {
      const on = i === this.i, x = tileX(i), y = tileY(i) - (on ? 2 : 0);
      bevel(g, x + 2, y, TILE_W - 4, TILE_H - 4, on ? (this.t % 0.4 < 0.2 ? 'yellow' : 'orange') : 'purple');
      drawIcon(g, game.id, x + 5, y + 3, on ? this.t : 0.4);
      text(g, game.short ?? game.title, x + TILE_W / 2, y + 51, { align: 'center', color: on ? '#fff' : '#d8b8f8' });
    });
    const game = GAMES[this.i];
    panel(g, 14, 186, 292, 34, game.ramp);
    if (game.url) {
      text(g, 'A DOORWAY TO ANOTHER ARCADE', 160, 193, { align: 'center', color: '#d0f4ff' });
      text(g, 'Opens deltarun.nightscri.pt', 160, 206, { align: 'center', color: '#58b0ff' });
    } else {
      text(g, game.hero[0], 24, 193, { color: '#7ae05a' });
      text(g, game.villain[0], 24, 206, { color: '#ff94c4' });
      text(g, `BEST ${load(`hi.${game.id}.hero`, 0)}`, 296, 193, { align: 'right' });
      text(g, `BEST ${load(`hi.${game.id}.villain`, 0)}`, 296, 206, { align: 'right' });
    }
    text(g, 'ARROWS + A(SPACE)  OR CLICK    M:SOUND  C:CRT', 160, 226, { align: 'center', color: '#8a7ac8' });
  }
}

export class SideMenu {
  constructor(game) {
    this.game = game; this.i = 0; this.t = 0;
    this.options = [
      { rules: 'hero', name: game.hero[0], help: game.hero.slice(1), ramp: 'green' },
      { rules: 'villain', name: game.villain[0], help: game.villain.slice(1), ramp: 'pink' },
    ];
    if (!game.noDemo) this.options.push({ rules: 'demo', name: 'WATCH CPU VS CPU', help: ['The computer plays both sides.', 'Press anything to stop.'], ramp: 'blue' });
  }

  /** Returns 'hero', 'villain', 'demo' or null. */
  step(dt, { pressed, ptr }, sfx) {
    this.t += dt;
    const n = this.options.length, before = this.i;
    if (pressed.down || pressed.right) this.i = (this.i + 1) % n;
    if (pressed.up || pressed.left) this.i = (this.i + n - 1) % n;
    const over = this.options.findIndex((_, i) => inBox(ptr, 40, 74 + i * 26, 240, 24));
    if ((ptr.moved || ptr.pressed) && over >= 0) this.i = over;
    if (this.i !== before) sfx('move');
    return this.t > 0.15 && (pressed.a || (ptr.pressed && over >= 0)) ? this.options[this.i].rules : null;
  }

  draw(g) {
    backdrop(g, this.t);
    drawIcon(g, this.game.id, 16, 14, this.t);
    text(g, this.game.title, 92, 20, { scale: 2, color: ['#fff', '#ffe04a', '#ff9a3c'] });
    text(g, 'CHOOSE YOUR SIDE', 92, 42, { color: '#cc7cff' });
    this.options.forEach((o, i) => {
      const on = i === this.i;
      bevel(g, 40, 74 + i * 26, 240, 22, on ? o.ramp : 'purple');
      text(g, o.name, 160, 81 + i * 26, { align: 'center', color: on ? '#fff' : '#b89ae0' });
      if (on) text(g, '>', 48 + Math.floor(this.t * 4) % 2 * 2, 81 + i * 26);
    });
    panel(g, 8, 160, 304, 52, this.options[this.i].ramp);
    this.options[this.i].help.forEach((l, i) => text(g, l, 160, 168 + i * 13, { align: 'center', color: '#e8e0ff' }));
    text(g, 'ESC OR EXIT: BACK', 160, 222, { align: 'center', color: '#8a7ac8' });
  }
}
