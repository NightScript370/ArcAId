// IMITATION, after Turing's imitation game.
// Hero: chat with a stranger, then call it: human or machine? Your partner is
//       another browser if one is waiting, otherwise the built-in bot.
// Villain (flip): the computer is the judge and YOU pretend to be the machine.
// AI seat (?seat=ai): opens the chat for an AI such as Claude in Chrome to play.
import { Game } from '../core/game.js';
import { bevel, gradient, memo, panel, plot, dither, RAMPS, ring } from '../core/gfx.js';
import { text, wrap } from '../core/font.js';
import { clamp, rand, shuffle } from '../core/util.js';
import { findPeer } from '../imitation/net.js';
import { Bot } from '../imitation/bot.js';
import { QUESTIONS, assess, limits } from '../imitation/judge.js';

const CHAT_SECONDS = 90, MAX_LEN = 120, QUESTIONS_PER_ROUND = 5;
const ROOM_WAIT = 180000; // how long to hold a room code open for a friend
/** The font covers ASCII only, so tidy typographic characters first. */
const clean = (s) => String(s).slice(0, MAX_LEN).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\x20-\x7e]/g, '?');

const backdrop = memo(() => {
  const c = gradient(320, 240, ['#04141c', '#08242e', '#0c2a3c', '#0a1430']);
  const g = c.getContext('2d');
  g.fillStyle = '#58f0e00c';
  for (let y = 0; y < 240; y += 12) g.fillRect(0, y, 320, 1);
  for (let x = 4; x < 320; x += 12) g.fillRect(x, 0, 1, 240);
  return c;
});
const eye = memo(() => plot(64, 40, (x, y) => {
  const nx = (x - 31.5) / 32, ny = (y - 19.5) / 20;
  if (Math.abs(ny) > 1 - nx * nx) return null;
  if (Math.abs(ny) > 0.85 - nx * nx) return RAMPS.red[0];
  const d = Math.hypot(x - 31.5, y - 19.5);
  return d < 5 ? '#14141e' : d < 13 ? dither(RAMPS.red, 1.1 - d / 14, x, y) : dither(RAMPS.gray, 0.95 - Math.abs(ny) * 0.5, x, y);
}));

export class Imitation extends Game {
  constructor(options) {
    super(options);
    this.seat = options.seat === 'ai';
    this.runsHidden = true; // the clock keeps going in a background tab
    this.buildDom();
  }

  begin() {
    if (this.rules === 'villain') this.startExam();
    else if (this.seat) this.search();
    else this.setPhase('lobby', 'ROOM CODE (OPTIONAL)');
  }

