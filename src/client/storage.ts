import type { Slot } from '../sim/inventory.js';
import type { WorldData } from '../sim/world.js';
import type { Look } from './character.js';
export interface Profile { bag: Slot[]; look: Look; recent: string[]; zoom: number; sound: boolean; hints: number; hand: number }
let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('worlds', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('worlds', { keyPath: 'name' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { opening = null; no(r.error); };
  }));
}
const get = async <R>(store: string, key: string): Promise<R | undefined> => {
  const db = await open();
  return new Promise((ok, no) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => ok(r.result as R); r.onerror = () => no(r.error); });
};
export const loadWorld = (name: string) => get<WorldData>('worlds', name);
export const loadProfile = () => get<Profile>('kv', 'profile');
/** Saves bag and world in one go, so a crash can never keep an item in both places. */
export async function save(profile: Profile, world?: WorldData) {
  const db = await open();
  return new Promise<void>((ok, no) => {
    const t = db.transaction(['worlds', 'kv'], 'readwrite');
    t.objectStore('kv').put(profile, 'profile'); if (world) t.objectStore('worlds').put(world);
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
  });
}
