// Small maths helpers shared by every game. No DOM access here.
export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (lo, hi) => lo + Math.random() * (hi - lo);
export const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const chance = (p) => Math.random() < p;

/** Roughly bell-shaped noise in [-1, 1]; used for human-like CPU mistakes. */
export const wobble = () => (Math.random() + Math.random() + Math.random()) * 2 / 3 - 1;

/** Signed shortest turn from angle a to angle b, in [-PI, PI]. */
export const angleDiff = (a, b) => {
  const d = (b - a) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

export const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
