/**
 * The character is a posed skeleton, not a stack of fixed pictures.
 *
 * Every garment is built from the same bones as the body part it covers, a little thicker:
 *   skin < trousers < boots,  skin < sleeve < glove,  head < hair < hat
 * and each limb is dressed before the next limb is drawn over it. So clothing follows every pose,
 * new clothes work with every animation automatically, and nothing pokes through.
 */
import { both, box, Buf, circle, ellipse, grow, hex, minus, paint, poly, ramp, scale, seg, union, type Ramp, type Sdf } from './px.js';

export const FRAME_W = 72, FRAME_H = 92, FOOT_Y = 88, MID_X = 35;

export const SKINS = ['#ffdcc2', '#f3c19c', '#dda078', '#bd7f56', '#94593a', '#6b3f2a', '#9fd3a8', '#a9b6ef'];
export const HAIRCOLORS = ['#2b2230', '#5a3825', '#8f5a30', '#d9a441', '#f0dfa8', '#c4502e', '#8c96a8', '#e87fa8', '#4aa3c9', '#6a53b8'];
export const EYES = ['#4a3020', '#2f6ea8', '#3a8a4f', '#8a4fb0', '#a8702a', '#3d4658'];
export const DYES = ['#f2eee4', '#3b3f52', '#c9443e', '#e88a3a', '#efc84a', '#6fae4a', '#2f7f6b', '#4aa7d6', '#3f5fb0', '#8456b8', '#e085ab', '#8a5a3a'];

export interface Look {
  skin: number; hair: string; hairColor: number; eyes: number;
  hat: string; hatColor: number; top: string; topColor: number;
  bottom: string; bottomColor: number; shoes: string; shoesColor: number; back: string; backColor: number;
}
export const DEFAULT_LOOK: Look = {
  skin: 1, hair: 'messy', hairColor: 1, eyes: 1, hat: 'none', hatColor: 3, top: 'hoodie', topColor: 6,
  bottom: 'pants', bottomColor: 1, shoes: 'boots', shoesColor: 11, back: 'none', backColor: 2,
};
interface Top { name: string; sleeve: number; hem: number; bulk: number; kind?: 'stripes' | 'hood' | 'jacket' | 'buttons' | 'belt' }
export const HAIRS: Record<string, string> = { short: 'Short', messy: 'Messy', long: 'Long', bun: 'Bun', curly: 'Curly', ponytail: 'Ponytail', bald: 'None' };
export const TOPS: Record<string, Top> = {
  tee: { name: 'T-shirt', sleeve: 0.42, hem: 0, bulk: 0.7 },
  striped: { name: 'Striped top', sleeve: 0.92, hem: 0, bulk: 0.7, kind: 'stripes' },
  hoodie: { name: 'Hoodie', sleeve: 0.95, hem: 1, bulk: 1.3, kind: 'hood' },
  jacket: { name: 'Jacket', sleeve: 0.95, hem: 1, bulk: 1.2, kind: 'jacket' },
  tunic: { name: 'Tunic', sleeve: 0.6, hem: 8, bulk: 1, kind: 'belt' },
  coat: { name: 'Long coat', sleeve: 0.95, hem: 13, bulk: 1.3, kind: 'buttons' },
  tank: { name: 'Tank top', sleeve: 0, hem: 0, bulk: 0.5 },
};
export const BOTTOMS: Record<string, { name: string; len: number; bulk: number; skirt?: number; bib?: boolean }> = {
  pants: { name: 'Trousers', len: 1, bulk: 0.7 }, baggy: { name: 'Baggy trousers', len: 0.95, bulk: 1.5 },
  shorts: { name: 'Shorts', len: 0.5, bulk: 1 }, overalls: { name: 'Overalls', len: 1, bulk: 0.9, bib: true },
  skirt: { name: 'Skirt', len: 0.2, bulk: 0.7, skirt: 10 },
};
export const SHOES: Record<string, { name: string; high: number; bulk: number }> = {
  boots: { name: 'Boots', high: 0.42, bulk: 1.5 }, sneakers: { name: 'Trainers', high: 0.12, bulk: 0.8 },
  tallboots: { name: 'Tall boots', high: 0.88, bulk: 1.5 }, barefoot: { name: 'Barefoot', high: 0, bulk: 0 },
};
export const HATS: Record<string, string> = { none: 'None', cap: 'Cap', beanie: 'Beanie', straw: 'Straw hat', miner: 'Miner helmet', wizard: 'Wizard hat', headband: 'Headband', crown: 'Crown' };
export const BACKS: Record<string, string> = { none: 'None', cape: 'Cape', backpack: 'Backpack' };

