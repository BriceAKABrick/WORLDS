import { canCraft, count, craft, HOTBAR, moveSlot } from '../sim/inventory.js';
import { ITEMS, RECIPES } from '../sim/items.js';
import { calendar } from '../sim/calendar.js';
import { sfx, sound } from './audio.js';
import { BACKS, BOTTOMS, DYES, EYES, FRAME_H, FRAME_W, HAIRCOLORS, HAIRS, HATS, MID_X, FOOT_Y, SHOES, SKINS, Sprites, TOPS, drawCharacter, type Look } from './character.js';
import type { Game } from './game.js';
import { itemElement } from './item-art.js';
import type { Profile } from './storage.js';

export const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
type Kid = Node | string;
function el(tag: string, attrs: Record<string, string | boolean | (() => void)> = {}, ...kids: Kid[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (typeof v === 'function') e.addEventListener(k, v); else if (typeof v === 'boolean') { if (v) e.setAttribute(k, ''); } else e.setAttribute(k, v);
  e.append(...kids); return e;
}
/** Icons are drawn on a 12x12 grid to match the pixel art. */
const ICONS: Record<string, string> = {
  left: 'M7 1h2v2H7zM5 3h4v2H5zM3 5h6v2H3zM5 7h4v2H5zM7 9h2v2H7z', right: 'M3 1h2v2H3zM3 3h4v2H3zM3 5h6v2H3zM3 7h4v2H3zM3 9h2v2H3z',
  up: 'M5 2h2v2H5zM3 4h6v2H3zM1 6h10v2H1zM4 8h4v3H4z', down: 'M4 1h4v3H4zM1 4h10v2H1zM3 6h6v2H3zM5 8h2v2H5z',
  bag: 'M4 0h4v1H4zM3 1h6v1H3zM2 2h8v3H2zM2 6h3v1h2V6h3v5H2zM0 6h1v4H0zM11 6h1v4h-1z', shirt: 'M3 1h2v1h2V1h2v1h2v3H9v6H3V5H1V2h2z', menu: 'M1 2h10v2H1zM1 5h10v2H1zM1 8h10v2H1z',
  x: 'M1 1h2v2H1zM3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM9 1h2v2H9zM7 3h2v2H7zM3 7h2v2H3zM1 9h2v2H1z', layer: 'M1 1h7v2H3v5H1zM4 4h7v7H4z',
};
export function icon(name: string): SVGElement { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 12 12" fill="#f6eedb" fill-rule="evenodd" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`; return t.content.firstChild as SVGElement; }

export interface Host { profile: Profile; game: Game | null; leave(): void; zoomChanged(): void; lookChanged(): void }
export class UI {
  private open: '' | 'bag' | 'wear' | 'menu' = ''; private picked = -1; private tab = 0; private toastTimer = 0; private stand: { g: CanvasRenderingContext2D; s: Sprites } | null = null; private opener: Element | null = null;
  constructor(private host: Host) {
    const pad = $('pad').children; pad[0].append(icon('left')); pad[1].append(icon('right'));
    $('bJump').append(icon('up')); $('bDown').append(icon('down')); $('bBag').append(icon('bag')); $('bWear').append(icon('shirt')); $('bMenu').append(icon('menu')); $('bLayer').append(icon('layer'), 'Front');
    $('bBag').onclick = () => this.show('bag'); $('bWear').onclick = () => this.show('wear'); $('bMenu').onclick = () => this.show('menu');
    $('bLayer').onclick = () => this.toggleLayer();
    $('panel').addEventListener('pointerdown', e => { if (e.target === $('panel')) this.close(); });
  }
  get isOpen() { return this.open !== ''; }
  toast(t: string) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => e.classList.remove('show'), 2600); }
  toggleLayer() { const g = this.host.game; if (!g) return; g.back = !g.back; const b = $('bLayer'); b.setAttribute('aria-pressed', String(g.back)); b.lastChild!.textContent = g.back ? 'Back' : 'Front'; sfx.tap(); this.toast(g.back ? 'Digging back walls' : 'Digging blocks'); }
  show(what: 'bag' | 'wear' | 'menu') { if (this.open === what) return this.close(); if (!this.open) this.opener = document.activeElement; this.open = what; this.picked = -1; sfx.tap(); $('toast').classList.remove('show'); this.draw(); ($('panel').querySelector('.x') as HTMLElement | null)?.focus({ preventScroll: true }); }
  close() { if (!this.open) return; if (this.open === 'wear') this.host.lookChanged(); this.open = ''; this.stand = null; $('panel').hidden = true; $('panel').replaceChildren(); (this.opener as HTMLElement | null)?.focus?.({ preventScroll: true }); (document.activeElement as HTMLElement | null)?.blur?.(); }

  hotbar() {
    const g = this.host.game; if (!g) return;
    $('hot').replaceChildren(...g.bag.slice(0, HOTBAR).map((s, i) => this.slot(s, i === g.selected, () => { g.select(i); sfx.tap(); this.hotbar(); }, `Hotbar ${i + 1}`)));
  }
  bagChanged() { this.hotbar(); if (this.open === 'bag') this.draw(); }
  private slot(s: { id: string; n: number } | null, on: boolean, click: () => void, label: string) {
    const b = el('button', { class: 'slot' + (on ? ' on' : ''), 'aria-label': s ? `${label}: ${s.n} ${ITEMS[s.id].name}` : `${label}: empty`, 'aria-pressed': String(on), click });
    if (s) { b.append(itemElement(s.id)); if (s.n > 1) b.append(el('b', {}, String(s.n))); } return b;
  }
  chips(now: number, name: string) { const c = calendar(now); $('place').textContent = name; $('date').textContent = `${c.season[0].toUpperCase()}${c.season.slice(1)}, day ${c.day}`; }

  private card(title: string, small: boolean, ...kids: Kid[]) {
    const p = $('panel'), old = p.querySelector('.craft'), top = old?.scrollTop ?? 0; p.hidden = false;
    p.replaceChildren(el('section', { class: 'card' + (small ? ' small' : ''), role: 'dialog', 'aria-label': title }, el('header', {}, el('h2', {}, title), el('button', { class: 'x', 'aria-label': 'Close', click: () => this.close() }, icon('x'))), ...kids));
    const list = p.querySelector('.craft'); if (list) list.scrollTop = top;
  }
  private draw() { if (this.open === 'bag') this.drawBag(); else if (this.open === 'wear') this.drawWear(); else if (this.open === 'menu') this.drawMenu(); }
  private drawBag() {
    const g = this.host.game!; const near = g.stations(), pick = this.picked >= 0 ? g.bag[this.picked] : null;
    const grid = el('div', { class: 'grid7' }, ...g.bag.map((s, i) => this.slot(s, i === this.picked, () => {
      if (this.picked < 0) { if (s) this.picked = i; } else { moveSlot(g.bag, this.picked, i); this.picked = -1; g.dirty = true; } sfx.tap(); this.bagChanged();
    }, `Slot ${i + 1}`)));
    const line = pick ? el('div', { class: 'bagline' }, `${ITEMS[pick.id].name}: tap a slot to move it`, el('button', { click: () => { g.throwSlot(this.picked); this.picked = -1; this.draw(); } }, 'Drop')) : el('div', { class: 'bagline' }, 'The top row is your hotbar');
    // Things you can make now come first, then things that only need the right workshop.
    const rank = (r: (typeof RECIPES)[number]) => { const c = canCraft(g.bag, r, near); return c === 'ok' ? 0 : c === 'station' ? 1 : 2; };
    const recs = RECIPES.map((r, i) => ({ r, k: rank(r) * 100 + i })).sort((a, b) => a.k - b.k).map(({ r }) => {
      const can = canCraft(g.bag, r, near), far = r.at && !near.has(r.at);
      const btn = el('button', { class: 'primary', disabled: can !== 'ok', 'aria-label': `Make ${ITEMS[r.out].name}`, click: () => { const q = craft(g.bag, r, g.stations()); if (q === 'ok') { sfx.craft(); g.dirty = true; } else { sfx.no(); if (q === 'full') this.toast('Your bag is full'); } this.bagChanged(); } }, 'Make');
      return el('div', { class: 'rec' }, itemElement(r.out), el('div', {}, el('strong', {}, ITEMS[r.out].name + (r.n > 1 ? ` x${r.n}` : '')),
        el('p', {}, ...r.in.map(([id, n]) => el('span', { class: count(g.bag, id) < n ? 'lack' : '', title: ITEMS[id].name }, itemElement(id), `${count(g.bag, id)}/${n}`)), ...(far ? [el('span', { class: 'lack' }, `Stand by a ${r.at}`)] : []))), btn);
    });
    this.card('Bag', false, el('div', { class: 'cols' }, el('div', { class: 'bag scroll' }, grid, line), el('div', { class: 'craft scroll' }, ...recs)));
  }
  private drawMenu() {
    const p = this.host.profile, z = ['Close', 'Normal', 'Far'];
    this.card('Menu', true, el('div', { class: 'list scroll' },
      el('button', { click: () => { p.zoom = (p.zoom + 1) % 3; this.host.zoomChanged(); this.draw(); } }, 'Camera', el('span', {}, z[p.zoom])),
      el('button', { click: () => { p.sound = !p.sound; sound.on = p.sound; sfx.tap(); this.draw(); } }, 'Sound', el('span', {}, p.sound ? 'On' : 'Off')),
      el('button', { class: 'primary', click: () => { this.close(); this.host.leave(); } }, 'Save and leave world')));
  }

  private drawWear() {
    const look = this.host.profile.look, set = (k: Partial<Look>) => { Object.assign(look, k); sfx.tap(); this.draw(); };
    type Tab = { name: string; key?: keyof Look; opts?: Record<string, string>; colors: { key: keyof Look; list: string[]; name: string }[] };
    const names = (o: Record<string, { name: string }>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.name]));
    const dye = (key: keyof Look) => [{ key, list: DYES, name: 'Dye' }];
    const tabs: Tab[] = [
      { name: 'Body', colors: [{ key: 'skin', list: SKINS, name: 'Skin' }, { key: 'eyes', list: EYES, name: 'Eyes' }] },
      { name: 'Hair', key: 'hair', opts: HAIRS, colors: [{ key: 'hairColor', list: HAIRCOLORS, name: 'Hair colour' }] }, { name: 'Hat', key: 'hat', opts: HATS, colors: dye('hatColor') },
      { name: 'Top', key: 'top', opts: names(TOPS), colors: dye('topColor') }, { name: 'Bottoms', key: 'bottom', opts: names(BOTTOMS), colors: dye('bottomColor') },
      { name: 'Shoes', key: 'shoes', opts: names(SHOES), colors: dye('shoesColor') }, { name: 'Back', key: 'back', opts: BACKS, colors: dye('backColor') },
    ];
    const t = tabs[this.tab], thumb = (l: Look) => {
      const c = document.createElement('canvas'); c.width = FRAME_W; c.height = 68; const g = c.getContext('2d')!;
      // Slide the picture so each tab shows the part being changed.
      const dy = t.name === 'Shoes' || t.name === 'Bottoms' ? 24 : t.name === 'Top' || t.name === 'Back' ? 16 : 0; drawCharacter(g, new Sprites(l), MID_X, FOOT_Y - dy, 1, 'idle', 0); return c;
    };
    const cv = document.createElement('canvas'); cv.width = FRAME_W; cv.height = FRAME_H; this.stand = { g: cv.getContext('2d')!, s: new Sprites({ ...look }) };
    const old = $('panel').querySelector('.wear .scroll')?.scrollTop ?? 0, oldTabs = $('panel').querySelector('.tabs')?.scrollLeft ?? 0;
    this.card('Outfit', false, el('div', { class: 'cols' }, el('div', { class: 'stand' }, cv), el('div', { class: 'wear' },
      el('div', { class: 'tabs', role: 'tablist' }, ...tabs.map((q, i) => el('button', { role: 'tab', 'aria-selected': String(i === this.tab), click: () => { this.tab = i; sfx.tap(); this.draw(); $('panel').querySelector('.wear .scroll')!.scrollTop = 0; } }, q.name))),
      ...t.colors.flatMap(c => [...(t.colors.length > 1 ? [el('div', { class: 'sub' }, c.name)] : []), el('div', { class: 'dyes' }, ...c.list.map((col, i) => el('button', { style: `background:${col}`, 'aria-label': `${c.name} ${i + 1}`, 'aria-pressed': String(look[c.key] === i), click: () => set({ [c.key]: i } as Partial<Look>) })))]),
      el('div', { class: 'scroll' }, el('div', { class: 'opts' }, ...Object.entries(t.opts ?? {}).map(([id, name]) => el('button', { 'aria-pressed': String(look[t.key!] === id), click: () => set({ [t.key!]: id } as Partial<Look>) }, thumb({ ...look, [t.key!]: id }), name)))))));
    $('panel').querySelector('.wear .scroll')!.scrollTop = old; $('panel').querySelector('.tabs')!.scrollLeft = oldTabs;
  }
  /** Keeps the model in the outfit screen walking and standing, so clothes can be judged in motion. */
  tick(now: number) {
    if (!this.stand) return; const { g, s } = this.stand, q = now % 6000; g.clearRect(0, 0, FRAME_W, FRAME_H);
    drawCharacter(g, s, MID_X, FOOT_Y - 1, 1, q < 3400 ? 'idle' : 'run', q < 3400 ? (q > 3000 && q < 3150 ? 5 : Math.floor(q / 650) % 5) : Math.floor(q / 85) % 8);
  }
}