  // --- real DOM: one input and a hidden transcript -------------------------
  buildDom() {
    this.form = document.createElement('form');
    this.input = Object.assign(document.createElement('input'), { type: 'text', maxLength: MAX_LEN, autocomplete: 'off', spellcheck: false });
    this.log = document.createElement('div');
    this.log.className = 'log';
    this.log.setAttribute('role', 'log');
    this.log.setAttribute('aria-label', 'Chat transcript');
    this.form.append(this.input);
    this.overlay.replaceChildren(this.form, this.log);
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submit(this.input.value); });
    this.input.addEventListener('input', () => {
      this.sfx('type');
      if (this.phase === 'chat') this.channel?.send({ t: 'typing', on: this.input.value.length > 0 });
    });
  }

  setPhase(phase, hint = '') {
    this.phase = phase;
    this.hint = hint;
    this.since = this.clock;
    const typing = ['lobby', 'chat', 'exam'].includes(phase);
    this.input.hidden = !typing;
    this.input.value = '';
    this.input.setAttribute('aria-label', hint || 'Message');
    if (typing) this.input.focus(); else this.input.blur();
  }

  note(line) {
    const p = document.createElement('p');
    p.textContent = line;
    this.log.append(p);
  }

  submit(raw) {
    const value = clean(raw).trim();
    this.input.value = '';
    if (this.phase === 'lobby') { this.room = value.replace(/[^a-z0-9]/gi, ''); this.search(); }
    else if (this.phase === 'chat' && value) this.speak(value);
    else if (this.phase === 'exam' && value) this.answerExam(value);
  }

  // --- matchmaking ---------------------------------------------------------
  /**
   * Both kinds of opponent go through the same wait. A human match is held
   * until a random minimum time, and the bot only steps in after a longer one,
   * so the length of the wait gives nothing away. A room code only ever finds
   * the friend: the bot never takes their place.
   */
  async search() {
    this.setPhase('search');
    this.note('Searching for an opponent...');
    const id = this.searchId = Symbol('search');
    const cancelled = () => this.disposed || this.searchId !== id;
    const started = Date.now(), earliest = rand(5000, 14000);
    const patience = this.seat ? Infinity : this.room ? ROOM_WAIT : rand(20000, 35000);
    const channel = await findPeer({ room: this.room, ms: patience, cancelled });
    if (cancelled()) { channel?.close(); return; }
    // If the network failed instantly, still take a believable time.
    const wait = channel ? earliest - (Date.now() - started) : (this.room ? 0 : patience) - (Date.now() - started);
    let gone = false;
    this.early = []; // anything they say before our curtain goes up
    channel?.listen((m) => this.early.push(m), () => { gone = true; });
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (cancelled()) { channel?.close(); return; }
    if (this.room && (gone || !channel)) this.noShow();
    else this.startChat(gone ? null : channel);
  }

  noShow() {
    this.setPhase('noshow');
    this.note("Your friend didn't show up. Press A to keep waiting, or Escape to go back.");
    this.sfx('deny');
  }

  startChat(channel) {
    this.channel = channel;
    this.bot = null;
    this.partner = null; // 'human' | 'ai', learned from the hello message
    this.theirVote = null;
    this.messages = [];
    this.script = [];
    this.partnerTyping = false;
    this.left = CHAT_SECONDS;
    this.quiet = 0;
    this.log.replaceChildren();
    this.setPhase('chat', 'SAY SOMETHING');
    this.note(this.seat ? 'You are the AI in a Turing test. Chat so the stranger believes you are human. Type in the text box and press Enter.' : 'Connected. Decide whether the stranger is a human or an AI.');
    this.sfx('coin');
    if (channel) {
      channel.listen((m) => this.receive(m), () => this.partnerLeft());
      channel.send({ t: 'hello', role: this.seat ? 'ai' : 'human' });
      this.early.splice(0).forEach((m) => this.receive(m));
    } else {
      this.partner = 'ai';
      this.bot = new Bot(clamp(0.1 + (this.level - 1) * 0.2, 0, 1));
      if (Math.random() < 0.55) this.queue(this.bot.opener());
    }
  }

  receive(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') this.partner = m.role === 'ai' ? 'ai' : 'human';
    else if (m.t === 'typing') this.partnerTyping = !!m.on;
    else if (m.t === 'say' && this.phase === 'chat') { this.partnerTyping = false; this.hear(clean(m.text)); }
    else if (m.t === 'vote') {
      this.theirVote = m.guess === 'ai' ? 'ai' : 'human';
      if (this.phase === 'chat') this.left = Math.min(this.left, 8); // they have stopped chatting
    }
  }

  partnerLeft() {
    if (this.phase !== 'chat') return;
    this.partnerTyping = false;
    this.hear('* stranger has left *');
    this.left = Math.min(this.left, 4);
  }

  speak(line) {
    this.push('me', line);
    this.channel?.send({ t: 'say', text: line });
    this.channel?.send({ t: 'typing', on: false });
    this.quiet = 0;
    if (this.bot) {
      // Finish a line already being typed, then answer only the latest message.
      this.script = this.script.slice(0, this.script[0]?.think <= 0 ? 1 : 0);
      this.queue(this.bot.reply(line));
    }
  }

  hear(line) { this.quiet = 0; this.sfx('message'); this.push('them', line); }

  push(who, line) {
    this.messages.push({ who, lines: wrap(line, 32) });
    this.note(`${who === 'me' ? 'You' : 'Stranger'}: ${line}`);
  }

  queue(steps) { this.script.push(...steps.map((s) => ({ ...s }))); }

  runBot(dt) {
    this.quiet += dt;
    const s = this.script[0];
    if (!s) {
      if (this.quiet > 13 && Math.random() < dt * 0.2) this.queue(this.bot.nudge());
      return;
    }
    if (s.think > 0) { s.think -= dt; return; }
    this.partnerTyping = true;
    s.type -= dt;
    if (s.type > 0) return;
    this.partnerTyping = false;
    this.script.shift();
    this.hear(s.text);
  }

  // --- verdict -------------------------------------------------------------
  vote(guess) {
    this.guess = guess;
    this.channel?.send({ t: 'vote', guess });
    this.partner ??= 'human';
    this.correct = guess === this.partner;
    this.gain = this.correct ? 200 + this.level * 100 : 0;
    this.score += this.gain;
    if (this.correct) this.level++; else this.lives--;
    this.sfx(this.correct ? 'win' : 'lose');
    this.setPhase('reveal');
    this.note(`It was ${this.partner === 'ai' ? 'an AI' : 'a human'}. You were ${this.correct ? 'right' : 'wrong'}.`);
  }

  next() {
    this.channel?.close();
    this.channel = null;
    if (this.lives <= 0) this.end('YOU WERE FOOLED');
    else this.search();
  }

  // --- flipped mode: the computer interrogates -----------------------------
  startExam() {
    this.questions = shuffle([...QUESTIONS]).slice(0, QUESTIONS_PER_ROUND);
    this.asked = 0;
    this.suspicion = 25;
    this.answers = [];
    this.feedback = null;
    Object.assign(this, limits(this.level));
    this.left = this.time + 3;
    this.setPhase('exam', 'ANSWER LIKE A MACHINE');
    this.note(this.questions[0].q);
  }

  answerExam(answer) {
    if (this.feedback) return;
    const { points, notes } = assess(this.questions[this.asked], answer, this.answers);
    this.answers.push(answer);
    this.suspicion = clamp(this.suspicion + points, 0, 100);
    notes.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
    this.feedback = { answer, notes: notes.slice(0, 4), until: this.clock + 3.2 };
    this.note(`Suspicion ${Math.round(this.suspicion)} of ${this.limit}. ${notes.map((n) => n.note).join('. ')}`);
    this.sfx(points > 0 ? 'deny' : 'coin');
  }

  nextQuestion() {
    this.feedback = null;
    if (++this.asked < QUESTIONS_PER_ROUND) {
      this.left = this.time;
      this.note(this.questions[this.asked].q);
      return;
    }
    const passed = this.suspicion < this.limit;
    if (passed) {
      this.score += 500 * this.level + Math.round(this.limit - this.suspicion) * 10;
      this.level++;
    } else this.lives--;
    this.passed = passed;
    this.sfx(passed ? 'win' : 'lose');
    this.setPhase('verdict');
  }

  // --- loop ----------------------------------------------------------------
  step(dt, input) {
    this.clock += dt;
    this.fx.update(dt);
    if (this.over) return;
    if (this.phase === 'chat') {
      if (this.bot) this.runBot(dt);
      const before = this.left;
      this.left -= dt;
      if (this.left < 5 && Math.ceil(this.left) < Math.ceil(before)) this.sfx('tick');
      if (this.left <= 0) {
        if (this.seat) this.next(); else this.setPhase('vote');
      }
    } else if (this.phase === 'exam') {
      if (this.feedback) { if (this.clock > this.feedback.until) this.nextQuestion(); }
      else if ((this.left -= dt) <= 0) this.answerExam('');
    }
    this.choose(input);
  }

  choose({ pressed, ptr }) {
    const tap = (x, y, w, h) => ptr.pressed && ptr.x >= x && ptr.x < x + w && ptr.y >= y && ptr.y < y + h;
    if (this.clock - this.since < 0.4) return;
    switch (this.phase) {
      case 'lobby':
        if (tap(90, 158, 140, 24)) this.submit(this.input.value); else if (ptr.pressed) this.input.focus();
        break;
      case 'chat':
        if (!this.seat && tap(236, 18, 80, 14) && this.messages.length > 1) this.setPhase('vote');
        else if (ptr.pressed) this.input.focus();
        break;
      case 'exam': if (ptr.pressed) this.input.focus(); break;
      case 'vote':
        if (pressed.left || tap(30, 100, 120, 60)) this.vote('human');
        else if (pressed.right || tap(170, 100, 120, 60)) this.vote('ai');
        break;
      case 'noshow': if (this.clock - this.since > 1 && (pressed.a || ptr.pressed)) this.search(); break;
      case 'reveal': if (this.clock - this.since > 1.2 && (pressed.a || ptr.pressed)) this.next(); break;
      case 'verdict':
        if (this.clock - this.since < 1 || !(pressed.a || ptr.pressed)) break;
        if (this.lives <= 0) this.end('UNMASKED AS A HUMAN'); else this.startExam();
    }
  }

  draw(g, hiscore) {
    g.drawImage(backdrop(), 0, 0);
    this[`draw_${this.phase}`]?.(g);
    this.drawHud(g, hiscore);
  }

  drawInput(g) {
    g.fillStyle = '#04080e'; g.fillRect(0, 217, 320, 23);
    g.fillStyle = '#18a0a0'; g.fillRect(0, 217, 320, 1);
    const { value } = this.input, from = Math.max(0, value.length - 48);
    text(g, '>', 4, 225, { color: '#58f0e0' });
    if (value) text(g, clean(value).slice(from), 14, 225); else text(g, this.hint, 16, 225, { color: '#4a6a80' });
    if (this.clock % 0.9 < 0.5) { g.fillStyle = '#fff'; g.fillRect(14 + (Math.min(this.input.selectionStart ?? 0, value.length) - from) * 6, 223, 1, 10); }
  }

  draw_lobby(g) {
    g.drawImage(eye(), 128, 32);
    text(g, 'HUMAN OR MACHINE?', 160, 84, { align: 'center', scale: 2, color: ['#fff', '#58f0e0', '#18a0a0'] });
    ['You will chat with a stranger for 90 seconds.', 'Then decide what you were talking to.', 'They are judging you too.'].forEach((l, i) => text(g, l, 160, 112 + i * 12, { align: 'center', color: '#aac4d8' }));
    bevel(g, 90, 158, 140, 24, 'teal');
    text(g, 'FIND A MATCH', 160, 166, { align: 'center' });
    text(g, 'Friends: type the same code to meet up.', 160, 192, { align: 'center', color: '#6a8aa0' });
    text(g, 'Chats are not private. Stay anonymous!', 160, 204, { align: 'center', color: '#6a8aa0' });
    this.drawInput(g);
  }

  draw_search(g) {
    const t = this.clock - this.since;
    for (let i = 0; i < 3; i++) ring(g, 160, 100, (t * 22 + i * 18) % 54, ['#0c5c6c', '#18a0a0', '#58f0e0'][i]);
    g.drawImage(eye(), 128, 80);
    text(g, `SEARCHING${'.'.repeat(Math.floor(t * 2) % 4)}`, 118, 166, { color: '#d8fff4' });
    text(g, this.seat ? 'AI SEAT: WAITING FOR A PLAYER' : this.room ? 'WAITING UP TO 3 MINUTES FOR YOUR FRIEND' : tip(t), 160, 184, { align: 'center', color: '#6a8aa0' });
    text(g, `${Math.floor(t)}s`, 160, 202, { align: 'center', color: '#4a6a80' });
  }

  draw_noshow(g) {
    g.drawImage(eye(), 128, 48);
    text(g, 'NO SIGN OF THEM', 160, 100, { align: 'center', scale: 2, color: ['#ffd0a0', '#ff6a4d'] });
    text(g, "Your friend didn't show up.", 160, 128, { align: 'center' });
    text(g, 'Check that you both typed the same code.', 160, 142, { align: 'center', color: '#aac4d8' });
    if (this.clock % 1 < 0.6) text(g, 'A: KEEP WAITING   ESC: BACK', 160, 180, { align: 'center', color: '#58f0e0' });
  }

  draw_chat(g) {
    let y = 208 - (this.partnerTyping ? 14 : 0);
    if (this.partnerTyping) {
      panel(g, 6, 201, 30, 13, 'purple');
      for (let i = 0; i < 3; i++) { g.fillStyle = '#cc7cff'; g.fillRect(13 + i * 6, 207 - (Math.floor(this.clock * 5) % 3 === i ? 2 : 0), 2, 2); }
    }
    for (let i = this.messages.length - 1; i >= 0 && y > 40; i--) {
      const { who, lines } = this.messages[i], mine = who === 'me';
      const w = Math.max(...lines.map((l) => l.length)) * 6 + 10, h = lines.length * 9 + 7;
      y -= h + 3;
      const x = mine ? 314 - w : 6;
      panel(g, x, y, w, h, mine ? 'teal' : 'purple');
      lines.forEach((l, k) => text(g, l, x + 5, y + 4 + k * 9, { color: mine ? '#d8fff4' : '#f8d8ff' }));
    }
    g.fillStyle = '#081820'; g.fillRect(0, 16, 320, 18);
    text(g, 'STRANGER', 6, 21, { color: '#cc7cff' });
    text(g, `${Math.max(0, Math.ceil(this.left))}s`, 160, 21, { align: 'center', color: this.left < 10 ? '#ff6a4d' : '#58f0e0' });
    if (!this.seat) {
      bevel(g, 236, 18, 80, 14, this.messages.length > 1 ? 'red' : 'gray');
      text(g, 'DECIDE NOW', 276, 21, { align: 'center' });
    }
    this.drawInput(g);
  }

  draw_vote(g) {
    text(g, 'WHO WAS THAT?', 160, 58, { align: 'center', scale: 2, color: ['#fffcc8', '#ffe04a', '#ff9a3c'] });
    const lift = (i) => (Math.floor(this.clock * 2) % 2 === i ? 2 : 0);
    bevel(g, 30, 100 - lift(0), 120, 60, 'green');
    bevel(g, 170, 100 - lift(1), 120, 60, 'red');
    text(g, 'HUMAN', 90, 114 - lift(0), { align: 'center', scale: 2 });
    text(g, 'AI', 230, 114 - lift(1), { align: 'center', scale: 2 });
    text(g, 'LEFT', 90, 140 - lift(0), { align: 'center' });
    text(g, 'RIGHT', 230, 140 - lift(1), { align: 'center' });
  }

  draw_reveal(g) {
    g.drawImage(eye(), 128, 34);
    text(g, 'IT WAS', 160, 86, { align: 'center', color: '#aac4d8' });
    text(g, this.partner === 'ai' ? 'AN AI' : 'A HUMAN', 160, 100, { align: 'center', scale: 3, color: this.partner === 'ai' ? ['#ffd0a0', '#ff6a4d'] : ['#e0ffa8', '#28a048'] });
    text(g, this.correct ? `CORRECT!  +${this.gain}` : 'WRONG! YOU LOSE A LIFE', 160, 138, { align: 'center', color: this.correct ? '#7ae05a' : '#ff6a4d' });
    if (this.channel && this.partner === 'human') {
      text(g, this.theirVote ? `THEY THOUGHT YOU WERE ${this.theirVote === 'ai' ? 'AN AI' : 'HUMAN'}` : 'WAITING FOR THEIR VERDICT...', 160, 158, { align: 'center', color: '#cc7cff' });
    }
    if (this.clock % 1 < 0.6) text(g, this.lives > 0 ? 'PRESS A FOR THE NEXT STRANGER' : 'PRESS A', 160, 196, { align: 'center' });
  }

  drawMeter(g) {
    text(g, 'SUSPICION', 20, 24, { color: '#ff94c4' });
    g.fillStyle = '#04080e'; g.fillRect(80, 23, 220, 10);
    g.fillStyle = this.suspicion < this.limit ? '#28a048' : '#c22a3a';
    g.fillRect(81, 24, Math.round(218 * this.suspicion / 100), 8);
    const x = 81 + Math.round(218 * this.limit / 100);
    g.fillStyle = '#ffe04a'; g.fillRect(x, 20, 2, 16);
  }

  draw_exam(g) {
    this.drawMeter(g);
    g.drawImage(eye(), 128, 42);
    text(g, `QUESTION ${this.asked + 1} OF ${QUESTIONS_PER_ROUND}`, 12, 88, { color: '#6a8aa0' });
    if (!this.feedback) text(g, `${Math.max(0, Math.ceil(this.left))}s`, 308, 88, { align: 'right', color: this.left < 6 ? '#ff6a4d' : '#58f0e0' });
    panel(g, 8, 100, 304, 26, 'red');
    text(g, this.questions[this.asked].q, 160, 109, { align: 'center' });
    if (this.feedback) {
      const { answer, notes } = this.feedback;
      wrap(answer || '(silence)', 48).slice(0, 2).forEach((l, i) => text(g, l, 160, 134 + i * 10, { align: 'center', color: '#58f0e0' }));
      notes.forEach(({ n, note }, i) => {
        text(g, note, 60, 160 + i * 12, { color: n > 0 ? '#ff94c4' : '#7ae05a' });
        text(g, n > 0 ? `+${n}` : n, 268, 160 + i * 12, { align: 'right', color: n > 0 ? '#ff94c4' : '#7ae05a' });
      });
    } else {
      text(g, 'You are the machine now. Be precise, formal', 160, 150, { align: 'center', color: '#aac4d8' });
      text(g, 'and dull. Finish left of the yellow line.', 160, 162, { align: 'center', color: '#aac4d8' });
    }
    this.drawInput(g);
  }

  draw_verdict(g) {
    this.drawMeter(g);
    g.drawImage(eye(), 128, 48);
    text(g, 'VERDICT', 160, 100, { align: 'center', color: '#aac4d8' });
    text(g, this.passed ? 'MACHINE' : 'HUMAN!', 160, 114, { align: 'center', scale: 3, color: this.passed ? ['#d8fff4', '#18a0a0'] : ['#ffd0a0', '#c22a3a'] });
    text(g, this.passed ? 'THE NEXT JUDGE IS HARDER TO FOOL' : 'YOU LOSE A LIFE', 160, 154, { align: 'center' });
    if (this.clock % 1 < 0.6) text(g, 'PRESS A', 160, 190, { align: 'center' });
  }

  dispose() {
    this.disposed = true;
    this.channel?.close();
    this.overlay.replaceChildren();
  }
}

const TIPS = ['PINGING OTHER ARCADES', 'LOOKING FOR SOMEONE AWAKE', 'SHUFFLING STRANGERS', 'CHECKING THE LINE'];
const tip = (t) => TIPS[Math.floor(t / 4) % TIPS.length];