type P = [number, number];
/** Angles are measured from hanging straight down; positive swings forward. */
const reach = (p: P, a: number, l: number): P => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
interface LegPose { thigh: number; knee: number }
interface Pose { near: LegPose; far: LegPose; nearArm: [number, number]; farArm: [number, number]; bob: number; lean: number; grounded: boolean; sway: number; blink?: boolean }
export type PoseName = 'idle' | 'run' | 'jump' | 'fall';
export const FRAMES: Record<PoseName, number> = { idle: 6, run: 8, jump: 1, fall: 1 };

function poseOf(name: PoseName, f: number): Pose {
  if (name === 'run') {
    const p = (f / 8) * Math.PI * 2, leg = (q: number): LegPose => ({ thigh: Math.sin(q) * 0.72 + 0.08, knee: 0.18 + 0.95 * Math.max(0, Math.cos(q)) });
    const arm = (q: number): [number, number] => [Math.sin(q) * 0.75, Math.sin(q) * 0.75 + 0.75];
    return { near: leg(p), far: leg(p + Math.PI), nearArm: arm(p + Math.PI), farArm: arm(p), bob: 0, lean: 1.5, grounded: true, sway: 5 + Math.sin(p * 2) * 1.5 };
  }
  if (name === 'jump') return { near: { thigh: 0.75, knee: 1.05 }, far: { thigh: -0.1, knee: 0.55 }, nearArm: [-0.7, -0.2], farArm: [0.9, 1.7], bob: 0, lean: 0.5, grounded: false, sway: -1 };
  if (name === 'fall') return { near: { thigh: 0.35, knee: 0.55 }, far: { thigh: -0.3, knee: 0.35 }, nearArm: [-1.25, -1.6], farArm: [1.3, 1.9], bob: 0, lean: 0, grounded: false, sway: 7 };
  const breathe = [0, 0, 1, 1, 0, 0][f % 6]; // frame 5 is the blink
  return { near: { thigh: -0.05, knee: 0.02 }, far: { thigh: 0.07, knee: 0.05 }, nearArm: [-0.1, 0.12], farArm: [0.12, 0.35], bob: breathe, lean: 0, grounded: true, sway: 0, blink: f === 5 };
}
const THIGH = 9.5, SHIN = 8.5, UPPER = 7.8, FORE = 7.2, LEG_R = 3.5, ARM_R = 2.7;
const HIP_Y = FOOT_Y - 4 - THIGH - SHIN;

interface Look2 { skin: Ramp; hair: Ramp; hat: Ramp; top: Ramp; bottom: Ramp; shoes: Ramp; back: Ramp }
const rampCache = new Map<string, Ramp>();
const rmp = (c: string) => { let r = rampCache.get(c); if (!r) rampCache.set(c, (r = ramp(c))); return r; };
const colors = (l: Look): Look2 => ({ skin: rmp(SKINS[l.skin]), hair: rmp(HAIRCOLORS[l.hairColor]), hat: rmp(DYES[l.hatColor]), top: rmp(DYES[l.topColor]), bottom: rmp(DYES[l.bottomColor]), shoes: rmp(DYES[l.shoesColor]), back: rmp(DYES[l.backColor]) });

/** A two-bone limb covered from its root down to `to` (0..1 of its length). */
function limb(a: P, b: P, c: P, la: number, lb: number, r: number, to: number, r2 = r): Sdf {
  const cut = to * (la + lb);
  if (cut <= la) { const t = cut / la; return seg(a[0], a[1], a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r); }
  const t = Math.min(1, (cut - la) / lb);
  return union(seg(a[0], a[1], b[0], b[1], r), seg(b[0], b[1], b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t, r, r2));
}
/** The lower `from`..end part of a limb's second bone. */
const cuff = (b: P, c: P, from: number, r: number) => seg(c[0] + (b[0] - c[0]) * from, c[1] + (b[1] - c[1]) * from, c[0], c[1], r);

