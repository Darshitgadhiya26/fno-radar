const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const two = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const rupees = (v: number) => (v < 0 ? '−₹' : '₹') + inr.format(Math.abs(v));
export const signed = (v: number, d = 2) => {
  const t = Math.abs(v).toFixed(d);
  return (+t === 0 ? '' : v > 0 ? '+' : '−') + t;
};
export const price = (v: number) => two.format(v);
export const crore = (v: number) => (v >= 1 ? '₹' + inr.format(v) + ' Cr' : 'under ₹1 Cr');
export const big = (v: number) => {
  const a = Math.abs(v);
  const t =
    a >= 1e7 ? (a / 1e7).toFixed(1) + ' Cr' : a >= 1e5 ? (a / 1e5).toFixed(1) + ' L' : a >= 1e3 ? (a / 1e3).toFixed(0) + 'K' : a.toFixed(0);
  return (v < 0 ? '−' : '') + t;
};
/** Times are IST without an offset, so read the clock text directly. */
export const clock = (t: string) => t.slice(11, 16);
export const day = (t: string, week = false) =>
  new Date(t.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(week ? { weekday: 'short' } : {}),
  });

/** Joins class names and leaves out anything false. */
export const cx = (...names: (string | false | null | undefined | 0)[]) => names.filter(Boolean).join(' ');
/** The current value of a colour or size from the design in use. */
export const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Small choices remembered in this browser. Some phones block storage, and then they last until the page closes. */
const kept = new Map<string, string>();
export function keep(key: string, value: string) {
  kept.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    /* kept for this visit */
  }
}
export function recall<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key) ?? kept.get(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
