import { hash2, noise2 } from '../sim/rng.js';
import { T, TILES, W } from '../sim/tiles.js';
import type { Season } from '../sim/calendar.js';
import type { World } from '../sim/world.js';
import { Buf, clamp, css, hex, mix, scale, type RGB } from './px.js';

/** Rock and soil textures are 128px squares that repeat seamlessly, so the ground reads as one surface instead of a grid. */
const N = 128, M = N - 1;
type Tex = Uint32Array;
const make = (f: (x: number, y: number) => RGB): Tex => { const t = new Uint32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t[y * N + x] = f(x, y); return t; };
const pal = (...c: string[]) => c.map(hex);
const pick = (p: RGB[], v: number) => p[Math.floor(clamp(v, 0, 0.999) * p.length)];
/** Seamless cell noise: distance to nearest and second-nearest centre, plus the cell's own random value. */
function cells(x: number, y: number, size: number, sy: number, seed: number) {
  const nx = N / size, ny = N / sy, cx = Math.floor(x / size), cy = Math.floor(y / sy);
  let a = 1e9, b = 1e9, id = 0, ox = 0, oy = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const wx = (cx + i + nx) % nx, wy = (cy + j + ny) % ny;
    const px = (cx + i + 0.15 + hash2(wx, wy, seed) * 0.7) * size, py = (cy + j + 0.15 + hash2(wx, wy, seed + 1) * 0.7) * sy;
    const dx = (x - px) / size, dy = (y - py) / sy, d = Math.hypot(dx, dy);
    if (d < a) { b = a; a = d; id = hash2(wx, wy, seed + 2); ox = dx; oy = dy; } else if (d < b) b = d;
  }
  return { edge: b - a, id, ox, oy };
}
const n = (x: number, y: number, s: number, seed: number) => noise2(x / s, y / s, seed, N / s);