function drawLeg(buf: Buf, hip: P, pose: LegPose, l: Look, c: Look2, dark: boolean) {
  const shade = (r: Ramp): Ramp => (dark ? (r.map(v => scale(v, 0.8)) as Ramp) : r);
  const knee = reach(hip, pose.thigh, THIGH), sa = pose.thigh - pose.knee, ankle = reach(knee, sa, SHIN);
  const toe: P = [ankle[0] + Math.cos(sa * 0.7) * 3.6, ankle[1] + 1.6 - Math.sin(sa * 0.7) * 3.6];
  const foot = (g: number) => union(seg(ankle[0] - 0.8, ankle[1] + 1.4, toe[0], toe[1], 2.5 + g * 0.55, 2.2 + g * 0.55));
  paint(buf, limb(hip, knee, ankle, THIGH, SHIN, LEG_R - 0.4, 1), { ramp: shade(c.skin) });
  paint(buf, foot(0), { ramp: shade(c.skin) });
  const b = BOTTOMS[l.bottom], s = SHOES[l.shoes];
  paint(buf, limb(hip, knee, ankle, THIGH, SHIN, LEG_R + b.bulk - 0.4, b.len, LEG_R + b.bulk * 0.8 - 0.6), { ramp: shade(c.bottom) });
  if (s.bulk) {
    const shoe = shade(c.shoes);
    if (s.high > 0.15) paint(buf, cuff(knee, ankle, s.high, LEG_R + s.bulk - 0.7), { ramp: shoe });
    paint(buf, foot(s.bulk), { ramp: shoe });
    // Sole
    const sole = l.shoes === 'sneakers' ? shade(rmp('#f2eee4')) : (shoe.map(v => scale(v, 0.55)) as Ramp);
    const line = Math.max(ankle[1], toe[1]) + 2.2;
    if (Math.abs(sa) < 0.5) paint(buf, foot(s.bulk), { ramp: sole, outline: false, flat: true, only: (_x, y) => y >= line });
  }
}
function drawArm(buf: Buf, sh: P, a: [number, number], l: Look, c: Look2, dark: boolean): P {
  const shade = (r: Ramp): Ramp => (dark ? (r.map(v => scale(v, 0.8)) as Ramp) : r), t = TOPS[l.top];
  const el = reach(sh, a[0], UPPER), wr = reach(el, a[1], FORE), hand = reach(wr, a[1], 1.2);
  paint(buf, limb(sh, el, wr, UPPER, FORE, ARM_R, 1), { ramp: shade(c.skin) });
  paint(buf, circle(hand[0], hand[1], 2.9), { ramp: shade(c.skin) });
  if (t.sleeve) {
    const white = rmp('#f2eee4');
    paint(buf, limb(sh, el, wr, UPPER, FORE, ARM_R + t.bulk, t.sleeve), { ramp: shade(c.top), pattern: t.kind === 'stripes' ? (_x, y) => (Math.floor((y - sh[1] + 30) / 3) % 2 ? shade(white) : null) : undefined });
  }
  return hand;
}

