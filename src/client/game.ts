import { breakAt, breakTime, canPlace, growWorld, inReach, placeAt } from '../sim/actions.js';
import { calendar, daylight, hourOf } from '../sim/calendar.js';
import { addItem, bestTool, HOTBAR, room, type Slot } from '../sim/inventory.js';
import { ITEMS, type Station } from '../sim/items.js';
import { newBody, stepBody, type Body } from '../sim/physics.js';
import { hash2 } from '../sim/rng.js';
import { T, TILES } from '../sim/tiles.js';
import { TILE, type World } from '../sim/world.js';
import { sfx } from './audio.js';
import { drawCharacter, type PoseName, type Sprites } from './character.js';
import type { Input } from './input.js';
import { itemCanvas } from './item-art.js';
import type { Particle, Renderer } from './render.js';
import { clamp } from './px.js';
import { tileIcon } from './tile-art.js';

interface Loose { id: string; n: number; x: number; y: number; vx: number; vy: number; age: number }
interface Label { text: string; x: number; y: number; life: number; id: string; n: number }
const TIER = ['', 'wooden', 'copper', 'iron', 'gold'];
const chips = new Map<number, string[]>();
/** A few colours taken from a tile's own picture, for the bits that fly off it. */
function chipColors(t: number, wall = 0): string[] {
  const key = t + wall * 100; let c = chips.get(key);
  if (!c) { const b = tileIcon(t, wall); c = []; for (let i = 0; i < 400 && c.length < 6; i++) { const x = 4 + Math.floor(hash2(i, 1) * 24), y = 4 + Math.floor(hash2(i, 2) * 26), k = (y * 32 + x) * 4; if (b.data[k + 3] > 200) c.push(`rgb(${b.data[k]},${b.data[k + 1]},${b.data[k + 2]})`); } if (!c.length) c.push('#8fd05c'); chips.set(key, c); }
  return c;
}

export class Game {
  body: Body; loose: Loose[] = []; bits: Particle[] = []; labels: Label[] = [];
  selected = 0; back = false; dirty = false; paused = false;
  private mine = { x: -1, y: -1, t: 0, need: 0, tick: 0 }; private mode: 'none' | 'mine' | 'place' = 'none'; private placeWait = 0;
  private swing = -1; private tool = ''; private anim = 0; private idle = 0; private grow = 0; private told = 0; private acc = 0; private wasGround = true; private vy = 0;
  constructor(public world: World, public bag: Slot[], public sprites: Sprites, private r: Renderer, private input: Input, private ui: { toast(t: string): void; bagChanged(): void }) {
    this.body = newBody(world.d.spawn.x, world.d.spawn.y);
    this.unbury(); this.camera(1, true);
  }
  /** If someone walled up the spawn point, start just above whatever is there. */
  private unbury() { let { x, y } = this.world.d.spawn; while (y > 2 && (this.world.solid(x, y) || this.world.solid(x, y - 1))) y--; this.body = newBody(x, y); }
  get held(): string | null { return this.bag[this.selected]?.id ?? null; }
  private camera(dt: number, snap = false) {
    const b = this.body;
    // Look ahead only while running. Turning on the spot must not slide the block out from under a finger.
    const tx = b.x + b.w / 2 - this.r.w / 2 + b.vx * 0.12, ty = b.y + b.h / 2 + b.step - this.r.h * 0.5, k = snap ? 1 : 1 - Math.pow(0.0006, dt);
    this.cx += (tx - this.cx) * k; this.cy += (ty - this.cy) * (snap ? 1 : 1 - Math.pow(0.00004, dt));
    this.cx = clamp(this.cx, 0, Math.max(0, this.world.d.w * TILE - this.r.w)); this.cy = clamp(this.cy, -400, this.world.d.h * TILE - this.r.h);
    this.r.camX = Math.round(this.cx); this.r.camY = Math.round(this.cy);
  }
  private cx = 0; private cy = 0;
  stations(): Set<Station> {
    const s = new Set<Station>(), px = Math.floor((this.body.x + this.body.w / 2) / TILE), py = Math.floor((this.body.y + this.body.h - 1) / TILE);
    for (let y = -4; y <= 4; y++) for (let x = -5; x <= 5; x++) { const t = this.world.tile(px + x, py + y); if (t === T.WORKBENCH) s.add('workbench'); if (t === T.FURNACE) s.add('furnace'); }
    return s;
  }
  private target(p: { x: number; y: number }) { const q = this.r.canvas.getBoundingClientRect(); return { x: Math.floor(((p.x - q.left) * (this.r.w / q.width) + this.r.camX) / TILE), y: Math.floor(((p.y - q.top) * (this.r.h / q.height) + this.r.camY) / TILE) }; }
  private burst(tx: number, ty: number, cols: string[], n: number) { for (let i = 0; i < n && this.bits.length < 160; i++) this.bits.push({ x: tx * TILE + 6 + Math.random() * 20, y: ty * TILE + 6 + Math.random() * 20, vx: (Math.random() - 0.5) * 150, vy: -40 - Math.random() * 130, life: 0.4 + Math.random() * 0.35, color: cols[i % cols.length], size: Math.random() < 0.4 ? 3 : 2 }); }
  spill(id: string, n: number, x: number, y: number) { this.loose.push({ id, n, x, y, vx: (Math.random() - 0.5) * 90, vy: -90 - Math.random() * 60, age: 0 }); }
  /** Drops the held stack's extras on the ground in front of the player. */
  throwSlot(i: number) { const s = this.bag[i]; if (!s) return; this.bag[i] = null; const b = this.body; this.loose.push({ ...s, x: b.x + b.w / 2, y: b.y + 24, vx: b.facing * 210, vy: -130, age: -1.2 }); this.dirty = true; this.ui.bagChanged(); }
  private say(t: string, now: number) { if (now - this.told > 1600) { this.told = now; this.ui.toast(t); sfx.no(); } }

