import { calendar, hourOf } from '../sim/calendar.js';
import { growWorld } from '../sim/actions.js';
import { generate } from '../sim/gen.js';
import { BAG_SIZE, HOTBAR, newBag } from '../sim/inventory.js';
import { ITEMS } from '../sim/items.js';
import { hash2 } from '../sim/rng.js';
import { T } from '../sim/tiles.js';
import { cleanName, GEN_VERSION, World } from '../sim/world.js';
import { sfx, sound, wakeAudio } from './audio.js';
import { DEFAULT_LOOK, drawCharacter, FOOT_Y, MID_X, Sprites } from './character.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Buf } from './px.js';
import { Renderer } from './render.js';
import { loadProfile, loadWorld, save, type Profile } from './storage.js';
import { drawTile } from './tile-art.js';
import { $, UI } from './ui.js';

const canvas = $<HTMLCanvasElement>('view');
const fresh = (): Profile => ({ bag: newBag(), look: { ...DEFAULT_LOOK }, recent: [], zoom: 1, sound: true, hints: 0, hand: 0 });
const host = {
  profile: fresh(), game: null as Game | null,
  leave: () => void leave(), zoomChanged: () => fit(),
  lookChanged: () => { sprites = new Sprites({ ...host.profile.look }); if (host.game) host.game.sprites = sprites; void store(); mini(); },
};
let sprites = new Sprites({ ...DEFAULT_LOOK }), renderer: Renderer, last = 0, saveIn = 4, saving = false, savedOk = true, chipIn = 0;
const backdrop = new World(generate('WORLDS'));
const ui = new UI(host);
const input = new Input(canvas, $('pad'), $('bJump'), $('bDown'));
input.onTouch = wakeAudio;
input.onKey = k => {
  const g = host.game; if (k === 'escape') { if (ui.isOpen) ui.close(); else if (g) ui.show('menu'); return; }
  if (!g) return;
  if (k === 'e' || k === 'i') ui.show('bag'); else if (k === 'o') ui.show('wear'); else if (k === 'q' && !ui.isOpen) ui.toggleLayer();
  else if (k >= '1' && k <= String(HOTBAR)) { g.select(Number(k) - 1); ui.hotbar(); }
};
canvas.addEventListener('wheel', e => { const g = host.game; if (g && e.deltaY) { g.select(g.selected + Math.sign(e.deltaY)); ui.hotbar(); } }, { passive: true });

