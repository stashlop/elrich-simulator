/** Present only inside the Windows app (see desktop/preload.cjs). */
export interface Desktop {
  /** Address friends on the same Wi-Fi can open, while this PC is hosting. */ lan: string | null; /** The public game server. */ online: string; version: string;
  /** What this player reached and set, from a file that Steam Cloud can carry to another PC. */ save: string | null; keep(json: string): void;
  /** The game talks to the Steam client. */ steam: boolean;
  host(on: boolean): void; quit(): void; /** Opens the folder with the error log. */ logs(): void;
  isFull(): boolean; full(on: boolean): void; onFull(f: (on: boolean) => void): void; onJoin(f: (code: string) => void): void;
  /** What friends on Steam see, and which achievements were reached. Both do nothing without Steam. */ now(s: Where): void; won(ids: string[]): void;
}
export interface Where { where: 'Menu' | 'Lobby' | 'Search' | 'Dawn' | 'Chaos' | 'Watching' | 'Exploring'; text: string; /** Friends can join this room. */ room: string | null; size: number }
export const desktop = (window as unknown as { elrich?: Desktop }).elrich ?? null;
/** The whole screen, for the app and for browsers. */
export const screenful = { get on() { return desktop ? desktop.isFull() : !!document.fullscreenElement; }, set(on: boolean) { if (desktop) desktop.full(on); else if (on) void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }, changed: null as (() => void) | null };
desktop?.onFull(() => screenful.changed?.()); document.addEventListener('fullscreenchange', () => screenful.changed?.());
interface Ask extends Event { prompt(): Promise<unknown> }
let ask: Ask | null = null; const waiting = new Set<() => void>();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e as Ask; waiting.forEach(f => f()); }); addEventListener('appinstalled', () => { ask = null; waiting.forEach(f => f()); });
/** Chrome and Edge can keep the game as an app with its own icon and window. */
export const installer = { get ready() { return !!ask; }, async run() { const a = ask; ask = null; waiting.forEach(f => f()); await a?.prompt(); }, watch(f: () => void) { waiting.clear(); waiting.add(f); f(); } };
/** The newest Windows installer, built and published by .github/workflows/windows-app.yml. */
export const DOWNLOAD = 'https://github.com/stashlop/elrich-simulator/releases/latest/download/Elrich-Simulator-Setup.exe';
export const onWindows = /Windows NT/.test(navigator.userAgent);
/** Where the game server is; undefined means the address this page came from. */
export const serverUrl = () => (desktop && !desktop.lan ? desktop.online : (import.meta.env.VITE_SERVER_URL as string | undefined) || undefined);
/** The address to put in invite links: never the app's private one. */
export const publicUrl = () => (desktop ? desktop.lan ?? desktop.online : location.origin);
