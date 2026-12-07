import { useEffect } from 'react';
import { X, ShieldCheck, Mail, Code2, Calendar, User, Layers, RefreshCw } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCheckUpdates?: () => void;
  isCheckingUpdates?: boolean;
}

const MODULES = [
  'Sayfa Düzenleyici',
  'PDF Editör',
  'PDF Birleştir',
  'PDF Böl',
  'Akıllı Fatura / Bordro',
  'Görsel Dönüştür',
  'Filigran & Kaşe',
];

export function AboutModal({
  isOpen,
  onClose,
  onCheckUpdates,
  isCheckingUpdates,
}: AboutModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formattedBuildDate = new Date(__BUILD_DATE__).toLocaleString('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl shadow-2xl overflow-hidden text-[var(--text-primary)]"
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--border-default)] flex items-center justify-between bg-[var(--bg-subtle)]">
          <div className="flex items-center gap-3">
            <img src="./logo.svg" alt="Folix" className="w-9 h-9 object-contain" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Folix</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] font-medium border border-[var(--accent-border)]">
                  v{__APP_VERSION__}
                </span>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                Gizlilik odaklı yerel Windows PDF araç seti
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-[12px]">
          <div className="space-y-2.5 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <User className="w-3.5 h-3.5 text-[var(--accent)]" />
                Geliştirici
              </span>
              <span className="font-medium text-[var(--text-primary)]">Yusuf Gökhan Ercan / Gemini</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Mail className="w-3.5 h-3.5 text-[var(--accent)]" />
                E-posta
              </span>
              <a
                href="mailto:ygercan@gmail.com"
                className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
              >
                ygercan@gmail.com
              </a>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Code2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                GitHub
              </span>
              <a
                href="https://github.com/ygercan"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
              >
                github.com/ygercan
              </a>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                Derleme Tarihi
              </span>
              <span className="font-medium text-[var(--text-primary)]">{formattedBuildDate}</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[12px] text-[var(--text-primary)]">
                Gizlilik & Yerel Çalışma
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                PDF dosyalarınız cihazınızdan çıkmaz; telemetri, analitik veya bulut yüklemesi yoktur. Yalnızca siz &quot;Güncellemeleri Kontrol Et&quot; dediğinizde GitHub Releases ile bağlantı kurulur.
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-secondary)] mb-2">
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Dahili Modüller</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MODULES.map((mod) => (
                <span
                  key={mod}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[11px] text-[var(--text-primary)]"
                >
                  {mod}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--border-default)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-muted)]">© 2026 Yusuf Gökhan Ercan</span>
          <div className="flex items-center gap-2">
            {onCheckUpdates && (
              <button
                type="button"
                onClick={onCheckUpdates}
                disabled={isCheckingUpdates}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdates ? 'Kontrol Ediliyor...' : 'Güncellemeleri Kontrol Et'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
