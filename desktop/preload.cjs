const { contextBridge, ipcRenderer } = require('electron');
const info = ipcRenderer.sendSync('info'), hear = (k, f) => { ipcRenderer.on(k, (_e, v) => f(v)); };
contextBridge.exposeInMainWorld('elrich', {
  lan: info.lan, online: info.online, save: info.save, steam: info.steam, version: info.version,
  host: on => ipcRenderer.send('host', !!on), quit: () => ipcRenderer.send('quit'), keep: t => ipcRenderer.send('keep', String(t)), logs: () => ipcRenderer.send('logs'),
  isFull: () => ipcRenderer.sendSync('is-full'), full: on => ipcRenderer.send('full', !!on), onFull: f => hear('full', f),
  /** The room somebody was invited to: once at the start, and whenever an invitation is accepted while the game runs. */
  onJoin: f => { hear('join', f); ipcRenderer.send('ready'); },
  now: s => ipcRenderer.send('now', { where: String(s.where), text: String(s.text), room: s.room ? String(s.room) : null, size: s.size | 0 }), won: ids => ipcRenderer.send('won', ids.map(String)),
});