function drawBody(buf: Buf, p: Pose, l: Look): { shoulder: P } {
  const c = colors(l);
  // Plant whichever foot is lowest on the ground, which also gives the run its bounce.
  const drop = (q: LegPose) => Math.cos(q.thigh) * THIGH + Math.cos(q.thigh - q.knee) * SHIN;
  const hipY = p.grounded ? Math.round(FOOT_Y - 4 - Math.max(drop(p.near), drop(p.far))) : HIP_Y;
  const by = hipY - HIP_Y + p.bob, x = MID_X, tx = x + p.lean, sy = 49.5 + by;
  const nearHip: P = [x - 2.6, hipY], farHip: P = [x + 2.8, hipY], nearSh: P = [tx - 6.2, sy + 1.6], farSh: P = [tx + 6, sy + 1.2];
  const hx = tx + 0.5, hy = 34.5 + by, head = box(hx, hy, 11.2, 10.2, 8.4), t = TOPS[l.top], b = BOTTOMS[l.bottom];
  const hatted = !['none', 'headband', 'crown'].includes(l.hat), brim = hy - 4;
  const under = hatted ? (_x: number, y: number) => y >= brim - 1 : undefined;

  // --- behind everything
  if (l.back === 'cape') {
    const s = p.sway, cape = poly([[tx - 7, sy - 1], [tx + 6, sy - 1], [tx + 5 - s * 0.4, hipY + 12], [tx - 11 - s * 1.5, hipY + 12 - Math.abs(s) * 0.5]]);
    paint(buf, grow(cape, 0.6), { ramp: c.back, pattern: (px, y) => (Math.floor(px + (y - sy) * (s * 0.06) + 40) % 6 === 0 ? ([c.back[0], c.back[1], c.back[1], c.back[2], c.back[3]] as Ramp) : null) });
  }
  if (l.back === 'backpack') { paint(buf, box(tx - 9.5, sy + 8, 6, 8, 3), { ramp: c.back }); paint(buf, box(tx - 11, sy + 11, 4, 3.4, 1.5), { ramp: c.back }); }
  if (l.hair === 'long') paint(buf, union(seg(hx - 6, hy + 2, hx - 7.5 - p.sway * 0.35, sy + 8, 6, 3.6), seg(hx + 1, hy + 4, hx, sy + 3, 7, 5)), { ramp: c.hair, only: under });
  if (l.hair === 'ponytail') paint(buf, union(circle(hx - 11, hy - 2, 3), seg(hx - 12, hy, hx - 14 - p.sway * 0.6, hy + 14 - Math.abs(p.sway) * 0.7, 3.8, 1.6)), { ramp: c.hair, only: under });

  // --- far arm, legs
  drawArm(buf, farSh, p.farArm, l, c, true);
  drawLeg(buf, farHip, p.far, l, c, true);
  drawLeg(buf, nearHip, p.near, l, c, false);

  // --- torso
  const torso = union(box((tx + x) / 2, sy + 6.5, 7.4, 8, 4), box(x, hipY - 1.5, 6.4, 4, 2.5));
  paint(buf, seg(tx, hy + 7, tx, sy + 1, 3), { ramp: c.skin });
  paint(buf, torso, { ramp: c.skin });
  const waist = hipY - 3.5;
  paint(buf, both(grow(torso, b.bulk), (_x, y) => waist - y), { ramp: c.bottom });
  /** Cloth hanging from the waist, always wide enough to cover both legs at its hem. */
  const drape = (len: number, bulk: number): Sdf => {
    const xs: number[] = [];
    for (const [h, q] of [[nearHip, p.near], [farHip, p.far]] as [P, LegPose][]) for (let k = 0; k <= 4; k++) {
      const d = (len * k) / 4, kn = reach(h, q.thigh, THIGH), pt = d <= THIGH ? reach(h, q.thigh, d) : reach(kn, q.thigh - q.knee, d - THIGH);
      xs.push(pt[0]);
    }
    const r = LEG_R + bulk + 0.9;
    return poly([[x - 6.8 - bulk, hipY - 4], [x + 6.8 + bulk, hipY - 4], [Math.max(...xs) + r, hipY + len], [Math.min(...xs) - r, hipY + len]]);
  };
  if (b.skirt) paint(buf, drape(b.skirt, b.bulk), { ramp: c.bottom, pattern: (px, y) => (y > hipY - 1 && (px + 60) % 5 === 0 ? ([c.bottom[0], c.bottom[1], c.bottom[1], c.bottom[2], c.bottom[3]] as Ramp) : null) });
  const shirtShape = both(grow(torso, Math.max(t.bulk, b.bulk + 0.3)), (_x, y) => y - (waist + 1.5 + Math.min(t.hem, 2)));
  const front = tx + 3.5; // centre line of the chest, turned slightly toward the viewer
  const white = rmp('#f2eee4');
  const shirtPattern = (px: number, y: number): Ramp | null => {
    if (t.kind === 'stripes') return Math.floor((y - sy + 30) / 3) % 2 ? white : null;
    if (t.kind === 'jacket' && px >= front - 2 && px <= front + 1) return white;
    if (t.kind === 'belt' && y >= waist - 1 && y <= waist + 1) return rmp('#6a4327');
    return null;
  };
  if (t.hem > 2) paint(buf, both(drape(t.hem, Math.max(t.bulk, b.bulk)), t.kind === 'buttons' ? minus(() => -9, poly([[front - 0.5, waist + 2], [front + 0.5, waist + 2], [front + 4, hipY + t.hem + 2], [front - 2, hipY + t.hem + 2]])) : () => -9), { ramp: c.top });
  paint(buf, shirtShape, { ramp: c.top, pattern: shirtPattern });
  if (l.top === 'tank') paint(buf, union(circle(tx + 7.6, sy + 1, 2.4), circle(tx - 7.6, sy + 1, 2.4)), { ramp: c.skin, outline: false, flat: true, only: (px, y) => torso(px + 0.5, y + 0.5) <= 0 });
  if (!t.kind || t.kind === 'stripes' || t.kind === 'jacket') paint(buf, ellipse(tx + 1.5, sy - 1, 4, 3), { ramp: c.skin, flat: true, outline: false, only: (_x, y) => y >= sy - 1 });
  if (t.kind === 'buttons') for (const k of [3, 7, 11]) buf.rect(Math.round(front), Math.round(sy + k), 2, 2, hex('#f6c93b'));
  if (t.kind === 'belt') buf.rect(Math.round(front) - 1, Math.round(waist) - 1, 3, 3, hex('#f6c93b'));
  if (t.kind === 'jacket') for (let y = Math.round(sy) + 2; y < waist + 2; y++) { buf.set(Math.round(front) - 3, y, c.top[0]); buf.set(Math.round(front) + 2, y, c.top[0]); }
  if (b.bib) {
    paint(buf, both(box(tx + 2.6, sy + 11, 5.2, 7, 1), grow(torso, t.bulk + 0.4)), { ramp: c.bottom });
    for (const k of [-2, 7]) { paint(buf, both(seg(tx + k, sy - 2, tx + k, sy + 6, 1), grow(torso, t.bulk + 0.4)), { ramp: c.bottom, outline: false }); buf.rect(Math.round(tx + k) - 1, Math.round(sy + 5), 2, 2, hex('#f6c93b')); }
    buf.rect(Math.round(tx + 1), Math.round(sy + 9), 5, 1, c.bottom[1]);
  }
  if (t.kind === 'hood') {
    paint(buf, both(grow(torso, t.bulk), box(tx + 2.5, sy + 12.5, 5, 2.8, 1.5)), { ramp: [c.top[1], c.top[1], c.top[2], c.top[3], c.top[4]] });
    paint(buf, union(ellipse(tx - 1, sy - 0.5, 9.4, 3.8), circle(tx - 7, sy, 4)), { ramp: c.top });
    buf.rect(Math.round(tx + 1), Math.round(sy + 3), 1, 5, white[2]); buf.rect(Math.round(tx + 5), Math.round(sy + 3), 1, 4, white[2]);
  }
  if (l.back !== 'none') { // straps and clasp
    if (l.back === 'cape') { paint(buf, both(ellipse(tx, sy - 0.5, 8.6, 2.6), (_x, y) => sy - 2.5 - y), { ramp: c.back }); buf.rect(Math.round(tx + 3), Math.round(sy), 2, 2, hex('#f6c93b')); }
    else paint(buf, both(seg(tx - 2.5, sy - 2, tx - 3.5, sy + 10, 1.1), grow(torso, 1.6)), { ramp: c.back });
  }

  // --- head
  paint(buf, head, { ramp: c.skin, round: 3 });
  const ear = Math.round(hx) - 7;
  const ey = Math.round(hy) - 1, ex = Math.round(hx) - 1, eye = hex(EYES[l.eyes]);
  for (const k of [0, 7]) {
    if (p.blink) { buf.rect(ex + k, ey + 4, 3, 1, 0x2a1a24); continue; }
    buf.rect(ex + k, ey, 3, 6, 0x2a1a24); buf.rect(ex + k, ey + 3, 3, 2, eye); buf.rect(ex + k, ey + 1, 1, 2, 0xffffff); buf.set(ex + k + 2, ey + 4, scale(eye, 1.6));
  }
  buf.rect(ex + 3, ey + 7, 3, 1, scale(c.skin[1], 0.6));
  const blush = rmp(SKINS[l.skin])[1];
  buf.rect(ex - 3, ey + 5, 2, 1, blush); buf.set(ex + 10, ey + 5, blush);

  // --- hair: hugs the skull, leaves the face open
  if (l.hair !== 'bald') {
    const fringe = (px: number) => (l.hair === 'messy' ? [0, 2, 3, 1, -1, 1, 3, 2][(Math.round(px - hx) + 80) % 8] : l.hair === 'curly' ? [0, 1, 1, 0][(Math.round(px - hx) + 80) % 4] : l.hair === 'short' ? -1.5 : Math.max(-3, 2.5 - Math.abs(px - hx + 2) * 0.55));
    const face: Sdf = (px, y) => Math.max(hx - 3.2 - px + (y > hy + 1 ? -1 : 0), hy - 5.5 + fringe(px) - y);
    const nape: Sdf = (_x, y) => y - (hy + (l.hair === 'short' ? 4 : 8));
    let hair: Sdf = both(minus(grow(head, 1.7), face), nape);
    if (l.hair === 'messy') hair = union(hair, both(union(poly([[hx - 9, hy - 9], [hx - 9, hy - 17], [hx - 2, hy - 11]]), poly([[hx - 3, hy - 10], [hx + 1, hy - 17.5], [hx + 6, hy - 10]]), poly([[hx + 4, hy - 9], [hx + 11, hy - 14.5], [hx + 12, hy - 6]]), poly([[hx - 10, hy - 4], [hx - 16, hy - 3], [hx - 11, hy + 3]])), (_x, y) => y - hy - 4));
    if (l.hair === 'curly') hair = union(hair, minus(union(circle(hx - 11, hy - 4, 5), circle(hx - 8, hy - 11, 5.2), circle(hx, hy - 13, 5.4), circle(hx + 8, hy - 10, 4.6), circle(hx - 12, hy + 3, 4.2)), both(face, (px, y) => Math.max(hx - 2 - px, hy - 6 - y))));
    if (l.hair === 'bun') hair = union(hair, circle(hx - 5, hy - 15, 5));
    paint(buf, hair, { ramp: c.hair, only: under, round: 3 });
    if (!hatted) for (const [dx, dy, w] of [[-5, -9, 5], [-7, -7, 3], [3, -9, 3]]) if (hair(hx + dx, hy + dy) < -1) buf.rect(Math.round(hx + dx), Math.round(hy + dy), w, 1, c.hair[3]);
  }
  paint(buf, circle(ear + 0.5, hy + 3, 2.2), { ramp: c.skin });

  // --- hat: thicker than the hair, and hair above the brim is hidden
  const crownOf = (g: number) => both(grow(head, g), (_x, y) => y - brim);
  const gold = rmp('#f0b93a'), h = c.hat;
  switch (l.hat) {
    case 'cap': paint(buf, crownOf(2.7), { ramp: h, round: 3 }); paint(buf, seg(hx + 3, brim, hx + 17, brim + 1, 1.8, 1.3), { ramp: h }); buf.rect(Math.round(hx) - 1, Math.round(hy) - 14, 3, 1, h[3]); break;
    case 'beanie': paint(buf, crownOf(2.9), { ramp: h, round: 3 }); paint(buf, box(hx, brim - 0.8, 14, 2.7, 2), { ramp: h, pattern: px => (px % 3 === 0 ? ([h[0], h[1], h[1], h[1], h[2]] as Ramp) : null) }); paint(buf, circle(hx - 1, hy - 16, 3), { ramp: rmp('#f2eee4') }); break;
    case 'straw': {
      const st = rmp('#e2b85e'), weave = (px: number, y: number): Ramp | null => ((px + y * 2) % 5 === 0 ? ([st[0], st[1], st[1], st[2], st[3]] as Ramp) : null);
      paint(buf, crownOf(2.5), { ramp: st, round: 3, pattern: weave }); paint(buf, box(hx, brim - 3.4, 13.4, 1.4, 0.5), { ramp: h, outline: false }); paint(buf, box(hx, brim, 18.5, 2.4, 2.4), { ramp: st, pattern: weave }); break;
    }
    case 'miner': paint(buf, crownOf(2.9), { ramp: h, round: 3 }); paint(buf, box(hx + 1, brim, 15.5, 1.4, 1), { ramp: h }); paint(buf, box(hx + 1, hy - 12, 1.6, 4.5, 1), { ramp: h, outline: false }); paint(buf, circle(hx + 8.5, hy - 9, 3.4), { ramp: rmp('#8b95a6') }); buf.rect(Math.round(hx) + 7, Math.round(hy) - 11, 3, 4, 0xfff6cf); break;
    case 'wizard': paint(buf, poly([[hx - 11, brim], [hx + 11, brim], [hx + 1, hy - 21], [hx - 9 - p.sway * 0.4, hy - 28], [hx - 6, hy - 19]]), { ramp: h, round: 3 }); paint(buf, crownOf(2.6), { ramp: h, outline: false, only: (_x, y) => y > brim - 6 }); paint(buf, box(hx, brim - 3, 12.6, 1.6, 0.5), { ramp: gold, outline: false }); paint(buf, box(hx, brim, 17.5, 2.3, 2.3), { ramp: h }); break;
    case 'headband': paint(buf, both(grow(head, 2.4), box(hx, hy - 6, 20, 1.6, 0)), { ramp: h }); break;
    case 'crown': { const y0 = hy - 10; paint(buf, poly([[hx - 8, y0 + 2], [hx - 9, y0 - 7], [hx - 4.5, y0 - 3], [hx, y0 - 9], [hx + 4.5, y0 - 3], [hx + 9, y0 - 7], [hx + 8, y0 + 2]]), { ramp: gold }); buf.rect(Math.round(hx) - 1, Math.round(y0) - 2, 2, 2, hex('#f0506a')); buf.rect(Math.round(hx) - 6, Math.round(y0) - 1, 2, 2, hex('#4aa7d6')); buf.rect(Math.round(hx) + 4, Math.round(y0) - 1, 2, 2, hex('#4aa7d6')); break; }
  }
  return { shoulder: nearSh };
}

