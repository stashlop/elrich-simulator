import { ELRICH } from '../../../shared/types'; import type { LobbyState, Look, MatchResult, MatchStart, Spectator } from '../../../shared/types';
import { better } from '../../../shared/dawn';
import { Assets } from '../assets/Assets';
import { AudioEngine } from '../audio/AudioEngine';
import { TALK_KEY, TROUBLE, Voice } from '../audio/Voice';
import type { Signal } from '../multiplayer/Link';
import { mixer, type Mate } from '../ui/voice';
import { resolveLook } from '../characters/looks';
import { Net } from '../multiplayer/Net';
import { cls, h } from '../ui/dom';
import { bookScreen } from '../ui/book';
import { album } from './photos';
import { covers } from './photos'; import { TASKS } from '../../../shared/photos'; import { reached } from '../../../shared/goals';
import { desktop, DOWNLOAD, type Where } from './desktop';
import { MapView } from '../ui/MapView';
import * as F from '../ui/front';
import { lobbyScreen, type Cue } from '../ui/lobby';
import * as S from '../ui/screens';
import { Explore } from './Explore';
import { GameSession } from './GameSession';
import type { Gpu } from './gpu';
import { NIGHT_SKY, QUALITY_NAME } from './Engine';
import { Input } from './Input';
import { prefs, savePrefs, type Solo } from './prefs';
import { LobbyScene, MenuScene, Stage } from './Stage';
import { handheld, stayAwake, touch, wide, words } from './touch';

type Mode = 'loading' | 'menu' | 'solo' | 'explore' | 'lobby' | 'game';

/** Screen flow. The server's lobby state decides where a player is; this class only follows it. */
export class App {
  private ui = document.getElementById('ui')!; private screen: HTMLElement | null = null; private over: HTMLElement | null = null; private pause: HTMLElement | null = null; private tips = h('div.tips', { 'aria-live': 'polite' });
  private stage!: Stage; private audio = new AudioEngine(); readonly voice = new Voice(this.audio); net!: Net; private input!: Input; private map!: MapView; private mode: Mode = 'loading'; private menu: MenuScene | null = null; private lobbyScene: LobbyScene | null = null; private menuUi: ReturnType<typeof F.menuScreen> | null = null; private lobbyUi: ReturnType<typeof lobbyScreen> | null = null; /** Covers the moment in which the camera jumps to another place. */ private curtain = h('div.curtain', { 'aria-hidden': 'true' }); private solo: Solo | null = null; game: GameSession | null = null; tour: Explore | null = null; private clock = 30 + Math.random() * 40; private last = 0; private starting = 0;

