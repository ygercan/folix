import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';
import { createWriteStream } from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
let allowQuit = false;

const GITHUB_REPO = 'ygercan/folix';
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const GITHUB_DOWNLOAD_PREFIX = `https://github.com/${GITHUB_REPO}/releases/download/`;

interface FolixPrefs {
  dismissInstallPrompt?: boolean;
}

function getPrefsPath(): string {
  return path.join(app.getPath('userData'), 'folix-prefs.json');
}

function readPrefsSync(): FolixPrefs {
  try {
    const raw = fsSync.readFileSync(getPrefsPath(), 'utf-8');
    return JSON.parse(raw) as FolixPrefs;
  } catch {
    return {};
  }
}

async function writePrefs(prefs: FolixPrefs): Promise<void> {
  try {
    await fs.mkdir(app.getPath('userData'), { recursive: true });
    await fs.writeFile(getPrefsPath(), JSON.stringify(prefs, null, 2), 'utf-8');
  } catch (err) {
    console.error('Tercihler kaydedilemedi:', err);
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    title: 'Folix',
    icon: path.join(__dirname, '../dist/icon.png'),
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else if (isDev) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      // If dev server not running yet, fallback to dist or retry
      const indexPath = path.join(__dirname, '../dist/index.html');
      mainWindow?.loadFile(indexPath);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://github.com/ygercan/')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (e) => {
    if (isPortable && !allowQuit) {
      const prefs = readPrefsSync();
      if (!prefs.dismissInstallPrompt) {
        e.preventDefault();
        mainWindow?.webContents.send('app:prompt-install-on-close');
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Event Handlers
ipcMain.handle('dialog:openFiles', async (_, options: { filters?: { name: string; extensions: string[] }[]; multi?: boolean }) => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: options.multi !== false ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: options.filters || [{ name: 'PDF Dosyaları', extensions: ['pdf'] }],
  });

  if (result.canceled || result.filePaths.length === 0) return null;

  const files = await Promise.all(
    result.filePaths.map(async (filePath) => {
      const stats = await fs.stat(filePath);
      const buffer = await fs.readFile(filePath);
      return {
        name: path.basename(filePath),
        path: filePath,
        size: stats.size,
        data: buffer,
      };
    })
  );

  return files;
});

ipcMain.handle('dialog:savePdf', async (_, { defaultName, data }: { defaultName: string; data: Uint8Array | number[] }) => {
  if (!mainWindow) return null;
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName || 'Folix_Cikti.pdf',
    filters: [{ name: 'PDF Dosyaları', extensions: ['pdf'] }],
  });

  if (result.canceled || !result.filePath) return { success: false, canceled: true };

  const buffer = Buffer.from(data);
  await fs.writeFile(result.filePath, buffer);
  return { success: true, filePath: result.filePath };
});

