import { hashString } from './rng.js';
import { T, TILES } from './tiles.js';
export const WORLD_W = 320;
export const WORLD_H = 170;
export const TILE = 32;
export const GEN_VERSION = 1;

export interface WorldData {
  name: string; seed: number; gen: number; w: number; h: number;
  tiles: Uint8Array; walls: Uint8Array;
  /** Row of the original ground surface in each column. */
  surface: Uint8Array;
  spawn: { x: number; y: number };
  /** Saplings: tile index -> real time when it becomes a tree. */
  growing: Record<string, number>;
  updated: number;
}
export function cleanName(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 18);
}
export const seedFor = (name: string) => hashString('worlds:' + name);

export class World {
  constructor(public d: WorldData, private onChange: (x: number, y: number) => void = () => {}) {}
  listen(fn: (x: number, y: number) => void) { this.onChange = fn; }
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.d.w && y < this.d.h; }
  /** Outside the world: solid at the sides and bottom, open sky above. */
  tile(x: number, y: number): number {
    if (x < 0 || x >= this.d.w || y >= this.d.h) return T.BEDROCK;
    return y < 0 ? T.AIR : this.d.tiles[y * this.d.w + x];
  }
  wall(x: number, y: number): number { return this.inside(x, y) ? this.d.walls[y * this.d.w + x] : 0; }
  solid(x: number, y: number) { return TILES[this.tile(x, y)].solid; }
  setTile(x: number, y: number, t: number) {
    if (!this.inside(x, y)) return;
    this.d.tiles[y * this.d.w + x] = t; this.onChange(x, y);
  }
  setWall(x: number, y: number, w: number) {
    if (!this.inside(x, y)) return;
    this.d.walls[y * this.d.w + x] = w; this.onChange(x, y);
  }
}
