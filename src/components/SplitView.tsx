import React, { useState, useMemo } from 'react';
import { Scissors, FileText, Download, FolderDown, CheckCircle2, Plus, Trash2, HelpCircle } from 'lucide-react';
import { PageItem, splitPdfIntoRanges, splitPdfByParsedRanges, parsePageRangeString, PageRangeParsed } from '../lib/pdfCore';
import { cn, downloadBlob } from '../lib/utils';
import { PDFDocument } from 'pdf-lib';
import { useToast } from './Toast';

interface SplitViewProps {
  originalPdfBytes: Uint8Array;
  initialPages: PageItem[];
  originalFileName: string;
}

interface CustomRange {
  id: string;
  start: number;
  end: number;
  name: string;
}

export function SplitView({
  originalPdfBytes,
  initialPages,
  originalFileName,
}: SplitViewProps) {
  const toast = useToast();
  const [splitMode, setSplitMode] = useState<'ranges' | 'syntax' | 'custom' | 'all'>('ranges');

  // Mode 1: Visual Ranges
  const [ranges, setRanges] = useState<CustomRange[]>([
    {
      id: '1',
      start: 1,
      end: Math.min(2, initialPages.length),
      name: `${originalFileName.replace(/\.pdf$/i, '')}_parca_1.pdf`,
    },
  ]);

  // Mode 2: Syntax string
  const [rangeInput, setRangeInput] = useState<string>('1-2, 3');

  // Mode 3: Custom selection
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set([1]));

  const [isSplitting, setIsSplitting] = useState(false);

  // Validate syntax string purely from rangeInput & splitMode
  const { parsedSyntaxRanges, syntaxError } = useMemo(() => {
    if (splitMode !== 'syntax' || !rangeInput.trim()) {
      return { parsedSyntaxRanges: [] as PageRangeParsed[], syntaxError: null as string | null };
    }
    try {
      const parsed = parsePageRangeString(rangeInput, initialPages.length);
      return { parsedSyntaxRanges: parsed, syntaxError: null as string | null };
    } catch (err: any) {
      return {
        parsedSyntaxRanges: [] as PageRangeParsed[],
        syntaxError: err?.message || 'Geçersiz aralık formatı.',
      };
    }
  }, [rangeInput, splitMode, initialPages.length]);

  const addRange = () => {
    const nextStart = ranges.length > 0 ? ranges[ranges.length - 1].end + 1 : 1;
    if (nextStart > initialPages.length) return;
    setRanges((prev) => [
      ...prev,
      {
        id: `range-${Date.now()}`,
        start: nextStart,
        end: Math.min(nextStart + 1, initialPages.length),
        name: `${originalFileName.replace(/\.pdf$/i, '')}_parca_${prev.length + 1}.pdf`,
      },
    ]);
  };

  const removeRange = (id: string) => {
    setRanges((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRange = (id: string, updates: Partial<CustomRange>) => {
    setRanges((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
  };

  const togglePageSelection = (pageNum: number) => {
    const next = new Set(selectedPages);
    if (next.has(pageNum)) next.delete(pageNum);
    else next.add(pageNum);
    setSelectedPages(next);
  };

  const selectAllPages = () => {
    setSelectedPages(new Set(initialPages.map((p) => p.pageNumber)));
  };

  const clearSelection = () => {
    setSelectedPages(new Set());
  };

  const handleSplit = async () => {
    setIsSplitting(true);

    try {
      if (splitMode === 'ranges') {
        const results = await splitPdfIntoRanges(originalPdfBytes, ranges);

        if (window.electronAPI?.isElectron) {
          const targetDir = await window.electronAPI.selectDirectory();
          if (!targetDir) {
            setIsSplitting(false);
            return;
          }

          const batchFiles = results.map((r) => ({
            filename: r.filename,
            data: r.data,
          }));

          const saveRes = await window.electronAPI.saveBatchFiles({ targetDir, files: batchFiles });
          if (saveRes.success) {
            toast.success(
              'Parçalar Klasöre Kaydedildi',
              `${saveRes.count} adet PDF parçası seçtiğiniz klasöre kaydedildi.`
            );
            await window.electronAPI.openFolder(targetDir);
          }
        } else {
          for (const res of results) {
            downloadBlob(res.data, res.filename);
          }
          toast.success('Başarılı', `${results.length} parça başarıyla indirildi.`);
        }
      } else if (splitMode === 'syntax') {
        if (syntaxError || parsedSyntaxRanges.length === 0) {
          toast.warning('Geçersiz Aralık', syntaxError || 'Lütfen geçerli bir sayfa aralığı girin.');
          setIsSplitting(false);
          return;
        }

        const results = await splitPdfByParsedRanges(originalPdfBytes, parsedSyntaxRanges);

        if (window.electronAPI?.isElectron) {
          const targetDir = await window.electronAPI.selectDirectory();
          if (!targetDir) {
            setIsSplitting(false);
            return;
          }

          const batchFiles = results.map((r) => ({
            filename: r.filename,
            data: r.data,
          }));

          const saveRes = await window.electronAPI.saveBatchFiles({ targetDir, files: batchFiles });
          if (saveRes.success) {
            toast.success(
              'Parçalar Klasöre Kaydedildi',
              `${saveRes.count} adet PDF dosyası oluşturuldu.`
            );
            await window.electronAPI.openFolder(targetDir);
          }
        } else {
          for (const res of results) {
            downloadBlob(res.data, res.filename);
          }
          toast.success('Başarılı', `${results.length} parça indirildi.`);
        }
      } else if (splitMode === 'custom') {
        if (selectedPages.size === 0) {
          toast.warning('Sayfa Seçilmedi', 'Lütfen ayıklamak için en az 1 sayfa seçin.');
          setIsSplitting(false);
          return;
        }

        const sourceDoc = await PDFDocument.load(originalPdfBytes);
        const targetDoc = await PDFDocument.create();
        const indices = Array.from(selectedPages)
          .sort((a, b) => a - b)
          .map((p) => p - 1);

        const copiedPages = await targetDoc.copyPages(sourceDoc, indices);
        copiedPages.forEach((p) => targetDoc.addPage(p));
        const finalBytes = await targetDoc.save({ useObjectStreams: true });
        const name = `${originalFileName.replace(/\.pdf$/i, '')}_ayiklanan_sayfalar.pdf`;

        if (window.electronAPI?.isElectron) {
          const res = await window.electronAPI.savePdf({
            defaultName: name,
            data: finalBytes,
          });
          if (res.success) {
            toast.success('Ayıklanan PDF Kaydedildi', res.filePath || name);
          }
        } else {
          downloadBlob(finalBytes, name);
          toast.success('PDF İndirildi', name);
        }
      } else if (splitMode === 'all') {
        const singleRanges = initialPages.map((p) => ({
          start: p.pageNumber,
          end: p.pageNumber,
          name: `${originalFileName.replace(/\.pdf$/i, '')}_sayfa_${String(p.pageNumber).padStart(3, '0')}.pdf`,
        }));

        const results = await splitPdfIntoRanges(originalPdfBytes, singleRanges);

        if (window.electronAPI?.isElectron) {
          const targetDir = await window.electronAPI.selectDirectory();
          if (!targetDir) {
            setIsSplitting(false);
            return;
          }

          const batchFiles = results.map((r) => ({
            filename: r.filename,
            data: r.data,
          }));

          const saveRes = await window.electronAPI.saveBatchFiles({ targetDir, files: batchFiles });
          if (saveRes.success) {
            toast.success(
              'Tüm Sayfalar Ayrıldı',
              `${saveRes.count} adet sayfa tek tek PDF olarak klasöre aktarıldı.`
            );
            await window.electronAPI.openFolder(targetDir);
          }
        } else {
          for (const res of results) {
            downloadBlob(res.data, res.filename);
          }
          toast.success('Başarılı', `${results.length} sayfa tek tek indirildi.`);
        }
      }
    } catch (err: any) {
      toast.error('Bölme Hatası', err?.message || 'Bölme işlemi sırasında beklenmedik bir hata oluştu.');
    } finally {
      setIsSplitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      {/* Top Split Strategy Selector */}
      <div className="h-13 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSplitMode('ranges')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
              splitMode === 'ranges'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            )}
          >
            Aralıklara Göre Böl
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('syntax')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
              splitMode === 'syntax'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            )}
          >
            Hızlı Sözdizimi (1-3, 5, 8-10)
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('custom')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
              splitMode === 'custom'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            )}
          >
            Seçili Sayfaları Ayıkla
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('all')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
              splitMode === 'all'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            )}
          >
            Her Sayfayı Tek Tek Böl
          </button>
        </div>

        <span className="text-[12px] text-[var(--text-secondary)]">
          Toplam <strong className="text-[var(--text-primary)]">{initialPages.length}</strong> sayfa
        </span>
      </div>

      {/* Main Mode Content */}
      <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full">
        {/* Mode 1: Ranges */}
        {splitMode === 'ranges' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Sayfa Aralıkları Tanımla
                </h3>
                <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                  Her aralık bağımsız bir PDF dosyası olarak kaydedilecektir.
                </p>
              </div>
              <button
                type="button"
                onClick={addRange}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Yeni Aralık Ekle</span>
              </button>
            </div>

            {ranges.map((r, idx) => (
              <div
                key={r.id}
                className="flex items-center gap-4 p-3.5 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl"
              >
                <span className="text-[12px] font-semibold text-[var(--accent)] w-6">#{idx + 1}</span>

                <div className="flex items-center gap-2 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Başlangıç:</span>
                  <input
                    type="number"
                    min={1}
                    max={initialPages.length}
                    value={r.start}
                    onChange={(e) => updateRange(r.id, { start: parseInt(e.target.value) || 1 })}
                    className="w-16 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg px-2.5 py-1 text-center text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <span className="text-[var(--text-secondary)] ml-2">Bitiş:</span>
                  <input
                    type="number"
                    min={r.start}
                    max={initialPages.length}
                    value={r.end}
                    onChange={(e) =>
                      updateRange(r.id, {
                        end: Math.min(initialPages.length, parseInt(e.target.value) || r.start),
                      })
                    }
                    className="w-16 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg px-2.5 py-1 text-center text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="flex-1 ml-2">
                  <input
                    type="text"
                    value={r.name}
                    onChange={(e) => updateRange(r.id, { name: e.target.value })}
                    className="w-full bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg px-3 py-1 text-[12px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    placeholder="Dosya adı..."
                  />
                </div>

                {ranges.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRange(r.id)}
                    className="p-1.5 text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Mode 2: Syntax String */}
        {splitMode === 'syntax' && (
          <div className="space-y-5">
            <div className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Hızlı Sayfa Aralığı Yazımı
                  </h3>
                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                    Virgülle ayırarak tek tek sayfa ve tire ile aralık belirtebilirsiniz.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
                  <HelpCircle className="w-4 h-4 text-[var(--accent)]" />
                  <span>Örnek: 1-3, 5, 8-10</span>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="Örnek: 1-3, 5, 8-12"
                  className="w-full bg-[var(--bg-subtle)] border border-[var(--border-default)] focus:border-[var(--accent)] rounded-lg px-4 py-2.5 text-[13px] text-[var(--text-primary)] font-mono outline-none transition-colors"
                />

                {syntaxError && (
                  <p className="text-[12px] text-rose-500 mt-2 font-medium">{syntaxError}</p>
                )}
              </div>

              {/* Quick suggestion buttons */}
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <span className="text-[12px] text-[var(--text-muted)]">Hızlı Seçenekler:</span>
                <button
                  type="button"
                  disabled={initialPages.length < 2}
                  onClick={() => {
                    if (initialPages.length < 2) return;
                    const mid = Math.ceil(initialPages.length / 2);
                    setRangeInput(`1-${mid}, ${mid + 1}-${initialPages.length}`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[12px] text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  Yarıya Böl (1-N/2, N/2-Son)
                </button>
                <button
                  type="button"
                  onClick={() => setRangeInput('1')}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[12px] text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Sadece İlk Sayfa (Kapak)
                </button>
              </div>
            </div>

            {/* Live preview cards of parsed pieces */}
            {parsedSyntaxRanges.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Oluşturulacak Dosyalar ({parsedSyntaxRanges.length} adet)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {parsedSyntaxRanges.map((part, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[12px] font-bold text-[var(--accent)]">
                          {idx + 1}
                        </div>
                        <div>
                          <p className="text-[12px] font-semibold text-[var(--text-primary)]">
                            {part.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {part.pageIndices.length === 1
                              ? `Sayfa ${part.pageIndices[0] + 1}`
                              : `Sayfalar ${part.pageIndices[0] + 1} - ${part.pageIndices[part.pageIndices.length - 1] + 1} (${part.pageIndices.length} sayfa)`}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mode 3: Custom selection */}
        {splitMode === 'custom' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Ayıklamak İstediğiniz Sayfaları Seçin ({selectedPages.size} seçildi)
                </h3>
                <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                  Tıkladığınız sayfalar birleştirilip tek bir yeni PDF olarak oluşturulacaktır.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllPages}
                  className="px-2.5 py-1.5 text-[12px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Tümünü Seç
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-2.5 py-1.5 text-[12px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  Temizle
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {initialPages.map((page) => {
                const isSelected = selectedPages.has(page.pageNumber);
                return (
                  <div
                    key={page.id}
                    onClick={() => togglePageSelection(page.pageNumber)}
                    className={cn(
                      'p-2 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-colors duration-150',
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-soft)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <div className="w-full aspect-[3/4] bg-[var(--bg-subtle)] rounded-lg overflow-hidden flex items-center justify-center p-1">
                      <img
                        src={page.thumbnailUrl}
                        alt={`Sayfa ${page.pageNumber}`}
                        className="max-h-full object-contain pointer-events-none"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                      Sayfa {page.pageNumber}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode 4: All single pages */}
        {splitMode === 'all' && (
          <div className="text-center py-14 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-8">
            <div className="w-12 h-12 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] flex items-center justify-center mx-auto mb-4 text-[var(--accent)]">
              <Scissors className="w-6 h-6" />
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] mb-1.5">
              Tüm Sayfaları Bağımsız PDF Yap
            </h3>
            <p className="text-[13px] text-[var(--text-secondary)] max-w-md mx-auto">
              Bu belgedeki toplam <strong className="text-[var(--text-primary)]">{initialPages.length} sayfanın her biri</strong> ayrı birer PDF
              olarak seçilen klasöre kaydedilecektir.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Export Bar */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex items-center justify-between">
        <div className="text-[12px] text-[var(--text-secondary)]">
          {splitMode === 'ranges' && `${ranges.length} parça oluşturulacak`}
          {splitMode === 'syntax' && `${parsedSyntaxRanges.length} parça oluşturulacak`}
          {splitMode === 'custom' && `${selectedPages.size} sayfa tek bir PDF'te toplanacak`}
          {splitMode === 'all' && `${initialPages.length} bağımsız sayfa PDF'i oluşturulacak`}
        </div>

        <button
          type="button"
          onClick={handleSplit}
          disabled={isSplitting}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isSplitting ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Bölünüyor...</span>
            </>
          ) : (
            <>
              <FolderDown className="w-4 h-4" />
              <span>Böl ve Klasöre Kaydet</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
