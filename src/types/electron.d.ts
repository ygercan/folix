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

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