  async run(canvas: HTMLCanvasElement) {
    this.ui.append(this.curtain, this.tips, h('div.turn', null, h('i', { 'aria-hidden': 'true' }), h('b', null, 'Turn your phone sideways'), h('span', null, 'The night goes on while you do.'))); if (!prefs.name) savePrefs({ name: 'Player' + (100 + Math.floor(Math.random() * 900)) }); const load = F.loadingScreen(); this.show(load.root); const assets = new Assets(); assets.half = handheld && !(prefs.gpuTold && (prefs.quality === 'high' || prefs.quality === 'ultra')); assets.onProgress = p => load.set(p * 0.8);
    try {
      await assets.loadAll(NIGHT_SKY); load.set(0.82, 'Building the town'); await new Promise(r => setTimeout(r, 30)); this.stage = new Stage(canvas, assets, this.audio); await this.stage.setTime('night'); load.set(0.9, 'Opening the shops'); await this.stage.settle(25, 0, p => load.set(0.9 + p * 0.06)); load.set(0.97, 'Switching on the lights'); this.menu = new MenuScene(this.stage); this.stage.crowd.rehearse(); await Promise.all([this.stage.engine.warm(), assets.idle(5000)]); this.audio.load();
    } catch (e) { console.error(e); this.show(S.errorScreen('The game could not load', e instanceof Error ? e.message : 'Something went wrong while loading. WebGL 2 is required.', () => location.reload())); return; }
    this.map = new MapView(this.stage.world); this.input = new Input(canvas); this.input.onKey = c => this.key(c); this.input.onClick = b => { this.game?.click(b); this.tour?.click(b); }; this.input.onLock = l => { if (this.book) { this.wasLocked = l; return; } if (!l && this.tour && !this.tour.mapOpen && this.wasLocked) this.setPause(true); if (!l && this.game && !this.game.result && !this.game.hud.mapOpen && !this.game.cinematic && this.wasLocked) this.setPause(true); this.wasLocked = l; };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.show(S.errorScreen('Graphics stopped', 'Your graphics driver reset. Reload to return, your seat is kept for a minute.', () => location.reload())); });
    this.stage.engine.onDowngrade = q => { this.stage.quality(); this.tip(`Picture quality set to ${QUALITY_NAME[q]} to keep the game smooth.`); }; this.connect(); this.toMenu(new URLSearchParams(location.search).get('room')?.toUpperCase().slice(0, 5) ?? ''); this.checkGpu(); desktop?.onJoin(c => void this.invited(c));
    this.ui.addEventListener('click', e => { if ((e.target as HTMLElement).closest('button')) this.audio.play('click', { gain: 0.5 }); }); this.ui.addEventListener('pointerover', e => { const b = (e.target as HTMLElement).closest('.dep'); if (b && !b.contains((e as PointerEvent).relatedTarget as Node)) this.audio.play('hover', { gain: 0.25 }); });
    addEventListener('keydown', e => { if (e.code === 'Escape') { if (this.over) this.closeOver(); else if (this.tour?.mapOpen) this.tour.toggleMap(false); else if (this.game?.hud.mapOpen) this.game.toggleMap(false); else if ((this.tour || this.game && !this.game.result) && !this.input.locked) this.setPause(!this.pause); } if (e.code === 'F3') { e.preventDefault(); savePrefs({ debug: !prefs.debug }); } });
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as Record<string, unknown>).__app = this; this.last = performance.now(); requestAnimationFrame(this.frame);
  }
  private wasLocked = false; private gpu: Gpu = { name: '', power: 'unknown' };
  /** Says once per card when the game runs on a weak one, and every time when it runs on none. */
  private checkGpu() { const g = this.gpu = this.stage.gpu; if (handheld) { if (this.stage.newGpu) this.tip(`The picture starts on ${QUALITY_NAME[prefs.quality]} for this phone. Settings has more.`, 7000); } else if (g.power === 'none') this.tip('The game is not using your graphics card, so it will be slow. Settings shows how to fix it.', 11000); else if (g.power === 'light' && this.stage.newGpu) this.tip(`Playing on built-in graphics (${g.name})${prefs.quality === 'lowest' ? ', so the picture starts on Very low' : ''}. If you have a stronger card, Settings shows how to use it.`, 11000); }
  private connect() {
    const n = this.net = new Net(() => ({ name: prefs.name, look: prefs.look }));
    n.on('status', s => { this.menuUi?.net(s); this.game?.hud.offline(s !== 'online'); this.lobbyUi?.net(s, n.rtt); }); n.on('kicked', why => { this.tip(why); if (/newer version/.test(why)) this.show(desktop ? S.errorScreen('Update needed', 'A newer version of the game is out. Download it, then run the installer.', () => void window.open(DOWNLOAD), 'Download the new version') : S.errorScreen('Update needed', why, () => location.reload())); if (/another tab/.test(why)) this.show(S.errorScreen('Opened somewhere else', why, () => location.reload())); });
    const V = this.voice; n.on('voice', v => V.hearOld(v.id, v.d)); n.on('talk', v => V.hear(v.id, v.d)); n.on('signal', v => void V.links.take(v.id, v.d as Signal)); n.on('earshot', l => V.heardBy(l)); n.on('ice', l => V.links.setup(n.id, l)); n.on('status', s => { if (s === 'online') V.back(); }); V.send = d => n.talk(d); V.lines = l => n.lines(l); V.tell = on => n.mic(on); V.links.signal = (to, d) => n.signal(to, d); this.voice.onDeaf = () => this.tip('Your friends are talking, but this browser cannot play it. Chrome, Edge and the Windows app can.', 9000); let was = this.voice.state; this.voice.watch(() => { const s = this.voice.state, bad = TROUBLE[s]; if (s !== was && bad && this.mode === 'game' && !this.over) this.tip(bad, 9000); was = s; });
    n.on('lost', () => { if (this.mode === 'lobby' || this.mode === 'game' || this.mode === 'solo') this.toMenu('', 'Your room is gone. The server restarted, or the others went on without you.'); }); // connected, but the server holds no seat for us
    n.on('lobby', l => this.onLobby(l)); n.on('start', m => void this.begin(m)); n.on('snap', s => this.game?.onSnap(s)); n.on('ev', e => { if (this.game) this.game.onEvent(e); else this.early.push(e); }); n.on('result', r => { if (!this.game) this.lateResult(r); else if (!this.game.result) this.finish(r); });
  }
  /** Whoever only watches in this room. */ private crowd: Spectator[] = []; private get guest() { return this.crowd.some(w => w.id === this.net.id); }
  private early: Parameters<GameSession['onEvent']>[0][] = [];

  /** Reloaded after the match ended: go straight to the result instead of leaving the player on the menu. */
  private lateResult(r: MatchResult) { this.starting++; this.show(F.resultScreen(r, this.map, this.guest ? null : () => this.net.lobbyAgain(), () => { this.net.leave(); this.toMenu(); }, this.credits, false, [], this.openBook, false, undefined, [], this.guest ? '' : this.net.id)); }

  // ---------- screens ----------
  private show(el: HTMLElement | null) { this.screen?.remove(); this.screen = el; /* messages keep to the free corner of each screen */ this.tips.dataset.at = ['menu', 'lobby'].find(k => el?.classList.contains(k)) ?? ''; if (el) { el.classList.add('come'); this.ui.append(el); } }
  /** A cut in the film: the new place comes out of the dark. */
  private cut() { const c = this.curtain; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); }
  tip(t: string, ms = 4500) { const el = h('div', null, words(t)); this.tips.append(el); setTimeout(() => el.remove(), ms); }
  /** Where the keyboard was before a page opened. */
  private from: HTMLElement | null = null;
  /** What lies behind an open page cannot be reached, by the Tab key either. */
  private behind(on: boolean) { for (const q of [this.screen, this.pause]) if (q) q.inert = on; }
  private openOver(el: HTMLElement) { if (this.over) this.closeOver(); this.from = document.activeElement as HTMLElement | null; this.over = el; this.ui.append(el); this.behind(true); if (!touch.on) (el.querySelector('button') as HTMLElement | null)?.focus(); }
  /** Takes a sheet away, not at once but in a moment. Nobody can press anything on it any more. */
  private away(e: HTMLElement | null) { if (!e) return; e.inert = true; e.classList.add('bye'); setTimeout(() => e.remove(), 130); }
  private closeOver = () => { this.away(this.over); this.over = null; this.behind(false); if (this.from?.isConnected && !touch.on) this.from.focus({ preventScroll: true }); this.from = null; const b = this.book; this.book = null; if (!b) return; b.done(); this.audio.play('page', { gain: 0.5 }); const g = this.game; if (!g || g.result || !g.reading) return; g.reading = false; if (!this.pause) { this.input.enabled = true; this.input.lock(); } };
  private book: ReturnType<typeof bookScreen> | null = null;
  /** The photo book: from the menu, after a match, or in the middle of one, while the night goes on around the reader. */
  private openBook = () => {
    if (this.book || this.over) return; const g = this.game, tonight = g?.result?.film ?? g?.film; const b = bookScreen(this.closeOver, { photos: album.list.slice(), points: album.points, film: tonight, newest: !!g }); b.onTurn(() => this.audio.play('page', { gain: 0.45, rate: 0.92 + Math.random() * 0.16 })); this.book = b; this.openOver(b.root); b.focus(); this.audio.play('page', { gain: 0.5 });
    if (g && !g.result) { g.reading = true; this.input.reset(); this.input.enabled = false; this.input.unlock(); }
  };
  private applyPrefs = () => { const e = this.stage.engine; e.autoScale = prefs.autoQuality; if (e.quality !== prefs.quality) { e.setQuality(prefs.quality); this.stage.quality(); } else if (this.blurred !== prefs.blur) { e.buildComposer(); e.resize(); } this.blurred = prefs.blur; };
  private blurred = prefs.blur;
  /** The other people in the room, players and spectators. */ private folk: Mate[] = [];
  private voices = () => this.openOver(S.voiceScreen(this.closeOver, this.voice, () => this.folk, this.line)); private line = () => ({ online: this.net.status === 'online', rtt: this.net.rtt });
  private how = () => this.openOver(S.howScreen(this.closeOver)); private settings = () => this.openOver(S.settingsScreen(this.closeOver, this.applyPrefs, this.gpu, this.voice)); private goals = () => this.openOver(S.goalsScreen(this.closeOver)); private specs = () => this.openOver(S.specsScreen(this.closeOver, this.gpu)); private credits = () => { this.openOver(S.creditsScreen(this.closeOver)); this.audio.music('song'); };

  private toMenu(code = '', err = '') {
    if (this.mode !== 'solo' && this.mode !== 'menu') this.cut(); this.starting++; this.solo = null; this.endGame(); this.voice.room(null); this.lobbyScene?.dispose(); this.lobbyScene = null; this.lobbyUi = null; this.mode = 'menu'; this.menu ??= new MenuScene(this.stage); if (!this.stage.engine.is('night')) void this.stage.setTime('night'); this.audio.music('song');
    const wait = () => { if (this.net.status !== 'online') u.error('Connecting to the game server. One moment.'); }, u: ReturnType<typeof F.menuScreen> = this.menuUi = F.menuScreen({ solo: () => this.show(F.soloScreen(o => void this.playSolo(o), () => this.toMenu())), explore: () => this.explore(), create: async () => { wait(); const r = await this.net.createRoom(); if (!r.ok) u.error(r.error); }, join: async c => { wait(); const r = await this.net.joinRoom(c); return r.ok ? null : r.error; }, how: this.how, settings: this.settings, specs: this.specs, goals: this.goals, book: this.openBook, credits: this.credits, name: v => { savePrefs({ name: v.trim() || 'Player' }); this.net.profile(); } }, code); u.net(this.net.status); if (err) u.error(err); this.show(u.root);
  }
  /** Somebody accepted a friend's invitation outside the game: on Steam, or with --join=CODE. */
  private async invited(code: string) {
    if (this.net.lobby?.code === code) return; if (this.game && !this.game.result) return this.tip(`You are invited to room ${code}. Leave this match first, then type the code on the menu.`, 9000);
    if (this.net.status !== 'online') await new Promise<void>(done => { const t = setTimeout(done, 20000); this.net.on('status', s => { if (s === 'online') { clearTimeout(t); done(); } }); });
    this.closeOver(); if (this.mode !== 'menu') { this.net.leave(); this.toMenu(code); } const r = await this.net.joinRoom(code); if (!r.ok) this.toMenu(code, r.error);
  }
  private seenAs = '';
  /** Tells Steam's friends list where this player is. */
  private presence() {
    if (!desktop?.steam) return; const g = this.game, l = this.net.lobby, room = this.solo || !l ? null : l.code, size = l?.players.filter(p => !p.bot).length ?? 0, mode = g?.m.settings.mode ?? 'search';
    const w: Where = g ? g.guest ? { where: 'Watching', text: 'Watching friends', room, size } : { where: ({ search: 'Search', dawn: 'Dawn', chaos: 'Chaos' } as const)[mode], text: { search: 'Looking for Elrich', dawn: 'Surviving till dawn', chaos: 'Playing Chaos' }[mode], room, size } : this.tour ? { where: 'Exploring', text: 'Walking around Virar', room: null, size: 0 } : room ? { where: 'Lobby', text: 'In the lobby', room, size } : { where: 'Menu', text: 'In the menu', room: null, size: 0 };
    const k = JSON.stringify(w); if (k !== this.seenAs) { this.seenAs = k; desktop.now(w); }
  }
  /** Looks at a finished match for achievements that this player does not have yet. */
  private earn(g: GameSession): string[] {
    if (g.guest || !g.result) return []; const news = reached({ r: g.result, s: g.m.settings, people: g.m.players.filter(p => !p.bot && p.id !== ELRICH && p.role !== 'shifter').length, part: g.part, pics: TASKS.reduce((n, _, i) => n | (album.list.some(p => covers(p, i)) ? 1 << i : 0), 0) }, prefs.done);
    if (news.length) { savePrefs({ done: [...prefs.done, ...news.map(n => n.id)] }); setTimeout(() => this.audio.play('mark', { gain: 0.5 }), 900); } desktop?.won(prefs.done); return news.map(n => n.name);
  }
  /** One person against bots: a private room is opened, set up and started without showing its lobby. */
  private async playSolo(o: Solo) {
    void wide(); this.endGame(); this.solo = o; const n = ++this.starting; this.show(F.waitScreen(o.role, false, o.mode)); await this.net.soon(); if (this.solo !== o) return; this.mode = 'solo';
    const made = await this.net.createRoom(); if (this.solo !== o) return; if (!made.ok) return this.toMenu('', made.error);
    this.net.settings({ mode: o.mode, bots: true, level: o.level, difficulty: o.level === 'hard' || o.level === 'nightmare' ? 'normal' : 'easy', time: o.time, minutes: 15, destination: Math.floor(Math.random() * 3) }); this.net.role(o.role);
    const r = await this.net.start(); if (!r.ok && this.solo === o && n === this.starting) { this.net.leave(); this.toMenu('', r.error); }
  }
  private onLobby(l: LobbyState | null) {
    if (!l) { if (this.mode === 'lobby' || this.mode === 'game') this.toMenu(); return; } const was = this.crowd, me = this.net.id; this.crowd = l.watchers ?? []; this.folk = [...l.players.filter(p => !p.bot), ...this.crowd].filter(p => p.id !== me); this.voice.room(this.folk, this.guest); if (this.game) this.game.folk = this.folk;
    const g = this.game; if (g) { g.crowd = this.crowd; if (!g.result) for (const w of this.crowd) if (w.id !== me && !was.some(q => q.id === w.id)) g.hud.toast(g.guest ? 'ANOTHER SPECTATOR' : 'SOMEBODY IS WATCHING', g.guest ? `${w.name} is watching, too.` : `${w.name} sees what you see, and can talk to you.`, 'dad'); }
    if (l.phase !== 'lobby' || this.solo) return; this.starting++; if (this.mode === 'game' || this.tour) this.endGame();
    if (this.mode !== 'lobby' || !this.lobbyUi) { this.mode = 'lobby'; this.menu?.dispose(); this.menu = null; this.menuUi = null; this.cut(); this.lobbyScene ??= new LobbyScene(this.stage); this.audio.music('song'); if (new URLSearchParams(location.search).has('room')) history.replaceState(null, '', '/play');
      this.lobbyUi = lobbyScreen({ ready: v => { if (v) void wide(); this.net.ready(v); }, role: r => this.net.role(r), settings: s => this.net.settings(s), start: async () => { void wide(); const r = await this.net.start(); return r.ok ? null : r.error; }, leave: () => { this.net.leave(); this.toMenu(); }, kick: id => this.net.kick(id), host: id => this.net.host(id), cue: c => this.cue(c), seat: play => { if (play) void wide(); this.net.seat(play); }, look: (k: Look) => { savePrefs({ look: k }); this.net.profile(); }, toast: t => this.tip(t), voices: this.voices }, this.voice); this.lobbyUi.net(this.net.status, this.net.rtt); this.show(this.lobbyUi.root); }
    if (!this.stage.engine.is(l.settings.time)) void this.stage.setTime(l.settings.time); const looks = l.players.map((p, i) => resolveLook(p.role, p.look, i)); this.lobbyScene!.set(l.players); this.lobbyUi!.set(l, this.net.id, looks);
  }

  /** Somebody came, went or gave the sign: short sounds, so nobody has to watch the screen. */
  private cue(c: Cue) { const [n, gain, rate] = ({ join: ['chime', 0.32, 1.1], leave: ['close', 0.4, 0.8], ready: ['mark', 0.45, 1], host: ['notify', 0.4, 1] } as const)[c]; this.audio.play(n, { gain, rate }); }

  /** Walking around alone. Nothing here talks to the server. */
  private explore() { this.cut(); this.mode = 'explore'; void wide(); void stayAwake(true); this.map.wet = false; this.closeOver(); this.menu?.dispose(); this.menu = null; this.menuUi = null; this.show(null); this.audio.music('song', 0.7); this.tour = new Explore(this.stage, this.input, this.ui, this.map); this.input.enabled = true; this.input.lock(); }

  // ---------- match ----------
  private async begin(m: MatchStart) {
    if (this.game && !this.game.result && this.game.resume(m)) return; // only the connection dropped: carry on, with every held key still held
    const n = ++this.starting; this.endGame(); this.mode = 'game'; this.menu?.dispose(); this.menu = null; this.menuUi = null; this.lobbyScene?.dispose(); this.lobbyScene = null; this.lobbyUi = null; this.closeOver(); this.early = []; this.audio.music('song', 0.55); this.show(F.waitScreen(m.role, m.watch, m.settings.mode));
    if (!this.stage.engine.is(m.settings.time)) await this.stage.setTime(m.settings.time); if (n !== this.starting) return; const g = this.game = new GameSession(this.stage, this.net, this.input, m, this.ui, this.map, this.voice); g.crowd = this.crowd; g.folk = this.folk; this.map.wet = m.settings.time === 'monsoon'; g.onBook = on => { if (on) this.openBook(); else if (this.book) this.closeOver(); }; for (const e of this.early) g.onEvent(e); this.early = []; g.onFinale = () => { if (this.game !== g || !g.result) return; const won = this.earn(g); this.audio.music('song', 0.8); const d = g.result.dawn, last = d && prefs.best[d.level], now = d && { secs: d.secs, up: g.result.winner === 'friends' ? g.result.alive.length : 0, of: Object.keys(g.result.names).filter(r => r !== 'elrich').length }, best = !!now && !g.guest && g.result.winner !== 'none' && now.secs > 0 && better(now, last); if (best) savePrefs({ best: { ...prefs.best, [d!.level]: now } }); this.show(F.resultScreen(g.result, this.map, g.guest ? null : () => { if (this.solo) void this.playSolo(this.solo); else this.net.lobbyAgain(); }, () => { this.net.leave(); this.toMenu(); }, this.credits, !!this.solo, album.list.filter(p => p.at >= g.since), this.openBook, best, last, won, g.guest ? '' : this.net.id)); };
    this.cut(); this.show(null); this.input.enabled = true; this.input.lock(); void stayAwake(true); if (handheld && !document.fullscreenElement) this.ui.addEventListener('pointerup', () => void wide(), { once: true }); if (!prefs.debug && !touch.on) { const g = this.game, w = setInterval(() => { if (this.game !== g) clearInterval(w); else if (g && !g.cinematic) { clearInterval(w); if (!document.pointerLockElement && !touch.on) this.tip('Click the game to look around with the mouse.'); } }, 300); }
  }
  private finish(r: MatchResult) { this.setPause(false); this.game!.onResult(r); }
  private endGame() { void stayAwake(false); if (this.book) this.closeOver(); this.setPause(false); this.input.enabled = false; this.input.unlock(); this.game?.dispose(); this.game = null; this.tour?.dispose(); this.tour = null; this.wasLocked = false; }
  private setPause(on: boolean) { if (!on) { this.away(this.pause); this.pause = null; if (this.tour || this.game && !this.game.result) this.input.enabled = true; return; } if (this.pause || !(this.game || this.tour)) return; this.input.enabled = false; this.input.reset(); this.pause = S.pauseScreen({ resume: () => { this.setPause(false); this.input.lock(); }, settings: this.settings, voices: this.voices, how: this.how, leave: () => { if (!this.tour) this.net.leave(); this.toMenu(); } }, !!this.tour, this.game && this.folk.length ? mixer(this.voice, () => this.folk, this.line) : null); this.ui.append(this.pause); if (!touch.on) this.pause.querySelector('button')?.focus({ preventScroll: true }); }
  private key(c: string) { if (this.book) return; if (c === 'KeyP') { this.input.unlock(); this.setPause(true); return; } if (c === TALK_KEY && this.game && prefs.mic === 'off') { savePrefs({ mic: 'push' }); this.tip('Voice chat is on. Hold G while you talk. Settings has more choices.', 7000); } this.game?.key(c); this.tour?.key(c); }

  private told = 0;
  private frame = (now: number) => { if (this.gpu.power !== 'none') { requestAnimationFrame(this.frame); this.draw(now); } else { const t = performance.now(); try { this.draw(now); } finally { this.rest(t); } } };
  /** Without a graphics card the processor draws, with all it has. The next picture waits until the last one is really finished, and then a little longer: otherwise the server, the menus and the voices of friends on this computer never get a turn, and everything seems to freeze. */
  private rest(t: number) {
    const gl = this.stage.engine.renderer.getContext() as WebGL2RenderingContext, done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const look = () => { const took = performance.now() - t; if (done && took < 5000 && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED) { setTimeout(look, 4); return; } gl.deleteSync(done); setTimeout(() => requestAnimationFrame(this.frame), Math.min(500, took * 0.3)); }; setTimeout(look, 0);
  }
  private draw(now: number) {
    if (handheld && now - this.last < 10.5) return; /* 120 pictures a second only make a phone hot, and then slow */ const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; this.clock += dt;
    cls(document.documentElement, 'playing', !!this.tour || !!this.game && !this.game.result); if (this.game) this.game.update(dt); else if (this.tour) this.tour.update(dt); else if (this.lobbyScene) this.lobbyScene.update(dt, this.clock, this.lobbyUi?.cards.map(c => { const r = c.getBoundingClientRect(); return r.left + r.width / 2; }) ?? []); else this.menu?.update(dt, this.clock);
    if (now - this.told > 1000) { this.told = now; this.lobbyUi?.net(this.net.status, this.net.rtt); this.presence(); }
    if (!this.game) { this.voice.here(); this.audio.duck(this.voice.anybody); this.lobbyUi?.talk(id => id === this.net.id ? this.voice.talking : this.voice.speaking(id), id => id === this.net.id ? this.voice.talking ? this.voice.level : 0 : this.voice.loud(id)); } this.stage.render(dt);
  }
}
