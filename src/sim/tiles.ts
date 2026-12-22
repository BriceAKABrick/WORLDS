/** Every tile that can sit in the front layer. Never renumber these: saved worlds store the numbers. */
export const T = {
  AIR: 0, DIRT: 1, GRASS: 2, STONE: 3, SLATE: 4, BEDROCK: 5, SAND: 6, CLAY: 7,
  COAL: 8, COPPER: 9, IRON: 10, GOLD: 11, AMETHYST: 12, RUBY: 13,
  TRUNK: 14, LEAVES: 15, SAPLING: 16, TALLGRASS: 17, FLOWER: 18, MUSHROOM: 19, GLOWSHROOM: 20,
  PLANKS: 21, STONEBRICK: 22, CLAYBRICK: 23, GLASS: 24, PLATFORM: 25, TORCH: 26,
  WORKBENCH: 27, FURNACE: 28, DOOR_BOTTOM: 29, DOOR_TOP: 30, TABLE: 31, CHAIR: 32, LANTERN: 33,
} as const;
/** Background walls. */
export const W = { NONE: 0, DIRT: 1, STONE: 2, SLATE: 3, PLANKS: 4, STONEBRICK: 5, CLAYBRICK: 6 } as const;

export type ToolKind = 'pick' | 'axe' | 'any';
export interface TileDef {
  name: string;
  solid: boolean;
  /** Blocks light like rock does. */
  opaque: boolean;
  /** Seconds to break with a power-1 tool. Infinity = unbreakable. */
  hardness: number;
  tool: ToolKind;
  /** Lowest tool tier that can break it. */
  tier: number;
  drop?: string;
  light: number;
  /** Falls apart when nothing holds it up from below. */
  needsGround: boolean;
  /** Building on top of it just replaces it. */
  replaceable: boolean;
  natural: boolean;
}
const def = (name: string, o: Partial<TileDef> = {}): TileDef => ({
  name, solid: true, opaque: true, hardness: 0.5, tool: 'pick', tier: 0, light: 0,
  needsGround: false, replaceable: false, natural: false, ...o,
});
const deco = (name: string, o: Partial<TileDef> = {}) =>
  def(name, { solid: false, opaque: false, hardness: 0.05, tool: 'any', needsGround: true, ...o });

export const TILES: TileDef[] = [];
TILES[T.AIR] = def('Air', { solid: false, opaque: false, replaceable: true, hardness: 0 });
TILES[T.DIRT] = def('Dirt', { hardness: 0.35, drop: 'dirt', natural: true });
TILES[T.GRASS] = def('Grass', { hardness: 0.4, drop: 'dirt', natural: true });
TILES[T.STONE] = def('Stone', { hardness: 0.8, drop: 'stone', natural: true });
TILES[T.SLATE] = def('Slate', { hardness: 1.4, tier: 2, drop: 'slate', natural: true });
TILES[T.BEDROCK] = def('Bedrock', { hardness: Infinity, natural: true });
TILES[T.SAND] = def('Sand', { hardness: 0.3, drop: 'sand', natural: true });
TILES[T.CLAY] = def('Clay', { hardness: 0.45, drop: 'clay', natural: true });
TILES[T.COAL] = def('Coal', { hardness: 0.9, drop: 'coal', natural: true });
TILES[T.COPPER] = def('Copper ore', { hardness: 1.0, drop: 'copper_ore', natural: true });
TILES[T.IRON] = def('Iron ore', { hardness: 1.4, tier: 2, drop: 'iron_ore', natural: true });
TILES[T.GOLD] = def('Gold ore', { hardness: 1.8, tier: 3, drop: 'gold_ore', natural: true });
TILES[T.AMETHYST] = def('Amethyst', { hardness: 2, tier: 3, drop: 'amethyst', light: 0.25, natural: true });
TILES[T.RUBY] = def('Ruby', { hardness: 2.6, tier: 4, drop: 'ruby', light: 0.25, natural: true });
TILES[T.TRUNK] = def('Tree', { solid: false, opaque: false, hardness: 1.2, tool: 'axe', drop: 'wood' });
TILES[T.LEAVES] = def('Leaves', { solid: false, opaque: false, hardness: 0.15, tool: 'any' });
TILES[T.SAPLING] = deco('Sapling', { drop: 'acorn' });
TILES[T.TALLGRASS] = deco('Tall grass', { replaceable: true });
TILES[T.FLOWER] = deco('Flower', { replaceable: true, drop: 'flower' });
TILES[T.MUSHROOM] = deco('Mushroom', { replaceable: true, drop: 'mushroom' });
TILES[T.GLOWSHROOM] = deco('Glowshroom', { drop: 'glowshroom', light: 0.55 });
TILES[T.PLANKS] = def('Planks', { hardness: 0.5, tool: 'axe', drop: 'planks' });
TILES[T.STONEBRICK] = def('Stone brick', { hardness: 0.9, drop: 'stone_brick' });
TILES[T.CLAYBRICK] = def('Clay brick', { hardness: 0.9, drop: 'clay_brick' });
TILES[T.GLASS] = def('Glass', { opaque: false, hardness: 0.25, tool: 'any', drop: 'glass' });
TILES[T.PLATFORM] = def('Platform', { solid: false, opaque: false, hardness: 0.2, tool: 'any', drop: 'platform' });
TILES[T.TORCH] = def('Torch', { solid: false, opaque: false, hardness: 0.05, tool: 'any', drop: 'torch', light: 0.95 });
TILES[T.WORKBENCH] = deco('Workbench', { hardness: 0.5, drop: 'workbench' });
TILES[T.FURNACE] = deco('Furnace', { hardness: 0.8, drop: 'furnace', light: 0.6 });
TILES[T.DOOR_BOTTOM] = deco('Door', { hardness: 0.5, drop: 'door' });
TILES[T.DOOR_TOP] = def('Door', { solid: false, opaque: false, hardness: 0.5, tool: 'any' });
TILES[T.TABLE] = deco('Table', { hardness: 0.4, drop: 'table' });
TILES[T.CHAIR] = deco('Chair', { hardness: 0.4, drop: 'chair' });
TILES[T.LANTERN] = def('Lantern', { solid: false, opaque: false, hardness: 0.1, tool: 'any', drop: 'lantern', light: 1 });

export interface WallDef { name: string; drop?: string; hardness: number; natural: boolean }
export const WALLS: WallDef[] = [
  { name: 'None', hardness: 0, natural: false },
  { name: 'Dirt wall', hardness: 0.25, natural: true },
  { name: 'Stone wall', hardness: 0.45, natural: true },
  { name: 'Slate wall', hardness: 0.7, natural: true },
  { name: 'Plank wall', hardness: 0.25, drop: 'plank_wall', natural: false },
  { name: 'Stone brick wall', hardness: 0.35, drop: 'stone_brick_wall', natural: false },
  { name: 'Clay brick wall', hardness: 0.35, drop: 'clay_brick_wall', natural: false },
];
