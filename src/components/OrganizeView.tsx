import React, { useState } from 'react';
import {
  RotateCcw,
  RotateCw,
  Trash2,
  CheckSquare,
  Square,
  Download,
  FolderOpen,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { PageItem, exportModifiedPdf } from '../lib/pdfCore';
import { PageCard } from './PageCard';
import { cn, downloadBlob } from '../lib/utils';
import { useToast } from './Toast';

interface OrganizeViewProps {
  originalPdfBytes: Uint8Array;
  initialPages: PageItem[];
  originalFileName: string;
}

export function OrganizeView({
  originalPdfBytes,
  initialPages,
  originalFileName,
}: OrganizeViewProps) {
  const toast = useToast();
  const [pages, setPages] = useState<PageItem[]>(initialPages);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [cardSize, setCardSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [savedFilePath, setSavedFilePath] = useState<string | null>(null);

  // Suggested export name
  const [exportName, setExportName] = useState(() => {
    const base = originalFileName.replace(/\.pdf$/i, '');
    return `${base}_duzenlendi.pdf`;
  });

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const selectAll = () => {
    if (selectedIds.size === pages.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pages.map((p) => p.id)));
    }
  };

  const selectOddPages = () => {
    const odds = new Set(pages.filter((_, idx) => (idx + 1) % 2 !== 0).map((p) => p.id));
    setSelectedIds(odds);
  };

  const selectEvenPages = () => {
    const evens = new Set(pages.filter((_, idx) => (idx + 1) % 2 === 0).map((p) => p.id));
    setSelectedIds(evens);
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p))
    );
  };

  const rotateSelected = (delta: number) => {
    if (selectedIds.size === 0) return;
    setPages((prev) =>
      prev.map((p) =>
        selectedIds.has(p.id) ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p
      )
    );
    toast.info('Döndürüldü', `${selectedIds.size} sayfa ${delta > 0 ? '+90°' : '-90°'} döndürüldü.`);
  };

  const deletePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    setPages((prev) => prev.filter((p) => !selectedIds.has(p.id)));
    setSelectedIds(new Set());
    toast.info('Sayfalar Silindi', `${count} adet sayfa belgeden çıkarıldı.`);
  };

  const duplicatePage = (id: string) => {
    const targetIdx = pages.findIndex((p) => p.id === id);
    if (targetIdx === -1) return;
    const target = pages[targetIdx];
    const newPage: PageItem = {
      ...target,
      id: `copy-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    const next = [...pages];
    next.splice(targetIdx + 1, 0, newPage);
    setPages(next);
    toast.info('Sayfa Çoğaltıldı', `Sayfa ${target.pageNumber} kopyalandı.`);
  };

  const resetAll = () => {
    setPages(initialPages);
    setSelectedIds(new Set());
    toast.info('Sıfırlandı', 'Orijinal sayfa sıralaması ve açıları geri yüklendi.');
  };

  // Drag and Drop reordering handlers
  const handleDragStart = (_: React.DragEvent, index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const updated = [...pages];
    const [moved] = updated.splice(draggedIndex, 1);
    updated.splice(targetIndex, 0, moved);

    setPages(updated);
    setDraggedIndex(null);
  };

  // Export modified PDF
  const handleSave = async () => {
    if (pages.length === 0) {
      toast.warning('Boş Belge', 'Kaydedilecek sayfa kalmadı.');
      return;
    }
    setIsExporting(true);

    try {
      const modifiedBytes = await exportModifiedPdf(originalPdfBytes, pages);
      const trimmed = exportName.trim() || 'PDF_Master_Cikti';
      const finalName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;

      if (window.electronAPI?.isElectron) {
        const result = await window.electronAPI.savePdf({
          defaultName: finalName,
          data: modifiedBytes,
        });

        if (result?.success && result.filePath) {
          setSavedFilePath(result.filePath);
          toast.success('PDF Kaydedildi', result.filePath);
        }
      } else {
        downloadBlob(modifiedBytes, finalName);
        toast.success('PDF İndirildi', finalName);
      }
    } catch (err: any) {
      console.error('Kaydetme hatası:', err);
      toast.error('Kaydetme Hatası', err?.message || 'Dosya kaydedilemedi.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950">
      {/* Top Action Toolbar */}
      <div className="h-14 border-b border-zinc-800 bg-zinc-900/40 px-6 flex items-center justify-between gap-4">
        {/* Left side actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={selectAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
          >
            {selectedIds.size === pages.length && pages.length > 0 ? (
              <CheckSquare className="w-3.5 h-3.5 text-orange-400" />
            ) : (
              <Square className="w-3.5 h-3.5" />
            )}
            <span>{selectedIds.size > 0 ? `${selectedIds.size} Seçildi` : 'Tümünü Seç'}</span>
          </button>

          <button
            type="button"
            onClick={selectOddPages}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/50 hover:bg-zinc-700/80 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            title="1, 3, 5 gibi tek sayfaları seçer"
          >
            Tekler
          </button>

          <button
            type="button"
            onClick={selectEvenPages}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/50 hover:bg-zinc-700/80 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            title="2, 4, 6 gibi çift sayfaları seçer"
          >
            Çiftler
          </button>

          <div className="w-px h-5 bg-zinc-800 mx-1" />

          {/* Rotation Controls */}
          <button
            type="button"
            onClick={() => rotateSelected(-90)}
            disabled={selectedIds.size === 0}
            title="Seçilileri 90° Sola Döndür"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/60 hover:bg-zinc-700 text-zinc-300 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sola</span>
          </button>

          <button
            type="button"
            onClick={() => rotateSelected(90)}
            disabled={selectedIds.size === 0}
            title="Seçilileri 90° Sağa Döndür"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/60 hover:bg-zinc-700 text-zinc-300 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sağa</span>
          </button>

          <button
            type="button"
            onClick={deleteSelected}
            disabled={selectedIds.size === 0}
            title="Seçili Sayfaları Sil"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-900/40 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Sil</span>
          </button>
        </div>

        {/* Right side controls: Zoom & Reset */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-zinc-900 rounded-lg p-0.5 border border-zinc-800 text-xs">
            {(['sm', 'md', 'lg'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setCardSize(s)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all uppercase cursor-pointer',
                  cardSize === s ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={resetAll}
            title="Değişiklikleri Sıfırla"
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pages Grid Container */}
      <div className="flex-1 overflow-y-auto p-8">
        {pages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <Trash2 className="w-12 h-12 text-zinc-700 mb-3" />
            <p className="text-zinc-400 font-medium mb-2">Tüm sayfalar silindi.</p>
            <button
              type="button"
              onClick={resetAll}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Orijinal Sayfaları Geri Getir
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-5 justify-start content-start">
            {pages.map((page, idx) => (
              <PageCard
                key={page.id}
                page={page}
                index={idx}
                isSelected={selectedIds.has(page.id)}
                cardSize={cardSize}
                onToggleSelect={toggleSelect}
                onRotate={rotatePage}
                onDelete={deletePage}
                onDuplicate={duplicatePage}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom Floating Export & Status Bar */}
      <div className="border-t border-zinc-800 bg-zinc-950/90 backdrop-blur-md px-6 py-3 flex flex-wrap items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-400 font-medium">
            Toplam <strong className="text-zinc-200">{pages.length}</strong> sayfa
          </span>
          <div className="w-px h-4 bg-zinc-800" />
          <input
            type="text"
            value={exportName}
            onChange={(e) => setExportName(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 focus:border-orange-500 rounded-lg px-3 py-1.5 text-xs text-zinc-200 outline-none w-64 tracking-tight transition-colors"
            placeholder="Dosya adı..."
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
            onClick={handleSave}
            disabled={isExporting || pages.length === 0}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 active:scale-95 text-white font-medium text-xs shadow-lg shadow-orange-600/20 disabled:opacity-50 transition-all cursor-pointer"
          >
            {isExporting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Kaydediliyor...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>PDF Olarak Kaydet</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
