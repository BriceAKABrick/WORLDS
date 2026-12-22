import { ITEMS } from '../sim/items.js';
import { Buf, box, circle, ellipse, hex, paint, poly, ramp, seg, union, type Ramp } from './px.js';
import { tileIcon } from './tile-art.js';

const METAL: Record<string, string> = { wood: '#a9743f', copper: '#dd8347', iron: '#b9c2ce', gold: '#f3c23c' };
const ORES: Record<string, string> = { copper_ore: '#e08a4a', iron_ore: '#cdb7a6', gold_ore: '#f6c93b' };
const bufs = new Map<string, HTMLCanvasElement>();

function draw(id: string): Buf {
  const it = ITEMS[id], b = new Buf(32, 32), r = (c: string): Ramp => ramp(c);
  if (it.tool) {
    const m = r(METAL[id.split('_')[0]]), handle = seg(7, 25, 23, 9, 1.5);
    if (it.tool === 'pick') { paint(b, handle, { ramp: r('#8a5a34') }); paint(b, union(seg(10, 5.5, 18, 6, 1.1, 2), seg(18, 6, 26, 14, 2.5), seg(26, 14, 26.5, 22, 2, 1.1)), { ramp: m }); }
    else { paint(b, handle, { ramp: r('#8a5a34') }); paint(b, poly([[16, 10], [13, 3.5], [21, 3], [28, 10], [28, 14], [24, 13], [20, 15]]), { ramp: m, round: 3 }); paint(b, seg(18.5, 13.5, 22, 10, 1.3), { ramp: r('#8a5a34'), outline: false }); }
    return b;
  }
  if (it.wall !== undefined) return tileIcon(0, it.wall);
  if (id === 'torch') { const src = tileIcon(it.tile!, 0); b.data.set(src.data); paint(b, poly([[16, 1], [21, 8], [19, 13], [13, 13], [11, 8]]), { ramp: r('#f08a2a'), outline: false }); paint(b, ellipse(16, 10, 2.4, 3.4), { ramp: r('#ffe27a'), outline: false, flat: true }); return b; }
  if (it.tile !== undefined) return tileIcon(it.tile, 0);
  if (ORES[id]) { paint(b, union(circle(12, 18, 7), circle(20, 20, 6), circle(18, 13, 5.5)), { ramp: r('#6d788b') }); for (const [x, y, s] of [[11, 17, 2.6], [19, 13, 2.3], [20, 21, 2.7], [14, 22, 1.6]]) paint(b, circle(x, y, s), { ramp: r(ORES[id]) }); return b; }
  if (id.endsWith('_bar')) { const c = r(METAL[id.slice(0, -4)]); paint(b, poly([[3, 23], [8, 13], [24, 9], [29, 18], [24, 21], [8, 26]]), { ramp: c, round: 1 }); paint(b, poly([[8, 13.5], [23, 10], [25, 15], [10, 19]]), { ramp: [c[1], c[2], c[3], c[4], c[4]], round: 1.2 }); return b; }
  switch (id) {
    case 'wood': for (const [x, y] of [[7, 19], [11, 11]]) { paint(b, seg(x, y + 1, x + 14, y + 1, 4.6), { ramp: r('#7a5236') }); paint(b, ellipse(x + 14, y + 1, 3.2, 4.2), { ramp: r('#d6a86e') }); b.rect(x + 13, y, 2, 2, hex('#a8743f')); } break;
    case 'coal': paint(b, poly([[6, 19], [9, 10], [17, 6], [25, 11], [27, 20], [19, 26], [10, 25]]), { ramp: r('#3a3947'), round: 3 }); b.rect(12, 11, 4, 2, hex('#7c7b90')); b.rect(18, 17, 3, 2, hex('#5b5a6b')); b.rect(11, 18, 2, 3, hex('#24232d')); break;
    case 'amethyst': case 'ruby': { const c = r(id === 'ruby' ? '#e83f5b' : '#a25fea'); paint(b, poly([[16, 3], [25, 11], [22, 24], [16, 29], [10, 24], [7, 11]]), { ramp: c, round: 3 }); paint(b, poly([[16, 5], [20, 12], [16, 26], [12, 12]]), { ramp: [c[1], c[2], c[3], c[4], c[4]], outline: false }); break; }
    default: paint(b, box(16, 16, 9, 9, 3), { ramp: r('#8456b8') });
  }
  return b;
}
export function itemCanvas(id: string): HTMLCanvasElement {
  let c = bufs.get(id); if (!c) bufs.set(id, (c = draw(id).canvas())); return c;
}
/** A fresh copy that can be put into the page. */
export function itemElement(id: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 32; c.className = 'item'; c.getContext('2d')!.drawImage(itemCanvas(id), 0, 0); return c;
}
