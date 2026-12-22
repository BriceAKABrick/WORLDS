import { fbm, hash2, makeRng, noise2, type Rng } from './rng.js';
import { T, W } from './tiles.js';
import { GEN_VERSION, seedFor, WORLD_H, WORLD_W, type WorldData } from './world.js';

/** Trees are a column of trunk with a round crown of leaves on top. Returns the cells to fill, or null if blocked. */
export function treeCells(get: (x: number, y: number) => number, x: number, ground: number, rng: Rng): [number, number, number][] | null {
  const height = 7 + Math.floor(rng() * 4), top = ground - height, r = 2 + (height > 7 ? 1 : 0);
  if (top - r < 2) return null;
  const cells: [number, number, number][] = [];
  for (let y = ground - 1; y > top; y--) {
    const t = get(x, y);
    if (t !== T.AIR && t !== T.SAPLING && t !== T.TALLGRASS && t !== T.FLOWER) return null;
    cells.push([x, y, T.TRUNK]);
  }
  for (let dy = -r; dy <= 1; dy++) for (let dx = -r; dx <= r; dx++) {
    const e = (dx * dx) / ((r + 0.35) ** 2) + (dy * dy) / ((r + 0.2) ** 2);
    if (e > 1 && !(e < 1.25 && rng() < 0.3)) continue;
    const t = get(x + dx, top + dy);
    if (t === T.AIR || t === T.TRUNK) cells.push([x + dx, top + dy, T.LEAVES]);
  }
  return cells;
}

