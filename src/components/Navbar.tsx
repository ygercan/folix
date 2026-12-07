import { FileText, X } from 'lucide-react';

interface NavbarProps {
  title: string;
  currentFileName?: string;
  pageCount?: number;
  onReset?: () => void;
}

export function Navbar({ title, currentFileName, pageCount, onReset }: NavbarProps) {
  return (
    <header className="h-12 shrink-0 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 flex items-center justify-between gap-4 select-none">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
          {title}
        </h1>

        {currentFileName && (
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[12px] text-[var(--text-secondary)] max-w-md">
            <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="font-medium text-[var(--text-primary)] truncate">
              {currentFileName}
            </span>
            {typeof pageCount === 'number' && (
              <span className="text-[var(--text-muted)] shrink-0">({pageCount} sayfa)</span>
            )}
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                title="Belgeyi Kapat"
                aria-label="Belgeyi Kapat"
                className="ml-0.5 p-0.5 rounded hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