const DIRT = pal('#54331f', '#684026', '#7a4d2d', '#8b5a35');
const dirt = make((x, y) => {
  const c = cells(x, y, 16, 16, 40), v = n(x, y, 16, 1) * 0.5 + n(x, y, 4, 2) * 0.5;
  if (c.id > 0.6) { const r = Math.hypot(c.ox, c.oy * 1.35); if (r < 0.17) return c.oy < -0.03 ? hex('#b08659') : hex('#94693f'); if (r < 0.25) return hex('#4a2c1c'); }
  if (hash2(x >> 1, y >> 1, 3) > 0.975) return DIRT[0];
  return pick(DIRT, v * 1.15 - 0.05);
});
const rock = (p: RGB[], crack: RGB, size: number, sy: number, seed: number) => make((x, y) => {
  const wob = (n(x, y, 8, seed + 9) - 0.5) * 6, c = cells((x + wob + N) % N, y, size, sy, seed);
  if (c.edge < 0.075) return crack;
  const lit = -c.ox * 0.5 - c.oy * 0.8;
  let v = 0.3 + c.id * 0.34 + lit * 0.42 + (n(x, y, 4, seed + 5) - 0.5) * 0.22;
  if (c.edge < 0.17) v += lit > 0 ? 0.16 : -0.18;
  return pick(p, v);
});
const stone = rock(pal('#4c5566', '#5c6679', '#6d788b', '#808b9c', '#96a0ae'), hex('#39404f'), 32, 16, 10);
const slate = rock(pal('#25283f', '#2e3250', '#393e60', '#464c71', '#565d84'), hex('#1a1c30'), 32, 16, 20);
const bedrock = rock(pal('#15121f', '#1d1829', '#272035', '#332a45'), hex('#0c0a14'), 16, 16, 30);
const clay = make((x, y) => pick(pal('#8f4a3a', '#a35744', '#b56651', '#c67a62'), 0.5 + Math.sin((y + n(x, y, 16, 5) * 16) * (Math.PI / 8)) * 0.27 + (n(x, y, 4, 6) - 0.5) * 0.5));
const sand = make((x, y) => hash2(x, y, 8) > 0.985 ? hex('#a8834c') : pick(pal('#c9a25f', '#d8b570', '#e5c684', '#f0d79b'), 0.5 + Math.sin((y + n(x, y, 32, 7) * 22) * (Math.PI / 8)) * 0.2 + (n(x, y, 4, 8) - 0.5) * 0.55));
const planks = make((x, y) => {
  const row = y >> 3, yy = y & 7, xx = (x + (row % 2) * 32 + (row % 4 > 1 ? 16 : 0)) % 64, id = hash2(row, (x + (row % 2) * 32 + (row % 4 > 1 ? 16 : 0)) % N >> 6, 50);
  if (yy === 7) return hex('#5b3720'); if (xx === 0) return hex('#6a4327');
  if ((xx === 3 || xx === 61) && yy === 3) return hex('#4c2e1c');
  const g = n(x, y * 1, 4, 51) * 0.3 + noise2(x / 16, row * 3.1 + yy * 0.9, 52, 8, 0) * 0.7;
  return yy === 0 ? hex('#c99258') : pick(pal('#8f5e35', '#a06b3d', '#ae7846', '#ba8450'), g * 0.7 + id * 0.35);
});
const bricks = (p: RGB[], mortar: RGB, shine: RGB, seed: number) => make((x, y) => {
  const row = y >> 3, yy = y & 7, sx = (x + (row % 2) * 8) % N, xx = sx & 15;
  if (yy === 7 || xx === 15) return mortar;
  if (yy === 0 || xx === 0) return shine;
  return pick(p, hash2(sx >> 4, row, seed) * 0.6 + n(x, y, 4, seed + 1) * 0.4);
});
const stonebrick = bricks(pal('#6b7587', '#778295', '#848fa1'), hex('#444c5c'), hex('#a0aab8'), 60);
const claybrick = bricks(pal('#a24c3b', '#b25843', '#bf654d'), hex('#6c3630'), hex('#d8866b'), 62);
const bark = make((x, y) => {
  const v = noise2(x / 4, y / 16, 70, 32, 8);
  return pick(pal('#4b2f20', '#61402a', '#765036', '#8a6144'), v * 0.8 + n(x, y, 4, 71) * 0.25);
});
const TEX: Record<number, Tex> = {
  [T.DIRT]: dirt, [T.GRASS]: dirt, [T.STONE]: stone, [T.SLATE]: slate, [T.BEDROCK]: bedrock, [T.SAND]: sand, [T.CLAY]: clay,
  [T.PLANKS]: planks, [T.STONEBRICK]: stonebrick, [T.CLAYBRICK]: claybrick,
};
const WALLTEX: Record<number, Tex> = { [W.DIRT]: dirt, [W.STONE]: stone, [W.SLATE]: slate, [W.PLANKS]: planks, [W.STONEBRICK]: stonebrick, [W.CLAYBRICK]: claybrick };

