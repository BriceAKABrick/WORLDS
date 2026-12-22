import { T, W } from './tiles.js';
export interface ItemDef {
  id: string; name: string;
  tile?: number; wall?: number;
  tool?: 'pick' | 'axe'; tier?: number; power?: number;
  stack: number;
}
export const ITEMS: Record<string, ItemDef> = {};
const add = (id: string, name: string, o: Partial<ItemDef> = {}) => { ITEMS[id] = { id, name, stack: 999, ...o }; };
add('dirt', 'Dirt', { tile: T.DIRT });
add('stone', 'Stone', { tile: T.STONE });
add('slate', 'Slate', { tile: T.SLATE });
add('sand', 'Sand', { tile: T.SAND });
add('clay', 'Clay', { tile: T.CLAY });
add('wood', 'Wood');
add('acorn', 'Acorn', { tile: T.SAPLING });
add('flower', 'Flower', { tile: T.FLOWER });
add('mushroom', 'Mushroom', { tile: T.MUSHROOM });
add('glowshroom', 'Glowshroom', { tile: T.GLOWSHROOM });
add('coal', 'Coal');
add('copper_ore', 'Copper ore');
add('iron_ore', 'Iron ore');
add('gold_ore', 'Gold ore');
add('amethyst', 'Amethyst');
add('ruby', 'Ruby');
add('copper_bar', 'Copper bar');
add('iron_bar', 'Iron bar');
add('gold_bar', 'Gold bar');
add('planks', 'Planks', { tile: T.PLANKS });
add('stone_brick', 'Stone brick', { tile: T.STONEBRICK });
add('clay_brick', 'Clay brick', { tile: T.CLAYBRICK });
add('glass', 'Glass', { tile: T.GLASS });
add('platform', 'Platform', { tile: T.PLATFORM });
add('torch', 'Torch', { tile: T.TORCH });
add('lantern', 'Lantern', { tile: T.LANTERN });
add('workbench', 'Workbench', { tile: T.WORKBENCH });
add('furnace', 'Furnace', { tile: T.FURNACE });
add('door', 'Door', { tile: T.DOOR_BOTTOM });
add('table', 'Table', { tile: T.TABLE });
add('chair', 'Chair', { tile: T.CHAIR });
add('plank_wall', 'Plank wall', { wall: W.PLANKS });
add('stone_brick_wall', 'Stone brick wall', { wall: W.STONEBRICK });
add('clay_brick_wall', 'Clay brick wall', { wall: W.CLAYBRICK });
const tiers: [string, string, number, number][] = [['wood', 'Wooden', 1, 1], ['copper', 'Copper', 2, 1.6], ['iron', 'Iron', 3, 2.3], ['gold', 'Gold', 4, 3.2]];
for (const [id, name, tier, power] of tiers) {
  add(`${id}_pick`, `${name} pickaxe`, { tool: 'pick', tier, power, stack: 1 });
  add(`${id}_axe`, `${name} axe`, { tool: 'axe', tier, power, stack: 1 });
}

export type Station = 'workbench' | 'furnace';
export interface Recipe { out: string; n: number; in: [string, number][]; at?: Station }
export const RECIPES: Recipe[] = [
  { out: 'planks', n: 2, in: [['wood', 1]] },
  { out: 'torch', n: 4, in: [['wood', 1], ['coal', 1]] },
  { out: 'workbench', n: 1, in: [['planks', 8]] },
  { out: 'platform', n: 2, in: [['planks', 1]] },
  { out: 'plank_wall', n: 4, in: [['planks', 1]] },
  { out: 'door', n: 1, in: [['planks', 4]], at: 'workbench' },
  { out: 'table', n: 1, in: [['planks', 4]], at: 'workbench' },
  { out: 'chair', n: 1, in: [['planks', 3]], at: 'workbench' },
  { out: 'furnace', n: 1, in: [['stone', 20], ['coal', 2]], at: 'workbench' },
  { out: 'stone_brick', n: 2, in: [['stone', 2]], at: 'workbench' },
  { out: 'stone_brick_wall', n: 4, in: [['stone_brick', 1]], at: 'workbench' },
  { out: 'clay_brick', n: 2, in: [['clay', 2]], at: 'furnace' },
  { out: 'clay_brick_wall', n: 4, in: [['clay_brick', 1]], at: 'workbench' },
  { out: 'glass', n: 1, in: [['sand', 2]], at: 'furnace' },
  { out: 'copper_bar', n: 1, in: [['copper_ore', 3], ['coal', 1]], at: 'furnace' },
  { out: 'iron_bar', n: 1, in: [['iron_ore', 3], ['coal', 1]], at: 'furnace' },
  { out: 'gold_bar', n: 1, in: [['gold_ore', 3], ['coal', 1]], at: 'furnace' },
  { out: 'lantern', n: 1, in: [['iron_bar', 1], ['torch', 1]], at: 'workbench' },
  { out: 'copper_pick', n: 1, in: [['copper_bar', 6], ['wood', 4]], at: 'workbench' },
  { out: 'copper_axe', n: 1, in: [['copper_bar', 4], ['wood', 3]], at: 'workbench' },
  { out: 'iron_pick', n: 1, in: [['iron_bar', 6], ['wood', 4]], at: 'workbench' },
  { out: 'iron_axe', n: 1, in: [['iron_bar', 4], ['wood', 3]], at: 'workbench' },
  { out: 'gold_pick', n: 1, in: [['gold_bar', 6], ['wood', 4]], at: 'workbench' },
  { out: 'gold_axe', n: 1, in: [['gold_bar', 4], ['wood', 3]], at: 'workbench' },
];