export interface Drawn { canvas: HTMLCanvasElement; shoulder: P; arm: [number, number] }
/** Turns a look into ready-to-draw pictures, each made once and then reused. */
export class Sprites {
  private bodies = new Map<string, Drawn>();
  private arms = new Map<string, { canvas: HTMLCanvasElement; hand: P }>();
  constructor(public look: Look) {}
  body(name: PoseName, f: number): Drawn {
    const key = name + f; let d = this.bodies.get(key);
    if (!d) { const b = new Buf(FRAME_W, FRAME_H), p = poseOf(name, f), { shoulder } = drawBody(b, p, this.look); d = { canvas: b.canvas(), shoulder, arm: p.nearArm }; this.bodies.set(key, d); }
    return d;
  }
  /** Near arm in its own 48px picture, shoulder at 24,24, so any arm pose fits any body pose. */
  arm(a: [number, number]) {
    const q: [number, number] = [Math.round(a[0] * 12) / 12, Math.round(a[1] * 12) / 12], key = q.join(); let d = this.arms.get(key);
    if (!d) { const b = new Buf(48, 48), hand = drawArm(b, [24, 24], q, this.look, colors(this.look), false); d = { canvas: b.canvas(), hand }; this.arms.set(key, d); }
    return d;
  }
}
export interface Held { canvas: HTMLCanvasElement; tool: boolean }
/**
 * Draws the character with its feet at x, y. `swing` runs 0..1 through a tool swing, or is -1.
 * Order: body, then whatever is in the hand, then the near arm over the handle.
 */
