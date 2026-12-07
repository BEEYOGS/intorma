const { app, BrowserWindow, Menu, ipcMain, session, shell, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const PARTITION = 'persist:intbrowser';
const isDev = process.argv.includes('--dev');
let mainWindow = null;
let downloadSeq = 0;
let htmlFullscreenWindow = false;
let htmlFullscreenCount = 0;

const downloads = new Map();
const downloadItems = new Map();
let saveTimer = null;

const downloadFile = () => path.join(app.getPath('userData'), 'downloads.json');

function loadDownloads() {
  try {
    const list = JSON.parse(fs.readFileSync(downloadFile(), 'utf8'));
    if (!Array.isArray(list)) return;
    for (const item of list.slice(0, 100)) {
      if (!item || !item.id) continue;
      if (item.state === 'progressing') item.state = 'interrupted';
      downloads.set(item.id, item);
    }
  } catch { /* riwayat unduhan belum ada */ }
}

function saveDownloads() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      fs.writeFileSync(downloadFile(), JSON.stringify([...downloads.values()].slice(0, 100), null, 2));
    } catch { /* penyimpanan riwayat unduhan tidak kritis */ }
  }, 400);
}

function broadcastDownload(id) {
  const item = downloads.get(id);
  if (!item) return;
  mainWindow?.webContents.send('download:update', item);
  saveDownloads();
}

function uniquePath(dir, name) {
  const clean = path.basename(String(name || 'unduhan').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'));
  const ext = path.extname(clean);
  const base = path.basename(clean, ext) || 'unduhan';
  let candidate = path.join(dir, clean);
  let index = 1;
  while (fs.existsSync(candidate)) candidate = path.join(dir, `${base} (${index++})${ext}`);
  return candidate;
}

function setupDownloads(ses) {
  ses.on('will-download', (event, item) => {
    const id = `dl_${Date.now()}_${++downloadSeq}`;
    const target = uniquePath(app.getPath('downloads'), item.getFilename());
    item.setSavePath(target);
    const record = {
      id,
      filename: path.basename(target),
      url: item.getURL(),
      path: target,
      state: 'progressing',
      received: 0,
      total: item.getTotalBytes() || 0,
      startedAt: Date.now(),
      endedAt: null
    };
    downloads.set(id, record);
    downloadItems.set(id, item);
    broadcastDownload(id);
    item.on('updated', (event, state) => {
      record.received = item.getReceivedBytes();
      record.total = item.getTotalBytes() || record.total;
      record.state = state === 'interrupted' ? 'interrupted' : 'progressing';
      broadcastDownload(id);
    });
    item.once('done', (event, state) => {
      record.state = state;
      record.received = item.getReceivedBytes();
      record.total = item.getTotalBytes() || record.total;
      record.endedAt = Date.now();
      downloadItems.delete(id);
      broadcastDownload(id);
    });
  });
}

function setupSession() {
  const ses = session.fromPartition(PARTITION);
  setupDownloads(ses);
  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'fullscreen' || permission === 'clipboard-sanitized-write');
  });
  ses.setPermissionCheckHandler((webContents, permission) => {
    return permission === 'fullscreen' || permission === 'clipboard-sanitized-write';
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#0a0a0b',
    icon: path.join(__dirname, 'build', 'icon.png'),
    ...(process.platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#0b0b0c', symbolColor: '#e8e8ea', height: 42 }
    } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      spellcheck: true,
      backgroundThrottling: false
    }
  });

  mainWindow = win;
  win.webContents.on('context-menu', (event, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const flags = params.editFlags || {};
    const template = [];
    if (params.selectionText && !params.isEditable) {
      template.push({ label: 'Salin teks', click: () => win.webContents.copy() });
    }
    if (params.isEditable) {
      template.push({ label: 'Potong', enabled: !!flags.canCut, click: () => win.webContents.cut() });
      template.push({ label: 'Salin', enabled: !!flags.canCopy, click: () => win.webContents.copy() });
      template.push({ label: 'Tempel', enabled: !!flags.canPaste, click: () => win.webContents.paste() });
      template.push({ label: 'Pilih semua', click: () => win.webContents.selectAll() });
    }
    Menu.buildFromTemplate(template).popup({ window: win });
  });

  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { mainWindow = null; htmlFullscreenWindow = false; htmlFullscreenCount = 0; });

  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    if (params.src !== 'about:blank' && !/^https?:\/\//i.test(params.src)) event.preventDefault();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev) win.webContents.openDevTools({ mode: 'detach' });
}

function sendCommand(command) {
  mainWindow?.webContents.send('browser:command', command);
}

