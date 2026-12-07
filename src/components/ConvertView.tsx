import React, { useState, useEffect, useRef } from 'react';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Download,
  FolderDown,
  Settings2,
  FileText,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { imagesToPdf, renderPDFToImages, RenderedImageResult, PageItem } from '../lib/pdfCore';
import { formatBytes, downloadBlob } from '../lib/utils';
import { FileDropZone } from './FileDropZone';
import { useToast } from './Toast';

interface ImageItem {
  id: string;
  name: string;
  size: number;
  data: Uint8Array;
  type: string;
  previewUrl: string;
}

interface ConvertViewProps {
  currentPdfBytes?: Uint8Array | null;
  currentPdfName?: string | null;
  currentPdfPages?: PageItem[] | null;
  onPdfSelect?: (files: { name: string; data: Uint8Array }[]) => void;
}

export function ConvertView({
  currentPdfBytes,
  currentPdfName,
  currentPdfPages,
  onPdfSelect,
}: ConvertViewProps) {
  const toast = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'imgToPdf' | 'pdfToImg'>('imgToPdf');

  // Images to PDF state
  const [images, setImages] = useState<ImageItem[]>([]);
  const [outputPdfName, setOutputPdfName] = useState('Gorsellerden_Olusturulan.pdf');
  const [pageSize, setPageSize] = useState<'A4' | 'fit'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [isConvertingToPdf, setIsConvertingToPdf] = useState(false);

  // PDF to Images state
  const [pdfData, setPdfData] = useState<{ name: string; bytes: Uint8Array } | null>(
    currentPdfBytes && currentPdfName ? { name: currentPdfName, bytes: currentPdfBytes } : null
  );
  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('png');
  const [dpi, setDpi] = useState<number>(150);
  const [isRenderingImages, setIsRenderingImages] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{ current: number; total: number } | null>(null);

  // Sync if currentPdfBytes changes from parent
  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (currentPdfBytes && currentPdfName) {
      setPdfData({ name: currentPdfName, bytes: currentPdfBytes });
    }
  }, [currentPdfBytes, currentPdfName]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
    };
  }, []);

  // Handle image upload
  const handleImagesSelected = (
    files: { name: string; size: number; data: Uint8Array }[]
  ) => {
    const newItems: ImageItem[] = files.map((f) => {
      const lower = f.name.toLowerCase();
      let type = 'image/jpeg';
      if (lower.endsWith('.png')) type = 'image/png';
      else if (lower.endsWith('.webp')) type = 'image/webp';
      else if (lower.endsWith('.bmp')) type = 'image/bmp';
      else if (lower.endsWith('.gif')) type = 'image/gif';

      const blob = new Blob([f.data as unknown as BlobPart], { type });
      const previewUrl = URL.createObjectURL(blob);
      previewUrlsRef.current.add(previewUrl);
      return {
        id: `img-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: f.name,
        size: f.size,
        data: f.data,
        type,
        previewUrl,
      };
    });

    setImages((prev) => [...prev, ...newItems]);
    toast.success('Görseller Eklendi', `${files.length} adet görsel listeye dahil edildi.`);
  };

  const moveUp = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const moveDown = (index: number) => {
    if (index === images.length - 1) return;
    setImages((prev) => {
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((img) => img.id !== id);
    });
  };

  // Convert Images to PDF
  const handleConvertToPdf = async () => {
    if (images.length === 0) return;
    setIsConvertingToPdf(true);

    try {
      const pdfBytes = await imagesToPdf(images, { pageSize, orientation });

      if (window.electronAPI?.isElectron) {
        const res = await window.electronAPI.savePdf({
          defaultName: outputPdfName.endsWith('.pdf') ? outputPdfName : `${outputPdfName}.pdf`,
          data: pdfBytes,
        });
        if (res.success) {
          toast.success('PDF Başarıyla Kaydedildi', res.filePath || outputPdfName);
        }
      } else {
        downloadBlob(pdfBytes, outputPdfName);
        toast.success('PDF İndirildi', outputPdfName);
      }
    } catch (err: any) {
      toast.error('Dönüştürme Hatası', err?.message || 'Görseller PDF formatına dönüştürülemedi.');
    } finally {
      setIsConvertingToPdf(false);
    }
  };

  // Convert PDF to Images
  const handleExportPdfToImages = async () => {
    if (!pdfData) {
      toast.warning('PDF Seçilmedi', 'Lütfen önce görsele dönüştürülecek bir PDF seçin.');
      return;
    }

    setIsRenderingImages(true);
    setRenderProgress({ current: 0, total: 1 });

    try {
      const results: RenderedImageResult[] = await renderPDFToImages(
        pdfData.bytes,
        { format: imgFormat, dpi },
        (current, total) => {
          setRenderProgress({ current, total });
        }
      );

      if (results.length === 0) {
        toast.warning('Görsel Bulunamadı', 'Dönüştürülecek sayfa tespit edilemedi.');
        return;
      }

      const baseName = pdfData.name.replace(/\.pdf$/i, '');
      const ext = imgFormat === 'png' ? 'png' : 'jpg';

      if (window.electronAPI?.isElectron) {
        const targetDir = await window.electronAPI.selectDirectory();
        if (!targetDir) {
          setIsRenderingImages(false);
          setRenderProgress(null);
          return;
        }

        const batchFiles = results.map((r) => ({
          filename: `${baseName}_sayfa_${String(r.pageNum).padStart(3, '0')}.${ext}`,
          data: r.data,
        }));

        const saveRes = await window.electronAPI.saveBatchFiles({
          targetDir,
          files: batchFiles,
        });

        if (saveRes.success) {
          toast.success(
            'Görseller Kaydedildi',
            `${saveRes.count} sayfa yüksek çözünürlüklü görsel olarak klasöre aktarıldı.`
          );
          await window.electronAPI.openFolder(targetDir);
        } else {
          toast.error('Kayıt Hatası', 'Görseller klasöre kaydedilemedi.');
        }
      } else {
        // Browser fallback: download each image
        for (const r of results) {
          const fileName = `${baseName}_sayfa_${String(r.pageNum).padStart(3, '0')}.${ext}`;
          downloadBlob(r.data, fileName);
        }
        toast.success('Görseller İndirildi', `${results.length} sayfa başarıyla indirildi.`);
      }
    } catch (err: any) {
      toast.error('Dönüştürme Hatası', err?.message || 'PDF görsellere dönüştürülürken hata oluştu.');
    } finally {
      setIsRenderingImages(false);
      setRenderProgress(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      {/* Sub-tab bar */}
      <div className="h-12 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('imgToPdf')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border ${
              activeSubTab === 'imgToPdf'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border-transparent'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Görsellerden PDF Oluştur</span>
            {images.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                {images.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('pdfToImg')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border ${
              activeSubTab === 'pdfToImg'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border-transparent'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF'i Görsellere Dönüştür (DPI)</span>
          </button>
        </div>

        {activeSubTab === 'imgToPdf' && images.length > 0 && (
          <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors">
            <Plus className="w-3.5 h-3.5" />
            <span>Daha Fazla Görsel Ekle</span>
            <input
              type="file"
              multiple
              accept="image/png, image/jpeg, image/webp, image/bmp, image/gif"
              className="hidden"
              onChange={async (e) => {
                if (e.target.files && e.target.files.length > 0) {
                  const items: { name: string; size: number; data: Uint8Array }[] = [];
                  for (let i = 0; i < e.target.files.length; i++) {
                    const f = e.target.files[i];
                    items.push({
                      name: f.name,
                      size: f.size,
                      data: new Uint8Array(await f.arrayBuffer()),
                    });
                  }
                  handleImagesSelected(items);
                }
              }}
            />
          </label>
        )}
      </div>

      {/* Mode 1: Images to PDF */}
      {activeSubTab === 'imgToPdf' && (
        images.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center items-center p-8 bg-[var(--bg-app)]">
            <FileDropZone
              onFilesSelected={handleImagesSelected}
              multi={true}
              acceptTypes="image/*"
              title="Görselleri (JPG, PNG, WEBP, BMP) buraya sürükleyin"
              subtitle="Birden fazla görseli tek bir PDF belgesine dönüştürün"
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* Image List */}
            <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full space-y-2.5">
              {images.map((img, idx) => (
                <div
                  key={img.id}
                  className="flex items-center justify-between p-3 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[12px] font-semibold text-[var(--text-secondary)] shrink-0">
                      {idx + 1}
                    </span>
                    <img
                      src={img.previewUrl}
                      alt={img.name}
                      className="w-12 h-12 object-cover rounded-lg border border-[var(--border-default)] shrink-0 bg-black/20"
                    />
                    <div className="min-w-0">
                      <h4 className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                        {img.name}
                      </h4>
                      <p className="text-[12px] text-[var(--text-secondary)]">{formatBytes(img.size)}</p>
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
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveDown(idx)}
                      disabled={idx === images.length - 1}
                      className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 transition-colors cursor-pointer"
                      title="Aşağı Taşı"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-4 bg-[var(--border-default)] mx-0.5" />
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-rose-500/15 border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-rose-500 transition-colors cursor-pointer"
                      title="Listeden Kaldır"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Actions for Images -> PDF */}
            <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-[var(--text-secondary)]">Sayfa Boyutu:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as 'A4' | 'fit')}
                    className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg px-2.5 py-1 text-[12px] text-[var(--text-primary)] outline-none cursor-pointer"
                  >
                    <option value="A4">Standart A4</option>
                    <option value="fit">Görsel Boyutu (Orijinal)</option>
                  </select>
                </div>

                {pageSize === 'A4' && (
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[var(--text-secondary)]">Yön:</span>
                    <select
                      value={orientation}
                      onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                      className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg px-2.5 py-1 text-[12px] text-[var(--text-primary)] outline-none cursor-pointer"
                    >
                      <option value="portrait">Dikey</option>
                      <option value="landscape">Yatay</option>
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-[var(--text-secondary)]">Çıktı Adı:</span>
                  <input
                    type="text"
                    value={outputPdfName}
                    onChange={(e) => setOutputPdfName(e.target.value)}
                    className="bg-[var(--bg-subtle)] border border-[var(--border-default)] focus:border-[var(--accent)] rounded-lg px-3 py-1 text-[12px] text-[var(--text-primary)] outline-none w-52"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleConvertToPdf}
                disabled={isConvertingToPdf}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isConvertingToPdf ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>PDF Oluşturuluyor...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>PDF Olarak Birleştir & Kaydet</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )
      )}

      {/* Mode 2: PDF to Images */}
      {activeSubTab === 'pdfToImg' && (
        !pdfData ? (
          <div className="flex-1 flex flex-col justify-center items-center p-8 bg-[var(--bg-app)]">
            <FileDropZone
              onFilesSelected={(files) => {
                if (files.length > 0) {
                  if (onPdfSelect) {
                    onPdfSelect(files);
                  } else {
                    setPdfData({ name: files[0].name, bytes: files[0].data });
                  }
                }
              }}
              multi={false}
              title="Görsele dönüştürmek istediğiniz PDF belgesini buraya bırakın"
              subtitle="Sayfaları yüksek çözünürlüklü PNG veya JPEG formatında dışa aktarın"
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* Header info */}
            <div className="p-6 max-w-4xl mx-auto w-full flex-1 overflow-y-auto space-y-5">
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-between">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                      {pdfData.name}
                    </h3>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                      {formatBytes(pdfData.bytes.length)} • Dönüştürmeye hazır
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPdfData(null)}
                  className="px-3 py-1.5 rounded-lg text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] transition-colors cursor-pointer"
                >
                  Farklı PDF Seç
                </button>
              </div>

              {/* Conversion Settings Card */}
              <div className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] space-y-5">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                  <Settings2 className="w-4 h-4 text-[var(--accent)]" />
                  <span>Dönüştürme ve Çözünürlük Ayarları</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Format Selection */}
                  <div className="space-y-2">
                    <label className="text-[12px] text-[var(--text-secondary)] font-medium">
                      Görsel Formatı
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setImgFormat('png')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          imgFormat === 'png'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                            : 'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="text-[13px] font-bold text-[var(--text-primary)]">PNG</p>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          Kayıpsız, keskin metinler
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setImgFormat('jpeg')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          imgFormat === 'jpeg'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                            : 'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="text-[13px] font-bold text-[var(--text-primary)]">JPEG</p>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          Kompakt, küçük dosya boyutu
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* DPI Selection */}
                  <div className="space-y-2">
                    <label className="text-[12px] text-[var(--text-secondary)] font-medium">
                      Çözünürlük (DPI Kalitesi)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { val: 72, label: '72 DPI', desc: 'Hızlı / Web' },
                        { val: 150, label: '150 DPI', desc: 'Standart (Önerilen)' },
                        { val: 300, label: '300 DPI', desc: 'Baskı / Ultra HD' },
                      ].map((item) => (
                        <button
                          key={item.val}
                          type="button"
                          onClick={() => setDpi(item.val)}
                          className={`p-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                            dpi === item.val
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                              : 'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <p className="text-[12px] font-bold text-[var(--text-primary)]">{item.label}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[12px] text-[var(--text-secondary)] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>
                    Masaüstü sürümünde hedef bir klasör seçmeniz istenir ve tüm sayfalar tek tıkla klasöre ayrı ayrı numaralandırılarak kaydedilir.
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Actions for PDF -> Images */}
            <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {isRenderingImages && renderProgress && (
                  <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                    <div className="w-3.5 h-3.5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
                    <span>
                      Dönüştürülüyor ({renderProgress.current} / {renderProgress.total} sayfa)...
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportPdfToImages}
                disabled={isRenderingImages}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isRenderingImages ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Dışa Aktarılıyor...</span>
                  </>
                ) : (
                  <>
                    <FolderDown className="w-4 h-4" />
                    <span>Tüm Sayfaları Görsel Olarak Klasöre Aktar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
