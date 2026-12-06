const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('intbrowser', {
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info'),
  setTheme: (theme) => ipcRenderer.send('ui:theme', theme),
  onNewTab: (callback) => subscribe('browser:new-tab', callback),
  onCommand: (callback) => subscribe('browser:command', callback),
  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    cancel: (id) => ipcRenderer.invoke('downloads:cancel', id),
    open: (id) => ipcRenderer.invoke('downloads:open', id),
    reveal: (id) => ipcRenderer.invoke('downloads:reveal', id),
    clear: () => ipcRenderer.invoke('downloads:clear'),
    onUpdate: (callback) => subscribe('download:update', callback)
  }
});
