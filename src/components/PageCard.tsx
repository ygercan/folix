import React from 'react';
import { RotateCcw, RotateCw, Trash2, Copy, Check } from 'lucide-react';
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
        'group relative bg-[var(--bg-surface)] border rounded-xl p-2.5 flex flex-col justify-between transition-colors duration-150 cursor-grab active:cursor-grabbing',
        isSelected
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
          : 'border-[var(--border-default)] hover:border-[var(--border-strong)]'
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
              'w-5 h-5 rounded border flex items-center justify-center cursor-pointer transition-colors',
              isSelected
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--text-secondary)] text-transparent'
            )}
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-default)]">
            {index + 1}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(page.id);
            }}
            title="Sayfayı Çoğalt"
            className="p-1 rounded bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-default)] transition-colors cursor-pointer"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(page.id);
            }}
            title="Sayfayı Sil"
            className="p-1 rounded bg-[var(--bg-subtle)] hover:bg-rose-500/15 text-[var(--text-secondary)] hover:text-rose-500 border border-[var(--border-default)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Page Preview Thumbnail Area */}
      <div
        className={cn(
          'relative flex-1 bg-[var(--bg-subtle)] rounded-lg overflow-hidden flex items-center justify-center p-2 border border-[var(--border-default)]',
          sizeClasses
        )}
      >
        <div
          className="transition-transform duration-200 flex items-center justify-center"
          style={{ transform: `rotate(${page.rotation}deg)` }}
        >
          <img
            src={page.thumbnailUrl}
            alt={`Sayfa ${index + 1}`}
            className="max-w-full max-h-full object-contain rounded shadow-sm pointer-events-none"
          />
        </div>

        {/* Hover Rotation Controls Overlay */}
        <div className="absolute inset-x-2 bottom-2 py-1 px-2.5 rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--border-default)] flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-md">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.id, -90);
            }}
            title="90° Sola Döndür"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-3.5 bg-[var(--border-default)]" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.id, 90);
            }}
            title="90° Sağa Döndür"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mt-2 px-0.5">
        <span>Orijinal: S.{page.originalIndex + 1}</span>
        {page.rotation !== 0 && (
          <span className="text-[var(--accent)] font-medium">{page.rotation}°</span>
        )}
      </div>
    </div>
  );
}
