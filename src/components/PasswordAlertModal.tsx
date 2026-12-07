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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-6 shadow-2xl relative text-left"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1 rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          aria-label="Kapat"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3.5 mb-4">
          <div className="w-11 h-11 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] leading-tight">
              Parola Korumalı Belge
            </h3>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
              Bu PDF dosyası şifrelenmiş durumda
            </p>
          </div>
        </div>

        {fileName && (
          <div className="mb-4 p-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[12px] text-[var(--text-primary)] font-mono truncate">
            {fileName}
          </div>
        )}

        <div className="space-y-2.5 text-[13px] text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-subtle)] p-3.5 rounded-xl border border-[var(--border-default)] mb-5">
          <div className="flex items-start gap-2 text-[12px]">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              Folix %100 yerel ve gizlilik odaklı çalıştığından, güvenliğiniz gereği şifreli belgelerin parolasını otomatik olarak kırmaz veya harici sunuculara iletmez.
            </span>
          </div>
          <p className="text-[12px] text-[var(--text-primary)] pt-1">
            İşlem yapabilmek için lütfen belgenizin parolasını kaldırıp tekrar deneyin.
          </p>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] transition-colors cursor-pointer"
          >
            Anladım
          </button>
        </div>
      </div>
    </div>
  );
};
