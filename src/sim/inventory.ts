import { ITEMS, type Recipe, type Station } from './items.js';
export interface Stack { id: string; n: number }
export type Slot = Stack | null;
export const HOTBAR = 7;
export const BAG_SIZE = 35;

export function newBag(): Slot[] {
  const bag: Slot[] = Array(BAG_SIZE).fill(null);
  bag[0] = { id: 'wood_pick', n: 1 }; bag[1] = { id: 'wood_axe', n: 1 }; bag[2] = { id: 'torch', n: 10 };
  return bag;
}
export const count = (bag: Slot[], id: string) => bag.reduce((s, x) => s + (x?.id === id ? x.n : 0), 0);

export function room(bag: Slot[], id: string): number {
  const max = ITEMS[id].stack;
  return bag.reduce((s, x) => s + (!x ? max : x.id === id ? max - x.n : 0), 0);
}
/** Adds as many as fit. Returns how many did not. */
export function addItem(bag: Slot[], id: string, n: number): number {
  const max = ITEMS[id].stack;
  for (const s of bag) if (s?.id === id && n > 0) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
  for (let i = 0; i < bag.length && n > 0; i++) if (!bag[i]) { const k = Math.min(n, max); bag[i] = { id, n: k }; n -= k; }
  return n;
}
export function takeItem(bag: Slot[], id: string, n: number): boolean {
  if (count(bag, id) < n) return false;
  for (let i = bag.length - 1; i >= 0 && n > 0; i--) {
    const s = bag[i];
    if (s?.id !== id) continue;
    const k = Math.min(n, s.n); s.n -= k; n -= k;
    if (!s.n) bag[i] = null;
  }
  return true;
}
export function moveSlot(bag: Slot[], from: number, to: number) {
  if (from === to) return;
  const a = bag[from], b = bag[to];
  if (a && b && a.id === b.id) {
    const k = Math.min(a.n, ITEMS[a.id].stack - b.n); b.n += k; a.n -= k;
    if (!a.n) bag[from] = null;
    return;
  }
  bag[from] = b; bag[to] = a;
}
export function bestTool(bag: Slot[], kind: 'pick' | 'axe') {
  let best: string | null = null;
  for (const s of bag) if (s && ITEMS[s.id].tool === kind && (!best || ITEMS[s.id].power! > ITEMS[best].power!)) best = s.id;
  return best;
}
export type CraftResult = 'ok' | 'station' | 'materials' | 'full';
export function canCraft(bag: Slot[], r: Recipe, stations: Set<Station>): CraftResult {
  if (r.in.some(([id, n]) => count(bag, id) < n)) return 'materials';
  if (r.at && !stations.has(r.at)) return 'station';
  return 'ok';
}
export function craft(bag: Slot[], r: Recipe, stations: Set<Station>): CraftResult {
  const can = canCraft(bag, r, stations);
  if (can !== 'ok') return can;
  // Work on a copy so a full bag never eats the ingredients.
  const next = bag.map(s => (s ? { ...s } : null));
  for (const [id, n] of r.in) takeItem(next, id, n);
  if (addItem(next, r.out, r.n) > 0) return 'full';
  for (let i = 0; i < bag.length; i++) bag[i] = next[i];
  return 'ok';
}
