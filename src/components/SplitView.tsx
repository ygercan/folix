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
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950">
      {/* Top Split Strategy Selector */}
      <div className="h-14 border-b border-zinc-800 bg-zinc-900/40 px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSplitMode('ranges')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer',
              splitMode === 'ranges'
                ? 'bg-orange-600 text-white shadow-sm font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
            )}
          >
            Aralıklara Göre Böl
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('syntax')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer',
              splitMode === 'syntax'
                ? 'bg-orange-600 text-white shadow-sm font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
            )}
          >
            Hızlı Sözdizimi (1-3, 5, 8-10)
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('custom')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer',
              splitMode === 'custom'
                ? 'bg-orange-600 text-white shadow-sm font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
            )}
          >
            Seçili Sayfaları Ayıkla
          </button>

          <button
            type="button"
            onClick={() => setSplitMode('all')}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer',
              splitMode === 'all'
                ? 'bg-orange-600 text-white shadow-sm font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
            )}
          >
            Her Sayfayı Tek Tek Böl
          </button>
        </div>

        <span className="text-xs text-zinc-400">
          Toplam <strong>{initialPages.length}</strong> sayfa
        </span>
      </div>

      {/* Main Mode Content */}
      <div className="flex-1 overflow-y-auto p-8 max-w-4xl mx-auto w-full">
        {/* Mode 1: Ranges */}
        {splitMode === 'ranges' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-200">Sayfa Aralıkları Tanımla</h3>
                <p className="text-xs text-zinc-500">
                  Her aralık bağımsız bir PDF dosyası olarak kaydedilecektir.
                </p>
              </div>
              <button
                type="button"
                onClick={addRange}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Yeni Aralık Ekle</span>
              </button>
            </div>

            {ranges.map((r, idx) => (
              <div
                key={r.id}
                className="flex items-center gap-4 p-4 bg-zinc-900 border border-zinc-800 rounded-2xl"
              >
                <span className="text-xs font-bold text-orange-400 w-6">#{idx + 1}</span>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-zinc-400">Başlangıç:</span>
                  <input
                    type="number"
                    min={1}
                    max={initialPages.length}
                    value={r.start}
                    onChange={(e) => updateRange(r.id, { start: parseInt(e.target.value) || 1 })}
                    className="w-16 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-center text-zinc-200 outline-none focus:border-orange-500"
                  />
                  <span className="text-zinc-400 ml-2">Bitiş:</span>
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
                    className="w-16 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-center text-zinc-200 outline-none focus:border-orange-500"
                  />
                </div>

                <div className="flex-1 ml-2">
                  <input
                    type="text"
                    value={r.name}
                    onChange={(e) => updateRange(r.id, { name: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1 text-xs text-zinc-200 outline-none focus:border-orange-500"
                    placeholder="Dosya adı..."
                  />
                </div>

                {ranges.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRange(r.id)}
                    className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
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
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">Hızlı Sayfa Aralığı Yazımı</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Virgülle ayırarak tek tek sayfa ve tire ile aralık belirtebilirsiniz.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <HelpCircle className="w-4 h-4 text-orange-400" />
                  <span>Örnek: 1-3, 5, 8-10</span>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="Örnek: 1-3, 5, 8-12"
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-orange-500 rounded-xl px-4 py-3 text-sm text-zinc-100 font-mono outline-none transition-colors"
                />

                {syntaxError && (
                  <p className="text-xs text-rose-400 mt-2 font-medium">⚠️ {syntaxError}</p>
                )}
              </div>

              {/* Quick suggestion buttons */}
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <span className="text-[11px] text-zinc-500">Hızlı Seçenekler:</span>
                <button
                  type="button"
                  disabled={initialPages.length < 2}
                  onClick={() => {
                    if (initialPages.length < 2) return;
                    const mid = Math.ceil(initialPages.length / 2);
                    setRangeInput(`1-${mid}, ${mid + 1}-${initialPages.length}`);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-[11px] text-zinc-300 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  Yarıya Böl (1-N/2, N/2-Son)
                </button>
                <button
                  type="button"
                  onClick={() => setRangeInput('1')}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-[11px] text-zinc-300 transition-colors cursor-pointer"
                >
                  Sadece İlk Sayfa (Kapak)
                </button>
              </div>
            </div>

            {/* Live preview cards of parsed pieces */}
            {parsedSyntaxRanges.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Oluşturulacak Dosyalar ({parsedSyntaxRanges.length} adet)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {parsedSyntaxRanges.map((part, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-xs font-bold text-orange-400">
                          {idx + 1}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-zinc-200">{part.name}</p>
                          <p className="text-[11px] text-zinc-500">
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
                <h3 className="text-sm font-semibold text-zinc-200">
                  Ayıklamak İstediğiniz Sayfaları Seçin ({selectedPages.size} seçildi)
                </h3>
                <p className="text-xs text-zinc-500">
                  Tıkladığınız sayfalar birleştirilip tek bir yeni PDF olarak oluşturulacaktır.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllPages}
                  className="px-2.5 py-1 text-xs rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                >
                  Tümünü Seç
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-2.5 py-1 text-xs rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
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
                      'p-2 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-all duration-200',
                      isSelected
                        ? 'border-orange-500 bg-orange-500/10 ring-2 ring-orange-500/30'
                        : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                    )}
                  >
                    <div className="w-full aspect-[3/4] bg-zinc-950 rounded-lg overflow-hidden flex items-center justify-center p-1">
                      <img
                        src={page.thumbnailUrl}
                        alt={`Sayfa ${page.pageNumber}`}
                        className="max-h-full object-contain pointer-events-none"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-300">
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
          <div className="text-center py-16">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto mb-4 text-orange-400 shadow-xl">
              <Scissors className="w-8 h-8" />
            </div>
            <h3 className="text-base font-semibold text-zinc-100 mb-1">
              Tüm Sayfaları Bağımsız PDF Yap
            </h3>
            <p className="text-xs text-zinc-400 max-w-md mx-auto mb-6">
              Bu belgedeki toplam <strong>{initialPages.length} sayfanın her biri</strong> ayrı birer PDF
              olarak seçilen klasöre kaydedilecektir.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Export Bar */}
      <div className="border-t border-zinc-800 bg-zinc-950/90 backdrop-blur-md px-6 py-3 flex items-center justify-between">
        <div className="text-xs text-zinc-400">
          {splitMode === 'ranges' && `${ranges.length} parça oluşturulacak`}
          {splitMode === 'syntax' && `${parsedSyntaxRanges.length} parça oluşturulacak`}
          {splitMode === 'custom' && `${selectedPages.size} sayfa tek bir PDF'te toplanacak`}
          {splitMode === 'all' && `${initialPages.length} bağımsız sayfa PDF'i oluşturulacak`}
        </div>

        <button
          type="button"
          onClick={handleSplit}
          disabled={isSplitting}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-medium text-xs shadow-lg shadow-orange-600/20 disabled:opacity-50 transition-all cursor-pointer"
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
