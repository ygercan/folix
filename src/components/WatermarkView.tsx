import React, { useState } from 'react';
import { Stamp, Download, CheckCircle2, Type, Hash, Sparkles } from 'lucide-react';
import { PageItem, addWatermark, addPageNumbers } from '../lib/pdfCore';
import { cn, downloadBlob } from '../lib/utils';

import { useToast } from './Toast';

interface WatermarkViewProps {
  originalPdfBytes: Uint8Array;
  initialPages: PageItem[];
  originalFileName: string;
}

const PRESETS = ['GİZLİ', 'TASLAK', 'ASLI GİBİDİR', 'ÖZEL KOPYA', 'İPTAL EDİLDİ'];

export function WatermarkView({
  originalPdfBytes,
  initialPages,
  originalFileName,
}: WatermarkViewProps) {
  const toast = useToast();
  const [watermarkText, setWatermarkText] = useState('TASLAK');
  const [opacity, setOpacity] = useState(0.2);
  const [size, setSize] = useState(48);
  const [diagonal, setDiagonal] = useState(true);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [colorPreset, setColorPreset] = useState<'red' | 'gray' | 'orange' | 'blue'>('red');
  const [isProcessing, setIsProcessing] = useState(false);

  const colors = {
    red: { r: 0.9, g: 0.2, b: 0.2 },
    gray: { r: 0.5, g: 0.5, b: 0.5 },
    orange: { r: 0.95, g: 0.45, b: 0.1 },
    blue: { r: 0.2, g: 0.4, b: 0.9 },
  };

  const handleApply = async () => {
    setIsProcessing(true);

    try {
      let resultBytes = originalPdfBytes;

      if (watermarkText.trim().length > 0) {
        resultBytes = await addWatermark(resultBytes, watermarkText.trim(), {
          opacity,
          size,
          diagonal,
          color: colors[colorPreset],
        });
      }

      if (includePageNumbers) {
        resultBytes = await addPageNumbers(resultBytes, 'sayfa');
      }

      const outName = `${originalFileName.replace(/\.pdf$/i, '')}_filigranli.pdf`;

      if (window.electronAPI?.isElectron) {
        const res = await window.electronAPI.savePdf({
          defaultName: outName,
          data: resultBytes,
        });
        if (res.success) {
          toast.success('Filigranlı PDF Kaydedildi', res.filePath || outName);
        }
      } else {
        downloadBlob(resultBytes, outName);
        toast.success('Filigranlı PDF İndirildi', outName);
      }
    } catch (err: any) {
      console.error('Filigran hatası:', err);
      toast.error('İşlem Hatası', err?.message || 'Filigran uygulanamadı.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      <div className="h-13 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] text-[var(--text-primary)] font-medium">
          <Stamp className="w-4 h-4 text-[var(--accent)]" />
          <span>Filigran & Sayfa Numaralandırma Ayarları</span>
        </div>
        <span className="text-[12px] text-[var(--text-secondary)]">
          Toplam <strong className="text-[var(--text-primary)]">{initialPages.length}</strong> sayfaya uygulanacak
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left: Configuration Controls */}
        <div className="space-y-5">
          {/* Preset Buttons */}
          <div>
            <label className="text-[12px] font-semibold text-[var(--text-secondary)] mb-2 block">
              Hazır Şablonlar
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setWatermarkText(p)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer',
                    watermarkText === p
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Text */}
          <div>
            <label className="text-[12px] font-semibold text-[var(--text-secondary)] mb-2 block">
              Filigran Metni
            </label>
            <div className="flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-lg px-3 py-2 focus-within:border-[var(--accent)]">
              <Type className="w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="Örn: GİZLİ, TASLAK..."
                className="bg-transparent text-[13px] text-[var(--text-primary)] outline-none w-full"
              />
            </div>
          </div>

          {/* Sliders: Opacity & Size */}
          <div className="space-y-4 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4">
            <div>
              <div className="flex justify-between text-[12px] mb-1.5">
                <span className="text-[var(--text-secondary)]">Saydamlık (Opacity)</span>
                <span className="text-[var(--text-primary)] font-semibold">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.8"
                step="0.05"
                value={opacity}
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[12px] mb-1.5">
                <span className="text-[var(--text-secondary)]">Yazı Boyutu</span>
                <span className="text-[var(--text-primary)] font-semibold">{size} pt</span>
              </div>
              <input
                type="range"
                min="24"
                max="80"
                step="4"
                value={size}
                onChange={(e) => setSize(parseInt(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          </div>

          {/* Color & Direction */}
          <div className="flex items-center justify-between bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4">
            <div>
              <label className="text-[12px] text-[var(--text-secondary)] block mb-2">Renk</label>
              <div className="flex gap-2">
                {(['red', 'gray', 'orange', 'blue'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColorPreset(c)}
                    className={cn(
                      'w-6 h-6 rounded-full border-2 transition-transform cursor-pointer',
                      colorPreset === c ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent',
                      c === 'red' && 'bg-red-500',
                      c === 'gray' && 'bg-zinc-400',
                      c === 'orange' && 'bg-amber-500',
                      c === 'blue' && 'bg-blue-500'
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="diagonal-check"
                checked={diagonal}
                onChange={(e) => setDiagonal(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
              />
              <label htmlFor="diagonal-check" className="text-[12px] text-[var(--text-primary)] cursor-pointer">
                45° Çapraz Yerleşim
              </label>
            </div>
          </div>

          {/* Page Numbers Toggle */}
          <div className="flex items-center justify-between bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-4">
            <div className="flex items-center gap-3">
              <Hash className="w-4 h-4 text-[var(--accent)]" />
              <div>
                <h4 className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Sayfa Numaraları Ekle
                </h4>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Altbilgiye "Sayfa X / N" formatında yazar
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={includePageNumbers}
              onChange={(e) => setIncludePageNumbers(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
            />
          </div>
        </div>

        {/* Right: Live Visual Preview Card */}
        <div className="flex flex-col items-center justify-center p-6 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl">
          <span className="text-[12px] text-[var(--text-secondary)] mb-4 font-medium">
            Canlı Önizleme
          </span>

          <div className="relative w-64 aspect-[3/4] bg-white rounded-lg shadow-lg overflow-hidden flex flex-col justify-between p-4 border border-zinc-300">
            {/* Mock text lines */}
            <div className="space-y-2 opacity-20 pointer-events-none">
              <div className="h-3 bg-zinc-800 rounded w-3/4" />
              <div className="h-2 bg-zinc-800 rounded w-full" />
              <div className="h-2 bg-zinc-800 rounded w-5/6" />
              <div className="h-2 bg-zinc-800 rounded w-4/5" />
              <div className="h-2 bg-zinc-800 rounded w-full" />
            </div>

            {/* Watermark text */}
            {watermarkText.trim().length > 0 && (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                style={{
                  transform: diagonal ? 'rotate(-45deg)' : 'none',
                  opacity,
                  color:
                    colorPreset === 'red'
                      ? '#ef4444'
                      : colorPreset === 'gray'
                      ? '#71717a'
                      : colorPreset === 'orange'
                      ? '#f97316'
                      : '#3b82f6',
                  fontSize: `${Math.round(size * 0.45)}px`,
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                }}
              >
                {watermarkText}
              </div>
            )}

            {/* Page number footer */}
            {includePageNumbers && (
              <div className="text-center text-[10px] text-zinc-500 font-sans">
                Sayfa 1 / {initialPages.length}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Export Bar */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex items-center justify-between">
        <div className="text-[12px] text-[var(--text-secondary)]">
          Tüm sayfalara ortalanmış olarak uygulanır
        </div>

        <button
          type="button"
          onClick={handleApply}
          disabled={isProcessing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isProcessing ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Uygulanıyor...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>Filigranı Uygula ve Kaydet</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
