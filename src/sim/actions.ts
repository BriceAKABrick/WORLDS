/**
 * Every change a player can make to a world goes through here, with the rules checked.
 * Nothing in this folder touches the screen, so a server can run the same code later.
 */
import { treeCells } from './gen.js';
import { ITEMS } from './items.js';
import { makeRng } from './rng.js';
import { T, TILES, WALLS } from './tiles.js';
import { TILE, type World } from './world.js';

export const REACH = 5.5;
export const SAPLING_MS = 4 * 60000;
export interface Drop { id: string; n: number; x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

export function inReach(b: Box, tx: number, ty: number) {
  const dx = tx + 0.5 - (b.x + b.w / 2) / TILE, dy = ty + 0.5 - (b.y + b.h / 2) / TILE;
  return dx * dx + dy * dy <= REACH * REACH;
}
const supports = (world: World, x: number, y: number) => {
  const t = world.tile(x, y);
  return TILES[t].solid || t === T.PLATFORM || t === T.TABLE;
};
const drop = (out: Drop[], id: string | undefined, x: number, y: number, n = 1) => { if (id) out.push({ id, n, x, y }); };

function clearTile(world: World, x: number, y: number, out: Drop[], rng = Math.random) {
  const t = world.tile(x, y);
  if (t === T.AIR) return;
  delete world.d.growing[y * world.d.w + x];
  world.setTile(x, y, T.AIR);
  if (t === T.LEAVES) { if (rng() < 0.09) drop(out, 'acorn', x, y); }
  else if (t === T.TRUNK) drop(out, 'wood', x, y, 1 + (rng() < 0.45 ? 1 : 0));
  else drop(out, TILES[t].drop, x, y);
  if (t === T.DOOR_BOTTOM && world.tile(x, y - 1) === T.DOOR_TOP) world.setTile(x, y - 1, T.AIR);
  if (t === T.TRUNK) fellTree(world, x, y - 1, out, rng);
  const above = world.tile(x, y - 1);
  if (above !== T.AIR && (TILES[above].needsGround || above === T.TRUNK) && !supports(world, x, y)) clearTile(world, x, y - 1, out, rng);
  // Torches and lanterns need something to hang on.
  for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y + 1], [x, y - 1]]) {
    const n = world.tile(nx, ny);
    if ((n === T.TORCH || n === T.LANTERN) && !anchored(world, nx, ny)) clearTile(world, nx, ny, out, rng);
  }
}
/** Drops the trunk above the cut, then any leaves no other trunk is holding. */
function fellTree(world: World, x: number, y: number, out: Drop[], rng: () => number) {
  let top = y;
  while (world.tile(x, top) === T.TRUNK) {
    world.setTile(x, top, T.AIR); drop(out, 'wood', x, top, 1 + (rng() < 0.45 ? 1 : 0)); top--;
  }
  for (let ly = top - 6; ly <= top + 3; ly++) for (let lx = x - 4; lx <= x + 4; lx++) {
    if (world.tile(lx, ly) !== T.LEAVES) continue;
    let held = false;
    for (let dy = -1; dy <= 5 && !held; dy++) for (let dx = -3; dx <= 3; dx++)
      if (world.tile(lx + dx, ly + dy) === T.TRUNK) { held = true; break; }
    if (!held) { world.setTile(lx, ly, T.AIR); if (rng() < 0.09) drop(out, 'acorn', lx, ly); }
  }
}
function anchored(world: World, x: number, y: number) {
  return world.wall(x, y) > 0 || world.solid(x, y + 1) || world.solid(x, y - 1) || world.solid(x - 1, y) || world.solid(x + 1, y);
}

/** Seconds to break, or a reason it can't be broken. */
export function breakTime(world: World, x: number, y: number, back: boolean, power: { pick: number; axe: number }, tier: { pick: number; axe: number }):
  { time: number } | { need: number } | null {
  if (back) {
    const w = world.wall(x, y);
    if (!w || TILES[world.tile(x, y)].solid) return null;
    return { time: WALLS[w].hardness / Math.max(1, power.pick) };
  }
  const t = world.tile(x, y), d = TILES[t];
  if (t === T.AIR || !world.inside(x, y) || d.hardness === Infinity) return null;
  if (d.tool === 'any') return { time: d.hardness };
  if (d.tier > tier[d.tool]) return { need: d.tier };
  return { time: d.hardness / Math.max(0.5, power[d.tool]) };
}
export function breakAt(world: World, x: number, y: number, back: boolean, rng = Math.random): Drop[] {
  const out: Drop[] = [];
  if (back) {
    const w = world.wall(x, y);
    if (!w) return out;
    world.setWall(x, y, 0); drop(out, WALLS[w].drop, x, y);
    const t = world.tile(x, y);
    if ((t === T.TORCH || t === T.LANTERN) && !anchored(world, x, y)) clearTile(world, x, y, out, rng);
    return out;
  }
  if (world.tile(x, y) === T.DOOR_TOP) y++;
  clearTile(world, x, y, out, rng);
  return out;
}