const GRASS: Record<Season, RGB[]> = {
  spring: pal('#2f6b35', '#43903d', '#62b148', '#8fd05c'), summer: pal('#23602f', '#347f34', '#4c9c3b', '#74bb48'),
  autumn: pal('#7a4a22', '#a5682a', '#c98a34', '#e5b04b'), winter: pal('#8fa9c4', '#bfd3e4', '#dfebf4', '#ffffff'),
};
const LEAF: Record<Season, RGB[]> = {
  spring: pal('#2c6a3b', '#3f8a43', '#5cab4c', '#8acb60'), summer: pal('#1d5230', '#2a6d37', '#3d883c', '#5ea648'),
  autumn: pal('#7d2f20', '#a8462a', '#cf6a2e', '#eb9a3e'), winter: pal('#5f7f8c', '#8eadb8', '#c5d9e2', '#f3f9fc'),
};
export const leafColors = (s: Season) => LEAF[s].map(css);
const ORE: Record<number, { c: RGB[]; gem?: boolean }> = {
  [T.COAL]: { c: pal('#14131a', '#24232d', '#3a3947', '#5b5a6b') }, [T.COPPER]: { c: pal('#7a3a1e', '#b75f30', '#e08a4a', '#ffbd80') },
  [T.IRON]: { c: pal('#6d5a50', '#a78d7d', '#cdb7a6', '#efe2d4') }, [T.GOLD]: { c: pal('#8a5a12', '#d49a1f', '#f6c93b', '#fff0a0') },
  [T.AMETHYST]: { c: pal('#4b2080', '#7c3fc4', '#ab6cf0', '#e2c2ff'), gem: true }, [T.RUBY]: { c: pal('#7a0f2a', '#c01f3f', '#f0506a', '#ffc0c8'), gem: true },
};
/** Ore nuggets: 5 variants each, drawn once on a transparent tile. */
const oreCache = new Map<number, Buf>();
function oreArt(t: number, variant: number): Buf {
  const key = t * 8 + variant, old = oreCache.get(key); if (old) return old;
  const b = new Buf(32, 32), { c, gem } = ORE[t], spots: [number, number, number][] = [];
  for (let i = 0; i < 40 && spots.length < (gem ? 4 : 6); i++) {
    const r = gem ? 4 + hash2(i, variant, t) * 2 : 2.6 + hash2(i, variant, t) * 2.4, x = 6 + hash2(i, variant, t + 50) * 20, y = 6 + hash2(i, variant, t + 90) * 20;
    if (spots.every(s => Math.hypot(s[0] - x, s[1] - y) > s[2] + r + 0.5)) spots.push([x, y, r]);
  }
  for (const [cx, cy, r] of spots) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = gem ? Math.abs(dx) * 1.25 + Math.abs(dy) * 0.8 : Math.hypot(dx, dy * 1.15) + (hash2(x, y, t) - 0.5) * 0.7;
    if (d > r + 1) continue;
    if (d > r) { b.set(x, y, c[0]); continue; }
    b.set(x, y, gem ? (dx < -0.4 ? (dy < 0 ? c[3] : c[2]) : dy < 0 ? c[2] : c[1]) : dx + dy < -r * 0.55 ? c[3] : dx + dy > r * 0.6 ? c[1] : c[2]);
  }
  oreCache.set(key, b); return b;
}

