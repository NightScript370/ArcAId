// Wires everything together: one loop, one input object and a small state
// machine (menu -> side -> play -> over).
import { Input } from './core/input.js';
import { Sound } from './core/audio.js';
import { STEP } from './core/game.js';
import { load, save } from './core/storage.js';
import { makeCanvas, panel } from './core/gfx.js';
import { text } from './core/font.js';
import { GAMES } from './games/index.js';
import { Cabinet } from './ui/cabinet.js';
import { GameMenu, SideMenu } from './ui/menu.js';

const IDLE_DEMO = 30; // seconds of silence before the cabinet plays itself
const $ = (id) => document.getElementById(id);

const input = new Input();
const sound = new Sound();
const cabinet = new Cabinet($('scene'), $('monitor'), input);
const screen = $('screen');
const art = makeCanvas(320, 240); // everything is drawn here at 1:1 first
const g = art.getContext('2d');

let state = 'menu', menu = new GameMenu(), side = null, game = null, entry = null, rules = null;
let paused = false, idle = 0, overAt = 0, newBest = false, warp = 0;

input.attach(screen);
input.onGesture = () => { sound.unlock(); idle = 0; };

function announce(message) { $('status').textContent = message; }

function toMenu() {
  game?.dispose();
  game = null;
  state = 'menu'; paused = false; idle = 0;
  menu = new GameMenu(entry ? GAMES.indexOf(entry) : 0);
  sound.music('menu');
}

function toSide() {
  game?.dispose();
  game = null;
  state = 'side'; paused = false;
  side = new SideMenu(entry);
  sound.music('menu');
}

function play(nextRules) {
  game?.dispose();
  rules = nextRules;
  const demo = rules === 'demo';
  game = new entry.Type({
    rules: demo ? 'hero' : rules,
    heroHuman: rules === 'hero',
    villainHuman: rules === 'villain',
    seat: new URLSearchParams(location.search).get('seat'),
    sfx: sound.play,
    overlay: $('overlay'),
  });
  state = 'play'; paused = false;
  sound.music(entry.id);
  game.begin();
  announce(`${entry.title}. ${demo ? 'Demo' : entry[rules].join('. ')}`);
}

function leave(url) {
  state = 'warp'; warp = 0;
  sound.play('warp');
  announce('Leaving for deltarun.nightscri.pt');
  setTimeout(() => { location.href = url; }, 900);
}

function step(dt) {
  const { pressed, ptr } = input;
  if (pressed.mute) sound.toggleMute();
  if (pressed.crt) save('crt', !document.body.classList.toggle('no-crt'));
  const any = ptr.pressed || Object.keys(pressed).some((k) => k !== 'mute' && k !== 'crt');

  if (state === 'menu') {
    idle += dt;
    const chosen = menu.step(dt, input, sound.play);
    if (chosen) {
      sound.play('coin');
      entry = chosen;
      if (chosen.url) leave(chosen.url); else toSide();
    } else if (idle > IDLE_DEMO) {
      const demos = GAMES.filter((x) => x.Type && !x.noDemo);
      entry = demos[Math.floor(Math.random() * demos.length)];
      play('demo');
    }
  } else if (state === 'side') {
    if (pressed.back) { sound.play('back'); toMenu(); return; }
    const chosen = side.step(dt, input, sound.play);
    if (chosen) { sound.play('select'); play(chosen); }
  } else if (state === 'play') {
    if (rules === 'demo' && any) { toMenu(); return; }
    if (pressed.back) { sound.play('back'); toSide(); return; }
    if (pressed.pause && !game.runsHidden) { paused = !paused; sound.play('back'); }
    if (paused) { if (pressed.a || ptr.pressed) paused = false; return; }
    game.step(dt, input);
    sound.tempo = 1 + Math.min(0.25, (game.level - 1) * 0.02); // the music hurries as you do
    if (game.over) finish();
  } else if (state === 'over') {
    overAt += dt;
    game.fx.update(dt);
    if (pressed.back) toSide();
    else if (overAt > 0.8 && (pressed.a || ptr.pressed)) { sound.play('select'); play(rules); }
  }
}