export function generate(name: string): WorldData {
  const seed = seedFor(name), rng = makeRng(seed), w = WORLD_W, h = WORLD_H;
  const tiles = new Uint8Array(w * h), walls = new Uint8Array(w * h), surface = new Uint8Array(w);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? T.BEDROCK : tiles[y * w + x]);
  const put = (x: number, y: number, t: number) => { if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = t; };
  const spawnX = Math.floor(w * (0.4 + rng() * 0.2));

  // 1. Ground shape: rolling hills, flattened around the spawn point.
  const hilliness = 14 + rng() * 14;
  const raw = (x: number) => 40 + (fbm(x / 46, 0.5, seed + 1, 3) - 0.5) * hilliness * 1.7 + (noise2(x / 9, 7.5, seed + 2) - 0.5) * 3;
  const level = raw(spawnX);
  for (let x = 0; x < w; x++) {
    const flat = Math.max(0, 1 - Math.max(0, Math.abs(x - spawnX) - 5) / 10);
    surface[x] = Math.round(raw(x) * (1 - flat) + level * flat);
  }

  // 2. Layers.
  const slateLine = (x: number) => 112 + (fbm(x / 30, 3.5, seed + 3, 2) - 0.5) * 22;
  for (let x = 0; x < w; x++) {
    const s = surface[x], dirtDepth = 8 + noise2(x / 14, 1.5, seed + 4) * 9, slate = slateLine(x);
    for (let y = s; y < h; y++) {
      const d = y - s;
      let t: number = T.STONE;
      if (d < dirtDepth) t = d === 0 ? T.GRASS : T.DIRT;
      else if (y > slate) t = T.SLATE;
      else if (fbm(x / 9, y / 7, seed + 5, 2) > 0.66) t = T.DIRT;
      if (d > 2 && y < slate) {
        if (noise2(x / 8, y / 5, seed + 6) > 0.84) t = T.CLAY;
        else if (noise2(x / 10, y / 6, seed + 7) > 0.86) t = T.SAND;
      }
      put(x, y, t);
      if (d > 0) walls[y * w + x] = d < dirtDepth ? W.DIRT : y > slate ? W.SLATE : W.STONE;
    }
  }

  // 3. Caves: winding tunnels, wide caverns that grow with depth, and a few ways in from the surface.
  for (let x = 0; x < w; x++) for (let y = surface[x] + 7; y < h - 5; y++) {
    const depth = (y - surface[x]) / (h - surface[x]);
    const a = Math.abs(fbm(x / 26, y / 17, seed + 8, 3) - 0.5), b = Math.abs(fbm(x / 20, y / 26, seed + 9, 3) - 0.5);
    const cavern = fbm(x / 24, y / 13, seed + 10, 3);
    const nearTop = Math.min(1, (y - surface[x] - 6) / 8);
    if (a < 0.024 * nearTop || b < 0.017 * nearTop || cavern > 0.7 - depth * 0.1) put(x, y, T.AIR);
  }
  const carve = (cx: number, cy: number, r: number) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && y < h - 5) put(x, y, T.AIR);
  };
  const entrances = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < entrances; i++) {
    let x = 14 + ((i + 0.2 + rng() * 0.6) / entrances) * (w - 28);
    if (Math.abs(x - spawnX) < 14) x += x < spawnX ? -14 : 14;
    let y = surface[Math.floor(x)] - 1, dir = rng() < 0.5 ? -1 : 1;
    const steps = 34 + rng() * 34;
    for (let k = 0; k < steps; k++) {
      carve(x, y, 1.5 + rng() * 0.8);
      x += dir * (0.5 + rng() * 0.6); y += 0.35 + rng() * 0.6;
      if (rng() < 0.05) dir = -dir;
      if (x < 6 || x > w - 6) dir = -dir;
    }
  }

  // 4. Ore veins: small random walks, each kind in its own depth band.
  const vein = (t: number, tries: number, from: number, to: number, size: number) => {
    for (let i = 0; i < tries; i++) {
      let x = Math.floor(rng() * w), y = Math.floor(from + rng() * (to - from));
      const n = Math.max(2, Math.round(size * (0.6 + rng() * 0.8)));
      for (let k = 0; k < n * 3 && k < 60; k++) {
        const here = at(x, y);
        if (here === T.STONE || here === T.SLATE || (here === T.DIRT && t <= T.COPPER)) put(x, y, t);
        if (rng() < 0.5) x += rng() < 0.5 ? -1 : 1; else y += rng() < 0.5 ? -1 : 1;
      }
    }
  };
  vein(T.COAL, 95, 48, 125, 5); vein(T.COPPER, 85, 50, 115, 5);
  vein(T.IRON, 70, 80, h - 8, 4); vein(T.GOLD, 42, 112, h - 6, 3.4);
  vein(T.AMETHYST, 26, 118, h - 6, 1.6); vein(T.RUBY, 16, 138, h - 6, 1.4);

  // 5. A solid floor.
  for (let x = 0; x < w; x++) for (let y = h - 4; y < h; y++)
    if (y >= h - 1 || hash2(x, y, seed) < (y - (h - 5)) / 4) put(x, y, T.BEDROCK);

  // 6. Plants.
  let lastTree = -9;
  for (let x = 4; x < w - 4; x++) {
    const s = surface[x];
    if (at(x, s) !== T.GRASS || at(x, s - 1) !== T.AIR) continue;
    if (x - lastTree > 5 && Math.abs(x - spawnX) > 4 && rng() < 0.2) {
      const cells = treeCells(at, x, s, rng);
      if (cells) { for (const [cx, cy, t] of cells) put(cx, cy, t); lastTree = x; continue; }
    }
    const r = rng();
    if (r < 0.38) put(x, s - 1, T.TALLGRASS); else if (r < 0.5) put(x, s - 1, T.FLOWER);
  }
  for (let y = 46; y < h - 5; y++) for (let x = 1; x < w - 1; x++) {
    if (at(x, y) !== T.AIR || !walls[y * w + x]) continue;
    const g = at(x, y + 1);
    if (g !== T.DIRT && g !== T.STONE && g !== T.SLATE) continue;
    if (y < 105 ? rng() < 0.05 : rng() < 0.02) put(x, y, T.MUSHROOM);
    else if (y > 85 && rng() < 0.07) put(x, y, T.GLOWSHROOM);
  }
  // Exposed grass that lost its open sky to a cave mouth stays; dirt open to the sky turns to grass.
  for (let x = 0; x < w; x++) for (let y = 1; y < h; y++) {
    const t = at(x, y);
    if (t === T.AIR || t === T.TRUNK || t === T.LEAVES || t === T.TALLGRASS || t === T.FLOWER) continue;
    if (t === T.DIRT && y < surface[x] + 5) put(x, y, T.GRASS);
    break;
  }
  return { name, seed, gen: GEN_VERSION, w, h, tiles, walls, surface, spawn: { x: spawnX, y: surface[spawnX] - 1 }, growing: {}, updated: 0 };
}
