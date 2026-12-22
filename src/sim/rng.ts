/** Deterministic randomness. The same world name must always give the same world. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
export function hash2(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const mod = (a: number, m: number) => ((a % m) + m) % m;
/** Smooth value noise in 0..1. With `period` it tiles seamlessly. */
export function noise2(x: number, y: number, seed: number, period = 0, periodY = period): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = smooth(x - x0), fy = smooth(y - y0);
  const w = (i: number) => (period ? mod(i, period) : i), v = (i: number) => (periodY ? mod(i, periodY) : i);
  const a = hash2(w(x0), v(y0), seed), b = hash2(w(x0 + 1), v(y0), seed);
  const c = hash2(w(x0), v(y0 + 1), seed), d = hash2(w(x0 + 1), v(y0 + 1), seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, seed + i * 101) * amp; total += amp;
    x *= 2; y *= 2; amp *= 0.5;
  }
  return sum / total;
}