  private act(dt: number, now: number) {
    const aim = this.input.aim; this.placeWait -= dt;
    if (!aim || !this.input.enabled) { this.mode = 'none'; this.mine.t = 0; this.mine.x = -1; if (this.swing >= 0) { this.swing += dt * 3.4; if (this.swing >= 1) this.swing = -1; } return; }
    const { x, y } = this.target(aim), here = this.world.tile(x, y), id = this.held, item = id ? ITEMS[id] : null, reach = inReach(this.body, x, y);
    if (aim.fresh) {
      aim.fresh = false;
      const placeable = item && (item.tile !== undefined ? TILES[here].replaceable && !(here !== T.AIR && here === item.tile) : item.wall !== undefined && !this.back && this.world.wall(x, y) === 0 && !TILES[here].solid);
      this.mode = placeable && !this.back ? 'place' : 'mine';
    }
    const face = (x + 0.5) * TILE - (this.body.x + this.body.w / 2); if (Math.abs(face) > 14 && Math.abs(this.body.vx) < 20) this.body.facing = face > 0 ? 1 : -1;
    if (!reach) { this.mine.t = 0; this.mine.x = -1; this.swing = -1; return; }
    if (this.mode === 'place' && id) {
      if (this.placeWait <= 0 && canPlace(this.world, id, x, y, this.body) && placeAt(this.world, id, x, y, this.body, now)) {
        const s = this.bag[this.selected]!; if (--s.n === 0) this.bag[this.selected] = null;
        this.placeWait = 0.11; this.swing = 0.3; this.tool = ''; this.dirty = true; sfx.place(); this.ui.bagChanged();
      }
      if (this.swing >= 0) { this.swing += dt * 4; if (this.swing >= 1) this.swing = -1; }
      return;
    }
    if (this.mode !== 'mine') return;
    const pick = bestTool(this.bag, 'pick'), axe = bestTool(this.bag, 'axe'), P = (q: string | null, k: 'power' | 'tier') => (q ? ITEMS[q][k]! : k === 'power' ? 0.5 : 0);
    const res = breakTime(this.world, x, y, this.back, { pick: P(pick, 'power'), axe: P(axe, 'power') }, { pick: P(pick, 'tier'), axe: P(axe, 'tier') });
    if (!res) { this.mine.t = 0; this.mine.x = -1; if (this.swing >= 0) { this.swing += dt * 3.4; if (this.swing >= 1) this.swing = -1; } return; }
    const kind = !this.back && TILES[here].tool === 'axe' ? 'axe' : 'pick'; this.tool = (kind === 'axe' ? axe : pick) ?? '';
    this.swing = this.swing < 0 ? 0 : (this.swing + dt * 3.4) % 1;
    if ('need' in res) { this.say(`Needs a ${TIER[res.need]} pickaxe or better`, now); return; }
    const m = this.mine; if (m.x !== x || m.y !== y) { m.x = x; m.y = y; m.t = 0; m.tick = 0; }
    m.need = res.time; m.t += dt; m.tick -= dt;
    const wall = this.world.wall(x, y), hard = this.back ? wall !== 1 : ![T.DIRT, T.GRASS, T.SAND, T.CLAY, T.LEAVES, T.TALLGRASS, T.FLOWER].includes(here as 1), cols = this.back ? chipColors(0, wall) : here === T.DOOR_TOP ? chipColors(T.PLANKS) : chipColors(here);
    if (m.tick <= 0) { m.tick = 0.2; sfx.dig(hard); this.burst(x, y, cols, 2); }
    if (m.t >= m.need) {
      for (const d of breakAt(this.world, x, y, this.back)) this.spill(d.id, d.n, d.x * TILE + 16, d.y * TILE + 16);
      this.burst(x, y, cols, 9); sfx.break(hard); m.t = 0; m.x = -1; this.dirty = true;
    }
  }
  private items(dt: number) {
    const b = this.body, px = b.x + b.w / 2, py = b.y + b.h * 0.6;
    this.loose = this.loose.filter(d => {
      d.age += dt; const dx = px - d.x, dy = py - d.y, q = Math.hypot(dx, dy);
      if (d.age > 0.25 && q < 88 && room(this.bag, d.id) > 0) { const s = 330 * dt; if (q < 18) { const left = addItem(this.bag, d.id, d.n), got = d.n - left; this.gain(d.id, got); d.n = left; this.dirty = true; this.ui.bagChanged(); return left > 0; } d.x += (dx / q) * s; d.y += (dy / q) * s; d.vx = d.vy = 0; return true; }
      d.vy = Math.min(500, d.vy + 900 * dt); const solid = (x: number, y: number) => { const t = this.world.tile(Math.floor(x / TILE), Math.floor(y / TILE)); return TILES[t].solid || t === T.PLATFORM; };
      if (!solid(d.x + d.vx * dt, d.y)) d.x += d.vx * dt; else d.vx = 0;
      if (!solid(d.x, d.y + d.vy * dt + 8)) d.y += d.vy * dt; else { d.vy = 0; d.vx *= 0.8; }
      return d.age < 300;
    });
  }
  private gain(id: string, n: number) {
    sfx.pickup(); const old = this.labels.find(l => l.id === id && l.life > 0.3);
    if (old) { old.n += n; old.life = 1.3; old.text = `+${old.n} ${ITEMS[id].name}`; } else this.labels.push({ id, n, text: `+${n} ${ITEMS[id].name}`, x: 0, y: 0, life: 1.3 });
  }
  /** Called when leaving, so nothing on the floor is lost. */
  collectAll() { for (const d of this.loose) addItem(this.bag, d.id, d.n); this.loose = []; }

