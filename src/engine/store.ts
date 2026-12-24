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
export async function load<T>(key: string): Promise<T | undefined> { return (await run<T>('readonly', (s) => s.get(key))) ?? (mem.get(key) as T | undefined); }
export async function save(key: string, value: unknown) { mem.set(key, value); await run('readwrite', (s) => s.put(value, key)); if (await open()) mem.delete(key); }
