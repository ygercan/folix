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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden text-zinc-100"
      >
        {/* Header */}
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/40">
          <div className="flex items-center gap-3">
            <img src="./logo.svg" alt="Folix" className="w-10 h-10 object-contain" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">Folix</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-400 font-medium border border-orange-500/30">
                  v{__APP_VERSION__}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Gizlilik odaklı yerel Windows PDF araç seti
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-2.5 bg-zinc-950/60 border border-zinc-800/80 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-400">
                <User className="w-3.5 h-3.5 text-orange-400" />
                Geliştirici
              </span>
              <span className="font-medium text-zinc-200">Yusuf Gökhan Ercan / Gemini</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-400">
                <Mail className="w-3.5 h-3.5 text-orange-400" />
                E-posta
              </span>
              <a
                href="mailto:ygercan@gmail.com"
                className="font-medium text-zinc-200 hover:text-orange-400 transition-colors"
              >
                ygercan@gmail.com
              </a>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-400">
                <Code2 className="w-3.5 h-3.5 text-orange-400" />
                GitHub
              </span>
              <a
                href="https://github.com/ygercan"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-zinc-200 hover:text-orange-400 transition-colors"
              >
                github.com/ygercan
              </a>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-400">
                <Calendar className="w-3.5 h-3.5 text-orange-400" />
                Derleme Tarihi
              </span>
              <span className="font-medium text-zinc-200">{formattedBuildDate}</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-800/40 text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[11px]">%100 Çevrimdışı & Yerel</p>
              <p className="text-[11px] text-emerald-300/80 mt-0.5 leading-relaxed">
                Belgeleriniz hiçbir uzak sunucuya gönderilmez; tüm PDF işlemleri bilgisayarınızda gerçekleşir.
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 mb-2">
              <Layers className="w-3.5 h-3.5 text-orange-400" />
              <span>Dahili Modüller</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MODULES.map((mod) => (
                <span
                  key={mod}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800/80 border border-zinc-700/60 text-[11px] text-zinc-300"
                >
                  {mod}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800 bg-zinc-950/40 flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-500">© 2026 Yusuf Gökhan Ercan</span>
          <div className="flex items-center gap-2">
            {onCheckUpdates && (
              <button
                type="button"
                onClick={onCheckUpdates}
                disabled={isCheckingUpdates}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600/15 hover:bg-orange-600/25 border border-orange-500/30 text-xs font-medium text-orange-300 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdates ? 'Kontrol Ediliyor...' : 'Güncellemeleri Kontrol Et'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
