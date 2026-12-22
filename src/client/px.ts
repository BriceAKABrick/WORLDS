/** Small pixel-drawing toolkit. Colours are packed as 0xRRGGBB; buffers are plain RGBA. */
export type RGB = number;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const hex = (s: string): RGB => parseInt(s.slice(1), 16);
export const css = (c: RGB) => '#' + c.toString(16).padStart(6, '0');
export function mix(a: RGB, b: RGB, t: number): RGB {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
export const scale = (c: RGB, k: number): RGB => {
  const f = (s: number) => Math.min(255, Math.round(((c >> s) & 255) * k));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
/** outline, shadow, base, light, shine. Shadows lean cool and lights lean warm. */
export type Ramp = [RGB, RGB, RGB, RGB, RGB];
export function ramp(base: string | RGB): Ramp {
  const b = typeof base === 'string' ? hex(base) : base;
  return [mix(scale(b, 0.32), 0x1a1030, 0.35), mix(scale(b, 0.7), 0x3a2a66, 0.14), b, mix(b, 0xfff0c8, 0.24), mix(b, 0xfffbe8, 0.5)];
}
export class Buf {
  data: Uint8ClampedArray;
  constructor(public w: number, public h: number) { this.data = new Uint8ClampedArray(w * h * 4); }
  set(x: number, y: number, c: RGB, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4; this.data[i] = c >> 16; this.data[i + 1] = (c >> 8) & 255; this.data[i + 2] = c & 255; this.data[i + 3] = a;
  }
  alpha(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3]; }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 255) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
  /** Puts a one-pixel outline round everything drawn so far. */
  outline(c: RGB) {
    const hit: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.alpha(x, y) && (this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1))) hit.push([x, y]);
    for (const [x, y] of hit) this.set(x, y, c);
  }
  canvas(): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    const g = c.getContext('2d')!, d = g.createImageData(this.w, this.h); d.data.set(this.data); g.putImageData(d, 0, 0);
    return c;
  }
}

/** Signed distance shapes: negative inside. */
export type Sdf = (x: number, y: number) => number;
export const circle = (cx: number, cy: number, r: number): Sdf => (x, y) => Math.hypot(x - cx, y - cy) - r;
export const ellipse = (cx: number, cy: number, rx: number, ry: number): Sdf => (x, y) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
export const box = (cx: number, cy: number, hw: number, hh: number, r: number): Sdf => (x, y) => {
  const dx = Math.abs(x - cx) - hw + r, dy = Math.abs(y - cy) - hh + r;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r;
};
export const seg = (ax: number, ay: number, bx: number, by: number, r: number, r2 = r): Sdf => {
  const ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy || 1;
  return (x, y) => { const t = clamp(((x - ax) * ux + (y - ay) * uy) / l); return Math.hypot(x - ax - ux * t, y - ay - uy * t) - (r + (r2 - r) * t); };
};
export const union = (...s: Sdf[]): Sdf => (x, y) => { let d = 1e9; for (const f of s) d = Math.min(d, f(x, y)); return d; };
export const both = (...s: Sdf[]): Sdf => (x, y) => { let d = -1e9; for (const f of s) d = Math.max(d, f(x, y)); return d; };
export const minus = (a: Sdf, b: Sdf): Sdf => (x, y) => Math.max(a(x, y), -b(x, y));
export const grow = (a: Sdf, k: number): Sdf => (x, y) => a(x, y) - k;
export const poly = (pts: [number, number][]): Sdf => (x, y) => {
  let d = 1e9, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    d = Math.min(d, seg(ax, ay, bx, by, 0)(x, y));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
};
export interface Paint {
  ramp: Ramp;
  outline?: boolean;
  /** Swap the ramp for some pixels (stripes, badges). Return null to leave the pixel alone. */
  pattern?: (x: number, y: number) => Ramp | null;
  /** Only draw where this says so. */
  only?: (x: number, y: number) => boolean;
  flat?: boolean;
  round?: number;
}
/** Fills a shape with light from the upper left and an optional coloured outline. */
export function paint(b: Buf, s: Sdf, p: Paint) {
  const deep = p.round ?? 2.2;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const px = x + 0.5, py = y + 0.5, d = s(px, py);
    if (d > 1 || (p.only && !p.only(x, y))) continue;
    const r = p.pattern?.(x, y) ?? p.ramp;
    if (d > 0) { if (p.outline !== false) b.set(x, y, r[0]); continue; }
    let tone = 2;
    if (!p.flat && d > -deep) {
      const nx = s(px + 0.6, py) - s(px - 0.6, py), ny = s(px, py + 0.6) - s(px, py - 0.6), l = nx * -0.55 + ny * -0.83;
      if (l > 0.55) tone = 3; else if (l < -0.35) tone = 1;
    }
    b.set(x, y, r[tone]);
  }
}
