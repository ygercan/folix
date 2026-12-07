import React from 'react';
import { RotateCcw, RotateCw, Trash2, Copy, Check, GripVertical } from 'lucide-react';
import { PageItem } from '../lib/pdfCore';
import { cn } from '../lib/utils';

interface PageCardProps {
  page: PageItem;
  index: number;
  isSelected: boolean;
  cardSize: 'sm' | 'md' | 'lg';
  onToggleSelect: (id: string) => void;
  onRotate: (id: string, delta: number) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDragStart: (e: React.DragEvent, index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
}

export function PageCard({
  page,
  index,
  isSelected,
  cardSize,
  onToggleSelect,
  onRotate,
  onDelete,
  onDuplicate,
  onDragStart,
  onDragOver,
  onDrop,
}: PageCardProps) {
  const sizeClasses = {
    sm: 'w-36 h-48',
    md: 'w-48 h-64',
    lg: 'w-60 h-80',
  }[cardSize];

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      className={cn(
        'group relative bg-zinc-900 border rounded-2xl p-2.5 flex flex-col justify-between transition-all duration-200 cursor-grab active:cursor-grabbing hover:shadow-xl hover:shadow-black/50',
        isSelected
          ? 'border-orange-500 ring-2 ring-orange-500/20 bg-zinc-900/90'
          : 'border-zinc-800/80 hover:border-zinc-700'
      )}
    >
      {/* Top Header inside Card */}
      <div className="flex items-center justify-between z-10 mb-2">
        <div className="flex items-center gap-1.5">
          <div
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(page.id);
            }}
            className={cn(
              'w-5 h-5 rounded-md border flex items-center justify-center cursor-pointer transition-colors',
              isSelected
                ? 'bg-orange-500 border-orange-500 text-white'
                : 'border-zinc-700 bg-zinc-800/60 hover:border-zinc-500 text-transparent'
            )}
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700/50">
            {index + 1}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(page.id);
            }}
            title="Sayfayı Çoğalt"
            className="p-1 rounded-md bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(page.id);
            }}
            title="Sayfayı Sil"
            className="p-1 rounded-md bg-zinc-800/80 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Page Preview Thumbnail Area */}
      <div
        className={cn(
          'relative flex-1 bg-zinc-950/60 rounded-xl overflow-hidden flex items-center justify-center p-2',
          sizeClasses
        )}
      >
        <div
          className="transition-transform duration-300 flex items-center justify-center"
          style={{ transform: `rotate(${page.rotation}deg)` }}
        >
          <img
            src={page.thumbnailUrl}
            alt={`Sayfa ${index + 1}`}
            className="max-w-full max-h-full object-contain rounded shadow-md pointer-events-none"
          />
        </div>

        {/* Hover Rotation Controls Overlay */}
        <div className="absolute inset-x-2 bottom-2 py-1.5 px-3 rounded-xl bg-zinc-900/90 backdrop-blur-md border border-zinc-700/50 flex items-center justify-center gap-4 opacity-0 group-hover:opacity-100 transition-all duration-200 shadow-lg">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.id, -90);
            }}
            title="90° Sola Döndür"
            className="p-1 text-zinc-400 hover:text-orange-400 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <div className="w-px h-3 bg-zinc-700" />
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.id, 90);
            }}
            title="90° Sağa Döndür"
            className="p-1 text-zinc-400 hover:text-orange-400 transition-colors"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-2 px-1">
        <span>Orijinal: S.{page.originalIndex + 1}</span>
        {page.rotation !== 0 && (
          <span className="text-orange-400 font-medium">{page.rotation}°</span>
        )}
      </div>
    </div>
  );
}