app.on('web-contents-created', (event, contents) => {
  if (contents.getType() !== 'webview') return;

  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) mainWindow?.webContents.send('browser:new-tab', url);
    return { action: 'deny' };
  });

  contents.on('will-navigate', (event, url) => {
    if (url === 'about:blank') return;
    if (!/^https?:\/\//i.test(url)) event.preventDefault();
  });

  contents.on('enter-html-full-screen', () => {
    if (!mainWindow) return;
    htmlFullscreenCount += 1;
    if (htmlFullscreenCount === 1 && !mainWindow.isFullScreen()) {
      htmlFullscreenWindow = true;
      mainWindow.setFullScreen(true);
    }
  });

  contents.on('leave-html-full-screen', () => {
    htmlFullscreenCount = Math.max(0, htmlFullscreenCount - 1);
    if (mainWindow && htmlFullscreenCount === 0 && htmlFullscreenWindow) {
      mainWindow.setFullScreen(false);
      htmlFullscreenWindow = false;
    }
  });

  contents.on('context-menu', (event, params) => {
    if (!mainWindow) return;
    const flags = params.editFlags || {};
    const template = [];
    const link = /^https?:\/\//i.test(params.linkURL || '') ? params.linkURL : '';
    if (link) {
      template.push({ label: 'Buka tautan di tab baru', click: () => mainWindow?.webContents.send('browser:new-tab', link) });
      template.push({ label: 'Buka di browser default', click: () => shell.openExternal(link) });
      template.push({ label: 'Salin alamat tautan', click: () => clipboard.writeText(link) });
      template.push({ type: 'separator' });
    }
    if (params.selectionText && !params.isEditable) {
      template.push({ label: 'Salin teks', click: () => contents.copy() });
      template.push({ type: 'separator' });
    }
    if (params.isEditable) {
      template.push({ label: 'Potong', enabled: !!flags.canCut, click: () => contents.cut() });
      template.push({ label: 'Salin', enabled: !!flags.canCopy, click: () => contents.copy() });
      template.push({ label: 'Tempel', enabled: !!flags.canPaste, click: () => contents.paste() });
      template.push({ label: 'Pilih semua', click: () => contents.selectAll() });
      template.push({ type: 'separator' });
    }
    template.push({ label: 'Kembali', enabled: contents.canGoBack(), click: () => contents.goBack() });
    template.push({ label: 'Maju', enabled: contents.canGoForward(), click: () => contents.goForward() });
    template.push({ label: 'Muat ulang', click: () => contents.reload() });
    template.push({ type: 'separator' });
    template.push({ label: 'Periksa elemen', click: () => contents.inspectElement(params.x, params.y) });
    Menu.buildFromTemplate(template).popup({ window: mainWindow });
  });

  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = String(input.key || '').toLowerCase();
    const ctrl = input.control || input.meta;
    let command = null;

    if (ctrl && input.shift && key === 't') command = 'reopen-tab';
    else if (ctrl && key === 't') command = 'new-tab';
    else if (ctrl && key === 'w') command = 'close-tab';
    else if (ctrl && key === 'l') command = 'focus-address';
    else if (ctrl && key === 'k') command = 'focus-address';
    else if (ctrl && key === 'r') command = 'reload';
    else if (ctrl && key === 'f') command = 'find';
    else if (ctrl && key === 'd') command = 'bookmark';
    else if (ctrl && key === 'j') command = 'downloads';
    else if (ctrl && key === 'h') command = 'history';
    else if (ctrl && key === 'tab') command = input.shift ? 'prev-tab' : 'next-tab';
    else if (ctrl && (key === '+' || key === '=')) command = 'zoom-in';
    else if (ctrl && key === '-') command = 'zoom-out';
    else if (ctrl && key === '0') command = 'zoom-reset';
    else if (input.alt && key === 'arrowleft') command = 'back';
    else if (input.alt && key === 'arrowright') command = 'forward';
    else if (key === 'f5') command = 'reload';
    else if (key === 'f12' || (ctrl && input.shift && key === 'i')) {
      event.preventDefault();
      contents.openDevTools({ mode: 'detach' });
      return;
    }

    if (command) {
      event.preventDefault();
      sendCommand(command);
    }
  });
});

ipcMain.handle('downloads:list', () => [...downloads.values()].sort((a, b) => b.startedAt - a.startedAt));
ipcMain.handle('downloads:cancel', (event, id) => {
  downloadItems.get(id)?.cancel();
  return true;
});
ipcMain.handle('downloads:open', async (event, id) => {
  const item = downloads.get(id);
  if (!item?.path) return false;
  const result = await shell.openPath(item.path);
  return !result;
});
ipcMain.handle('downloads:reveal', (event, id) => {
  const item = downloads.get(id);
  if (!item?.path) return false;
  shell.showItemInFolder(item.path);
  return true;
});
ipcMain.handle('downloads:clear', () => {
  for (const [id, item] of downloads) {
    if (item.state !== 'progressing') downloads.delete(id);
  }
  saveDownloads();
  return [...downloads.values()].sort((a, b) => b.startedAt - a.startedAt);
});
ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  platform: process.platform
}));
ipcMain.on('ui:theme', (event, theme) => {
  if (!mainWindow) return;
  const light = theme === 'light';
  mainWindow.setBackgroundColor(light ? '#f5f5f3' : '#0a0a0b');
  if (process.platform !== 'win32') return;
  mainWindow.setTitleBarOverlay({
    color: light ? '#f9f9f7' : '#0b0b0c',
    symbolColor: light ? '#121214' : '#e8e8ea',
    height: 42
  });
});

app.whenReady().then(() => {
  app.setAppUserModelId('dev.intorma.intbrowser');
  Menu.setApplicationMenu(null);
  loadDownloads();
  setupSession();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
