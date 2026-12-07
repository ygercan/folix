import { ShieldCheck, RefreshCw, Info, Download } from 'lucide-react';

interface NavbarProps {
  currentFileName?: string;
  onReset?: () => void;
  onOpenAbout?: () => void;
  hasUpdate?: boolean;
  onOpenUpdate?: () => void;
}

export function Navbar({
  currentFileName,
  onReset,
  onOpenAbout,
  hasUpdate,
  onOpenUpdate,
}: NavbarProps) {
  return (
    <header className="h-14 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md px-6 flex items-center justify-between z-30 select-none">
      <div className="flex items-center gap-3">
        <img src="./logo.svg" alt="Folix" className="w-8 h-8 object-contain" />
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-base tracking-tight text-white">Folix</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 font-medium border border-orange-500/20">
            v{__APP_VERSION__}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {currentFileName && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-zinc-300 max-w-sm truncate">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium truncate">{currentFileName}</span>
            {onReset && (
              <button
                onClick={onReset}
                title="Yeni dosya yükle"
                className="ml-1 text-zinc-500 hover:text-zinc-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/50 border border-emerald-800/40 text-[11px] font-medium text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>%100 Çevrimdışı & Güvenli</span>
        </div>

        {hasUpdate && onOpenUpdate && (
          <button
            type="button"
            onClick={onOpenUpdate}
            title="Yeni güncelleme mevcut"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/40 text-[11px] font-semibold text-orange-300 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Yeni Sürüm</span>
          </button>
        )}

        {onOpenAbout && (
          <button
            type="button"
            onClick={onOpenAbout}
            title="Hakkında"
            aria-label="Hakkında"
            className="p-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-orange-400 transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}
