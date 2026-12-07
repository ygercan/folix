import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MousePointer,
  Type,
  Edit3,
  Image as ImageIcon,
  PenTool,
  Highlighter,
  Undo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  FilePlus,
  Download,
  FileText,
  Bold,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
} from 'lucide-react';
import { PageItem } from '../lib/pdfCore';
import {
  EditorTool,
  EditorElement,
  TextElement,
  ImageElement,
  HighlightElement,
  DrawElement,
  DetectedTextBlock,
  createBlankPdfBytes,
  appendBlankPageToPdf,
  renderEditorPageImage,
  extractEditableTextBlocks,
  sampleBackgroundColor,
  exportEditedPdf,
} from '../lib/pdfEditorCore';
import { FileDropZone } from './FileDropZone';
import { cn, downloadBlob } from '../lib/utils';
import { useToast } from './Toast';

interface EditorViewProps {
  fileId?: string | null;
  originalPdfBytes: Uint8Array | null;
  initialPages: PageItem[];
  originalFileName: string | null;
  onLoadPdfBytes: (name: string, data: Uint8Array) => Promise<void>;
}

const TEXT_COLORS = ['#111827', '#dc2626', '#2563eb', '#059669', '#d97706', '#ffffff'];
const DRAW_COLORS = ['#1e3a8a', '#111827', '#dc2626', '#059669'];
const HIGHLIGHT_SWATCHES = [
  { color: '#fde047', label: 'Sarı Vurgu', opacity: 0.35 },
  { color: '#86efac', label: 'Yeşil Vurgu', opacity: 0.35 },
  { color: '#f9a8d4', label: 'Pembe Vurgu', opacity: 0.35 },
  { color: '#93c5fd', label: 'Mavi Vurgu', opacity: 0.35 },
  { color: '#ffffff', label: 'Beyaz Kapatıcı', opacity: 1 },
];

