import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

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
      preload: path.join(__dirname, 'preload.js'),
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

