// Render's free plan puts a server to sleep after 15 minutes without a visitor. Visiting our own public address prevents that.
// All free services in a Render workspace share 750 hours a month and are ALL suspended when those run out, so by default
// the server is only kept awake from 10:00 to 02:00 India time (at most 496 hours a month).
// KEEP_AWAKE: "10-2" (hours, India time), "always" or "off".
const IST = 5.5 * 3600_000;

export function parseAwake(v = '10-2'): ((now: number) => boolean) | null {
  const s = v.trim().toLowerCase(); if (s === 'off') return null; if (s === 'always') return () => true;
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(s), a = Number(m?.[1]), b = Number(m?.[2]);
  if (!m || a > 23 || b > 24 || a === b) { console.warn(`[elrich] KEEP_AWAKE="${v}" is not understood, so the server may sleep. Use hours like 10-2, "always" or "off".`); return null; }
  return now => { const h = new Date(now + IST).getUTCHours(); return a < b ? h >= a && h < b : h >= a || h < b; };
}

/** Visits `${url}/health` every `every` ms during the waking hours. Returns a function that stops it. */
export function keepAwake(url: string | undefined, hours = process.env.KEEP_AWAKE || undefined, every = 10 * 60_000, clock: () => number = Date.now) {
  const on = url ? parseAwake(hours) : null; if (!url || !on) return () => {};
  const visit = async () => { if (!on(clock())) return; try { const r = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(20_000) }); await r.arrayBuffer(); if (!r.ok) console.warn(`[elrich] keep-awake visit answered ${r.status}`); } catch (e) { console.warn('[elrich] keep-awake visit failed:', (e as Error).message); } };
  const t = setInterval(() => void visit(), every); t.unref(); console.log(`[elrich] keeping awake: ${hours ?? '10-2'} (India time)`); return () => clearInterval(t);
}
