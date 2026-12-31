// localStorage can throw (private mode, blocked cookies); never crash for it.
const PREFIX = 'arcaid.';
export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* play on without saving */ }
}
