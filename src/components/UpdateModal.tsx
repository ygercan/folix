import { useState, useEffect } from 'react';
import {
  X,
  Download,
  RefreshCw,
  FolderOpen,
  Play,
  ExternalLink,
  HardDriveDownload,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { UpdateCheckResult, UpdateProgress } from '../types/electron';
import { formatBytes } from '../lib/utils';

interface UpdateModalProps {
  isOpen: boolean;
  mode: 'update' | 'install-prompt';
  isPortable: boolean;
  updateInfo: UpdateCheckResult | null;
  onClose: () => void;
  onSetUpdateInfo?: (info: UpdateCheckResult) => void;
}

export function UpdateModal({
  isOpen,
  mode,
  isPortable,
  updateInfo,
  onClose,
  onSetUpdateInfo,
}: UpdateModalProps) {
  const [isChecking, setIsChecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress>({ percent: 0, transferred: 0, total: 0 });
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dontAskAgain, setDontAskAgain] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsChecking(false);
      setIsDownloading(false);
      setProgress({ percent: 0, transferred: 0, total: 0 });
      setDownloadedPath(null);
      setErrorMsg(null);
      return;
    }

    const unsub = window.electronAPI?.onUpdateProgress((prog) => {
      setProgress(prog);
    });
    return () => {
      unsub?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDownloading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDownloading, onClose]);

  if (!isOpen) return null;

  const startDownload = async (url: string, filename: string) => {
    if (!window.electronAPI) return;
    setErrorMsg(null);
    setDownloadedPath(null);
    setProgress({ percent: 0, transferred: 0, total: 0 });
    setIsDownloading(true);

    try {
      const res = await window.electronAPI.downloadUpdate({ url, filename });
      if (res.success && res.filePath) {
        setDownloadedPath(res.filePath);
      } else {
        setErrorMsg(res.error || 'İndirme sırasında bir hata oluştu.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'İndirme başarısız oldu.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleInstallPermanentFromPrompt = async () => {
    if (!window.electronAPI) return;
    setErrorMsg(null);

    if (dontAskAgain) {
      await window.electronAPI.setDismissInstallPrompt(true);
    }

    setIsChecking(true);
    try {
      const info = await window.electronAPI.checkForUpdates();
      onSetUpdateInfo?.(info);

      if (info.setupAsset) {
        setIsChecking(false);
        await startDownload(info.setupAsset.url, info.setupAsset.name);
        return;
      }

      setErrorMsg(
        info.message ||
          'Setup kurulum dosyası henüz GitHub Release üzerinde yayınlanmamış. GitHub sürüm sayfasından kontrol edebilirsiniz.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Kurulum dosyası kontrol edilemedi.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleKeepPortableAndQuit = async () => {
    if (!window.electronAPI) return;
    if (dontAskAgain) {
      await window.electronAPI.setDismissInstallPrompt(true);
    }
    await window.electronAPI.confirmQuit();
  };

  const releaseUrl = updateInfo?.releaseUrl || 'https://github.com/ygercan/folix/releases';
  const portableAsset = updateInfo?.portableAsset;
  const setupAsset = updateInfo?.setupAsset;

  return (
    <div
      onClick={() => {
        if (!isDownloading) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl shadow-2xl overflow-hidden text-[var(--text-primary)]"
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--border-default)] flex items-center justify-between bg-[var(--bg-subtle)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)]">
              {mode === 'install-prompt' ? (
                <HardDriveDownload className="w-4 h-4" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                {mode === 'install-prompt'
                  ? "Folix'i Kalıcı Olarak Kurmak İster misiniz?"
                  : `Yeni Folix Sürümü Mevcut (v${updateInfo?.latestVersion || ''})`}
              </h3>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                {mode === 'install-prompt'
                  ? 'Şu anda taşınabilir (Portable) sürümü kullanıyorsunuz'
                  : `Mevcut sürümünüz: v${updateInfo?.currentVersion || __APP_VERSION__} • ${
                      isPortable ? 'Portable' : 'Kurulu'
                    }`}
              </p>
            </div>
          </div>

          {!isDownloading && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-[12px]">
          {mode === 'install-prompt' && !downloadedPath && !isDownloading && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-secondary)] leading-relaxed space-y-2">
              <p>
                Folix şu an kurulumsuz <strong className="text-[var(--text-primary)]">Portable</strong> modda çalışıyor. İsterseniz masaüstü ve Başlat Menüsü kısayollarıyla bilgisayarınıza kalıcı olarak kurabilir veya taşınabilir sürüm olarak kullanmaya devam edebilirsiniz.
              </p>
            </div>
          )}

          {mode === 'update' && updateInfo?.releaseNotes && !downloadedPath && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)] max-h-32 overflow-y-auto">
              <p className="text-[12px] font-semibold text-[var(--text-primary)] mb-1">Sürüm Notları</p>
              <p className="text-[12px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                {updateInfo.releaseNotes}
              </p>
            </div>
          )}

          {/* Downloading Progress */}
          {(isChecking || isDownloading) && (
            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)] space-y-2.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--text-primary)] font-medium">
                  {isChecking ? 'GitHub sürümü kontrol ediliyor...' : 'Arka planda indiriliyor...'}
                </span>
                {isDownloading && (
                  <span className="font-mono text-[var(--accent)] font-semibold">
                    %{progress.percent}
                  </span>
                )}
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--border-default)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-150"
                  style={{ width: isChecking ? '35%' : `${progress.percent}%` }}
                />
              </div>
              {isDownloading && progress.total > 0 && (
                <p className="text-[11px] text-[var(--text-secondary)] font-mono">
                  {formatBytes(progress.transferred)} / {formatBytes(progress.total)}
                </p>
              )}
            </div>
          )}

          {/* Downloaded Success */}
          {downloadedPath && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-[13px] text-[var(--text-primary)]">
                    İndirme Tamamlandı
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] break-all font-mono mt-1">
                    {downloadedPath}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.electronAPI?.showInFolder(downloadedPath)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] text-[12px] font-medium cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Klasörde Gör</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.electronAPI?.launchUpdateAndQuit(downloadedPath)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Şimdi Çalıştır / Kur</span>
                </button>
              </div>
            </div>
          )}

          {/* Error Notice */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="text-[12px] text-[var(--text-primary)] leading-relaxed">{errorMsg}</p>
                <a
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline font-medium"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>GitHub Sürüm Sayfasını Aç</span>
                </a>
              </div>
            </div>
          )}

          {/* Update mode action choices */}
          {mode === 'update' && !isDownloading && !downloadedPath && (
            <div className="space-y-2">
              {isPortable ? (
                <>
                  {portableAsset && (
                    <button
                      type="button"
                      onClick={() => startDownload(portableAsset.url, portableAsset.name)}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Download className="w-4 h-4" />
                        <span>Yeni Portable İndir</span>
                      </span>
                      <span className="text-[11px] opacity-90 font-mono">
                        {formatBytes(portableAsset.size)}
                      </span>
                    </button>
                  )}
                  {setupAsset && (
                    <button
                      type="button"
                      onClick={() => startDownload(setupAsset.url, setupAsset.name)}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] font-medium text-[13px] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <HardDriveDownload className="w-4 h-4 text-[var(--accent)]" />
                        <span>Kalıcı Kurulum İndir (Setup)</span>
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)] font-mono">
                        {formatBytes(setupAsset.size)}
                      </span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {setupAsset && (
                    <button
                      type="button"
                      onClick={() => startDownload(setupAsset.url, setupAsset.name)}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Download className="w-4 h-4" />
                        <span>Güncellemeyi İndir ve Kur (Setup)</span>
                      </span>
                      <span className="text-[11px] opacity-90 font-mono">
                        {formatBytes(setupAsset.size)}
                      </span>
                    </button>
                  )}
                  {portableAsset && (
                    <button
                      type="button"
                      onClick={() => startDownload(portableAsset.url, portableAsset.name)}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] font-medium text-[13px] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Download className="w-4 h-4 text-[var(--accent)]" />
                        <span>Portable Olarak İndir</span>
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)] font-mono">
                        {formatBytes(portableAsset.size)}
                      </span>
                    </button>
                  )}
                </>
              )}

              {!portableAsset && !setupAsset && (
                <a
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>GitHub Sürüm Sayfasını Aç</span>
                </a>
              )}
            </div>
          )}

          {/* Install prompt checkbox & choices */}
          {mode === 'install-prompt' && !isDownloading && !downloadedPath && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontAskAgain}
                  onChange={(e) => setDontAskAgain(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                />
                <span>Bir daha sorma</span>
              </label>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={isChecking}
                  onClick={handleInstallPermanentFromPrompt}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <HardDriveDownload className="w-4 h-4" />
                  <span>Kalıcı Olarak Kur</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={handleKeepPortableAndQuit}
                    className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] font-medium cursor-pointer transition-colors"
                  >
                    Taşınabilir Kalsın ve Kapat
                  </button>
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer transition-colors"
                  >
                    İptal
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
