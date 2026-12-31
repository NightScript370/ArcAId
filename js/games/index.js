// The cabinet's line-up. Adding a game means adding one entry here.
import { Snake } from './snake.js';
import { Breakout } from './breakout.js';
import { Splat } from './splat.js';
import { Asteroids } from './asteroids.js';
import { Missile } from './missile.js';
import { Imitation } from './imitation.js';
import { Chonk } from './chonk.js';

/** hero / villain: [what you play as, then up to three lines of help]. */
export const GAMES = [
  { id: 'snake', title: 'SNAKE', ramp: 'green', Type: Snake,
    hero: ['STEER THE SNAKE', 'Arrows, WASD, or tap to turn.', 'The computer picks where each apple goes,', 'and it gets meaner about it.'],
    villain: ['PLACE THE APPLES', 'Move the cursor, A or click to drop an apple.', 'Every apple makes the snake longer.', 'Make it trap itself before time runs out.'] },
  { id: 'breakout', title: 'BREAKOUT', ramp: 'red', Type: Breakout,
    hero: ['SMASH THE WALL', 'Mouse, touch or arrows. A serves the ball.', 'Catch capsules: Wide, Multi-ball, Slow, + life.', ''],
    villain: ['DUEL THE COMPUTER', 'The wall is in the middle, the CPU on top.', 'Get the ball past its paddle three times', 'before it does the same to you.'] },
  { id: 'splat', title: 'SPLAT', ramp: 'yellow', Type: Splat,
    hero: ['FLY THE BUG', 'A, Up or click to flap.', 'Slip through the gaps. Do not go splat.', ''],
    villain: ['LAY THE COLUMNS', 'Move up or down to aim the gap.', 'Hold A or the mouse to lay columns.', 'Splat the bug before time runs out.'] },
  { id: 'asteroids', title: 'ASTEROIDS', ramp: 'brown', Type: Asteroids,
    hero: ['FLY THE SHIP', 'Left/Right turn, Up thrusts, A fires,', 'B jumps through hyperspace.', 'Or hold the mouse to aim and fire.'],
    villain: ['THROW THE ROCKS', 'Click near an edge to throw at the ship,', 'or drag to aim. B changes the rock size.', 'Bigger rocks cost more energy.'] },
  { id: 'missile', title: 'MISSILE COMMAND', short: 'MISSILES', ramp: 'orange', Type: Missile,
    hero: ['DEFEND THE CITIES', 'Aim with mouse or arrows. A or click fires.', 'Lead your shots: blasts take time to bloom.', 'Ammo is limited each wave.'],
    villain: ['LEAD THE ATTACK', 'Click to drop straight, or press, drag and', 'let go to aim. B sends a splitting warhead.', 'Flatten all six cities before time runs out.'] },
  { id: 'imitation', title: 'IMITATION', ramp: 'teal', Type: Imitation, noDemo: true,
    hero: ['JUDGE A STRANGER', 'Chat for 90 seconds, then decide:', 'human or AI? You may get another browser,', 'or you may get the computer.'],
    villain: ['FOOL THE JUDGE', 'The computer interrogates you.', 'Pretend to be a machine for five questions', 'and keep its suspicion low.'] },
  { id: 'chonk', title: 'CHONK!', ramp: 'pink', Type: Chonk,
    hero: ['BE THE CHONK', 'Left/Right or mouse. Eat snacks, dodge the rest.', 'Points make you bigger.', 'Bigger is harder to miss.'],
    villain: ['BE THE SKY', 'Click to drop an anvil, drag sideways to', 'throw a fireball. B drops a snack as bait:', 'a fatter chonk is an easier target.'] },
  { id: 'deltarun', title: 'DELTARUN', ramp: 'blue', url: 'https://deltarun.nightscri.pt' },
];
