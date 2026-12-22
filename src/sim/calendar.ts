/** One calendar for every player and every world, worked out from the real clock. */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const DAY_REAL = 86400000;
/** Monday 21 December 2026, 00:00 UTC: the first day of the first spring. */
export const EPOCH = Date.UTC(2026, 11, 21);
/** One in-game day and night lasts 24 real minutes. */
export const GAME_DAY = 24 * 60000;
const mod = (a: number, m: number) => ((a % m) + m) % m;

export function calendar(now: number) {
  const days = Math.floor((now - EPOCH) / DAY_REAL);
  const week = Math.floor(days / 7);
  return { season: SEASONS[mod(week, 4)], day: mod(days, 7) + 1, year: Math.floor(week / 4) + 1 };
}
/** 0..24 */
export const hourOf = (now: number) => (mod(now - EPOCH, GAME_DAY) / GAME_DAY) * 24;
/** How strong daylight is, 0.24 (night) to 1 (day). */
export function daylight(hour: number): number {
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (hour - a) / (b - a)));
  return 0.24 + 0.76 * Math.min(ramp(4.5, 7), 1 - ramp(19, 21.5));
}
