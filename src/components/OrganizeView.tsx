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
      const trimmed = exportName.trim() || 'Folix_Cikti';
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
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      {/* Top Action Toolbar */}
      <div className="h-13 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between gap-4">
        {/* Left side actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={selectAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {selectedIds.size === pages.length && pages.length > 0 ? (
              <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)]" />
            ) : (
              <Square className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            )}
            <span>{selectedIds.size > 0 ? `${selectedIds.size} Seçildi` : 'Tümünü Seç'}</span>
          </button>

          <button
            type="button"
            onClick={selectOddPages}
            className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            title="1, 3, 5 gibi tek sayfaları seçer"
          >
            Tekler
          </button>

          <button
            type="button"
            onClick={selectEvenPages}
            className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            title="2, 4, 6 gibi çift sayfaları seçer"
          >
            Çiftler
          </button>

          <div className="w-px h-5 bg-[var(--border-default)] mx-1" />

          {/* Rotation Controls */}
          <button
            type="button"
            onClick={() => rotateSelected(-90)}
            disabled={selectedIds.size === 0}
            title="Seçilileri 90° Sola Döndür"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sola</span>
          </button>

          <button
            type="button"
            onClick={() => rotateSelected(90)}
            disabled={selectedIds.size === 0}
            title="Seçilileri 90° Sağa Döndür"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sağa</span>
          </button>

          <button
            type="button"
            onClick={deleteSelected}
            disabled={selectedIds.size === 0}
            title="Seçili Sayfaları Sil"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Sil</span>
          </button>
        </div>

        {/* Right side controls: Zoom & Reset */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center bg-[var(--bg-subtle)] rounded-lg p-0.5 border border-[var(--border-default)] text-[11px]">
            {(['sm', 'md', 'lg'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setCardSize(s)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors uppercase cursor-pointer',
                  cardSize === s
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
            className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-default)] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pages Grid Container */}
      <div className="flex-1 overflow-y-auto p-6">
        {pages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <Trash2 className="w-10 h-10 text-[var(--text-muted)] mb-3" />
            <p className="text-[13px] text-[var(--text-secondary)] font-medium mb-3">
              Tüm sayfalar silindi.
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium cursor-pointer"
            >
              Orijinal Sayfaları Geri Getir
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-4 justify-start content-start">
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

      {/* Bottom Export & Status Bar */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex flex-wrap items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-[var(--text-secondary)]">
            Toplam <strong className="text-[var(--text-primary)]">{pages.length}</strong> sayfa
          </span>
          <div className="w-px h-4 bg-[var(--border-default)]" />
          <input
            type="text"
            value={exportName}
            onChange={(e) => setExportName(e.target.value)}
            className="bg-[var(--bg-subtle)] border border-[var(--border-default)] focus:border-[var(--accent)] rounded-lg px-3 py-1.5 text-[12px] text-[var(--text-primary)] outline-none w-64 transition-colors"
            placeholder="Dosya adı..."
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
            onClick={handleSave}
            disabled={isExporting || pages.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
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