/** One game pixel is always a whole number of screen pixels, so the art stays sharp. */
function fit() {
  const dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr)), tall = [8.6, 11.2, 15][host.profile.zoom] ?? 11.2;
  const s = Math.max(1, Math.round(Math.min(H, W) / (32 * tall)));
  renderer.resize(Math.ceil(W / s), Math.ceil(H / s)); canvas.style.width = `${(Math.ceil(W / s) * s) / dpr}px`; canvas.style.height = `${(Math.ceil(H / s) * s) / dpr}px`;
}
async function store() {
  const g = host.game; if (saving) { saveIn = Math.min(saveIn, 0.5); return; }
  saving = true; if (g) { g.dirty = false; g.world.d.updated = Date.now(); host.profile.hand = g.selected; }
  try { await save(host.profile, g?.world.d); savedOk = true; }
  catch (e) { console.error(e); if (g) g.dirty = true; if (savedOk) ui.toast('Your progress is not saving. Free up space or leave private browsing.'); savedOk = false; }
  saving = false;
}
async function enter(raw: string) {
  const name = cleanName(raw); if (!name) { $('wnote').textContent = 'Type a name first, using letters and numbers.'; $('wname').focus(); return; }
  ($('wname') as HTMLInputElement).blur(); wakeAudio(); goWide();
  let data; try { data = await loadWorld(name); } catch (e) { console.error(e); }
  const isNew = !data; if (data && data.gen !== GEN_VERSION) data.gen = GEN_VERSION; data ??= generate(name);
  const world = new World(data); renderer.attach(world); growWorld(world, Date.now());
  host.profile.recent = [name, ...host.profile.recent.filter(n => n !== name)].slice(0, 12);
  const g = (host.game = new Game(world, host.profile.bag, sprites, renderer, input, ui)); g.select(host.profile.hand || 0);
  $('home').hidden = true; $('hud').hidden = false; $('bLayer').setAttribute('aria-pressed', 'false'); $('bLayer').lastChild!.textContent = 'Front'; ui.hotbar(); chipIn = 0; void store();
  if (host.profile.hints < 3) { host.profile.hints++; ui.toast('Hold a block to dig. Hold a tree to chop it.'); setTimeout(() => host.game === g && !ui.isOpen && ui.toast('Open your bag to craft planks and a workbench.'), 5200); }
  else if (isNew) ui.toast(`You found ${name}`);
}
async function leave() {
  const g = host.game; if (!g) return; g.collectAll(); while (saving) await new Promise(r => setTimeout(r, 20)); await store();
  host.game = null; renderer.attach(backdrop); $('hud').hidden = true; $('home').hidden = false; home();
}
/** Android browsers can go full screen and lock to landscape; iPhones do this when added to the Home Screen. */
function goWide() {
  if (!matchMedia('(pointer: coarse)').matches || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  const o = screen.orientation as ScreenOrientation & { lock?: (d: string) => Promise<void> };
  void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => o.lock?.('landscape')).catch(() => {});
}
function mini() { const g = $<HTMLCanvasElement>('mini').getContext('2d')!; g.clearRect(0, 0, 72, 92); drawCharacter(g, sprites, MID_X, FOOT_Y, 1, 'idle', 0); }
function home() {
  mini(); const box = $('recent'); box.replaceChildren(...host.profile.recent.map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { sfx.tap(); void enter(n); }; return b; }));
}
/** The title is built out of real game blocks. */
function logo() {
  const L: Record<string, string[]> = { W: ['10001', '10001', '10101', '11111', '11011'], O: ['11111', '10001', '10001', '10001', '11111'], R: ['11110', '10011', '11110', '10011', '10001'], L: ['10000', '10000', '10000', '10000', '11111'], D: ['11110', '10011', '10001', '10011', '11110'], S: ['11111', '10000', '11111', '00001', '11111'] };
  const w = 37, h = 7, tiles = new Uint8Array(w * h); [...'WORLDS'].forEach((ch, i) => L[ch].forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') { const ore = hash2(i * 6 + x, y, 3); tiles[(y + 1) * w + 1 + i * 6 + x] = y < 2 ? T.DIRT : y === 4 ? T.SLATE : ore > 0.86 ? T.GOLD : ore > 0.74 ? T.COPPER : T.STONE; } })));
  for (let x = 0; x < w; x++) for (let y = 1; y < 3; y++) if (tiles[y * w + x] === T.DIRT && !tiles[(y - 1) * w + x]) tiles[y * w + x] = T.GRASS;
  const world = new World({ name: '', seed: 0, gen: 0, w, h, tiles, walls: new Uint8Array(w * h), surface: new Uint8Array(w).fill(200), spawn: { x: 0, y: 0 }, growing: {}, updated: 0 }), b = new Buf(w * 32, h * 32), season = calendar(Date.now()).season;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawTile(world, x, y, season, b.data, b.w, x * 32, y * 32);
  const c = $<HTMLCanvasElement>('logo'); c.width = b.w; c.height = b.h - 40; c.getContext('2d')!.drawImage(b.canvas(), 0, -20);
}
function frame(t: number) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000 || 0), now = Date.now(); last = t;
  const g = host.game; ui.tick(now); input.enabled = !!g && !ui.isOpen;
  if (g) {
    if (!input.enabled) input.release();
    g.frame(dt, now); if ((chipIn -= dt) <= 0) { chipIn = 10; ui.chips(now, g.world.d.name); }
    if ((saveIn -= dt) <= 0) { saveIn = 4; if (g.dirty) void store(); }
  } else {
    // A slow drift over a real world behind the title.
    const span = backdrop.d.w * 32 - renderer.w, p = (now / 90000) % 2, x = (p > 1 ? 2 - p : p) * span; renderer.camX = Math.round(x);
    const mid = Math.floor((x + renderer.w / 2) / 32); let s = 0; for (let i = -14; i <= 14; i++) s += backdrop.d.surface[Math.max(0, Math.min(backdrop.d.w - 1, mid + i))]; renderer.camY = Math.round((s / 29) * 32 - renderer.h * 0.7);
    const hour = Math.max(7, Math.min(18, hourOf(now))); renderer.setSeason(calendar(now).season); renderer.sky(hour, now % 1e7); renderer.beginWorld(now % 1e7, null); renderer.endWorld(hour, now % 1e7, null); renderer.drawWeather(dt, now % 1e7, 1);
  }
}
async function start() {
  renderer = new Renderer(canvas, backdrop, calendar(Date.now()).season); fit(); logo();
  try {
    const p = await loadProfile();
    if (p) { host.profile = { ...fresh(), ...p, look: { ...DEFAULT_LOOK, ...p.look } }; const bag = host.profile.bag.map(s => (s && ITEMS[s.id] ? s : null)); while (bag.length < BAG_SIZE) bag.push(null); host.profile.bag = bag; }
    void navigator.storage?.persist?.().catch(() => false);
  } catch (e) { console.error(e); ui.toast('Saving is off in this browser, so progress will be lost when you close it.'); }
  sound.on = host.profile.sound; sprites = new Sprites({ ...host.profile.look }); fit(); home();
  ($('wname') as HTMLInputElement).value = host.profile.recent[0] ?? 'START';
  $('enter').addEventListener('submit', e => { e.preventDefault(); void enter(($('wname') as HTMLInputElement).value); });
  $('dress').onclick = () => { wakeAudio(); ui.show('wear'); };
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  document.addEventListener('visibilitychange', () => { if (document.hidden && host.game) void store(); }); addEventListener('pagehide', () => { if (host.game) void store(); });
  for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault());
  if (['localhost', '127.0.0.1'].includes(location.hostname)) Object.assign(window, { dev: host, renderer });
  requestAnimationFrame(frame);
}
void start();
