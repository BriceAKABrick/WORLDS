import { T } from './tiles.js';
import { TILE, type World } from './world.js';
/** Collision size. Under two tiles tall and one wide, so a 1x2 tunnel is always walkable. */
export const BODY_W = 20;
export const BODY_H = 60;
export interface Body {
  x: number; y: number; w: number; h: number; vx: number; vy: number;
  onGround: boolean; facing: 1 | -1;
  coyote: number; buffer: number; jumping: boolean;
  /** Left over from auto-stepping up a block; the drawing eases it out. */
  step: number;
  dropThrough: number;
}
export interface Move { dir: number; jump: boolean; jumpPressed: boolean; down: boolean }
export const newBody = (tx: number, ty: number): Body => ({
  x: tx * TILE + (TILE - BODY_W) / 2, y: (ty + 1) * TILE - BODY_H, w: BODY_W, h: BODY_H, vx: 0, vy: 0,
  onGround: false, facing: 1, coyote: 0, buffer: 0, jumping: false, step: 0, dropThrough: 0,
});
const RUN = 172, ACCEL = 1500, AIR_ACCEL = 1000, FRICTION = 1800, GRAVITY = 1550, JUMP = 575, MAX_FALL = 760;
const E = 0.001;
export function hits(world: World, x: number, y: number, w: number, h: number) {
  const x1 = Math.floor((x + w - E) / TILE), y1 = Math.floor((y + h - E) / TILE);
  for (let ty = Math.floor(y / TILE); ty <= y1; ty++) for (let tx = Math.floor(x / TILE); tx <= x1; tx++) if (world.solid(tx, ty)) return true;
  return false;
}
export function stepBody(world: World, b: Body, m: Move, dt: number) {
  // Run
  if (m.dir) {
    b.facing = m.dir > 0 ? 1 : -1;
    const target = m.dir * RUN, a = (b.onGround ? ACCEL : AIR_ACCEL) * dt;
    b.vx = b.vx < target ? Math.min(target, b.vx + a) : Math.max(target, b.vx - a);
  } else {
    const f = (b.onGround ? FRICTION : FRICTION * 0.4) * dt;
    b.vx = Math.abs(b.vx) <= f ? 0 : b.vx - Math.sign(b.vx) * f;
  }
  // Jump, with a little forgiveness before landing and after leaving a ledge.
  b.coyote = b.onGround ? 0.09 : b.coyote - dt;
  b.buffer = m.jumpPressed ? 0.12 : b.buffer - dt;
  if (b.onGround && m.down) b.dropThrough = 0.2; else b.dropThrough -= dt;
  if (b.buffer > 0 && b.coyote > 0) { b.vy = -JUMP; b.jumping = true; b.buffer = b.coyote = 0; }
  if (b.jumping && !m.jump && b.vy < -200) b.vy = -200;
  if (b.vy >= 0) b.jumping = false;
  b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * dt);
  b.step = Math.abs(b.step) < 0.5 ? 0 : b.step * Math.pow(0.000004, dt);

  // Sideways
  const nx = b.x + b.vx * dt;
  if (!hits(world, nx, b.y, b.w, b.h)) b.x = nx;
  else {
    const footRow = Math.floor((b.y + b.h - E) / TILE), up = footRow * TILE - b.h;
    if ((b.onGround || b.coyote > 0) && b.vy >= 0 && m.dir && b.y - up <= TILE + 1 && !hits(world, b.x, up, b.w, b.h) && !hits(world, nx, up, b.w, b.h)) {
      b.step += b.y - up; b.y = up; b.x = nx; b.vy = 0;
    } else {
      b.x = b.vx > 0 ? Math.floor((b.x + b.w - E) / TILE + 1) * TILE - b.w - E * 2 : Math.floor(b.x / TILE) * TILE;
      if (hits(world, b.x, b.y, b.w, b.h)) b.x = nx - b.vx * dt;
      b.vx = 0;
    }
  }
  // Up and down
  const ny = b.y + b.vy * dt, wasBottom = b.y + b.h;
  b.onGround = false;
  if (hits(world, b.x, ny, b.w, b.h)) {
    if (b.vy > 0) { b.y = Math.floor((ny + b.h - E) / TILE) * TILE - b.h; b.onGround = true; }
    else b.y = (Math.floor(ny / TILE) + 1) * TILE;
    b.vy = 0;
  } else {
    b.y = ny;
    if (b.vy >= 0 && b.dropThrough <= 0) {
      const row = Math.floor((ny + b.h) / TILE), top = row * TILE;
      if (wasBottom <= top + E && ny + b.h >= top) {
        for (let tx = Math.floor(b.x / TILE); tx <= Math.floor((b.x + b.w - E) / TILE); tx++)
          if (world.tile(tx, row) === T.PLATFORM) { b.y = top - b.h; b.vy = 0; b.onGround = true; break; }
      }
    }
  }
}