ipcMain.handle('dialog:selectDirectory', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Kaydedilecek Hedef Klasörü Seçin',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('fs:saveBatchFiles', async (_, { targetDir, files }: { targetDir: string; files: { filename: string; data: Uint8Array | number[] }[] }) => {
  if (!targetDir || !files || files.length === 0) return { success: false, count: 0 };
  
  const resolvedTarget = path.resolve(targetDir);
  const targetPrefix = resolvedTarget.endsWith(path.sep) ? resolvedTarget : resolvedTarget + path.sep;
  await fs.mkdir(resolvedTarget, { recursive: true });
  let savedCount = 0;
  const usedNames = new Set<string>();

  for (const file of files) {
    const baseName = path.basename(file.filename);
    const safeName = baseName.replace(/[<>:"/\\|?*]/g, '_');

    const ext = path.extname(safeName);
    const stem = safeName.slice(0, safeName.length - ext.length) || 'Belge';
    let candidateName = safeName;
    let counter = 2;
    while (usedNames.has(candidateName.toLowerCase())) {
      candidateName = `${stem}_${counter}${ext}`;
      counter++;
    }
    usedNames.add(candidateName.toLowerCase());

    const resolvedPath = path.resolve(resolvedTarget, candidateName);

    // Prevent path traversal outside target directory
    if (!resolvedPath.startsWith(targetPrefix)) {
      console.warn('Güvenlik: Geçersiz dosya yolu engellendi:', file.filename);
      continue;
    }

    const buffer = Buffer.from(file.data);
    await fs.writeFile(resolvedPath, buffer);
    savedCount++;
  }

  return { success: true, count: savedCount, targetDir: resolvedTarget };
});

ipcMain.handle('shell:openFolder', async (_, folderPath: string) => {
  if (!folderPath) return false;
  await shell.openPath(folderPath);
  return true;
});

ipcMain.handle('shell:showInFolder', async (_, filePath: string) => {
  if (!filePath) return false;
  shell.showItemInFolder(filePath);
  return true;
});

ipcMain.handle('shell:openFile', async (_, filePath: string) => {
  if (!filePath) return false;
  await shell.openPath(filePath);
  return true;
});

ipcMain.handle('app:getRuntimeInfo', () => {
  const prefs = readPrefsSync();
  return {
    version: app.getVersion(),
    isPortable,
    portableDir: process.env.PORTABLE_EXECUTABLE_DIR || null,
    dismissInstallPrompt: Boolean(prefs.dismissInstallPrompt),
  };
});

ipcMain.handle('app:setDismissInstallPrompt', async (_, dismiss: boolean) => {
  const current = readPrefsSync();
  await writePrefs({ ...current, dismissInstallPrompt: Boolean(dismiss) });
  return true;
});

ipcMain.handle('app:confirmQuit', () => {
  allowQuit = true;
  mainWindow?.close();
  return true;
});

ipcMain.handle('updater:check', async () => {
  const currentVersion = app.getVersion();
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Folix-Desktop',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 404) {
      return {
        status: 'no-release',
        currentVersion,
        message: 'Yayınlanmış herkese açık sürüm bulunamadı (repo özel/private olabilir).',
      };
    }

    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        message: `GitHub API yanıt hatası: HTTP ${res.status}`,
      };
    }

    const release = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      assets?: { name: string; browser_download_url: string; size: number }[];
    };

    const latestVersion = (release.tag_name || '').replace(/^v/i, '').trim();
    if (!latestVersion) {
      return {
        status: 'no-release',
        currentVersion,
        message: 'Geçerli bir sürüm etiketi bulunamadı.',
      };
    }

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const exeAssets = assets.filter((a) => a.name.toLowerCase().endsWith('.exe'));
    const portableRaw = exeAssets.find((a) => /portable/i.test(a.name));
    const setupRaw = exeAssets.find((a) => /setup/i.test(a.name));

    const toAssetInfo = (a?: { name: string; browser_download_url: string; size: number }) =>
      a ? { name: a.name, url: a.browser_download_url, size: a.size } : undefined;

    if (compareSemver(latestVersion, currentVersion) > 0) {
      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        releaseUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
        releaseNotes: release.body || '',
        portableAsset: toAssetInfo(portableRaw),
        setupAsset: toAssetInfo(setupRaw),
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion,
      releaseUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
      portableAsset: toAssetInfo(portableRaw),
      setupAsset: toAssetInfo(setupRaw),
    };
  } catch (err: any) {
    const msg = String(err?.message || err).toLowerCase();
    const isOffline =
      msg.includes('fetch') ||
      msg.includes('network') ||
      msg.includes('timeout') ||
      msg.includes('abort') ||
      msg.includes('enotfound');
    return {
      status: isOffline ? 'offline' : 'error',
      currentVersion,
      message: isOffline
        ? 'İnternet bağlantısı kurulamadı veya zaman aşımına uğradı.'
        : err?.message || 'Güncelleme kontrolü başarısız oldu.',
    };
  }
});

ipcMain.handle('updater:download', async (_, { url, filename }: { url: string; filename: string }) => {
  if (!url || !url.startsWith(GITHUB_DOWNLOAD_PREFIX)) {
    return { success: false, error: 'Güvenlik: Yalnızca resmi Folix GitHub indirme bağlantıları kabul edilir.' };
  }

  const baseName = path.basename(filename || 'Folix_Update.exe');
  let safeName = baseName.replace(/[<>:"/\\|?*]/g, '_');
  if (!safeName.toLowerCase().endsWith('.exe')) {
    safeName += '.exe';
  }

  const downloadsDir = path.resolve(app.getPath('downloads'));
  await fs.mkdir(downloadsDir, { recursive: true });
  const targetPath = path.resolve(downloadsDir, safeName);
  const dirPrefix = downloadsDir.endsWith(path.sep) ? downloadsDir : downloadsDir + path.sep;
  if (!targetPath.startsWith(dirPrefix)) {
    return { success: false, error: 'Geçersiz hedef dosya yolu.' };
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Folix-Desktop' },
      redirect: 'follow',
    });

    if (!res.ok || !res.body) {
      return { success: false, error: `İndirme başarısız: HTTP ${res.status}` };
    }

    const total = parseInt(res.headers.get('content-length') || '0', 10) || 0;
    let transferred = 0;

    const writer = createWriteStream(targetPath);
    const reader = res.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          transferred += value.byteLength;
          await new Promise<void>((resolve, reject) => {
            writer.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
          });
          const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
          mainWindow?.webContents.send('updater:progress', { percent, transferred, total });
        }
      }
      await new Promise<void>((resolve, reject) => {
        writer.end((err?: Error | null) => (err ? reject(err) : resolve()));
      });
    } catch (streamErr) {
      writer.destroy();
      await fs.unlink(targetPath).catch(() => {});
      throw streamErr;
    }

    return { success: true, filePath: targetPath };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Dosya indirilemedi.' };
  }
});

ipcMain.handle('updater:launchAndQuit', async (_, filePath: string) => {
  if (!filePath) return false;
  const downloadsDir = path.resolve(app.getPath('downloads'));
  const resolved = path.resolve(filePath);
  const dirPrefix = downloadsDir.endsWith(path.sep) ? downloadsDir : downloadsDir + path.sep;

  if (!resolved.startsWith(dirPrefix) || !resolved.toLowerCase().endsWith('.exe')) {
    console.warn('Güvenlik: Geçersiz çalıştırma yolu engellendi:', filePath);
    return false;
  }

  await shell.openPath(resolved);
  allowQuit = true;
  app.quit();
  return true;
});

