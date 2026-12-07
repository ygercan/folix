import {
  LayoutGrid,
  PenTool,
  Stamp,
  Layers,
  Scissors,
  Sparkles,
  Image as ImageIcon,
  Sun,
  Moon,
  Info,
  Download,
} from 'lucide-react';
import { cn } from '../lib/utils';

export type TabType =
  | 'organize'
  | 'editor'
  | 'merge'
  | 'split'
  | 'smart-split'
  | 'convert'
  | 'watermark';

export const TAB_TITLES: Record<TabType, string> = {
  organize: 'Sayfa Düzenleyici',
  editor: 'PDF Editör',
  watermark: 'Filigran & Kaşe',
  merge: 'PDF Birleştir',
  split: 'PDF Böl',
  'smart-split': 'Akıllı Fatura / Bordro',
  convert: 'Görsel & PDF',
};

interface SidebarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAbout: () => void;
  hasUpdate?: boolean;
  onOpenUpdate?: () => void;
}

const NAV_GROUPS: {
  group: string;
  items: { id: TabType; label: string; icon: typeof LayoutGrid }[];
}[] = [
  {
    group: 'Düzenle',
    items: [
      { id: 'organize', label: 'Sayfa Düzenleyici', icon: LayoutGrid },
      { id: 'editor', label: 'PDF Editör', icon: PenTool },
      { id: 'watermark', label: 'Filigran & Kaşe', icon: Stamp },
    ],
  },
  {
    group: 'Birleştir & Böl',
    items: [
      { id: 'merge', label: 'PDF Birleştir', icon: Layers },
      { id: 'split', label: 'PDF Böl', icon: Scissors },
      { id: 'smart-split', label: 'Akıllı Fatura / Bordro', icon: Sparkles },
    ],
  },
  {
    group: 'Dönüştür',
    items: [{ id: 'convert', label: 'Görsel & PDF', icon: ImageIcon }],
  },
];

export function Sidebar({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  onOpenAbout,
  hasUpdate,
  onOpenUpdate,
}: SidebarProps) {
  return (
    <aside className="w-56 shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-default)] flex flex-col select-none">
      {/* Top Brand Header */}
      <div className="h-12 px-4 border-b border-[var(--border-default)] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="./logo.svg" alt="Folix" className="w-7 h-7 object-contain" />
          <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            Folix
          </span>
        </div>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          v{__APP_VERSION__}
        </span>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((section) => (
          <div key={section.group}>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              {section.group}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={cn(
                      'relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer text-left',
                      isActive
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium border border-[var(--border-default)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] border border-transparent'
                    )}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--accent)]"
                      />
                    )}
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Controls */}
      <div className="p-2.5 border-t border-[var(--border-default)] space-y-1">
        {hasUpdate && onOpenUpdate && (
          <button
            type="button"
            onClick={onOpenUpdate}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Yeni Sürüm Mevcut</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
              <span>Açık Tema</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
              <span>Koyu Tema</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAbout}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Info className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
          <span>Hakkında</span>
        </button>
      </div>
    </aside>
  );
}
