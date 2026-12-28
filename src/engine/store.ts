/** Saved in this browser only (IndexedDB). Falls back to memory when the browser blocks storage. */
const mem = new Map<string, unknown>();
let db: Promise<IDBDatabase | null> | null = null;
const open = () => (db ??= new Promise((ok) => {
  try { const r = indexedDB.open('fno-radar', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); }
}));
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  const d = await open(); if (!d) return undefined;
  return new Promise((ok) => { try { const r = fn(d.transaction('kv', mode).objectStore('kv')); r.onsuccess = () => ok(r.result as T); r.onerror = () => ok(undefined); } catch { ok(undefined); } });
}
/** Prices that can be downloaded again. They make room when the storage is full, trades and settings never do. */
const PRICES = ['c2:', 'd1:', 't1:'], price = (key: string) => PRICES.some((p) => key.startsWith(p));
/** What the person must know when something of theirs could not be saved. Null when all is well. */
export const storage: { text: string | null } = { text: null };
/** True only when the browser has really written it. */
async function write(fn: (s: IDBObjectStore) => void): Promise<boolean> {
  const d = await open(); if (!d) return false;
  return new Promise((ok) => { try { const t = d.transaction('kv', 'readwrite'); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => ok(false); fn(t.objectStore('kv')); } catch { ok(false); } });
}
/** A value that is still on its way to the disk, or could not get there, is newer than the one on it. */
export async function load<T>(key: string): Promise<T | undefined> { return mem.has(key) ? (mem.get(key) as T) : run<T>('readonly', (s) => s.get(key)); }
export async function save(key: string, value: unknown) {
  mem.set(key, value); const put = () => write((s) => s.put(value, key)), there = !!(await open()); let ok = await put();
  if (!ok && there && !price(key)) { await write((s) => { for (const p of PRICES) s.delete(IDBKeyRange.bound(p, p + '\uffff')); }); ok = await put(); }
  if (ok || (there && price(key))) { if (mem.get(key) === value) mem.delete(key); }
  if (!price(key)) storage.text = ok ? null : there ? 'The storage of this browser is full. New trades and settings are kept only until you close the page. Free some space, or save a backup in Settings now.' : 'This browser does not let the site save anything. Trades and settings are lost when you close the page. Leave private mode, or allow site data.';
}