  frame(dt: number, now: number) {
    dt = Math.min(dt, 0.1);
    if (!this.paused) {
      this.acc += dt; const m = this.input.move(); let first = true;
      while (this.acc >= 1 / 120) {
        const g = this.body.onGround; if (!g) this.vy = this.body.vy;
        stepBody(this.world, this.body, first ? m : { ...m, jumpPressed: false }, 1 / 120); first = false; this.acc -= 1 / 120;
        if (g && this.body.vy < -300) sfx.jump();
      }
      if (first && m.jumpPressed) this.body.buffer = 0.12;
      if (this.body.onGround && !this.wasGround && this.vy > 420) { const tx = Math.floor((this.body.x + 10) / TILE), ty = Math.floor((this.body.y + this.body.h + 2) / TILE); this.burst(tx, ty - 1, chipColors(this.world.tile(tx, ty) || T.DIRT), 4); }
      this.wasGround = this.body.onGround;
      this.act(dt, now); this.items(dt);
      this.grow -= dt; if (this.grow <= 0) { this.grow = 5; growWorld(this.world, now); }
    }
    for (const p of this.bits) { p.life -= dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } this.bits = this.bits.filter(p => p.life > 0);
    for (const l of this.labels) l.life -= dt; this.labels = this.labels.filter(l => l.life > 0);
    this.camera(dt); this.draw(dt, now);
  }
  private draw(dt: number, now: number) {
    const r = this.r, b = this.body, hour = hourOf(now); r.setSeason(calendar(now).season);
    r.sky(hour, now % 1e7);
    const time = now % 1e7, g = r.beginWorld(time, b);
    if (this.mine.x >= 0 && this.mine.t > 0) this.cracks(g, this.mine.x, this.mine.y, this.mine.t / this.mine.need);
    for (const d of this.loose) g.drawImage(itemCanvas(d.id), Math.round(d.x - 8), Math.round(d.y - 8 + Math.sin(now / 260 + d.x) * 1.5), 16, 16);
    let pose: PoseName = 'idle', f = 0; this.idle += dt;
    if (!b.onGround && b.step === 0 && b.coyote < 0.05) { pose = b.vy < 40 ? 'jump' : 'fall'; }
    else if (Math.abs(b.vx) > 12) { pose = 'run'; this.anim += Math.abs(b.vx) * dt; f = Math.floor(this.anim / 14) % 8; }
    else { const q = this.idle % 4; f = q > 3.86 ? 5 : Math.floor(q / 0.65) % 5; }
    const held = this.swing >= 0 && this.tool ? this.tool : this.held;
    drawCharacter(g, this.sprites, b.x + b.w / 2, b.y + b.h + b.step, b.facing, pose, f, this.swing, held ? { canvas: itemCanvas(held), tool: !!ITEMS[held].tool } : null);
    for (const p of this.bits) { g.fillStyle = p.color; g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); }
    r.endWorld(hour, time, { x: (b.x + b.w / 2) / TILE, y: (b.y + b.h * 0.4) / TILE });
    r.drawWeather(dt, time, (daylight(hour) - 0.24) / 0.76);
    this.overlay(r.g);
  }
  private cracks(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
    g.fillStyle = 'rgba(12,8,20,.75)'; const n = Math.ceil(k * 7);
    for (let i = 0; i < n; i++) { let a = (i / 7) * 6.283 + hash2(x, y, i) * 0.8, px = 16, py = 16; for (let s = 0; s < 5 + k * 9; s++) { a += (hash2(x + s, y + i, 7) - 0.5) * 1.3; px += Math.cos(a) * 1.7; py += Math.sin(a) * 1.7; if (px > 1 && py > 1 && px < 30 && py < 30) g.fillRect(x * TILE + Math.round(px), y * TILE + Math.round(py), 2, s < 4 ? 2 : 1); } }
  }
  private overlay(g: CanvasRenderingContext2D) {
    const p = this.input.aim ?? this.input.hover;
    if (p && this.input.enabled) {
      const t = this.target(p), ok = inReach(this.body, t.x, t.y), x = t.x * TILE - this.r.camX, y = t.y * TILE - this.r.camY;
      g.fillStyle = !ok ? 'rgba(255,110,100,.75)' : this.back ? 'rgba(130,200,255,.9)' : 'rgba(255,248,220,.9)';
      for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [32, 0, -1, 1], [0, 32, 1, -1], [32, 32, -1, -1]]) { g.fillRect(x + cx + (sx < 0 ? -9 : 0), y + cy + (sy < 0 ? -2 : 0), 9, 2); g.fillRect(x + cx + (sx < 0 ? -2 : 0), y + cy + (sy < 0 ? -9 : 0), 2, 9); }
    }
    g.font = '700 11px ui-rounded, "SF Pro Rounded", system-ui, sans-serif'; g.textAlign = 'center'; const bx = Math.round(this.body.x + this.body.w / 2 - this.r.camX), by = Math.round(this.body.y - this.r.camY) - 14;
    this.labels.forEach((l, i) => { g.globalAlpha = Math.min(1, l.life * 2.5); const y = by - i * 13 - Math.round((1.3 - l.life) * 7); g.fillStyle = '#14101f'; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(l.text, bx + dx, y + dy); g.fillStyle = '#fff6dc'; g.fillText(l.text, bx, y); }); g.globalAlpha = 1;
  }
  select(i: number) { this.selected = ((i % HOTBAR) + HOTBAR) % HOTBAR; }
}