export function EditorView({
  fileId,
  originalPdfBytes,
  initialPages,
  originalFileName,
  onLoadPdfBytes,
}: EditorViewProps) {
  const toast = useToast();
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [activeTool, setActiveTool] = useState<EditorTool>('select');

  const [elements, setElements] = useState<EditorElement[]>([]);
  const [history, setHistory] = useState<EditorElement[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const [pageRender, setPageRender] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [isRenderingPage, setIsRenderingPage] = useState(false);

  const [textBlocksCache, setTextBlocksCache] = useState<Record<number, DetectedTextBlock[]>>({});
  const [replacedBlockIds, setReplacedBlockIds] = useState<Set<string>>(new Set());
  const [isLoadingBlocks, setIsLoadingBlocks] = useState(false);

  // Tool default styles
  const [textColor, setTextColor] = useState('#111827');
  const [textSize, setTextSize] = useState(14);
  const [textBold, setTextBold] = useState(false);
  const [textBg, setTextBg] = useState<'transparent' | '#ffffff'>('transparent');

  const [drawColor, setDrawColor] = useState('#1e3a8a');
  const [drawWidth, setDrawWidth] = useState(2.5);

  const [highlightColor, setHighlightColor] = useState('#fde047');
  const [highlightOpacity, setHighlightOpacity] = useState(0.35);

  // Export state
  const [exportName, setExportName] = useState('Belge_duzenlendi.pdf');
  const [isExporting, setIsExporting] = useState(false);
  const [isAppendingPage, setIsAppendingPage] = useState(false);
  const [savedFilePath, setSavedFilePath] = useState<string | null>(null);

  // Interactive gesture states
  const [liveDrawPoints, setLiveDrawPoints] = useState<{ x: number; y: number }[] | null>(null);
  const [liveHighlightRect, setLiveHighlightRect] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    elementId: string;
    startClientX: number;
    startClientY: number;
    snapshot: EditorElement[];
    origEl: EditorElement;
  } | null>(null);

  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const isAppendingPageRef = useRef(false);
  const prevFileIdRef = useRef<string | null | undefined>(fileId);

  // Reset editor state when a brand-new PDF is loaded (unless we just appended a blank page)
  useEffect(() => {
    if (prevFileIdRef.current !== fileId) {
      prevFileIdRef.current = fileId;
      setTextBlocksCache({});
      setSavedFilePath(null);
      if (isAppendingPageRef.current) {
        isAppendingPageRef.current = false;
      } else {
        setElements([]);
        setHistory([]);
        setReplacedBlockIds(new Set());
        setSelectedId(null);
        setEditingTextId(null);
        setActivePageIndex(0);
      }
    }
  }, [fileId]);

  useEffect(() => {
    if (originalFileName) {
      const base = originalFileName.replace(/\.pdf$/i, '');
      setExportName(`${base}_duzenlendi.pdf`);
    }
  }, [originalFileName]);

  // Clamp activePageIndex if page count changes
  useEffect(() => {
    if (initialPages.length > 0 && activePageIndex >= initialPages.length) {
      setActivePageIndex(initialPages.length - 1);
    }
  }, [initialPages.length, activePageIndex]);

  // Render active PDF page
  useEffect(() => {
    if (!originalPdfBytes) {
      setPageRender(null);
      return;
    }

    let cancelled = false;
    setIsRenderingPage(true);

    renderEditorPageImage(originalPdfBytes, activePageIndex, 1.75)
      .then((res) => {
        if (!cancelled) {
          setPageRender(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Sayfa render hatası:', err);
          toast.error('Render Hatası', 'Sayfa görüntüsü oluşturulamadı.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsRenderingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [originalPdfBytes, activePageIndex]);

  // Extract editable text blocks when 'edit-text' tool is active
  useEffect(() => {
    if (!originalPdfBytes || activeTool !== 'edit-text') return;
    if (textBlocksCache[activePageIndex]) return;

    let cancelled = false;
    setIsLoadingBlocks(true);

    extractEditableTextBlocks(originalPdfBytes, activePageIndex)
      .then((blocks) => {
        if (!cancelled) {
          setTextBlocksCache((prev) => ({ ...prev, [activePageIndex]: blocks }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Metin bloğu çıkarma hatası:', err);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingBlocks(false);
      });

    return () => {
      cancelled = true;
    };
  }, [originalPdfBytes, activeTool, activePageIndex, textBlocksCache]);

  const pushHistory = useCallback((snapshot: EditorElement[]) => {
    setHistory((prev) => [...prev.slice(-29), snapshot]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setElements(previous);
      setSelectedId(null);
      setEditingTextId(null);
      return prev.slice(0, -1);
    });
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    pushHistory(elements);
    setElements((prev) => prev.filter((el) => el.id !== selectedId));
    setSelectedId(null);
    if (editingTextId === selectedId) setEditingTextId(null);
  }, [selectedId, elements, pushHistory, editingTextId]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        setEditingTextId(null);
        setSelectedId(null);
        return;
      }

      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleDeleteSelected, selectedId]);

  // Pointer move / up for drag and resize
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;

      setElements(
        drag.snapshot.map((el) => {
          if (el.id !== drag.elementId) return el;
          const orig = drag.origEl;

          if (drag.mode === 'move') {
            if (orig.type === 'draw') {
              return {
                ...orig,
                points: orig.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
              };
            }
            return {
              ...orig,
              x: Math.max(0, orig.x + dx),
              y: Math.max(0, orig.y + dy),
            };
          }

          // Resize mode (for box elements)
          if (orig.type !== 'draw') {
            return {
              ...orig,
              width: Math.max(20, orig.width + dx),
              height: Math.max(20, orig.height + dy),
            };
          }
          return el;
        })
      );
    };

    const handleMouseUp = () => {
      if (dragStateRef.current) {
        dragStateRef.current = null;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [zoom]);

  const toPdfCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!rect || !pageRender) return null;
    const x = Math.max(0, Math.min(pageRender.width, (clientX - rect.left) / zoom));
    const y = Math.max(0, Math.min(pageRender.height, (clientY - rect.top) / zoom));
    return { x, y };
  };

  const handleCreateBlankPdf = async () => {
    try {
      const bytes = await createBlankPdfBytes(1);
      await onLoadPdfBytes('Yeni_Belge.pdf', bytes);
    } catch (err: any) {
      toast.error('Oluşturma Hatası', err?.message || 'Boş PDF oluşturulamadı.');
    }
  };

  const handleAppendBlankPage = async () => {
    if (!originalPdfBytes || !originalFileName) return;
    setIsAppendingPage(true);
    try {
      const updatedBytes = await appendBlankPageToPdf(originalPdfBytes);
      isAppendingPageRef.current = true;
      await onLoadPdfBytes(originalFileName, updatedBytes);
      setActivePageIndex(initialPages.length);
      toast.success('Sayfa Eklendi', 'Belgenin sonuna yeni boş A4 sayfa eklendi.');
    } catch (err: any) {
      isAppendingPageRef.current = false;
      toast.error('Sayfa Ekleme Hatası', err?.message || 'Boş sayfa eklenemedi.');
    } finally {
      setIsAppendingPage(false);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !pageRender) return;

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Görsel okunamadı.'));
        reader.readAsDataURL(file);
      });

      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 160, h: img.naturalHeight || 120 });
        img.onerror = () => resolve({ w: 160, h: 120 });
        img.src = dataUrl;
      });

      const maxW = Math.min(220, pageRender.width * 0.5);
      const scaleRatio = dims.w > maxW ? maxW / dims.w : 1;
      const w = Math.max(30, Math.round(dims.w * scaleRatio));
      const h = Math.max(30, Math.round(dims.h * scaleRatio));

      const newImg: ImageElement = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        pageIndex: activePageIndex,
        x: Math.max(20, (pageRender.width - w) / 2),
        y: Math.max(20, (pageRender.height - h) / 2),
        width: w,
        height: h,
        dataUrl,
        mimeType: file.type || 'image/png',
        bytes,
      };

      pushHistory(elements);
      setElements((prev) => [...prev, newImg]);
      setSelectedId(newImg.id);
      setActiveTool('select');
      toast.info('Görsel Eklendi', 'Görseli sürükleyip boyutlandırabilirsiniz.');
    } catch (err: any) {
      toast.error('Görsel Hatası', err?.message || 'Görsel eklenemedi.');
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && activeTool === 'select') {
      return;
    }

    const pt = toPdfCoords(e.clientX, e.clientY);
    if (!pt || !pageRender) return;

    if (activeTool === 'select') {
      setSelectedId(null);
      setEditingTextId(null);
      return;
    }

    if (activeTool === 'text') {
      e.preventDefault();
      const defaultW = Math.min(220, pageRender.width - pt.x - 10);
      const newText: TextElement = {
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'text',
        pageIndex: activePageIndex,
        x: Math.min(pt.x, pageRender.width - 120),
        y: Math.min(pt.y, pageRender.height - 40),
        width: Math.max(120, defaultW),
        height: Math.max(32, textSize * 2.2),
        text: 'Yeni metin',
        fontSize: textSize,
        color: textColor,
        bold: textBold,
        bgColor: textBg,
      };
      pushHistory(elements);
      setElements((prev) => [...prev, newText]);
      setSelectedId(newText.id);
      setEditingTextId(newText.id);
      setActiveTool('select');
      return;
    }

    if (activeTool === 'draw') {
      setSelectedId(null);
      setEditingTextId(null);
      setLiveDrawPoints([pt]);
      return;
    }

    if (activeTool === 'highlight') {
      setSelectedId(null);
      setEditingTextId(null);
      setLiveHighlightRect({
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'draw' && liveDrawPoints) {
      const pt = toPdfCoords(e.clientX, e.clientY);
      if (pt) {
        setLiveDrawPoints((prev) => (prev ? [...prev, pt] : [pt]));
      }
      return;
    }

    if (activeTool === 'highlight' && liveHighlightRect) {
      const pt = toPdfCoords(e.clientX, e.clientY);
      if (pt) {
        setLiveHighlightRect((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
      }
    }
  };

  const handleCanvasMouseUp = () => {
    if (activeTool === 'draw' && liveDrawPoints) {
      if (liveDrawPoints.length >= 2) {
        const newDraw: DrawElement = {
          id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'draw',
          pageIndex: activePageIndex,
          points: liveDrawPoints,
          color: drawColor,
          strokeWidth: drawWidth,
          opacity: 1,
        };
        pushHistory(elements);
        setElements((prev) => [...prev, newDraw]);
      }
      setLiveDrawPoints(null);
      return;
    }

    if (activeTool === 'highlight' && liveHighlightRect) {
      const x = Math.min(liveHighlightRect.startX, liveHighlightRect.curX);
      const y = Math.min(liveHighlightRect.startY, liveHighlightRect.curY);
      const w = Math.abs(liveHighlightRect.curX - liveHighlightRect.startX);
      const h = Math.abs(liveHighlightRect.curY - liveHighlightRect.startY);

      if (w >= 8 && h >= 6) {
        const newHighlight: HighlightElement = {
          id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'highlight',
          pageIndex: activePageIndex,
          x,
          y,
          width: w,
          height: h,
          color: highlightColor,
          opacity: highlightOpacity,
        };
        pushHistory(elements);
        setElements((prev) => [...prev, newHighlight]);
        setSelectedId(newHighlight.id);
      }
      setLiveHighlightRect(null);
    }
  };

  const handleReplaceDetectedBlock = async (block: DetectedTextBlock) => {
    const sampledBg = pageRender
      ? await sampleBackgroundColor(
          pageRender.dataUrl,
          pageRender.width,
          pageRender.height,
          block
        )
      : '#ffffff';

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const coverMask: HighlightElement = {
      id: `mask-${stamp}`,
      type: 'highlight',
      pageIndex: activePageIndex,
      x: Math.max(0, block.x - 2),
      y: Math.max(0, block.y - 1),
      width: block.width + 4,
      height: block.height + 3,
      color: sampledBg,
      opacity: 1,
    };

    const newText: TextElement = {
      id: `txt-${stamp}`,
      type: 'text',
      pageIndex: activePageIndex,
      x: Math.max(0, block.x - 2),
      y: Math.max(0, block.y - 2),
      width: Math.max(90, Math.round(block.width * 1.2) + 24),
      height: Math.max(24, block.height + 6),
      text: block.str,
      fontSize: Math.max(8, Math.round(block.fontSize)),
      color: '#111827',
      bold: false,
      bgColor: 'transparent',
    };

    pushHistory(elements);
    setElements((prev) => [...prev, coverMask, newText]);
    setReplacedBlockIds((prev) => {
      const next = new Set(prev);
      next.add(block.id);
      return next;
    });
    setSelectedId(newText.id);
    setEditingTextId(newText.id);
    setActiveTool('select');
  };

  const startElementDrag = (
    e: React.MouseEvent,
    el: EditorElement,
    mode: 'move' | 'resize'
  ) => {
    if (activeTool !== 'select') return;
    if (editingTextId === el.id && mode === 'move') return;
    e.stopPropagation();
    setSelectedId(el.id);
    pushHistory(elements);
    dragStateRef.current = {
      mode,
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      snapshot: elements,
      origEl: el,
    };
  };

  const updateSelectedTextProps = (updates: Partial<TextElement>) => {
    if (!selectedId) return;
    setElements((prev) =>
      prev.map((el) => (el.id === selectedId && el.type === 'text' ? { ...el, ...updates } : el))
    );
  };

  const handleExport = async () => {
    if (!originalPdfBytes) return;
    setIsExporting(true);
    try {
      const editedBytes = await exportEditedPdf(originalPdfBytes, elements);
      const trimmed = exportName.trim() || 'Belge_duzenlendi';
      const finalName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;

      if (window.electronAPI?.isElectron) {
        const res = await window.electronAPI.savePdf({
          defaultName: finalName,
          data: editedBytes,
        });
        if (res?.success && res.filePath) {
          setSavedFilePath(res.filePath);
          toast.success('Düzenlenmiş PDF Kaydedildi', res.filePath);
        }
      } else {
        downloadBlob(editedBytes, finalName);
        toast.success('Düzenlenmiş PDF İndirildi', finalName);
      }
    } catch (err: any) {
      console.error('PDF editör kayıt hatası:', err);
      toast.error('Kaydetme Hatası', err?.message || 'PDF kaydedilemedi.');
    } finally {
      setIsExporting(false);
    }
  };

  // Empty State: Upload PDF or Create Blank A4 Document
  if (!originalPdfBytes) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center p-8 gap-5 bg-[var(--bg-app)]">
        <FileDropZone
          onFilesSelected={(files) => {
            if (files.length > 0) {
              onLoadPdfBytes(files[0].name, files[0].data);
            }
          }}
          title="Düzenlemek istediğiniz PDF'i buraya bırakın"
          subtitle="Metin ekleyin/düzenleyin, görsel veya imza yerleştirin, çizim ve vurgulama yapın"
        />

        <div className="flex items-center gap-3">
          <div className="h-px w-16 bg-[var(--border-default)]" />
          <span className="text-[12px] text-[var(--text-muted)]">veya sıfırdan başlayın</span>
          <div className="h-px w-16 bg-[var(--border-default)]" />
        </div>

        <button
          type="button"
          onClick={handleCreateBlankPdf}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] text-[13px] font-medium transition-colors cursor-pointer"
        >
          <FilePlus className="w-4 h-4 text-[var(--accent)]" />
          <span>Boş A4 Belge Oluştur</span>
        </button>
      </div>
    );
  }

  const selectedElement = elements.find((el) => el.id === selectedId) || null;
  const pageElements = elements.filter((el) => el.pageIndex === activePageIndex);
  const activeBlocks = textBlocksCache[activePageIndex] || [];

  // Z-order rendering on canvas
  const zRank: Record<EditorElement['type'], number> = {
    highlight: 0,
    image: 1,
    text: 2,
    draw: 3,
  };
  const orderedPageElements = [...pageElements].sort((a, b) => zRank[a.type] - zRank[b.type]);

  const activeTextSize =
    selectedElement?.type === 'text' ? selectedElement.fontSize : textSize;
  const activeTextBold =
    selectedElement?.type === 'text' ? selectedElement.bold : textBold;
  const activeTextColor =
    selectedElement?.type === 'text' ? selectedElement.color : textColor;
  const activeTextBg =
    selectedElement?.type === 'text' ? selectedElement.bgColor : textBg;

  const toolButtons: { id: EditorTool; label: string; icon: typeof MousePointer; title: string }[] = [
    { id: 'select', label: 'Seç / Taşı', icon: MousePointer, title: 'Öğeleri seç, taşı veya boyutlandır' },
    { id: 'text', label: 'Metin Ekle', icon: Type, title: 'Sayfaya tıklayarak yeni metin ekle' },
    { id: 'edit-text', label: 'Metni Düzenle', icon: Edit3, title: 'Mevcut PDF metnine tıklayıp üzerini değiştir' },
    { id: 'image', label: 'Görsel Ekle', icon: ImageIcon, title: 'Logo, imza görseli veya resim ekle' },
    { id: 'draw', label: 'İmza / Çizim', icon: PenTool, title: 'Serbest el çizimi veya imza at' },
    { id: 'highlight', label: 'Vurgula', icon: Highlighter, title: 'Metin üzerini fosforlu kalemle vurgula veya kapat' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-app)]">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png, image/jpeg, image/webp, image/bmp, image/gif"
        className="hidden"
        onChange={handleImageFileChange}
      />

      {/* Primary Editor Toolbar */}
      <div className="border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        {/* Tool Selector */}
        <div className="flex items-center gap-1 flex-wrap">
          {toolButtons.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                title={tool.title}
                onClick={() => {
                  if (tool.id === 'image') {
                    imageInputRef.current?.click();
                    return;
                  }
                  setActiveTool(tool.id);
                  setEditingTextId(null);
                }}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border',
                  isActive
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border-[var(--border-default)]'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Actions: Undo, Delete, Zoom, Add Page */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Geri Al (Ctrl+Z)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Geri Al</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={!selectedId}
            title="Seçili Öğeyi Sil (Delete)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sil</span>
          </button>

          <div className="w-px h-5 bg-[var(--border-default)] mx-0.5" />

          <div className="flex items-center bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)] p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Uzaklaştır"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-[var(--text-primary)] px-2">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Yakınlaştır"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAppendBlankPage}
            disabled={isAppendingPage}
            title="Sona Boş A4 Sayfa Ekle"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-default)] text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>+ Boş Sayfa</span>
          </button>
        </div>
      </div>

      {/* Contextual Style Bar */}
      {(activeTool === 'text' ||
        activeTool === 'edit-text' ||
        selectedElement?.type === 'text' ||
        activeTool === 'draw' ||
        activeTool === 'highlight') && (
        <div className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)] px-4 py-1.5 flex flex-wrap items-center gap-4 text-[12px]">
          {(activeTool === 'text' || selectedElement?.type === 'text') && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[var(--text-secondary)]">Boyut:</span>
                <select
                  value={activeTextSize}
                  onChange={(e) => {
                    const sz = parseInt(e.target.value, 10);
                    setTextSize(sz);
                    updateSelectedTextProps({ fontSize: sz });
                  }}
                  className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-md px-2 py-0.5 text-[var(--text-primary)] outline-none"
                >
                  {[9, 10, 12, 14, 16, 18, 22, 28, 36].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pt
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !activeTextBold;
                  setTextBold(next);
                  updateSelectedTextProps({ bold: next });
                }}
                className={cn(
                  'p-1 rounded-md border transition-colors cursor-pointer',
                  activeTextBold
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
                title="Kalın (Bold)"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">Renk:</span>
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setTextColor(c);
                      updateSelectedTextProps({ color: c });
                    }}
                    className={cn(
                      'w-4 h-4 rounded-full border cursor-pointer',
                      activeTextColor === c
                        ? 'border-[var(--accent)] scale-110 ring-1 ring-[var(--accent)]'
                        : 'border-[var(--border-strong)]'
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">Zemin:</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = activeTextBg === 'transparent' ? '#ffffff' : 'transparent';
                    setTextBg(next);
                    updateSelectedTextProps({ bgColor: next });
                  }}
                  className={cn(
                    'px-2 py-0.5 rounded-md border text-[11px] cursor-pointer',
                    activeTextBg === '#ffffff'
                      ? 'bg-white text-zinc-900 border-zinc-400 font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)]'
                  )}
                >
                  {activeTextBg === '#ffffff' ? 'Beyaz Kapama' : 'Şeffaf'}
                </button>
              </div>
            </>
          )}

          {activeTool === 'edit-text' && (
            <span className="text-[var(--accent)] font-medium text-[12px]">
              {isLoadingBlocks
                ? 'Sayfadaki metinler taranıyor...'
                : `Mevcut metin kutularından birine tıklayın (${activeBlocks.length} blok bulundu).`}
            </span>
          )}

          {activeTool === 'draw' && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">Kalem Rengi:</span>
                {DRAW_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDrawColor(c)}
                    className={cn(
                      'w-4 h-4 rounded-full border cursor-pointer',
                      drawColor === c
                        ? 'border-[var(--accent)] scale-110 ring-1 ring-[var(--accent)]'
                        : 'border-[var(--border-strong)]'
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[var(--text-secondary)]">Kalınlık:</span>
                {[1.5, 2.5, 4, 6].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setDrawWidth(w)}
                    className={cn(
                      'px-2 py-0.5 rounded-md border text-[11px] cursor-pointer',
                      drawWidth === w
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-medium'
                        : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)]'
                    )}
                  >
                    {w}px
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTool === 'highlight' && (
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-secondary)]">Vurgu / Kapatma Rengi:</span>
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <button
                  key={sw.color}
                  type="button"
                  title={sw.label}
                  onClick={() => {
                    setHighlightColor(sw.color);
                    setHighlightOpacity(sw.opacity);
                  }}
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] cursor-pointer',
                    highlightColor === sw.color
                      ? 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  )}
                >
                  <span
                    className="w-3 h-3 rounded-xs border border-[var(--border-strong)]"
                    style={{ backgroundColor: sw.color }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split Workspace: Page Strip + Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Page Strip */}
        <aside className="w-36 border-r border-[var(--border-default)] bg-[var(--bg-subtle)] overflow-y-auto p-3 space-y-2 shrink-0">
          {initialPages.map((p, idx) => {
            const countOnPage = elements.filter((el) => el.pageIndex === idx).length;
            const isActive = idx === activePageIndex;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePageIndex(idx);
                  setSelectedId(null);
                  setEditingTextId(null);
                }}
                className={cn(
                  'w-full p-2 rounded-lg border flex flex-col items-center gap-1.5 transition-colors cursor-pointer relative',
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                )}
              >
                {countOnPage > 0 && (
                  <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold">
                    {countOnPage}
                  </span>
                )}
                <div className="w-full aspect-[3/4] bg-[var(--bg-app)] rounded overflow-hidden flex items-center justify-center">
                  <img
                    src={p.thumbnailUrl}
                    alt={`Sayfa ${idx + 1}`}
                    className="max-h-full object-contain pointer-events-none"
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--text-primary)]">
                  Sayfa {idx + 1}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Interactive Canvas Viewport */}
        <div className="flex-1 overflow-auto bg-[var(--bg-app)] p-6 flex justify-center items-start">
          {isRenderingPage && !pageRender ? (
            <div className="my-auto flex flex-col items-center gap-3 text-[var(--text-secondary)] text-[12px]">
              <div className="w-7 h-7 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              <span>Sayfa hazırlanıyor...</span>
            </div>
          ) : pageRender ? (
            <div
              ref={pageContainerRef}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              style={{
                width: pageRender.width * zoom,
                height: pageRender.height * zoom,
                cursor:
                  activeTool === 'text'
                    ? 'text'
                    : activeTool === 'draw' || activeTool === 'highlight'
                    ? 'crosshair'
                    : 'default',
              }}
              className="relative bg-white shadow-lg ring-1 ring-black/15 select-none shrink-0 overflow-hidden"
            >
              {/* Rendered PDF Page Image */}
              <img
                src={pageRender.dataUrl}
                alt={`PDF Sayfa ${activePageIndex + 1}`}
                className="w-full h-full pointer-events-none select-none block"
                draggable={false}
              />

              {/* Existing Text Hitboxes in 'edit-text' mode */}
              {activeTool === 'edit-text' &&
                activeBlocks
                  .filter((block) => !replacedBlockIds.has(block.id))
                  .map((block) => (
                    <div
                      key={block.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void handleReplaceDetectedBlock(block);
                      }}
                      title={`Düzenle: ${block.str}`}
                      style={{
                        left: block.x * zoom,
                        top: block.y * zoom,
                        width: block.width * zoom,
                        height: block.height * zoom,
                      }}
                      className="absolute border border-red-500/50 bg-red-500/10 hover:bg-red-500/20 hover:border-red-600 cursor-pointer transition-colors z-30"
                    />
                  ))}

              {/* Committed Editor Elements */}
              {orderedPageElements.map((el) => {
                const isSelected = el.id === selectedId;

                if (el.type === 'highlight') {
                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => startElementDrag(e, el, 'move')}
                      style={{
                        left: el.x * zoom,
                        top: el.y * zoom,
                        width: el.width * zoom,
                        height: el.height * zoom,
                        backgroundColor: el.color,
                        opacity: el.opacity,
                      }}
                      className={cn(
                        'absolute',
                        activeTool === 'select' && 'cursor-move',
                        isSelected && 'ring-2 ring-[var(--accent)] ring-offset-1'
                      )}
                    >
                      {isSelected && activeTool === 'select' && (
                        <div
                          onMouseDown={(e) => startElementDrag(e, el, 'resize')}
                          className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-[var(--accent)] border border-white rounded-xs cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                if (el.type === 'image') {
                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => startElementDrag(e, el, 'move')}
                      style={{
                        left: el.x * zoom,
                        top: el.y * zoom,
                        width: el.width * zoom,
                        height: el.height * zoom,
                      }}
                      className={cn(
                        'absolute',
                        activeTool === 'select' && 'cursor-move',
                        isSelected && 'outline-2 outline-[var(--accent)]'
                      )}
                    >
                      <img
                        src={el.dataUrl}
                        alt="Eklenen görsel"
                        className="w-full h-full object-fill pointer-events-none select-none"
                        draggable={false}
                      />
                      {isSelected && activeTool === 'select' && (
                        <div
                          onMouseDown={(e) => startElementDrag(e, el, 'resize')}
                          className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-[var(--accent)] border border-white rounded-xs cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                if (el.type === 'text') {
                  const isEditing = editingTextId === el.id;
                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => startElementDrag(e, el, 'move')}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setEditingTextId(el.id);
                      }}
                      style={{
                        left: el.x * zoom,
                        top: el.y * zoom,
                        width: el.width * zoom,
                        height: el.height * zoom,
                        backgroundColor: el.bgColor === 'transparent' ? 'transparent' : el.bgColor,
                      }}
                      className={cn(
                        'absolute group',
                        activeTool === 'select' && !isEditing && 'cursor-move',
                        isSelected && 'outline-2 outline-[var(--accent)]',
                        !isSelected &&
                          activeTool === 'select' &&
                          'hover:outline-1 hover:outline-dashed hover:outline-red-500/70'
                      )}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text}
                          onChange={(e) => updateSelectedTextProps({ text: e.target.value })}
                          onBlur={() => setEditingTextId(null)}
                          onMouseDown={(e) => e.stopPropagation()}
                          style={{
                            fontSize: el.fontSize * zoom,
                            fontWeight: el.bold ? 700 : 400,
                            color: el.color,
                            lineHeight: 1.25,
                            fontFamily: '"Segoe UI", Arial, sans-serif',
                          }}
                          className="w-full h-full resize-none bg-transparent outline-none p-1 overflow-hidden"
                        />
                      ) : (
                        <div
                          style={{
                            fontSize: el.fontSize * zoom,
                            fontWeight: el.bold ? 700 : 400,
                            color: el.color,
                            lineHeight: 1.25,
                            fontFamily: '"Segoe UI", Arial, sans-serif',
                          }}
                          className="w-full h-full p-1 whitespace-pre-wrap break-words overflow-hidden"
                        >
                          {el.text}
                        </div>
                      )}

                      {isSelected && activeTool === 'select' && (
                        <div
                          onMouseDown={(e) => startElementDrag(e, el, 'resize')}
                          className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-[var(--accent)] border border-white rounded-xs cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                // DrawElement
                if (el.points.length < 2) return null;
                let minX = Infinity,
                  minY = Infinity,
                  maxX = -Infinity,
                  maxY = -Infinity;
                for (const pt of el.points) {
                  if (pt.x < minX) minX = pt.x;
                  if (pt.y < minY) minY = pt.y;
                  if (pt.x > maxX) maxX = pt.x;
                  if (pt.y > maxY) maxY = pt.y;
                }
                const pad = Math.max(6, el.strokeWidth * 2);
                const boxX = minX - pad;
                const boxY = minY - pad;
                const boxW = Math.max(12, maxX - minX + pad * 2);
                const boxH = Math.max(12, maxY - minY + pad * 2);

                const ptsStr = el.points
                  .map((p) => `${(p.x - boxX) * zoom},${(p.y - boxY) * zoom}`)
                  .join(' ');

                return (
                  <div
                    key={el.id}
                    onMouseDown={(e) => startElementDrag(e, el, 'move')}
                    style={{
                      left: boxX * zoom,
                      top: boxY * zoom,
                      width: boxW * zoom,
                      height: boxH * zoom,
                    }}
                    className={cn(
                      'absolute',
                      activeTool === 'select' && 'cursor-move',
                      isSelected && 'outline-2 outline-dashed outline-[var(--accent)]'
                    )}
                  >
                    <svg className="w-full h-full overflow-visible pointer-events-none">
                      <polyline
                        points={ptsStr}
                        fill="none"
                        stroke={el.color}
                        strokeWidth={el.strokeWidth * zoom}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={el.opacity}
                      />
                    </svg>
                  </div>
                );
              })}

              {/* Live Freehand Drawing Preview */}
              {liveDrawPoints && liveDrawPoints.length >= 2 && (
                <svg className="absolute inset-0 w-full h-full pointer-events-none z-40">
                  <polyline
                    points={liveDrawPoints.map((p) => `${p.x * zoom},${p.y * zoom}`).join(' ')}
                    fill="none"
                    stroke={drawColor}
                    strokeWidth={drawWidth * zoom}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}

              {/* Live Highlight Drag Preview */}
              {liveHighlightRect && (
                <div
                  style={{
                    left: Math.min(liveHighlightRect.startX, liveHighlightRect.curX) * zoom,
                    top: Math.min(liveHighlightRect.startY, liveHighlightRect.curY) * zoom,
                    width: Math.abs(liveHighlightRect.curX - liveHighlightRect.startX) * zoom,
                    height: Math.abs(liveHighlightRect.curY - liveHighlightRect.startY) * zoom,
                    backgroundColor: highlightColor,
                    opacity: highlightOpacity,
                  }}
                  className="absolute border border-[var(--accent)] pointer-events-none z-40"
                />
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Bottom Export Bar */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 flex flex-wrap items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
            <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              Sayfa <strong className="text-[var(--text-primary)]">{activePageIndex + 1}</strong> /{' '}
              {initialPages.length} •{' '}
              <strong className="text-[var(--text-primary)]">{elements.length}</strong> eklenen öğe
            </span>
          </span>
          <div className="w-px h-4 bg-[var(--border-default)]" />
          <input
            type="text"
            value={exportName}
            onChange={(e) => setExportName(e.target.value)}
            className="bg-[var(--bg-subtle)] border border-[var(--border-default)] focus:border-[var(--accent)] rounded-lg px-3 py-1.5 text-[12px] text-[var(--text-primary)] outline-none w-60"
            placeholder="Çıktı dosya adı..."
          />
        </div>

        <div className="flex items-center gap-3">
          {savedFilePath && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[12px] text-emerald-500">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <button
                type="button"
                onClick={() => window.electronAPI?.openFile(savedFilePath)}
                className="hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" /> Aç
              </button>
              <button
                type="button"
                onClick={() => window.electronAPI?.showInFolder(savedFilePath)}
                className="hover:underline flex items-center gap-1 cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" /> Klasörde Gör
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-[13px] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isExporting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Kaydediliyor...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>PDF Olarak Kaydet</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
