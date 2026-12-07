import React, { useState } from 'react';
import { FileUp, Plus } from 'lucide-react';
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
  subtitle = 'Bilgisayarınızdan bir dosya seçin veya bu alana bırakın',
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
    e.target.value = '';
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
        'relative rounded-xl border p-8 flex flex-col items-center justify-center cursor-pointer transition-colors duration-150 text-center max-w-lg mx-auto w-full',
        isDragOver
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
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

      <div
        className={cn(
          'w-12 h-12 rounded-lg border flex items-center justify-center mb-4 transition-colors',
          isDragOver
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
        )}
      >
        {isLoading ? (
          <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
        ) : (
          <FileUp className="w-5 h-5" />
        )}
      </div>

      <h3 className="text-[16px] font-semibold text-[var(--text-primary)] mb-1.5">
        {isLoading ? 'Dosya okunuyor...' : title}
      </h3>
      <p className="text-[13px] font-normal text-[var(--text-secondary)] max-w-sm mb-5 leading-relaxed">
        {subtitle}
      </p>

      <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] transition-colors">
        <Plus className="w-4 h-4" />
        <span>Dosya Seç</span>
      </div>

      <p className="text-[12px] text-[var(--text-muted)] mt-3">
        veya dosyayı bu alana sürükleyip bırakın
      </p>
    </div>
  );
}