export function canPlace(world: World, id: string, x: number, y: number, player: Box): boolean {
  const item = ITEMS[id];
  if (!item || !world.inside(x, y) || y < 1) return false;
  const touching = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const t = world.tile(x + dx, y + dy);
    return world.wall(x + dx, y + dy) > 0 || TILES[t].solid || t === T.PLATFORM;
  });
  if (item.wall !== undefined) return world.wall(x, y) === 0 && (touching || TILES[world.tile(x, y)].solid);
  if (item.tile === undefined) return false;
  const t = item.tile, d = TILES[t], here = world.tile(x, y);
  if (!TILES[here].replaceable || (here !== T.AIR && here === t)) return false;
  if (d.solid) {
    const px = x * TILE, py = y * TILE;
    if (px < player.x + player.w && px + TILE > player.x && py < player.y + player.h && py + TILE > player.y) return false;
  }
  if (t === T.SAPLING || t === T.FLOWER) { const g = world.tile(x, y + 1); return g === T.GRASS || g === T.DIRT; }
  if (t === T.TORCH || t === T.LANTERN) return anchored(world, x, y);
  if (t === T.DOOR_BOTTOM) return supports(world, x, y + 1) && TILES[world.tile(x, y - 1)].replaceable;
  if (d.needsGround) return supports(world, x, y + 1);
  return touching || world.wall(x, y) > 0;
}
export function placeAt(world: World, id: string, x: number, y: number, player: Box, now: number): boolean {
  if (!canPlace(world, id, x, y, player)) return false;
  const item = ITEMS[id];
  if (item.wall !== undefined) { world.setWall(x, y, item.wall); return true; }
  world.setTile(x, y, item.tile!);
  if (item.tile === T.DOOR_BOTTOM) world.setTile(x, y - 1, T.DOOR_TOP);
  if (item.tile === T.SAPLING) world.d.growing[y * world.d.w + x] = now + SAPLING_MS;
  // Grass covered by a block dies back to dirt.
  if (TILES[item.tile!].opaque && world.tile(x, y + 1) === T.GRASS) world.setTile(x, y + 1, T.DIRT);
  return true;
}

/** Slow changes: saplings become trees, open dirt near grass turns green. Safe to call after any time away. */
export function growWorld(world: World, now: number, rng = Math.random) {
  for (const key of Object.keys(world.d.growing)) {
    if (world.d.growing[key] > now) continue;
    const i = Number(key), x = i % world.d.w, y = Math.floor(i / world.d.w);
    if (world.tile(x, y) !== T.SAPLING) { delete world.d.growing[key]; continue; }
    const cells = treeCells((a, b) => world.tile(a, b), x, y + 1, makeRng(i ^ Math.floor(world.d.growing[key])));
    if (!cells) { world.d.growing[key] = now + 30000; continue; }
    delete world.d.growing[key];
    for (const [cx, cy, t] of cells) world.setTile(cx, cy, t);
  }
  for (let k = 0; k < 40; k++) {
    const x = 1 + Math.floor(rng() * (world.d.w - 2));
    for (let y = 1; y < world.d.h - 1; y++) {
      const t = world.tile(x, y);
      if (!TILES[t].opaque) continue;
      if (t === T.DIRT && Math.abs(y - world.d.surface[x]) < 14 &&
        [-1, 0, 1].some(dy => world.tile(x - 1, y + dy) === T.GRASS || world.tile(x + 1, y + dy) === T.GRASS)) world.setTile(x, y, T.GRASS);
      else if (t === T.GRASS && world.tile(x, y - 1) === T.AIR && rng() < 0.03) world.setTile(x, y - 1, rng() < 0.7 ? T.TALLGRASS : T.FLOWER);
      break;
    }
  }
}
