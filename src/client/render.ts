import { daylight, type Season } from '../sim/calendar.js';
import { hash2, noise2 } from '../sim/rng.js';
import { T, TILES } from '../sim/tiles.js';
import { TILE, type World } from '../sim/world.js';
import { clamp, css, hex, mix, scale, type RGB } from './px.js';
import { door, drawTile, leafColors, plantsSway, sprite } from './tile-art.js';

const CH = 8, CPX = CH * TILE;
interface Chunk { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; img: ImageData; used: number; done: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const spriteCanvas = new Map<object, HTMLCanvasElement>();
const toCanvas = (b: ReturnType<typeof sprite>) => { let c = spriteCanvas.get(b); if (!c) spriteCanvas.set(b, (c = b.canvas())); return c; };

export class Renderer {
  g: CanvasRenderingContext2D; w = 0; h = 0;
  camX = 0; camY = 0;
  /** Everything that light falls on is drawn here first, then darkened, then laid over the sky. */
  private layer = mk(1, 1); lg = this.layer.getContext('2d')!;
  private chunks = new Map<number, Chunk>();
  private light = mk(1, 1); private lightG = this.light.getContext('2d')!; private lightImg: ImageData | null = null; private lv = new Float32Array(0);
  private hills: { key: string; c: HTMLCanvasElement[] } = { key: '', c: [] };
  private weather = Array.from({ length: 26 }, (_, i) => ({ x: hash2(i, 1) * 900, y: hash2(i, 2) * 500, s: 0.5 + hash2(i, 3) }));
  private frame = 0;
  constructor(public canvas: HTMLCanvasElement, public world: World, public season: Season) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.attach(world);
  }
  attach(world: World) { this.world = world; this.chunks.clear(); world.listen((x, y) => this.touched(x, y)); }
  setSeason(s: Season) { if (s !== this.season) { this.season = s; this.chunks.clear(); } }
  resize(w: number, h: number) {
    this.w = this.canvas.width = this.layer.width = w; this.h = this.canvas.height = this.layer.height = h;
    this.g.imageSmoothingEnabled = this.lg.imageSmoothingEnabled = false;
  }
  private touched(x: number, y: number) {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const tx = x + i, ty = y + j, c = this.chunks.get((ty >> 3) * 1000 + (tx >> 3));
      if (!c || !this.world.inside(tx, ty)) continue;
      const ox = (tx & 7) * 32, oy = (ty & 7) * 32;
      drawTile(this.world, tx, ty, this.season, c.img.data, CPX, ox, oy); c.g.putImageData(c.img, 0, 0, ox, oy, 32, 32);
    }
  }
  /** `budget` limits how many tiles are drawn now, so chunks off screen can be built a few tiles per frame. */
  private chunk(cx: number, cy: number, budget = CH * CH): Chunk {
    const key = cy * 1000 + cx; let c = this.chunks.get(key);
    if (!c) {
      const canvas = mk(CPX, CPX), g = canvas.getContext('2d')!; c = { canvas, g, img: g.createImageData(CPX, CPX), used: this.frame, done: 0 };
      this.chunks.set(key, c);
      if (this.chunks.size > 70) { let old = -1, t = Infinity; for (const [k, v] of this.chunks) if (v.used < t) { t = v.used; old = k; } if (old !== key) this.chunks.delete(old); }
    }
    if (c.done < CH * CH) {
      for (const end = Math.min(CH * CH, c.done + budget); c.done < end; c.done++) {
        const x = c.done % CH, y = Math.floor(c.done / CH);
        if (this.world.inside(cx * CH + x, cy * CH + y)) drawTile(this.world, cx * CH + x, cy * CH + y, this.season, c.img.data, CPX, x * 32, y * 32);
      }
      if (c.done === CH * CH) c.g.putImageData(c.img, 0, 0);
    }
    c.used = this.frame; return c;
  }

  // ---------- sky ----------
  sky(hour: number, time: number) {
    const g = this.g, day = (daylight(hour) - 0.24) / 0.76, dusk = Math.max(0, 1 - Math.min(Math.abs(hour - 6), Math.abs(hour - 19.8)) / 1.8);
    const W: Record<Season, [string, string]> = { spring: ['#5fb0e6', '#d3eef0'], summer: ['#3f9ce4', '#bfe6f2'], autumn: ['#6d9fc9', '#f0dfc4'], winter: ['#8fb4d3', '#e6eef4'] };
    const top = mix(mix(hex('#0a0e2a'), hex(W[this.season][0]), day), hex('#5a4a8f'), dusk * 0.5), low = mix(mix(hex('#28305e'), hex(W[this.season][1]), day), hex('#ff9d6b'), dusk * 0.75);
    const horizon = this.world.d.surface[clamp(Math.floor((this.camX + this.w / 2) / TILE), 0, this.world.d.w - 1)] * TILE - this.camY;
    const bands = 14, end = Math.max(this.h * 0.6, Math.min(this.h, horizon + 40));
    for (let i = 0; i < bands; i++) { g.fillStyle = css(mix(top, low, i / (bands - 1))); g.fillRect(0, Math.floor((end * i) / bands), this.w, Math.ceil(this.h - (end * i) / bands)); }
    if (day < 0.7) for (let i = 0; i < 70; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time / 700 + i * 2.1); g.globalAlpha = (1 - day / 0.7) * (0.35 + tw * 0.65); g.fillStyle = i % 7 ? '#dfe6ff' : '#ffe9c0';
      g.fillRect(Math.floor(hash2(i, 5) * this.w), Math.floor(hash2(i, 6) * this.h * 0.75), i % 9 ? 1 : 2, i % 9 ? 1 : 2);
    }
    g.globalAlpha = 1;
    const orb = (h: number, sun: boolean) => {
      if (h < 0 || h > 1) return;
      const x = Math.round(this.w * (0.08 + h * 0.84)), y = Math.round(this.h * (0.62 - Math.sin(h * Math.PI) * 0.48)), r = sun ? 13 : 10;
      const disc = (rad: number, c: string, a = 1, dx = 0) => { g.globalAlpha = a; g.fillStyle = c; for (let j = -rad; j <= rad; j++) { const q = Math.floor(Math.sqrt(rad * rad - j * j)); g.fillRect(x - q + dx, y + j, q * 2 + 1, 1); } g.globalAlpha = 1; };
      if (sun) { disc(r + 11, '#fff2b8', 0.14); disc(r + 5, '#fff2b8', 0.25); disc(r, css(mix(0xfff3c0, 0xffb060, dusk))); }
      else { disc(r + 7, '#cfd8ff', 0.1); disc(r, '#e6ebff'); g.fillStyle = '#b9c3e6'; g.fillRect(x - 4, y - 3, 4, 4); g.fillRect(x + 3, y + 2, 3, 3); g.fillRect(x - 2, y + 5, 2, 2); }
    };
    orb((hour - 5.2) / 15.6, true); orb(((hour + 4) % 24) / 9.5, false);
    // Clouds
    for (let i = 0; i < 7; i++) {
      const span = this.w + 240, x = Math.floor((((hash2(i, 11) * span + time * 0.004 * (0.6 + hash2(i, 12)) - this.camX * 0.06) % span) + span) % span) - 120, y = Math.floor(this.h * (0.06 + hash2(i, 13) * 0.33));
      g.globalAlpha = 0.72; g.fillStyle = css(mix(mix(0x2c3360, 0xffffff, day), 0xffb89a, dusk * 0.5));
      for (let k = 0; k < 5; k++) { const cw = 22 + hash2(i, k + 20) * 30, ch = 7 + hash2(i, k + 30) * 9; g.fillRect(Math.floor(x + k * 17), Math.floor(y - ch), Math.floor(cw), Math.floor(ch)); }
      g.fillRect(x - 6, y - 5, 118, 7); g.globalAlpha = 1;
    }
    this.drawHills(day, dusk, low, horizon);
  }
  private drawHills(day: number, dusk: number, low: RGB, horizon: number) {
    const q = Math.round(day * 14), key = `${this.season}${q}${Math.round(dusk * 6)}`, W = 1024, H = 260;
    if (this.hills.key !== key) {
      const near: Record<Season, string> = { spring: '#4f9a5a', summer: '#33804a', autumn: '#b5733a', winter: '#b7cbdb' };
      const lit = (c: RGB) => scale(c, 0.26 + 0.74 * day), c: HTMLCanvasElement[] = [];
      [[0.62, 90, 60, 0], [0.32, 64, 46, 1], [0.06, 36, 40, 2]].forEach(([fade, amp, base, i]) => {
        const cv = mk(W, H), g = cv.getContext('2d')!, col = mix(lit(hex(near[this.season])), low, fade);
        const height = (x: number) => base + (noise2(x / 128, i, 200 + i, 8, 0) * 0.7 + noise2(x / 32, i, 210 + i, 32, 0) * 0.3) * amp;
        for (let x = 0; x < W; x += 2) { const y = Math.floor((H - 120 - height(x)) / 2) * 2; g.fillStyle = css(col); g.fillRect(x, y, 2, H - y); g.fillStyle = css(mix(col, 0xffffff, 0.12)); g.fillRect(x, y, 2, 2); }
        if (i > 0) for (let k = 0; k < (i === 1 ? 70 : 46); k++) {
          const x = Math.floor(hash2(k, 40 + i) * (W - 40) / 2) * 2 + 20, s = (i === 1 ? 9 : 15) + Math.floor(hash2(k, 50 + i) * 8), y = Math.floor((H - 118 - height(x)) / 2) * 2;
          g.fillStyle = css(scale(col, 0.8 + hash2(k, 60) * 0.12));
          for (let r = 0; r < s; r++) { const wd = Math.floor(((r % 5) + r * 0.45) / 2) * 2; g.fillRect(x - wd, y - (s - r) * 2, wd * 2 + 2, 2); }
        }
        c.push(cv);
      });
      this.hills = { key, c };
    }
    this.hills.c.forEach((c, i) => {
      const p = [0.1, 0.2, 0.34][i], y = Math.floor(this.h * 0.72 + (horizon - this.h * 0.55) * p - H + 120 + i * 14);
      let x = -Math.floor((((this.camX * p) % W) + W) % W);
      for (; x < this.w; x += W) this.g.drawImage(c, x, y);
      const under = y + H; if (under < this.h) { this.g.fillStyle = css(scale(low, 0.5)); this.g.fillRect(0, under, this.w, this.h - under); }
    });
  }

  // ---------- world ----------
  beginWorld(time: number, playerBox: { x: number; y: number; w: number; h: number } | null) {
    this.frame++;
    const g = this.lg, x0 = Math.floor(this.camX / CPX), y0 = Math.floor(this.camY / CPX), x1 = Math.floor((this.camX + this.w) / CPX), y1 = Math.floor((this.camY + this.h) / CPX), cw = Math.ceil(this.world.d.w / CH), ch = Math.ceil(this.world.d.h / CH);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h); g.translate(-this.camX, -this.camY);
    for (let y = Math.max(0, y0); y <= Math.min(ch - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(cw - 1, x1); x++) g.drawImage(this.chunk(x, y).canvas, x * CPX, y * CPX);
    // Beyond the edges of the world: solid dark rock.
    g.fillStyle = '#0c0a14'; const ww = this.world.d.w * TILE, wh = this.world.d.h * TILE, top = 0;
    if (this.camX < 0) g.fillRect(this.camX, top, -this.camX, wh + 999); if (this.camX + this.w > ww) g.fillRect(ww, top, 999, wh + 999); if (this.camY + this.h > wh) g.fillRect(this.camX, wh, this.w, 999);
    // Prepare what is just outside the view, a few tiles per frame, so walking stays smooth.
    prep: for (let y = Math.max(0, y0 - 1); y <= Math.min(ch - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(cw - 1, x1 + 1); x++) if ((this.chunks.get(y * 1000 + x)?.done ?? 0) < CH * CH) { this.chunk(x, y, 8); break prep; }
    // Plants bend, doors open.
    this.eachTile((t, tx, ty) => {
      if (plantsSway(t)) {
        const c = toCanvas(sprite(t, this.season, Math.floor(hash2(tx, ty, 4) * 4)));
        let push = Math.sin(time / 900 + tx * 0.7) * 1.4;
        if (playerBox && playerBox.y + playerBox.h > ty * TILE && playerBox.y < ty * TILE + 32) { const d = tx * TILE + 16 - (playerBox.x + playerBox.w / 2); if (Math.abs(d) < 24) push += Math.sign(d || 1) * (24 - Math.abs(d)) * 0.25; }
        for (let r = 0; r < 4; r++) g.drawImage(c, 0, r * 8, 32, 8, tx * TILE + Math.round((push * (4 - r)) / 4), ty * TILE + r * 8, 32, 8);
      } else if (t === T.DOOR_BOTTOM) {
        const near = !!playerBox && Math.abs(tx * TILE + 16 - playerBox.x - playerBox.w / 2) < 40 && Math.abs(ty * TILE + 32 - playerBox.y - playerBox.h) < 40;
        g.drawImage(toCanvas(door(near)), tx * TILE, (ty - 1) * TILE);
      }
    });
    return g;
  }
  private eachTile(f: (t: number, x: number, y: number) => void) {
    const x1 = Math.floor((this.camX + this.w) / TILE), y1 = Math.floor((this.camY + this.h) / TILE) + 1;
    for (let y = Math.max(0, Math.floor(this.camY / TILE)); y <= y1; y++) for (let x = Math.max(0, Math.floor(this.camX / TILE)); x <= x1; x++) { const t = this.world.tile(x, y); if (t !== T.AIR) f(t, x, y); }
  }
  /** Light spreads tile by tile: easily through air, poorly through rock. */
  private computeLight(day: number, lamp: { x: number; y: number } | null) {
    const M = 9, x0 = Math.floor(this.camX / TILE) - M, y0 = Math.floor(this.camY / TILE) - M, cols = Math.ceil(this.w / TILE) + 2 + M * 2, rows = Math.ceil(this.h / TILE) + 2 + M * 2, n = cols * rows, w = this.world;
    if (this.lv.length !== n) { this.lv = new Float32Array(n); this.light.width = cols; this.light.height = rows; this.lightImg = this.lightG.createImageData(cols, rows); }
    const L = this.lv, fade = new Float32Array(n);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const tx = x + x0, ty = y + y0, t = w.tile(tx, ty), d = TILES[t], i = y * cols + x;
      fade[i] = d.opaque ? 0.7 : 0.905;
      const open = !d.opaque && w.wall(tx, ty) === 0 && ty <= (tx < 0 || tx >= w.d.w ? 0 : w.d.surface[tx] + 1);
      L[i] = Math.max(open ? day : 0, d.light);
      if (lamp) { const q = Math.hypot(tx + 0.5 - lamp.x, ty + 0.5 - lamp.y); if (q < 2.2) L[i] = Math.max(L[i], 0.8 * Math.pow(0.9, q)); }
    }
    const spread = (i: number, j: number, diag: boolean) => { const v = L[j] * (diag ? fade[i] * (fade[i] < 0.8 ? 0.87 : 0.96) : fade[i]); if (v > L[i]) L[i] = v; };
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 1; y < rows; y++) for (let x = 1; x < cols - 1; x++) { const i = y * cols + x; spread(i, i - 1, false); spread(i, i - cols, false); spread(i, i - cols - 1, true); spread(i, i - cols + 1, true); }
      for (let y = rows - 2; y >= 0; y--) for (let x = cols - 2; x > 0; x--) { const i = y * cols + x; spread(i, i + 1, false); spread(i, i + cols, false); spread(i, i + cols + 1, true); spread(i, i + cols - 1, true); }
    }
    const d = this.lightImg!.data;
    for (let i = 0; i < n; i++) { const v = clamp(L[i]); d[i * 4] = 9; d[i * 4 + 1] = 8; d[i * 4 + 2] = 24; d[i * 4 + 3] = 255 * Math.min(0.97, Math.pow(1 - v, 1.15)); }
    this.lightG.putImageData(this.lightImg!, 0, 0);
    return { x: x0 * TILE, y: y0 * TILE, w: cols * TILE, h: rows * TILE };
  }
  endWorld(hour: number, time: number, lamp: { x: number; y: number } | null) {
    const g = this.lg, r = this.computeLight(daylight(hour), lamp);
    g.globalCompositeOperation = 'source-atop'; g.imageSmoothingEnabled = true;
    g.drawImage(this.light, r.x, r.y, r.w, r.h);
    this.eachTile((t, x, y) => {
      const c = t === T.TORCH || t === T.FURNACE ? '255,150,60' : t === T.LANTERN ? '255,200,110' : t === T.GLOWSHROOM ? '70,220,220' : t === T.AMETHYST ? '170,100,255' : t === T.RUBY ? '255,80,110' : '';
      if (!c) return;
      const f = t === T.TORCH || t === T.FURNACE ? 1 + Math.sin(time / 90 + x * 5) * 0.05 + Math.sin(time / 47 + y) * 0.03 : 1, big = TILES[t].light > 0.5, R = (big ? 118 : 40) * f, cx = x * TILE + 16, cy = y * TILE + 14;
      const gr = g.createRadialGradient(cx, cy, 2, cx, cy, R); gr.addColorStop(0, `rgba(${c},${big ? 0.3 : 0.2})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(cx - R, cy - R, R * 2, R * 2);
    });
    g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false;
    this.eachTile((t, x, y) => {
      if (t !== T.TORCH && t !== T.FURNACE) return;
      const k = Math.floor(time / 110 + x * 3 + y) % 4, bx = x * TILE + 16, by = y * TILE + (t === T.TORCH ? 13 : 27), s = t === T.TORCH ? 1 : 1.25;
      const flame = (w: number, h: number, c: string) => { g.fillStyle = c; for (let j = 0; j < h; j++) { const q = Math.max(1, Math.round(w * Math.sin(Math.PI * Math.min(1, 0.35 + (j / h) * 0.65)))); g.fillRect(bx - q + Math.round(Math.sin(j * 0.6 + k * 1.57) * (j / h) * 1.6), by - j, q * 2, 1); } };
      flame(4 * s, (11 + (k % 2) * 2) * s, '#f0702a'); flame(3 * s, (7 + (k > 1 ? 1 : 0)) * s, '#ffb63f'); flame(1.6 * s, 4 * s, '#fff2b0');
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.drawImage(this.layer, 0, 0);
  }
  /** Petals, fireflies, leaves or snow, above ground only. */
  drawWeather(dt: number, time: number, day: number) {
    const g = this.g, s = this.season, cols = s === 'winter' ? ['#ffffff', '#dfebf4'] : s === 'spring' ? ['#ffd3e2', '#f79abb'] : s === 'autumn' ? leafColors('autumn').slice(1) : ['#e9ff9a'];
    const night = day < 0.5; if (s === 'summer' && !night) return;
    const count = s === 'winter' ? 26 : s === 'autumn' ? 14 : 9;
    for (let i = 0; i < count; i++) {
      const p = this.weather[i], fall = s === 'winter' ? 34 : s === 'summer' ? 0 : 20;
      p.y += fall * p.s * dt; p.x += (Math.sin(time / 1100 + i) * 14 + (s === 'summer' ? 0 : -9)) * dt; if (s === 'summer') p.y += Math.cos(time / 900 + i * 2) * 10 * dt;
      const x = ((((p.x - this.camX) % this.w) + this.w) % this.w) | 0, y = ((((p.y - this.camY) % this.h) + this.h) % this.h) | 0;
      const tx = clamp(Math.floor((x + this.camX) / TILE), 0, this.world.d.w - 1), ty = Math.floor((y + this.camY) / TILE);
      if (ty >= this.world.d.surface[tx] || TILES[this.world.tile(tx, ty)].solid || this.world.wall(tx, ty)) continue;
      g.globalAlpha = s === 'summer' ? 0.4 + 0.6 * Math.abs(Math.sin(time / 500 + i)) : 0.35 + day * 0.6; g.fillStyle = cols[i % cols.length]; g.fillRect(x, y, i % 3 ? 2 : 3, 2);
    }
    g.globalAlpha = 1;
  }
}
