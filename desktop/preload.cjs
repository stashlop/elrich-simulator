const { contextBridge, ipcRenderer } = require('electron');
const arg = process.argv.find(a => a.startsWith('--elrich=')), info = arg ? JSON.parse(atob(arg.slice(9))) : { lan: null, online: '' };
contextBridge.exposeInMainWorld('elrich', { lan: info.lan, online: info.online, host: on => ipcRenderer.send('host', !!on), quit: () => ipcRenderer.send('quit') });