export function drawCharacter(g: CanvasRenderingContext2D, s: Sprites, x: number, y: number, facing: number, pose: PoseName, frame: number, swing = -1, held: Held | null = null) {
  const b = s.body(pose, frame % FRAMES[pose]);
  let arm = b.arm;
  if (swing >= 0) { const k = swing < 0.35 ? swing / 0.35 : 1 - (swing - 0.35) / 0.65, a = 0.75 + (1 - k) * 1.75; arm = [a - 0.1, a + 0.35]; }
  else if (held) arm = [arm[0] * 0.45 + 0.1, arm[0] * 0.45 + (held.tool ? 1.05 : 1.35)];
  const n = s.arm(arm);
  g.save(); g.translate(Math.round(x), Math.round(y)); if (facing < 0) g.scale(-1, 1);
  g.imageSmoothingEnabled = false;
  g.drawImage(b.canvas, -MID_X, -FOOT_Y);
  const ox = Math.round(b.shoulder[0] - MID_X), oy = Math.round(b.shoulder[1] - FOOT_Y);
  if (held) {
    g.save(); g.translate(ox + n.hand[0] - 24, oy + n.hand[1] - 24);
    if (held.tool) { g.rotate(Math.PI * 0.75 - (arm[1] + 0.95)); g.drawImage(held.canvas, -10, -22); }
    else g.drawImage(held.canvas, 0, 0, 32, 32, -5, -12, 16, 16);
    g.restore();
  }
  g.drawImage(n.canvas, ox - 24, oy - 24);
  g.restore();
}
