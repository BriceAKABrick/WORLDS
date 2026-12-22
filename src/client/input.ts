import type { Move } from '../sim/physics.js';
/** Fingers, mouse and keyboard, all boiled down to one set of intentions. */
export interface Aim { x: number; y: number; fresh: boolean }
export class Input {
  aim: Aim | null = null; hover: { x: number; y: number } | null = null;
  enabled = true;
  onKey: (k: string) => void = () => {};
  onTouch: () => void = () => {};
  private keys = new Set<string>(); private pad = 0; private jumpDown = false; private downDown = false; private jumpEdge = false; private aimId = -1;
  constructor(canvas: HTMLElement, pad: HTMLElement, jump: HTMLElement, down: HTMLElement) {
    canvas.addEventListener('pointerdown', e => {
      this.onTouch(); if (!this.enabled || (this.aimId !== -1 && e.pointerId !== this.aimId)) return;
      this.aimId = e.pointerId; canvas.setPointerCapture(e.pointerId); this.aim = { x: e.clientX, y: e.clientY, fresh: true };
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') this.hover = { x: e.clientX, y: e.clientY };
      if (e.pointerId === this.aimId && this.aim) { this.aim.x = e.clientX; this.aim.y = e.clientY; }
    });
    const end = (e: PointerEvent) => { if (e.pointerId === this.aimId) { this.aimId = -1; this.aim = null; } };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

    // One thumb can slide between left and right without lifting.
    let padId = -1;
    const read = (e: PointerEvent) => { const r = pad.getBoundingClientRect(); this.pad = e.clientX < r.left + r.width / 2 ? -1 : 1; pad.dataset.dir = String(this.pad); };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); this.onTouch(); padId = e.pointerId; pad.setPointerCapture(padId); read(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === padId) read(e); });
    const lift = (e: PointerEvent) => { if (e.pointerId === padId) { padId = -1; this.pad = 0; pad.dataset.dir = '0'; } };
    pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift);
    const hold = (el: HTMLElement, set: (v: boolean) => void) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); this.onTouch(); el.setPointerCapture(e.pointerId); el.classList.add('held'); set(true); });
      for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, () => { el.classList.remove('held'); set(false); });
    };
    hold(jump, v => { if (v) this.jumpEdge = true; this.jumpDown = v; }); hold(down, v => (this.downDown = v));

    addEventListener('keydown', e => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
      if ([' ', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.onTouch(); const k = e.key.toLowerCase(); this.keys.add(k);
      if (this.enabled && (k === ' ' || k === 'w' || k === 'arrowup')) this.jumpEdge = true;
      this.onKey(k);
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => this.release());
  }
  release() { this.keys.clear(); this.aim = null; this.aimId = -1; this.pad = 0; this.jumpDown = this.downDown = this.jumpEdge = false; }
  move(): Move {
    if (!this.enabled) return { dir: 0, jump: false, jumpPressed: false, down: false };
    const k = this.keys, has = (...n: string[]) => n.some(q => k.has(q));
    const m = { dir: Math.sign(this.pad + (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0)), jump: this.jumpDown || has(' ', 'w', 'arrowup'), jumpPressed: this.jumpEdge, down: this.downDown || has('s', 'arrowdown') };
    this.jumpEdge = false; return m;
  }
}
