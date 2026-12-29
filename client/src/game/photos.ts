import { TASKS, total, type Subject } from '../../../shared/photos';

/** One picture in the photo book, with what the server said it was worth. */
export interface Photo { id?: number; /** When it was taken, by this computer's clock. */ at: number; of: Subject; d: number; hunt: boolean; parts: [string, number][]; /** Where, and what the clock in the game said. */ area: string; clock: string; pic: Blob }
/** What a photo is worth. */
export const worth = (p: Photo) => total(p.parts);
/** Which of the six mission pictures a photo is, whoever was first. */
export const covers = (p: Photo, task: number) => TASKS[task].is({ of: p.of, d: p.d, off: 0, hunt: p.hunt });

/** Every photo this player ever took. Kept in the browser on this computer and never sent anywhere. */
class Album {
  list: Photo[] = []; private db: IDBDatabase | null = null; private subs = new Set<() => void>(); readonly ready: Promise<void>;
  constructor() {
    this.ready = new Promise<void>(done => {
      let q: IDBOpenDBRequest; try { q = indexedDB.open('elrich.photos', 1); } catch { return done(); } /* private windows: the book lasts until the page closes */
      q.onupgradeneeded = () => q.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); q.onerror = q.onblocked = () => done();
      q.onsuccess = () => { this.db = q.result; const r = this.db.transaction('photos').objectStore('photos').getAll(); r.onsuccess = () => { this.list = [...(r.result as Photo[]), ...this.list]; this.tell(); done(); }; r.onerror = () => done(); };
    });
  }
  get points() { return this.list.reduce((n, p) => n + worth(p), 0); }
  /** False if it could only be kept until the page closes. */
  async add(p: Photo): Promise<boolean> {
    await this.ready; this.list.push(p); this.tell(); const db = this.db; if (!db) return false;
    return new Promise(done => { try { const t = db.transaction('photos', 'readwrite'), r = t.objectStore('photos').add(p); r.onsuccess = () => { p.id = r.result as number; }; t.oncomplete = () => done(true); t.onerror = t.onabort = () => done(false); } catch { done(false); } });
  }
  watch(f: () => void) { this.subs.clear(); this.subs.add(f); f(); }
  private tell() { this.subs.forEach(f => f()); }
}
export const album = new Album();
