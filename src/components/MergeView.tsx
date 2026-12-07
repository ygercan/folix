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
      <div className="flex-1 flex flex-col justify-center items-center p-8 bg-zinc-950">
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
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950">
      <PasswordAlertModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        fileName={lockedFileName}
      />

      {/* Top Bar with summary & Add More */}
      <div className="h-14 border-b border-zinc-800 bg-zinc-900/40 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-300 font-medium">
            <Layers className="w-4 h-4 text-orange-400" />
            <span>
              <strong className="text-white">{files.length}</strong> belge (Toplam{' '}
              <strong className="text-white">{totalPages}</strong> sayfa, {formatBytes(totalSize)})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors">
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
      <div className="flex-1 overflow-y-auto p-8 max-w-4xl mx-auto w-full space-y-3">
        {files.map((file, idx) => (
          <div
            key={file.id}
            className="flex items-center justify-between p-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl group hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-400 shrink-0">
                {idx + 1}
              </span>
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-zinc-200 truncate">{file.name}</h4>
                <div className="flex items-center gap-3 text-[11px] text-zinc-500 mt-0.5">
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
                className="p-1.5 rounded-lg bg-zinc-800/60 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 disabled:opacity-30 transition-colors cursor-pointer"
                title="Yukarı Taşı"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => moveDown(idx)}
                disabled={idx === files.length - 1}
                className="p-1.5 rounded-lg bg-zinc-800/60 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 disabled:opacity-30 transition-colors cursor-pointer"
                title="Aşağı Taşı"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-zinc-800 mx-1" />
              <button
                type="button"
                onClick={() => removeFile(file.id)}
                className="p-1.5 rounded-lg bg-zinc-800/60 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                title="Listeden Kaldır"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Floating Bar */}
      <div className="border-t border-zinc-800 bg-zinc-950/90 backdrop-blur-md px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-400">Çıktı Belge Adı:</span>
          <input
            type="text"
            value={mergedName}
            onChange={(e) => setMergedName(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 focus:border-orange-500 rounded-lg px-3 py-1.5 text-xs text-zinc-200 outline-none w-64"
          />
        </div>

        <div className="flex items-center gap-3">
          {savedFilePath && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-800/40 text-xs text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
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
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-medium text-xs shadow-lg shadow-orange-600/20 disabled:opacity-50 transition-all cursor-pointer"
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