function finish() {
  if (rules === 'demo') { toMenu(); return; }
  const key = `hi.${entry.id}.${rules}`;
  newBest = game.score > load(key, 0);
  if (newBest) save(key, game.score);
  state = 'over'; overAt = 0;
  announce(`Game over. ${game.reason}. Score ${game.score}.`);
}

function draw(t) {
  g.imageSmoothingEnabled = false;
  if (state === 'menu') menu.draw(g);
  else if (state === 'side') side.draw(g);
  else if (state === 'warp') {
    warp += 1 / 60;
    g.fillStyle = '#000'; g.fillRect(0, 0, 320, 240);
    for (let i = 0; i < 90; i++) {
      const a = i * 2.4, r = ((i * 37 % 100) / 100 + warp * 1.6) % 1 * 210;
      g.fillStyle = ['#58b0ff', '#fff', '#3464d8'][i % 3];
      g.fillRect(160 + Math.cos(a) * r, 120 + Math.sin(a) * r, 1 + r / 50, 1 + r / 50);
    }
    text(g, 'DELTARUN', 160, 112, { align: 'center', scale: 2 });
  } else {
    game.draw(g, load(`hi.${entry.id}.${rules}`, 0));
    if (rules === 'demo' && t % 1.4 < 0.9) text(g, 'DEMO - PRESS ANY KEY', 160, 226, { align: 'center', color: '#ffe04a' });
    if (paused) {
      panel(g, 80, 92, 160, 52, 'blue');
      text(g, 'PAUSED', 160, 102, { align: 'center', scale: 2 });
      text(g, 'A: RESUME  ESC: QUIT', 160, 126, { align: 'center', color: '#aac4d8' });
    }
    if (state === 'over') drawOver(t);
  }

  // Scale up by a whole number, then let CSS ease it down to the exact size:
  // crisp and even pixels at any window size.
  const box = cabinet.scale * devicePixelRatio, k = Math.max(1, Math.min(6, Math.ceil(box - 0.05)));
  if (screen.width !== 320 * k) { screen.width = 320 * k; screen.height = 240 * k; }
  const out = screen.getContext('2d');
  out.imageSmoothingEnabled = false;
  out.drawImage(art, 0, 0, 320 * k, 240 * k);
}

function drawOver(t) {
  g.fillStyle = '#08041aa8'; g.fillRect(0, 16, 320, 224);
  panel(g, 40, 66, 240, 112, entry.ramp);
  text(g, 'GAME OVER', 161, 78, { scale: 3, align: 'center', color: ['#fffcc8', '#ffb43c', '#ff6a4d'] });
  text(g, game.reason, 160, 108, { align: 'center', color: '#d0f4ff' });
  text(g, `SCORE ${game.score}`, 160, 124, { align: 'center' });
  if (newBest && t % 0.5 < 0.35) text(g, '* NEW BEST *', 160, 138, { align: 'center', color: '#ffe04a' });
  text(g, 'A: PLAY AGAIN   ESC: BACK', 160, 158, { align: 'center', color: '#cc7cff' });
}

let last = performance.now(), bank = 0;
function advance(now, limit) {
  bank += Math.min(limit, (now - last) / 1000);
  last = now;
  while (bank >= STEP) { step(STEP); input.endStep(); bank -= STEP; } // fixed 60 Hz simulation
}
function frame(now) {
  advance(now, 0.1);
  draw(now / 1000);
  cabinet.draw(now / 1000, { muted: sound.muted });
  requestAnimationFrame(frame);
}

// Hidden tabs get no animation frames. Imitation keeps its clock running so a
// live chat stays honest; every other game pauses.
setInterval(() => { if (document.hidden && state === 'play' && game.runsHidden) advance(performance.now(), 2); }, 250);
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  sound.suspend(document.hidden);
  if (document.hidden && state === 'play' && rules !== 'demo' && !game.runsHidden) paused = true;
});

// Coming Back from the Deltarun link can restore this page mid-warp.
addEventListener('pageshow', (e) => { if (e.persisted && state === 'warp') toMenu(); });

if (load('crt', true) === false) document.body.classList.add('no-crt');
sound.music('menu');
if (new URLSearchParams(location.search).get('seat') === 'ai') {
  entry = GAMES.find((x) => x.id === 'imitation');
  play('hero');
}
requestAnimationFrame(frame);
