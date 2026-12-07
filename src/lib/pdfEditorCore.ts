import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, PageSizes, StandardFonts, rgb } from 'pdf-lib';
import { convertImageToPng, getLocalCMapUrl } from './pdfCore';

export type EditorTool = 'select' | 'text' | 'edit-text' | 'image' | 'draw' | 'highlight';

export interface DetectedTextBlock {
  id: string;
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface TextElement {
  id: string;
  type: 'text';
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  bgColor: string; // 'transparent' or hex like '#ffffff'
}

export interface ImageElement {
  id: string;
  type: 'image';
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface HighlightElement {
  id: string;
  type: 'highlight';
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}

export interface DrawElement {
  id: string;
  type: 'draw';
  pageIndex: number;
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
  opacity: number;
}

export type EditorElement = TextElement | ImageElement | HighlightElement | DrawElement;

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 0, g: 0, b: 0 };
  }
  return {
    r: parseInt(full.slice(0, 2), 16) / 255,
    g: parseInt(full.slice(2, 4), 16) / 255,
    b: parseInt(full.slice(4, 6), 16) / 255,
  };
}

function toWinAnsiFallback(text: string): string {
  return text
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g');
}

/**
 * Creates a blank A4 PDF document with the specified number of pages.
 */
export async function createBlankPdfBytes(pageCount = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const count = Math.max(1, pageCount);
  for (let i = 0; i < count; i++) {
    doc.addPage(PageSizes.A4);
  }
  return await doc.save({ useObjectStreams: true });
}

/**
 * Appends a blank A4 page to the end of an existing PDF document.
 */
export async function appendBlankPageToPdf(pdfBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  doc.addPage(PageSizes.A4);
  return await doc.save({ useObjectStreams: true });
}

/**
 * Renders a single PDF page to a high-clarity data URL and returns its unscaled PDF point dimensions.
 */
export async function renderEditorPageImage(
  pdfBytes: Uint8Array,
  pageIndex: number,
  scale = 1.6
): Promise<{ dataUrl: string; width: number; height: number }> {
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    cMapUrl: getLocalCMapUrl(),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  try {
    const pageNum = Math.min(Math.max(1, pageIndex + 1), pdfDoc.numPages);
    const page = await pdfDoc.getPage(pageNum);
    try {
      const viewport1 = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Sayfa render etmek için canvas oluşturulamadı.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;

      return {
        dataUrl,
        width: viewport1.width,
        height: viewport1.height,
      };
    } finally {
      page.cleanup();
    }
  } finally {
    await pdfDoc.destroy();
  }
}

/**
 * Extracts clickable text blocks on a page in top-left PDF point coordinates.
 */
export async function extractEditableTextBlocks(
  pdfBytes: Uint8Array,
  pageIndex: number
): Promise<DetectedTextBlock[]> {
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    cMapUrl: getLocalCMapUrl(),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  try {
    const pageNum = Math.min(Math.max(1, pageIndex + 1), pdfDoc.numPages);
    const page = await pdfDoc.getPage(pageNum);
    try {
      const viewport1 = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const blocks: DetectedTextBlock[] = [];

      interface RawTextItem {
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
      }

      const items = content.items as RawTextItem[];
      items.forEach((it, idx) => {
        const text = it.str?.trim();
        if (!text || !it.transform || it.transform.length < 6) return;

        const m = pdfjsLib.Util.transform(viewport1.transform, it.transform);
        const fontSize = Math.max(
          7,
          Math.hypot(m[2], m[3]) || Math.abs(it.height || 0) || 12
        );
        const x = Math.max(0, m[4]);
        const baselineY = m[5];
        const y = Math.max(0, baselineY - fontSize * 0.92);
        const width = Math.max(12, it.width || text.length * fontSize * 0.55);
        const height = fontSize * 1.25;

        blocks.push({
          id: `tb-${pageIndex}-${idx}`,
          str: text,
          x,
          y,
          width,
          height,
          fontSize,
        });
      });

      return blocks;
    } finally {
      page.cleanup();
    }
  } finally {
    await pdfDoc.destroy();
  }
}

/**
 * Samples the surrounding page background color around a bounding box in PDF coordinates.
 */
