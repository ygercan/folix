import React, { useState } from 'react';
import {
  Layers,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Download,
  FileText,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
} from 'lucide-react';
import { FileDropZone } from './FileDropZone';
import { mergePdfs, checkIfEncrypted } from '../lib/pdfCore';
import { formatBytes, downloadBlob } from '../lib/utils';
import { PDFDocument } from 'pdf-lib';
import { useToast } from './Toast';
import { PasswordAlertModal } from './PasswordAlertModal';

interface FileItem {
  id: string;
  name: string;
  size: number;
  data: Uint8Array;
  pageCount: number;
}

export function MergeView() {
  const toast = useToast();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const [mergedName, setMergedName] = useState('Birlestirilmis_Belge.pdf');
  const [savedFilePath, setSavedFilePath] = useState<string | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [lockedFileName, setLockedFileName] = useState<string | undefined>();

  const handleFilesAdded = async (
    newFiles: { name: string; size: number; data: Uint8Array }[]
  ) => {
    const items: FileItem[] = [];

    for (const f of newFiles) {
      try {
        const isEncrypted = await checkIfEncrypted(f.data);
        if (isEncrypted) {
          setLockedFileName(f.name);
          setIsPasswordModalOpen(true);
          continue;
        }

        const doc = await PDFDocument.load(f.data);
        const pageCount = doc.getPageCount();
        items.push({
          id: `file-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: f.name,
          size: f.size,
          data: f.data,
          pageCount,
        });
      } catch (err: any) {
        console.error('PDF yükleme hatası:', f.name, err);
        toast.error('Dosya Hatası', `${f.name} eklenemedi.`);
      }
    }

    if (items.length > 0) {
      setFiles((prev) => [...prev, ...items]);
      toast.success('Belgeler Eklendi', `${items.length} dosya birleştirme listesine eklendi.`);
    }
  };

  const moveUp = (index: number) => {
    if (index === 0) return;
    setFiles((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const moveDown = (index: number) => {
    if (index === files.length - 1) return;
    setFiles((prev) => {
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const totalPages = files.reduce((acc, f) => acc + f.pageCount, 0);
  const totalSize = files.reduce((acc, f) => acc + f.size, 0);

  const handleMerge = async () => {
    if (files.length < 2) {
      toast.warning('Yetersiz Belge', 'Lütfen birleştirmek için en az 2 PDF belgesi ekleyin.');
      return;
    }

    setIsMerging(true);

    try {
      const mergedBytes = await mergePdfs(files);

      if (window.electronAPI?.isElectron) {
        const result = await window.electronAPI.savePdf({
          defaultName: mergedName.endsWith('.pdf') ? mergedName : `${mergedName}.pdf`,
          data: mergedBytes,
        });

        if (result?.success && result.filePath) {
          setSavedFilePath(result.filePath);
          toast.success('PDF Birleştirildi ve Kaydedildi', result.filePath);
        }
      } else {
        downloadBlob(mergedBytes, mergedName);
        toast.success('PDF İndirildi', mergedName);
      }
    } catch (err: any) {
      console.error('Birleştirme hatası:', err);
      toast.error('Birleştirme Hatası', err?.message || 'Birleştirme işlemi başarısız oldu.');
    } finally {
      setIsMerging(false);
    }
  };

  if (files.length === 0) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center p-8 bg-[var(--bg-app)]">
        <PasswordAlertModal
          isOpen={isPasswordModalOpen}
          onClose={() => setIsPasswordModalOpen(false)}
          fileName={lockedFileName}
        />
        <FileDropZone
          onFilesSelected={handleFilesAdded}
          multi={true}
          title="Birleştirilecek PDF belgelerini buraya bırakın"
          subtitle="Birden fazla PDF seçebilir veya sürükleyebilirsiniz"
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      <PasswordAlertModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        fileName={lockedFileName}
      />

      {/* Top Bar with summary & Add More */}
      <div className="h-13 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
            <Layers className="w-4 h-4 text-[var(--accent)]" />
            <span>
              <strong className="text-[var(--text-primary)]">{files.length}</strong> belge (Toplam{' '}
              <strong className="text-[var(--text-primary)]">{totalPages}</strong> sayfa,{' '}
              {formatBytes(totalSize)})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors">
            <Plus className="w-3.5 h-3.5" />
            <span>Daha Fazla Belge Ekle</span>
            <input
              type="file"
              multiple
              accept="application/pdf"
              className="hidden"
              onChange={async (e) => {
                if (e.target.files && e.target.files.length > 0) {
                  const newItems: { name: string; size: number; data: Uint8Array }[] = [];
                  for (let i = 0; i < e.target.files.length; i++) {
                    const f = e.target.files[i];
                    newItems.push({
                      name: f.name,
                      size: f.size,
                      data: new Uint8Array(await f.arrayBuffer()),
                    });
                  }
                  handleFilesAdded(newItems);
                }
              }}
            />
          </label>
        </div>
      </div>

      {/* Reorderable List of Files */}
      <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full space-y-2.5">
        {files.map((file, idx) => (
          <div
            key={file.id}
            className="flex items-center justify-between p-3.5 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl hover:border-[var(--border-strong)] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[12px] font-semibold text-[var(--text-secondary)] shrink-0">
                {idx + 1}
              </span>
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                  {file.name}
                </h4>
                <div className="flex items-center gap-2.5 text-[12px] text-[var(--text-secondary)] mt-0.5">
                  <span>{file.pageCount} sayfa</span>
                  <span>•</span>
                  <span>{formatBytes(file.size)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => moveUp(idx)}
                disabled={idx === 0}
                className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 transition-colors cursor-pointer"
                title="Yukarı Taşı"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => moveDown(idx)}
                disabled={idx === files.length - 1}
                className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 transition-colors cursor-pointer"
                title="Aşağı Taşı"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-[var(--border-default)] mx-0.5" />
              <button
                type="button"
                onClick={() => removeFile(file.id)}
                className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-rose-500/15 border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-rose-500 transition-colors cursor-pointer"
                title="Listeden Kaldır"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-[var(--text-secondary)]">Çıktı Belge Adı:</span>
          <input
            type="text"
            value={mergedName}
            onChange={(e) => setMergedName(e.target.value)}
            className="bg-[var(--bg-subtle)] border border-[var(--border-default)] focus:border-[var(--accent)] rounded-lg px-3 py-1.5 text-[12px] text-[var(--text-primary)] outline-none w-64"
          />
        </div>

        <div className="flex items-center gap-3">
          {savedFilePath && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[12px] text-emerald-500">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <button
                type="button"
                onClick={() => window.electronAPI?.openFile(savedFilePath)}
                className="hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" /> Aç
              </button>
              <button
                type="button"
                onClick={() => window.electronAPI?.showInFolder(savedFilePath)}
                className="hover:underline flex items-center gap-1 cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" /> Klasörde Gör
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleMerge}
            disabled={isMerging || files.length < 2}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isMerging ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Birleştiriliyor...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Tek PDF Olarak Birleştir</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