/** Hand-placed sprites for plants and furniture. */
const spriteCache = new Map<string, Buf>();
const P = { wood: pal('#4c2e1c', '#8f5e35', '#ae7846', '#c99258'), iron: pal('#2a2f3b', '#5c6679', '#8b95a6', '#c4ccd6') };
export function sprite(t: number, season: Season, v = 0): Buf {
  const key = `${t}/${season}/${v}`, old = spriteCache.get(key); if (old) return old;
  const b = new Buf(32, 32), g = GRASS[season], h = (i: number) => hash2(i, v, t);
  const stem = (x: number, y0: number, len: number, lean: number, c: RGB[]) => { for (let i = 0; i < len; i++) { const q = i / len; b.set(Math.round(x + lean * q * q), y0 - i, q > 0.65 ? c[3] : q > 0.3 ? c[2] : c[1]); if (q < 0.45) b.set(Math.round(x + lean * q * q) + 1, y0 - i, c[1]); } };
  const wood = (x: number, y: number, w: number, hh: number) => { b.rect(x, y, w, hh, P.wood[2]); b.rect(x, y, w, 1, P.wood[3]); if (hh > 2) b.rect(x, y + hh - 1, w, 1, P.wood[1]); };
  switch (t) {
    case T.TALLGRASS: for (let i = 0; i < 9; i++) stem(2 + i * 3 + h(i) * 2, 31, 7 + h(i + 20) * 12, (h(i + 40) - 0.5) * 9, g); break;
    case T.FLOWER: {
      const col = pal('#ff7d92', '#ffd257', '#f4f1ff', '#8fa8ff', '#ff9f4d')[Math.floor(h(1) * 5)];
      for (let i = 0; i < 4; i++) stem(6 + i * 6 + h(i) * 2, 31, 5 + h(i + 9) * 4, (h(i + 5) - 0.5) * 6, g);
      stem(15, 31, 15, 1, g); b.set(13, 25, g[2]); b.set(12, 24, g[3]); b.set(18, 22, g[2]); b.set(19, 21, g[3]);
      for (const [x, y] of [[0, -3], [-3, 0], [3, 0], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) b.rect(15 + x, 14 + y, 2, 2, y > 0 ? scale(col, 0.82) : col);
      b.rect(15, 14, 2, 2, hex('#ffe08a')); if (col === hex('#ffd257')) b.rect(15, 14, 2, 2, hex('#a8642a'));
      break;
    }
    case T.MUSHROOM: case T.GLOWSHROOM: {
      const glow = t === T.GLOWSHROOM, cap = glow ? pal('#17627a', '#2aa7b8', '#5fe0dc', '#c8fff4') : pal('#7c2a26', '#b8433a', '#d9604f', '#f29a80'), st = glow ? pal('#3c7f96', '#8fd3dc') : pal('#b09a80', '#eadcc4');
      const one = (x: number, y: number, r: number) => {
        b.rect(x - 1, y, 3, 32 - y, st[1]); b.rect(x + 1, y, 1, 32 - y, st[0]);
        for (let j = -r; j <= 0; j++) { const w = Math.round(Math.sqrt(r * r - j * j) * 1.35); for (let i = -w; i <= w; i++) b.set(x + i, y + j, j === 0 ? cap[0] : i < -w * 0.2 && j < -r * 0.45 ? cap[3] : i > w * 0.5 ? cap[1] : cap[2]); }
        b.set(x + 1, y - Math.ceil(r / 2), cap[3]);
      };
      one(11 + Math.floor(h(1) * 5), 22, 6); one(23, 27, 3); if (h(2) > 0.4) one(5, 28, 2);
      break;
    }
    case T.SAPLING: { stem(15, 31, 14, 0, P.wood); for (const [x, y, r] of [[15, 15, 5], [10, 20, 3], [21, 19, 3]]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) b.set(x + i, y + j, LEAF[season][i + j < -r * 0.5 ? 3 : i + j > r * 0.5 ? 1 : 2]); b.outline(LEAF[season][0]); break; }
    case T.PLATFORM: wood(0, 0, 32, 6); b.rect(0, 6, 32, 1, P.wood[0]); for (const x of [2, 28]) b.rect(x, 2, 2, 2, P.iron[1]); for (const x of [10, 21]) b.rect(x, 1, 1, 5, P.wood[1]); break;
    case T.TORCH: b.rect(14, 14, 4, 15, P.wood[2]); b.rect(17, 14, 1, 15, P.wood[1]); b.rect(13, 12, 6, 4, hex('#3b2a26')); b.rect(13, 12, 6, 1, hex('#6a4a3a')); b.outline(P.wood[0]); break;
    case T.LANTERN: b.rect(15, 2, 2, 4, P.iron[2]); b.rect(10, 6, 12, 3, P.iron[2]); b.rect(10, 6, 12, 1, P.iron[3]); b.rect(11, 9, 10, 12, hex('#ffcf6b')); b.rect(14, 12, 4, 7, hex('#fff6cf')); b.rect(10, 21, 12, 3, P.iron[1]); b.rect(11, 9, 1, 12, P.iron[1]); b.rect(20, 9, 1, 12, P.iron[1]); b.outline(P.iron[0]); break;
    case T.WORKBENCH:
      wood(1, 13, 30, 5); wood(3, 18, 4, 14); wood(25, 18, 4, 14); wood(7, 24, 18, 3);
      b.rect(5, 9, 9, 4, P.iron[2]); b.rect(5, 9, 9, 1, P.iron[3]); b.rect(12, 6, 3, 7, P.wood[1]); b.rect(19, 10, 9, 3, P.iron[1]); b.rect(19, 10, 9, 1, P.iron[3]); b.outline(P.wood[0]); break;
    case T.FURNACE:
      for (let y = 3; y < 32; y++) for (let x = 2; x < 30; x++) if (!(y < 6 && (x < 5 || x > 26))) b.set(x, y, stonebrick[(y + 5) * N + x + 16]);
      b.rect(8, 14, 16, 13, hex('#1c1720')); b.rect(10, 12, 12, 2, hex('#1c1720')); b.rect(8, 27, 16, 2, hex('#444c5c')); b.rect(9, 6, 14, 2, hex('#39404f')); b.outline(hex('#262b37')); break;
    case T.TABLE: wood(1, 11, 30, 5); wood(4, 16, 4, 16); wood(24, 16, 4, 16); b.rect(8, 18, 16, 2, P.wood[1]); b.outline(P.wood[0]); break;
    case T.CHAIR: wood(8, 3, 4, 29); wood(8, 18, 16, 4); wood(20, 22, 4, 10); b.rect(12, 6, 2, 9, P.wood[1]); b.outline(P.wood[0]); break;
    case T.GLASS: {
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const s = (x + y) % 32; b.set(x, y, s > 8 && s < 13 || s === 15 ? hex('#ffffff') : hex('#a9dcea'), s > 8 && s < 13 || s === 15 ? 120 : 60); }
      break;
    }
  }
  spriteCache.set(key, b); return b;
}
/** Doors swing open by themselves; `open` picks the drawing. Covers two tiles, bottom one at y=32. */
const doorCache: Buf[] = [];
export function door(open: boolean): Buf {
  const i = open ? 1 : 0; if (doorCache[i]) return doorCache[i];
  const b = new Buf(32, 64);
  if (open) { b.rect(2, 1, 6, 63, P.wood[2]); b.rect(2, 1, 1, 63, P.wood[3]); b.rect(6, 1, 2, 63, P.wood[1]); }
  else {
    for (let y = 1; y < 64; y++) for (let x = 4; x < 28; x++) b.set(x, y, x === 4 || y === 1 ? P.wood[3] : (x - 4) % 6 === 5 ? P.wood[1] : planks[((x * 2) & M) * N + (y & M)] === hex('#5b3720') ? P.wood[2] : P.wood[2]);
    for (const y of [9, 49]) { b.rect(4, y, 24, 3, P.iron[1]); b.rect(4, y, 24, 1, P.iron[2]); }
    b.rect(10, 17, 12, 11, hex('#7fc0d6')); b.rect(10, 17, 12, 1, P.wood[0]); b.rect(15, 17, 2, 11, P.wood[1]); b.rect(11, 18, 3, 3, hex('#d6f3f8')); b.rect(23, 36, 3, 4, hex('#f6c93b'));
  }
  b.outline(P.wood[0]); return (doorCache[i] = b);
}
export const plantsSway = (t: number) => t === T.TALLGRASS || t === T.FLOWER || t === T.SAPLING;

