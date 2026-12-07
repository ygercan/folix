import React, { useState } from 'react';
import { UploadCloud, FileText, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

interface FileDropZoneProps {
  onFilesSelected: (files: { name: string; path?: string; size: number; data: Uint8Array }[]) => void;
  title?: string;
  subtitle?: string;
  acceptTypes?: string;
  multi?: boolean;
}

export function FileDropZone({
  onFilesSelected,
  title = 'PDF dosyasını buraya sürükleyin',
  subtitle = 'veya bilgisayarınızdan seçmek için tıklayın',
  acceptTypes = '.pdf',
  multi = false,
}: FileDropZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleNativeOpen = async () => {
    if (window.electronAPI?.isElectron) {
      try {
        const filters = acceptTypes.includes('image')
          ? [{ name: 'Görseller', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
          : [{ name: 'PDF Belgeleri', extensions: ['pdf'] }];

        const files = await window.electronAPI.openFiles({
          multi,
          filters,
        });

        if (files && files.length > 0) {
          onFilesSelected(files);
        }
      } catch (err) {
        console.error('Dosya açma hatası:', err);
      }
    } else {
      // Browser fallback input trigger
      document.getElementById('web-file-input')?.click();
    }
  };

  const handleWebFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputFiles = e.target.files;
    if (!inputFiles || inputFiles.length === 0) return;

    setIsLoading(true);
    const loadedFiles: { name: string; size: number; data: Uint8Array }[] = [];

    for (let i = 0; i < inputFiles.length; i++) {
      const file = inputFiles[i];
      const buffer = await file.arrayBuffer();
      loadedFiles.push({
        name: file.name,
        size: file.size,
        data: new Uint8Array(buffer),
      });
    }

    setIsLoading(false);
    onFilesSelected(loadedFiles);
    e.target.value = ''; // Reset input
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const items = e.dataTransfer.files;
    if (!items || items.length === 0) return;

    setIsLoading(true);
    const loadedFiles: { name: string; size: number; data: Uint8Array }[] = [];

    for (let i = 0; i < items.length; i++) {
      const file = items[i];
      const buffer = await file.arrayBuffer();
      loadedFiles.push({
        name: file.name,
        size: file.size,
        data: new Uint8Array(buffer),
      });
    }

    setIsLoading(false);
    onFilesSelected(loadedFiles);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      onClick={handleNativeOpen}
      className={cn(
        'relative border-2 border-dashed rounded-3xl p-12 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 group text-center max-w-xl mx-auto w-full my-auto',
        isDragOver
          ? 'border-orange-500 bg-orange-500/5 scale-[1.01]'
          : 'border-zinc-800 bg-zinc-900/30 hover:border-zinc-700 hover:bg-zinc-900/60'
      )}
    >
      <input
        type="file"
        id="web-file-input"
        className="hidden"
        accept={acceptTypes}
        multiple={multi}
        onChange={handleWebFileChange}
      />

      <div className="w-16 h-16 rounded-2xl bg-zinc-800/80 border border-zinc-700 flex items-center justify-center mb-5 group-hover:scale-110 group-hover:border-orange-500/50 group-hover:text-orange-400 transition-all duration-300 text-zinc-400 shadow-xl">
        {isLoading ? (
          <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        ) : (
          <UploadCloud className="w-8 h-8" />
        )}
      </div>

      <h3 className="text-lg font-semibold text-zinc-100 mb-1 tracking-tight">
        {isLoading ? 'Dosya okunuyor...' : title}
      </h3>
      <p className="text-xs text-zinc-400 max-w-sm mb-6 font-light">{subtitle}</p>

      <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-medium text-xs shadow-lg shadow-orange-600/20 transition-all">
        <Plus className="w-3.5 h-3.5" />
        <span>Dosya Seç</span>
      </div>
    </div>
  );
}