export async function sampleBackgroundColor(
  dataUrl: string,
  pageWidth: number,
  pageHeight: number,
  rect: { x: number; y: number; width: number; height: number }
): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl || pageWidth <= 0 || pageHeight <= 0) {
    return '#ffffff';
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image load failed'));
      i.src = dataUrl;
    });

    const cw = img.naturalWidth || img.width;
    const ch = img.naturalHeight || img.height;
    if (!cw || !ch) return '#ffffff';

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#ffffff';
    ctx.drawImage(img, 0, 0);

    const sx = cw / pageWidth;
    const sy = ch / pageHeight;
    const left = rect.x * sx;
    const right = (rect.x + rect.width) * sx;
    const top = rect.y * sy;
    const bottom = (rect.y + rect.height) * sy;
    const midX = (left + right) / 2;

    const sampleCoords = [
      { px: left - 2, py: top - 2 },
      { px: midX, py: top - 2 },
      { px: right + 2, py: top - 2 },
      { px: left - 2, py: bottom + 2 },
      { px: midX, py: bottom + 2 },
      { px: right + 2, py: bottom + 2 },
    ];

    const pixels: { r: number; g: number; b: number; lum: number }[] = [];
    for (const pt of sampleCoords) {
      const ix = Math.max(0, Math.min(cw - 1, Math.round(pt.px)));
      const iy = Math.max(0, Math.min(ch - 1, Math.round(pt.py)));
      const d = ctx.getImageData(ix, iy, 1, 1).data;
      const lum = 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
      pixels.push({ r: d[0], g: d[1], b: d[2], lum });
    }

    canvas.width = 0;
    canvas.height = 0;

    if (pixels.length === 0) return '#ffffff';
    pixels.sort((a, b) => a.lum - b.lum);
    // Use upper-luminance half to avoid dark glyph strokes or borders
    const upper = pixels.slice(Math.floor(pixels.length / 2));
    const avgR = Math.round(upper.reduce((s, p) => s + p.r, 0) / upper.length);
    const avgG = Math.round(upper.reduce((s, p) => s + p.g, 0) / upper.length);
    const avgB = Math.round(upper.reduce((s, p) => s + p.b, 0) / upper.length);

    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`;
  } catch {
    return '#ffffff';
  }
}

function wrapCanvasLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const rawParagraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of rawParagraphs) {
    if (para === '') {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

async function renderTextElementPng(el: TextElement): Promise<Uint8Array> {
  const scale = 3;
  const w = Math.max(1, Math.ceil(el.width * scale));
  const h = Math.max(1, Math.ceil(el.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Metin dışa aktarma için canvas oluşturulamadı.');
  }

  ctx.scale(scale, scale);
  const weight = el.bold ? '700' : '400';
  ctx.font = `${weight} ${el.fontSize}px "Segoe UI", Arial, sans-serif`;
  ctx.fillStyle = el.color || '#111827';
  ctx.textBaseline = 'top';

  const padX = 4;
  const padY = 3;
  const maxTextW = Math.max(10, el.width - padX * 2);
  const lines = wrapCanvasLines(ctx, el.text, maxTextW);
  const lineHeight = el.fontSize * 1.25;

  lines.forEach((line, idx) => {
    const y = padY + idx * lineHeight;
    if (y < el.height) {
      ctx.fillText(line, padX, y);
    }
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Metin PNG verisi oluşturulamadı.'));
    }, 'image/png');
  });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;
  return bytes;
}

async function renderDrawElementPng(
  el: DrawElement
): Promise<{ bytes: Uint8Array; boxX: number; boxY: number; boxW: number; boxH: number } | null> {
  if (el.points.length < 2) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const pt of el.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }

  const pad = Math.max(4, el.strokeWidth * 2);
  const boxX = minX - pad;
  const boxY = minY - pad;
  const boxW = Math.max(4, maxX - minX + pad * 2);
  const boxH = Math.max(4, maxY - minY + pad * 2);

  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(boxW * scale);
  canvas.height = Math.ceil(boxH * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Çizim dışa aktarma için canvas oluşturulamadı.');
  }

  ctx.scale(scale, scale);
  const { r, g, b } = parseHexColor(el.color);
  ctx.strokeStyle = `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${el.opacity})`;
  ctx.lineWidth = el.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(el.points[0].x - boxX, el.points[0].y - boxY);
  for (let i = 1; i < el.points.length; i++) {
    ctx.lineTo(el.points[i].x - boxX, el.points[i].y - boxY);
  }
  ctx.stroke();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((bl) => {
      if (bl) resolve(bl);
      else reject(new Error('Çizim PNG verisi oluşturulamadı.'));
    }, 'image/png');
  });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;

  return { bytes, boxX, boxY, boxW, boxH };
}

/**
 * Exports the PDF document with all editor elements embedded onto their target pages.
 */
export async function exportEditedPdf(
  originalPdfBytes: Uint8Array,
  elements: EditorElement[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalPdfBytes);
  const pages = pdfDoc.getPages();
  const hasDom = typeof document !== 'undefined';

  const fallbackFont = hasDom ? null : await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fallbackBoldFont = hasDom ? null : await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Render in z-order: highlight -> image -> text -> draw
  const zOrder: Record<EditorElement['type'], number> = {
    highlight: 0,
    image: 1,
    text: 2,
    draw: 3,
  };
  const sorted = [...elements].sort((a, b) => zOrder[a.type] - zOrder[b.type]);

  for (const el of sorted) {
    if (el.pageIndex < 0 || el.pageIndex >= pages.length) continue;
    const page = pages[el.pageIndex];
    const { height: pageH } = page.getSize();

    if (el.type === 'highlight') {
      const c = parseHexColor(el.color);
      page.drawRectangle({
        x: el.x,
        y: pageH - el.y - el.height,
        width: el.width,
        height: el.height,
        color: rgb(c.r, c.g, c.b),
        opacity: el.opacity,
      });
    } else if (el.type === 'image') {
      let rawData = el.bytes;
      const lowerMime = el.mimeType.toLowerCase();
      const isPng = lowerMime.includes('png');
      const isJpg = lowerMime.includes('jpeg') || lowerMime.includes('jpg');

      if (!isPng && !isJpg) {
        rawData = await convertImageToPng(el.bytes, el.mimeType);
      }

      const embedded = isJpg ? await pdfDoc.embedJpg(rawData) : await pdfDoc.embedPng(rawData);
      page.drawImage(embedded, {
        x: el.x,
        y: pageH - el.y - el.height,
        width: el.width,
        height: el.height,
      });
    } else if (el.type === 'text') {
      const pdfY = pageH - el.y - el.height;
      if (el.bgColor && el.bgColor !== 'transparent') {
        const bg = parseHexColor(el.bgColor);
        page.drawRectangle({
          x: el.x,
          y: pdfY,
          width: el.width,
          height: el.height,
          color: rgb(bg.r, bg.g, bg.b),
        });
      }

      if (el.text.trim().length > 0) {
        if (hasDom) {
          const pngBytes = await renderTextElementPng(el);
          const embedded = await pdfDoc.embedPng(pngBytes);
          page.drawImage(embedded, {
            x: el.x,
            y: pdfY,
            width: el.width,
            height: el.height,
          });
        } else if (fallbackFont && fallbackBoldFont) {
          const font = el.bold ? fallbackBoldFont : fallbackFont;
          const c = parseHexColor(el.color);
          const safeLines = toWinAnsiFallback(el.text).split(/\r?\n/);
          const lineHeight = el.fontSize * 1.25;
          safeLines.forEach((line, idx) => {
            const drawY = pageH - el.y - el.fontSize - 3 - idx * lineHeight;
            if (drawY >= pdfY) {
              page.drawText(line, {
                x: el.x + 4,
                y: drawY,
                size: el.fontSize,
                font,
                color: rgb(c.r, c.g, c.b),
              });
            }
          });
        }
      }
    } else if (el.type === 'draw') {
      if (el.points.length < 2) continue;
      if (hasDom) {
        const rendered = await renderDrawElementPng(el);
        if (rendered) {
          const embedded = await pdfDoc.embedPng(rendered.bytes);
          page.drawImage(embedded, {
            x: rendered.boxX,
            y: pageH - rendered.boxY - rendered.boxH,
            width: rendered.boxW,
            height: rendered.boxH,
          });
        }
      } else {
        const c = parseHexColor(el.color);
        for (let i = 1; i < el.points.length; i++) {
          const p1 = el.points[i - 1];
          const p2 = el.points[i];
          page.drawLine({
            start: { x: p1.x, y: pageH - p1.y },
            end: { x: p2.x, y: pageH - p2.y },
            thickness: el.strokeWidth,
            color: rgb(c.r, c.g, c.b),
            opacity: el.opacity,
          });
        }
      }
    }
  }

  return await pdfDoc.save({ useObjectStreams: true });
}