/** Leaf clusters are costly to work out, so they are looked up from one shared 128px map. */
const leafMap = Array.from({ length: N * N }, (_, i) => cells(i & M, i >> 7, 8, 8, 90));
const line = (f: (i: number) => number) => { const a = new Float32Array(32); for (let i = 0; i < 32; i++) a[i] = f(i); return a; };
const natural = (t: number) => TILES[t].natural;
const texOf = (t: number): Tex => TEX[t] ?? (t >= T.COAL && t <= T.RUBY ? stone : dirt);
/** Rock an ore sits in: slate if it has slate neighbours, otherwise stone. */
function host(w: World, x: number, y: number, t: number): number {
  if (t < T.COAL || t > T.RUBY) return t === T.GRASS ? T.DIRT : t;
  let s = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = w.tile(x + i, y + j); if (q === T.SLATE) s++; else if (q === T.STONE) s--; }
  return s > 0 || (s === 0 && y > 112) ? T.SLATE : T.STONE;
}
const wob = (a: number, s: number) => noise2(a / 5, s, 80);

/**
 * Draws one tile of the world into `out` (a wider RGBA image) at ox, oy.
 * Edges are worked out from the neighbours, so exposed rock gets rounded, uneven outlines.
 */
export function drawTile(world: World, tx: number, ty: number, season: Season, out: Uint8ClampedArray, stride: number, ox: number, oy: number) {
  const put = (x: number, y: number, c: RGB, a = 255) => {
    const i = ((oy + y) * stride + ox + x) * 4;
    if (a === 255 || out[i + 3] === 0) { out[i] = c >> 16; out[i + 1] = (c >> 8) & 255; out[i + 2] = c & 255; out[i + 3] = a; return; }
    const k = a / 255; out[i] += ((c >> 16) - out[i]) * k; out[i + 1] += (((c >> 8) & 255) - out[i + 1]) * k; out[i + 2] += ((c & 255) - out[i + 2]) * k; out[i + 3] = Math.max(out[i + 3], a);
  };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) out[((oy + y) * stride + ox + x) * 4 + 3] = 0;
  const t = world.tile(tx, ty), d = TILES[t], wx0 = tx * 32, wy0 = ty * 32;

  // Back wall. Underground gaps with no wall show darkness, not sky.
  const w = world.wall(tx, ty);
  if (!w && ty > world.d.surface[tx] + 1) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) put(x, y, 0x0f0d18);
  if (w) {
    const tex = WALLTEX[w], open = (x: number, y: number) => !world.wall(x, y) && !world.solid(x, y);
    const e = [open(tx, ty - 1), open(tx + 1, ty), open(tx, ty + 1), open(tx - 1, ty)], nat = w <= W.SLATE;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      let m = 99;
      if (e[0]) m = Math.min(m, y); if (e[1]) m = Math.min(m, 31 - x); if (e[2]) m = Math.min(m, 31 - y); if (e[3]) m = Math.min(m, x);
      if (nat && m < 9) m -= wob(wx0 + x + (wy0 + y), 3) * 6;
      if (m < 0) continue;
      const c = tex[((wy0 + y) & M) * N + ((wx0 + x) & M)];
      put(x, y, m < 1.2 ? mix(scale(c, 0.25), 0x0d0b18, 0.5) : mix(scale(c, nat ? 0.4 : 0.6), 0x151228, nat ? 0.34 : 0.2));
    }
  }
  const above = ty > 0 ? world.tile(tx, ty - 1) : T.AIR;

  if (d.solid && t !== T.GLASS) {
    const open = (x: number, y: number) => { const q = world.tile(x, y); return !TILES[q].solid || q === T.GLASS; };
    const U = open(tx, ty - 1), R = open(tx + 1, ty), D = open(tx, ty + 1), L = open(tx - 1, ty);
    const UL = !U && !L && open(tx - 1, ty - 1), UR = !U && !R && open(tx + 1, ty - 1), DL = !D && !L && open(tx - 1, ty + 1), DR = !D && !R && open(tx + 1, ty + 1);
    const nat = natural(t), h = host(world, tx, ty, t), base = texOf(h), grass = t === T.GRASS, g = GRASS[season];
    const near: (Tex | null)[] = []; // neighbour textures, for ragged borders between soil and rock
    if (nat) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = world.tile(tx + i, ty + j); near.push(TILES[q].solid && natural(q) ? texOf(host(world, tx + i, ty + j, q)) : null); }
    const ore = ORE[t] ? oreArt(t, Math.floor(hash2(tx, ty, 9) * 5)) : null;
    const mixed = near.some(q => q && q !== base);
    const WT = line(i => (nat && (U || D) ? wob(wx0 + i, 1) * 4 - 0.6 : 0)), WL = line(i => (nat && (L || R) ? wob(wy0 + i, 2) * 4 - 0.6 : 0));
    const HANG = grass ? line(i => 7 + Math.floor(noise2((wx0 + i) / 2.2, 5.5, 83) * 9)) : WT, SIDE = grass ? line(i => 3 + noise2((wy0 + i) / 2.5, 6.5, 84) * 5) : WT;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const wx = wx0 + x, wy = wy0 + y;
      const wt = WT[x], wl = WL[y];
      const du = U ? y - wt : 99, dd = D ? 31 - y - wt : 99, dl = L ? x - wl : 99, dr = R ? 31 - x - wl : 99;
      let e = Math.min(du, dd, dl, dr);
      const r = nat ? 9 : 0;
      if (r) {
        const cx = Math.min(dl, dr), cy = Math.min(du, dd);
        if (cx < r && cy < r) e = r - Math.hypot(r - cx, r - cy);
        if (UL) e = Math.min(e, Math.hypot(x, y) - 1.5); if (UR) e = Math.min(e, Math.hypot(31 - x, y) - 1.5);
        if (DL) e = Math.min(e, Math.hypot(x, 31 - y) - 1.5); if (DR) e = Math.min(e, Math.hypot(31 - x, 31 - y) - 1.5);
      }
      if (e < -0.5) continue;
      let tex = base;
      if (mixed && (x < 8 || y < 8 || x > 23 || y > 23)) {
        const sx = x + (noise2(wx / 5, wy / 5, 81) - 0.5) * 15, sy = y + (noise2(wx / 5, wy / 5, 82) - 0.5) * 15;
        tex = near[(sy < 0 ? 0 : sy > 31 ? 2 : 1) * 3 + (sx < 0 ? 0 : sx > 31 ? 2 : 1)] ?? base;
      }
      let c = tex[(wy & M) * N + (wx & M)];
      const oi = ore ? (y * 32 + x) * 4 : 0;
      const isOre = ore && ore.data[oi + 3] > 0;
      if (isOre) c = (ore!.data[oi] << 16) | (ore!.data[oi + 1] << 8) | ore!.data[oi + 2];
      if (e < (nat ? 1.4 : 1)) c = nat ? mix(scale(c, 0.34), 0x120d1e, 0.4) : mix(scale(c, 0.45), 0x120d1e, 0.3);
      else if (e < (nat ? 4 : 2) && !isOre) c = (du <= e + 0.5 || dl <= e + 0.5) ? mix(c, 0xfff0d0, 0.16) : scale(c, 0.78);
      if (grass) {
        // A thick mat on top that hangs down unevenly, wrapping round exposed sides.
        const hang = HANG[x], side = L ? x : R ? 31 - x : 99;
        const mat = U ? du : 99, sideMat = (L || R) && U && side < SIDE[y] && y < 17 ? side + 3 : 99, q = Math.min(mat / hang, sideMat / 9);
        if (q < 1) { const v = hash2(wx, Math.floor(wy / 3), 85); c = q > 0.84 ? g[0] : du < 2 ? g[3] : q < 0.34 ? (v > 0.55 ? g[3] : g[2]) : q < 0.62 ? (v > 0.8 ? g[3] : v < 0.2 ? g[1] : g[2]) : g[1]; if (e < 0.4 && du > 1) c = g[0]; }
      }
      put(x, y, c);
    }
  } else if (t === T.LEAVES) {
    const lf = LEAF[season], leafy = (x: number, y: number) => world.tile(x, y) === T.LEAVES || world.solid(x, y);
    const e = [!leafy(tx, ty - 1), !leafy(tx + 1, ty), !leafy(tx, ty + 1) , !leafy(tx - 1, ty)];
    if (world.tile(tx, ty + 1) === T.TRUNK) drawTrunk(tx, ty, put, true);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const wx = wx0 + x, wy = wy0 + y;
      const cx = Math.min(e[3] ? x : 99, e[1] ? 31 - x : 99), cy = Math.min(e[0] ? y : 99, e[2] ? 31 - y : 99);
      let m = Math.min(cx, cy); if (cx < 16 && cy < 16) m = 16 - Math.hypot(16 - cx, 16 - cy);
      const c = leafMap[(wy & M) * N + (wx & M)], rough = c.edge < 0.22 ? 4 : 0;
      if (m < 14) m -= wob(wx + wy * 0.7, 5) * 8 + rough - 2;
      if (m < 0) continue;
      let v = 0.42 + (-c.ox * 0.45 - c.oy * 0.75) * 0.75 + (c.id - 0.5) * 0.3 + (noise2(wx / 22, wy / 22, 92) - 0.5) * 0.4;
      if (c.edge < 0.1) v -= 0.3;
      let col = m < 1.3 ? scale(lf[0], 0.6) : pick(lf, v);
      if (season === 'spring' && c.id > 0.84 && m > 2 && Math.hypot(c.ox, c.oy) < 0.27) col = c.oy < 0 ? hex('#ffd3e2') : hex('#f79abb');
      put(x, y, col);
    }
  } else if (t === T.TRUNK) drawTrunk(tx, ty, put, false);
  else if (t !== T.AIR && t !== T.DOOR_BOTTOM && t !== T.DOOR_TOP && !plantsSway(t)) blit(sprite(t, season, Math.floor(hash2(tx, ty, 4) * 4)), put);

  function drawTrunk(x0: number, y0: number, p: typeof put, inLeaves: boolean) {
    const foot = world.solid(x0, y0 + 1), top = world.tile(x0, y0 - 1) !== T.TRUNK && world.tile(x0, y0 - 1) !== T.LEAVES && !inLeaves;
    for (let y = top ? 2 : 0; y < 32; y++) {
      const half = 6 + noise2((wy0 + y) / 9, 8.5, 95) * 2 + (foot && y > 20 ? (y - 20) ** 2 / 20 : 0), a = 16 - half, z = 16 + half;
      for (let x = Math.max(0, Math.floor(a)); x < Math.min(32, z); x++) {
        const q = (x - a) / (z - a), c = bark[((wy0 + y) & M) * N + ((x + x0 * 13) & M)];
        p(x, y, x < a + 1 || x > z - 1.6 ? hex('#2c1a16') : top && y < 5 ? (y === 2 ? hex('#2c1a16') : hex('#d6a86e')) : q < 0.3 ? mix(c, 0xffe2b0, 0.14) : q > 0.68 ? scale(c, 0.72) : c);
      }
    }
  }
  function blit(b: Buf, p: typeof put) { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const i = (y * 32 + x) * 4; if (b.data[i + 3]) p(x, y, (b.data[i] << 16) | (b.data[i + 1] << 8) | b.data[i + 2], b.data[i + 3]); } }

  // Grass blades and snow poke up over the edge into the tile above.
  const below = world.tile(tx, ty + 1);
  if (below === T.GRASS && !d.solid) {
    const g = GRASS[season];
    for (let x = 0; x < 32; x++) {
      const v = hash2(wx0 + x, ty, 86), hgt = season === 'winter' ? 1 + Math.floor(noise2((wx0 + x) / 6, 2, 87) * 3) : v > 0.72 ? 4 : v > 0.42 ? 2 : 1;
      for (let i = 0; i < hgt; i++) put(x, 31 - i, i === hgt - 1 ? g[3] : g[2]);
    }
  }
  if (season === 'winter' && above === T.AIR && t !== T.GRASS && d.solid && natural(t) && ty <= world.d.surface[tx] + 2)
    for (let x = 0; x < 32; x++) for (let i = 0; i < 3 + noise2((wx0 + x) / 5, 4, 88) * 4; i++) put(x, i, i < 2 ? 0xffffff : 0xbfd3e4);
}

/** Icon for a placeable tile: the tile on its own, as if nothing were next to it. */
export function tileIcon(t: number, wall: number): Buf {
  const lone = { tile: (x: number, y: number) => (x === 0 && y === 0 ? t : T.AIR), wall: () => 0, solid: (x: number, y: number) => x === 0 && y === 0 && TILES[t]?.solid, d: { surface: [99] } } as unknown as World;
  const b = new Buf(32, 32);
  if (wall) {
    const tex = WALLTEX[wall];
    for (let y = 3; y < 29; y++) for (let x = 3; x < 29; x++) b.set(x, y, mix(scale(tex[(y + 5) * N + x], 0.62), 0x151228, 0.15));
    b.outline(0x120d1e); return b;
  }
  if (t === T.DOOR_BOTTOM) { const d = door(false); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const i = (y * 2 * 32 + Math.min(31, x * 2 - 16)) * 4; if (x >= 8 && x < 24) b.set(x, y, (d.data[i] << 16) | (d.data[i + 1] << 8) | d.data[i + 2], d.data[i + 3]); } return b; }
  if (plantsSway(t)) return sprite(t, 'summer', 1);
  drawTile(lone, 0, 0, 'summer', b.data, 32, 0, 0);
  return b;
}
