import { contextBridge, ipcRenderer } from 'electron';

export interface OpenedFile {
  name: string;
  path: string;
  size: number;
  data: Uint8Array;
}

export interface RuntimeInfo {
  version: string;
  isPortable: boolean;
  portableDir: string | null;
  dismissInstallPrompt: boolean;
}

export interface UpdateAssetInfo {
  name: string;
  url: string;
  size: number;
}

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'no-release' | 'offline' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  portableAsset?: UpdateAssetInfo;
  setupAsset?: UpdateAssetInfo;
  message?: string;
}

export interface UpdateProgress {
  percent: number;
  transferred: number;
  total: number;
}

export interface ElectronAPI {
  isElectron: boolean;
  openFiles: (options?: { filters?: { name: string; extensions: string[] }[]; multi?: boolean }) => Promise<OpenedFile[] | null>;
  savePdf: (params: { defaultName: string; data: Uint8Array }) => Promise<{ success: boolean; canceled?: boolean; filePath?: string }>;
  showInFolder: (filePath: string) => Promise<boolean>;
  openFile: (filePath: string) => Promise<boolean>;
  selectDirectory: () => Promise<string | null>;
  saveBatchFiles: (params: { targetDir: string; files: { filename: string; data: Uint8Array }[] }) => Promise<{ success: boolean; count: number; targetDir?: string }>;
  openFolder: (folderPath: string) => Promise<boolean>;
  getRuntimeInfo: () => Promise<RuntimeInfo>;
  setDismissInstallPrompt: (dismiss: boolean) => Promise<boolean>;
  confirmQuit: () => Promise<boolean>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  downloadUpdate: (params: { url: string; filename: string }) => Promise<{ success: boolean; filePath?: string; error?: string }>;
  launchUpdateAndQuit: (filePath: string) => Promise<boolean>;
  onUpdateProgress: (cb: (progress: UpdateProgress) => void) => () => void;
  onPromptInstallOnClose: (cb: () => void) => () => void;
}

const api: ElectronAPI = {
  isElectron: true,
  openFiles: (options) => ipcRenderer.invoke('dialog:openFiles', options),
  savePdf: (params) => ipcRenderer.invoke('dialog:savePdf', params),
  showInFolder: (filePath) => ipcRenderer.invoke('shell:showInFolder', filePath),
  openFile: (filePath) => ipcRenderer.invoke('shell:openFile', filePath),
  selectDirectory: () => ipcRenderer.invoke('dialog:selectDirectory'),
  saveBatchFiles: (params) => ipcRenderer.invoke('fs:saveBatchFiles', params),
  openFolder: (folderPath) => ipcRenderer.invoke('shell:openFolder', folderPath),
  getRuntimeInfo: () => ipcRenderer.invoke('app:getRuntimeInfo'),
  setDismissInstallPrompt: (dismiss) => ipcRenderer.invoke('app:setDismissInstallPrompt', dismiss),
  confirmQuit: () => ipcRenderer.invoke('app:confirmQuit'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: (params) => ipcRenderer.invoke('updater:download', params),
  launchUpdateAndQuit: (filePath) => ipcRenderer.invoke('updater:launchAndQuit', filePath),
  onUpdateProgress: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, progress: UpdateProgress) => cb(progress);
    ipcRenderer.on('updater:progress', listener);
    return () => ipcRenderer.removeListener('updater:progress', listener);
  },
  onPromptInstallOnClose: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('app:prompt-install-on-close', listener);
    return () => ipcRenderer.removeListener('app:prompt-install-on-close', listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
