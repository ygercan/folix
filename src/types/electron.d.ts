export interface OpenedFile {
  name: string;
  path: string;
  size: number;
  data: Uint8Array;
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
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
