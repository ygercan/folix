import { LayoutGrid, Layers, Scissors, Image as ImageIcon, Stamp, Sparkles, PenTool } from 'lucide-react';
import { cn } from '../lib/utils';

export type TabType = 'organize' | 'editor' | 'merge' | 'split' | 'smart-split' | 'convert' | 'watermark';

interface TabBarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const TABS: { id: TabType; label: string; icon: typeof LayoutGrid; desc: string }[] = [
  { id: 'organize', label: 'Sayfa Düzenleyici', icon: LayoutGrid, desc: 'Döndür, sırala, sil' },
  { id: 'editor', label: 'PDF Editör', icon: PenTool, desc: 'Metin, görsel, imza, çizim' },
  { id: 'merge', label: 'PDF Birleştir', icon: Layers, desc: 'Çoklu belgeyi birleştir' },
  { id: 'split', label: 'PDF Böl', icon: Scissors, desc: 'Aralık veya sayfa ayıkla' },
  { id: 'smart-split', label: 'Akıllı Fatura / Bordro Bölücü', icon: Sparkles, desc: 'İçeriğe göre otomatik parçala' },
  { id: 'convert', label: 'Görsel Dönüştür', icon: ImageIcon, desc: 'JPG/PNG → PDF' },
  { id: 'watermark', label: 'Filigran & Kaşe', icon: Stamp, desc: 'Taslak / Sayfa no' },
];

export function TabBar({ activeTab, onTabChange }: TabBarProps) {
  return (
    <div className="flex items-center gap-1.5 p-1.5 bg-zinc-900/60 border-b border-zinc-800/80 px-6 overflow-x-auto">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={cn(
              'flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-medium transition-all duration-200 cursor-pointer whitespace-nowrap',
              isActive
                ? 'bg-zinc-800 text-white shadow-sm border border-zinc-700/60 shadow-black/20'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            )}
          >
            <Icon className={cn('w-4 h-4 transition-colors', isActive ? 'text-orange-400' : 'text-zinc-500')} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
