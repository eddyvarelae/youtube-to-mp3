import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { checkDeps, installYtdlp, updateYtdlp, Deps } from './deps';
import { loadSettings, saveSettings, Settings } from './settings';
import { loadHistory, saveHistory } from './history';
import { startDownload, DownloadHandle } from './downloader';
import { Job, isActive } from './jobs';
import { isYouTubeUrl } from '../shared/url';

let win: BrowserWindow | null = null;
let settings: Settings | null = null;
let deps: Deps | null = null;
let jobs: Job[] = [];
let running: { job: Job; handle: DownloadHandle } | null = null;
let toolBusy = false;

function createWindow() {
  win = new BrowserWindow({
    width: 1040,
    height: 780,
    title: 'YouTube to MP3',
    backgroundColor: '#0f1115',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
    win.webContents.openDevTools({ mode: 'detach' });
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

async function readState() {
  if (!settings) settings = await loadSettings();
  if (!deps) deps = await checkDeps();
  return { settings, deps, jobs, toolBusy };
}

// Progress events arrive many times per second; the renderer gets at most ~10 updates/s.
let broadcastTimer: NodeJS.Timeout | null = null;
function broadcastState(immediate = false) {
  if (!win) return;
  if (immediate) {
    if (broadcastTimer) clearTimeout(broadcastTimer);
    broadcastTimer = null;
    void readState().then((s) => win?.webContents.send('state:update', s));
    return;
  }
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    void readState().then((s) => win?.webContents.send('state:update', s));
  }, 100);
}

function persistFinished() {
  void saveHistory(jobs.filter((j) => !isActive(j)));
}

async function runQueue() {
  if (running) return;
  const job = jobs.find((j) => j.phase === 'queued');
  if (!job) return;
  const d = deps ?? (await checkDeps());
  if (!d.ytdlp.path || !d.ffmpeg.path) {
    job.phase = 'failed';
    job.error = !d.ytdlp.path ? 'yt-dlp is not installed' : 'ffmpeg is not installed';
    job.finishedAt = Date.now();
    persistFinished();
    broadcastState(true);
    return runQueue();
  }

  job.phase = 'fetching';
  job.startedAt = Date.now();
  await fsp.mkdir(job.outputDir, { recursive: true });
  broadcastState(true);

  const handle = startDownload({
    ytdlpPath: d.ytdlp.path,
    ffmpegPath: d.ffmpeg.path,
    url: job.url,
    outputDir: job.outputDir,
    onEvent: (e) => {
      if (e.type === 'title') job.title = e.title;
      else if (e.type === 'progress') {
        job.phase = 'downloading';
        job.downloadedBytes = e.downloadedBytes;
        job.totalBytes = e.totalBytes;
        job.bytesPerSecond = e.bytesPerSecond;
        job.etaSec = e.etaSec;
      } else if (e.type === 'converting') {
        job.phase = 'converting';
        job.downloadedBytes = job.totalBytes;
      } else if (e.type === 'file') job.filePath = e.filePath;
      broadcastState();
    },
  });
  running = { job, handle };

  const result = await handle.promise;
  running = null;
  job.finishedAt = Date.now();
  // The event callbacks above mutate phase, which TypeScript's narrowing cannot see.
  if ((job.phase as Job['phase']) === 'cancelled') {
    /* set by jobs:cancel */
  } else if (result.error) {
    job.phase = 'failed';
    job.error = result.error;
  } else {
    job.phase = 'done';
    if (job.filePath) {
      try {
        job.fileBytes = (await fsp.stat(job.filePath)).size;
      } catch {
        job.fileBytes = null;
      }
    }
  }
  persistFinished();
  broadcastState(true);
  void runQueue();
}

app.whenReady().then(async () => {
  settings = await loadSettings();
  jobs = (await loadHistory()).filter((j) => !isActive(j));
  createWindow();
  deps = await checkDeps();
  broadcastState(true);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  running?.handle.cancel();
});

ipcMain.handle('state:get', async () => readState());

ipcMain.handle('settings:chooseOutputDir', async () => {
  if (!win) return settings;
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose where MP3s are saved',
    defaultPath: settings?.outputDir,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || res.filePaths.length === 0) return settings;
  settings = await saveSettings({ outputDir: res.filePaths[0] });
  broadcastState(true);
  return settings;
});

ipcMain.handle('jobs:enqueue', async (_e, url: string) => {
  const clean = String(url ?? '').trim();
  if (!isYouTubeUrl(clean)) throw new Error('Not a valid YouTube URL');
  if (!settings) settings = await loadSettings();
  const job: Job = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    url: clean,
    title: null,
    phase: 'queued',
    outputDir: settings.outputDir,
    downloadedBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    etaSec: 0,
    filePath: null,
    fileBytes: null,
    error: null,
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
  };
  jobs.unshift(job);
  broadcastState(true);
  void runQueue();
  return jobs;
});

ipcMain.handle('jobs:cancel', async (_e, id: string) => {
  const job = jobs.find((j) => j.id === id);
  if (!job || !isActive(job)) return jobs;
  job.phase = 'cancelled';
  job.finishedAt = Date.now();
  if (running?.job.id === id) running.handle.cancel();
  else {
    persistFinished();
    broadcastState(true);
  }
  return jobs;
});

ipcMain.handle('jobs:remove', async (_e, id: string) => {
  jobs = jobs.filter((j) => j.id !== id || isActive(j));
  persistFinished();
  broadcastState(true);
  return jobs;
});

ipcMain.handle('jobs:clearFinished', async () => {
  jobs = jobs.filter(isActive);
  persistFinished();
  broadcastState(true);
  return jobs;
});

ipcMain.handle('shell:reveal', async (_e, absPath: string) => {
  shell.showItemInFolder(absPath);
});

ipcMain.handle('shell:openFolder', async (_e, absPath: string) => {
  await shell.openPath(absPath);
});

ipcMain.handle('clipboard:read', async () => clipboard.readText());

ipcMain.handle('deps:check', async () => {
  deps = await checkDeps();
  broadcastState(true);
  return deps;
});

async function toolAction(fn: (d: Deps) => Promise<{ ok: boolean; log: string }>) {
  if (toolBusy) return { ok: false, log: 'Another tool action is still running.' };
  toolBusy = true;
  broadcastState(true);
  try {
    const d = deps ?? (await checkDeps());
    const res = await fn(d);
    deps = await checkDeps();
    return res;
  } finally {
    toolBusy = false;
    broadcastState(true);
  }
}

ipcMain.handle('deps:update', async () => toolAction(updateYtdlp));
ipcMain.handle('deps:install', async () => toolAction(installYtdlp));
