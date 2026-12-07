import React from 'react';
import { Lock, ShieldAlert, X } from 'lucide-react';

interface PasswordAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName?: string;
}

export const PasswordAlertModal: React.FC<PasswordAlertModalProps> = ({
  isOpen,
  onClose,
  fileName,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-zinc-900 border border-zinc-700/80 rounded-2xl p-6 shadow-2xl relative text-left"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
          aria-label="Kapat"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3.5 mb-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white leading-tight">Parola Korumalı Belge</h3>
            <p className="text-xs text-zinc-400 mt-0.5">Bu PDF dosyası şifrelenmiş durumda</p>
          </div>
        </div>

        {fileName && (
          <div className="mb-4 p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-300 font-mono truncate">
            {fileName}
          </div>
        )}

        <div className="space-y-2.5 text-sm text-zinc-300 leading-relaxed bg-zinc-800/40 p-3.5 rounded-xl border border-zinc-700/40 mb-6">
          <div className="flex items-start gap-2 text-xs text-zinc-400">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              PDF Master %100 yerel ve gizlilik odaklı çalıştığından, güvenliğiniz gereği şifreli belgelerin parolasını otomatik olarak kırmaz veya harici sunuculara iletmez.
            </span>
          </div>
          <p className="text-xs text-zinc-300 pt-1">
            İşlem yapabilmek için lütfen belgenizin parolasını kaldırıp tekrar deneyin.
          </p>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-medium text-sm transition-all shadow-md hover:shadow-orange-600/30 cursor-pointer active:scale-95"
          >
            Anladım
          </button>
        </div>
      </div>
    </div>
  );
};
