import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/sim/gen.js';
import { World, cleanName } from '../public/js/sim/world.js';
import { T, TILES, W } from '../public/js/sim/tiles.js';
import { ITEMS, RECIPES } from '../public/js/sim/items.js';
import { newBag, addItem, count, craft, BAG_SIZE } from '../public/js/sim/inventory.js';
import { breakAt, breakTime, placeAt, canPlace, growWorld } from '../public/js/sim/actions.js';
import { newBody, stepBody, hits } from '../public/js/sim/physics.js';
import { calendar, EPOCH } from '../public/js/sim/calendar.js';
const NAMES = ['START', 'HOME', 'CAVE99', 'BRICE', 'ZZZ', 'A', 'MOON', 'FARM12'];
const far = { x: -999, y: -999, w: 1, h: 1 };
const still = { dir: 0, jump: false, jumpPressed: false, down: false };
const empty = () => { const d = generate('EMPTY'); d.tiles.fill(0); d.walls.fill(0); for (let x = 0; x < d.w; x++) d.tiles[60 * d.w + x] = T.STONE; return new World(d); };

test('a name always makes the same world, and different names differ', () => {
  assert.deepEqual(generate('HOME').tiles, generate('HOME').tiles);
  assert.notDeepEqual(generate('HOME').tiles, generate('MOON').tiles);
  assert.equal(cleanName(' my world! '), 'MYWORLD');
});
for (const name of NAMES) test(`world ${name} is playable`, () => {
  const d = generate(name), w = new World(d), n = {};
  for (const t of d.tiles) n[t] = (n[t] || 0) + 1;
  for (const [ore, min] of [['COAL', 120], ['COPPER', 120], ['IRON', 80], ['GOLD', 30], ['AMETHYST', 8], ['RUBY', 4], ['TRUNK', 40]]) assert.ok(n[T[ore]] >= min, `${ore}: ${n[T[ore]]}`);
  let cave = 0, under = 0;
  for (let x = 0; x < d.w; x++) for (let y = d.surface[x] + 8; y < d.h - 5; y++) { under++; if (!TILES[w.tile(x, y)].solid) cave++; }
  assert.ok(cave / under > 0.08 && cave / under < 0.4, `caves ${(cave / under).toFixed(2)}`);
  const b = newBody(d.spawn.x, d.spawn.y);
  assert.ok(!hits(w, b.x, b.y, b.w, b.h), 'spawn is clear');
  for (let i = 0; i < 60; i++) stepBody(w, b, still, 1 / 60);
  assert.ok(b.onGround);
});
test('walking never ends up inside a block', () => {
  for (const name of NAMES) {
    const d = generate(name), w = new World(d), b = newBody(d.spawn.x, d.spawn.y);
    for (let i = 0; i < 4000; i++) {
      stepBody(w, b, { dir: Math.floor(i / 700) % 2 ? -1 : 1, jump: i % 50 < 25, jumpPressed: i % 50 === 0, down: i % 333 === 0 }, 1 / 60);
      assert.ok(!hits(w, b.x, b.y, b.w, b.h), `${name} step ${i}`);
    }
  }
});
test('steps up one block, not two', () => {
  const w = empty(); w.setTile(105, 59, T.STONE); w.setTile(110, 59, T.STONE); w.setTile(110, 58, T.STONE);
  const b = newBody(100, 59);
  for (let i = 0; i < 240; i++) stepBody(w, b, { ...still, dir: 1 }, 1 / 60);
  assert.ok(b.x / 32 > 106 && b.x / 32 < 110, String(b.x / 32));
});
test('stands on platforms and drops through them', () => {
  const w = empty(); w.setTile(100, 55, T.PLATFORM);
  const b = newBody(100, 52);
  for (let i = 0; i < 90; i++) stepBody(w, b, still, 1 / 60);
  assert.equal(b.y + b.h, 55 * 32);
  stepBody(w, b, { ...still, down: true }, 1 / 60);
  for (let i = 0; i < 90; i++) stepBody(w, b, still, 1 / 60);
  assert.equal(b.y + b.h, 60 * 32);
});
test('better rock needs a better pickaxe', () => {
  const w = empty(); w.setTile(100, 59, T.IRON);
  assert.deepEqual(breakTime(w, 100, 59, false, { pick: 1, axe: 1 }, { pick: 1, axe: 1 }), { need: 2 });
  assert.ok(breakTime(w, 100, 59, false, { pick: 1.6, axe: 1 }, { pick: 2, axe: 1 }).time > 0);
});
test('chopping the base fells the whole tree', () => {
  const d = generate('HOME'), w = new World(d);
  let x = 0, y = 0;
  for (let i = 0; i < d.tiles.length && !x; i++) if (d.tiles[i] === T.TRUNK && d.tiles[i + d.w] === T.GRASS) { x = i % d.w; y = Math.floor(i / d.w); }
  const drops = breakAt(w, x, y, false, () => 0.5);
  assert.ok(drops.filter(q => q.id === 'wood').length >= 4);
  for (let k = 0; k < 9; k++) assert.notEqual(w.tile(x, y - k), T.TRUNK);
});
test('building rules', () => {
  const w = empty(), b = newBody(100, 59);
  assert.ok(!canPlace(w, 'dirt', 100, 59, b), 'not on yourself');
  assert.ok(!canPlace(w, 'dirt', 104, 50, b), 'not in mid air');
  assert.ok(placeAt(w, 'dirt', 104, 59, b, 0));
  assert.ok(placeAt(w, 'door', 106, 59, b, 0)); assert.equal(w.tile(106, 58), T.DOOR_TOP);
  assert.deepEqual(breakAt(w, 106, 58, false).map(d => d.id), ['door']);
  assert.equal(w.tile(106, 59), T.AIR); assert.equal(w.tile(106, 58), T.AIR);
  assert.ok(placeAt(w, 'plank_wall', 108, 59, far, 0)); assert.equal(w.wall(108, 59), W.PLANKS);
});
test('removing a block drops what stood on it', () => {
  const w = empty(); placeAt(w, 'workbench', 100, 59, far, 0);
  assert.deepEqual(breakAt(w, 100, 60, false).map(d => d.id).sort(), ['stone', 'workbench']);
});
test('acorns grow into trees, even while away', () => {
  const w = empty(); w.setTile(100, 60, T.GRASS); assert.ok(placeAt(w, 'acorn', 100, 59, far, 1000));
  growWorld(w, 2000); assert.equal(w.tile(100, 59), T.SAPLING);
  growWorld(w, 1000 + 86400000); assert.equal(w.tile(100, 59), T.TRUNK);
});
test('crafting uses ingredients, and a full bag loses nothing', () => {
  const bag = newBag(); addItem(bag, 'wood', 1);
  const r = RECIPES.find(q => q.out === 'planks');
  assert.equal(craft(bag, r, new Set()), 'ok'); assert.equal(count(bag, 'planks'), 2); assert.equal(count(bag, 'wood'), 0);
  const full = Array.from({ length: BAG_SIZE }, () => ({ id: 'wood', n: 999 }));
  assert.equal(craft(full, r, new Set()), 'full'); assert.equal(count(full, 'wood'), 999 * BAG_SIZE);
});
test('every recipe, drop and tile name points at something real', () => {
  for (const r of RECIPES) for (const id of [r.out, ...r.in.map(q => q[0])]) assert.ok(ITEMS[id], id);
  for (const t of TILES) if (t.drop) assert.ok(ITEMS[t.drop], t.drop);
});
test('seasons last a real week and go round', () => {
  const wk = 7 * 86400000, s = [0, 1, 2, 3, 4].map(i => calendar(EPOCH + i * wk + 5).season);
  assert.deepEqual(s, ['spring', 'summer', 'autumn', 'winter', 'spring']);
});
