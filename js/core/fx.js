// Particles, floating score text and screen shake. Purely cosmetic.
import { TAU, rand } from './util.js';
import { text } from './font.js';

const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export class Effects {
  constructor() { this.bits = []; this.labels = []; this.power = 0; }

  burst(x, y, colors, count = 14, speed = 70) {
    for (let i = 0; i < count && this.bits.length < 400; i++) {
      const a = rand(0, TAU), v = rand(0.2, 1) * speed;
      const life = rand(0.25, 0.7);
      this.bits.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life,
        color: colors[i % colors.length], size: Math.random() < 0.35 ? 2 : 1,
      });
    }
  }

  label(x, y, str, color = '#ffe04a') { this.labels.push({ x, y, str: String(str), color, life: 0.8 }); }
  shake(power) { if (!calm()) this.power = Math.max(this.power, power); }
  offset() { return this.power > 0.4 ? [Math.round(rand(-this.power, this.power)), Math.round(rand(-this.power, this.power))] : [0, 0]; }

  update(dt) {
    this.power *= Math.exp(-7 * dt);
    for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 90 * dt; b.life -= dt; }
    for (const l of this.labels) { l.y -= 24 * dt; l.life -= dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
    this.labels = this.labels.filter((l) => l.life > 0);
  }

  draw(g) {
    for (const b of this.bits) {
      if (b.life < b.max * 0.3 && Math.floor(b.life * 40) % 2) continue; // flicker out
      g.fillStyle = b.color;
      g.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
    }
    for (const l of this.labels) text(g, l.str, l.x, l.y, { color: l.color, align: 'center' });
  }
}
