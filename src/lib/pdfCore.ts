import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDFDocument, degrees, rgb, StandardFonts, PageSizes } from 'pdf-lib';

// Configure offline worker for pdfjs-dist
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export function getLocalCMapUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return new URL('./pdfjs/cmaps/', window.location.href).href;
}

export interface PageItem {
  id: string;
  originalIndex: number; // 0-indexed
  pageNumber: number; // 1-indexed for display
  thumbnailUrl: string;
  rotation: number; // 0, 90, 180, 270 degrees
  width: number;
  height: number;
}

export interface SplitRange {
  id: string;
  start: number; // 1-indexed
  end: number; // 1-indexed
  name: string;
}

export interface PageRangeParsed {
  name: string;
  pageIndices: number[]; // 0-based page indices
  startPage: number;
  endPage: number;
}

export interface RenderToImagesOptions {
  format: 'png' | 'jpeg';
  dpi: number; // 72, 150, 300
}

export interface RenderedImageResult {
  pageNum: number;
  blob: Blob;
  data: Uint8Array;
  filename: string;
}

/**
 * Checks if a PDF document is password-protected or encrypted.
 */
export async function checkIfEncrypted(pdfBytes: Uint8Array): Promise<boolean> {
  try {
    await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
    return false;
  } catch (err: any) {
    const msg = String(err?.message || err).toLowerCase();
    if (
      msg.includes('encrypt') ||
      msg.includes('password') ||
      err?.name === 'EncryptedPDFError'
    ) {
      return true;
    }

    // Binary fallback check for /Encrypt dictionary in PDF header
    try {
      const sampleLength = Math.min(pdfBytes.length, 65536);
      const text = new TextDecoder('latin1').decode(pdfBytes.subarray(0, sampleLength));
      if (/\/Encrypt\b/i.test(text)) {
        return true;
      }
    } catch {
      // Ignore fallback decoder errors
    }

    throw err;
  }
}

/**
 * Parses page range syntax such as "1-3, 5, 8-10" into structured 0-based page index arrays.
 * Validates range boundaries against the total number of pages in the PDF.
 */
export function parsePageRangeString(rangeStr: string, totalPages: number): PageRangeParsed[] {
  if (!rangeStr || !rangeStr.trim()) {
    throw new Error('Sayfa aralığı boş olamaz. (Örnek: "1-3, 5, 8-10")');
  }

  const parts = rangeStr.split(/[,;]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) {
    throw new Error('Geçerli bir sayfa aralığı bulunamadı.');
  }

  const results: PageRangeParsed[] = [];

  for (const part of parts) {
    // Single page match: "5"
    if (/^\d+$/.test(part)) {
      const pageNum = parseInt(part, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(
          `Geçersiz sayfa numarası: ${pageNum}. Belge 1-${totalPages} sayfa aralığındadır.`
        );
      }
      results.push({
        name: `sayfa_${pageNum}.pdf`,
        pageIndices: [pageNum - 1],
        startPage: pageNum,
        endPage: pageNum,
      });
      continue;
    }

    // Range match: "1-3" or "1 - 3"
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);

      if (start < 1 || end > totalPages) {
        throw new Error(
          `Geçersiz sayfa aralığı: "${part}". Belge 1-${totalPages} sayfa aralığındadır.`
        );
      }
      if (start > end) {
        throw new Error(
          `Geçersiz sayfa aralığı: "${part}". Başlangıç (${start}), bitiş sayfasından (${end}) büyük olamaz.`
        );
      }

      const indices: number[] = [];
      for (let p = start; p <= end; p++) {
        indices.push(p - 1);
      }

      results.push({
        name: `sayfa_${start}-${end}.pdf`,
        pageIndices: indices,
        startPage: start,
        endPage: end,
      });
      continue;
    }

    throw new Error(
      `Geçersiz sayfa aralığı formatı: "${part}". Geçerli örnek format: "1-3, 5, 8-10"`
    );
  }

  return results;
}

/**
 * Load PDF with PDF.js to extract thumbnails and page info
 */
export async function extractPdfPages(
  pdfBytes: Uint8Array,
  skipEncryptionCheck = false
): Promise<PageItem[]> {
  if (!skipEncryptionCheck) {
    const isEncrypted = await checkIfEncrypted(pdfBytes);
    if (isEncrypted) {
      const err = new Error('Bu PDF dosyası parola korumalıdır.');
      err.name = 'EncryptedPDFError';
      throw err;
    }
  }

  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    cMapUrl: getLocalCMapUrl(),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pages: PageItem[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale: 0.45 });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport: viewport,
      }).promise;
    }

    const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.85);

    // Free memory
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();

    pages.push({
      id: `page-${i}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      originalIndex: i - 1,
      pageNumber: i,
      thumbnailUrl,
      rotation: 0,
      width: Math.round(viewport.width / 0.45),
      height: Math.round(viewport.height / 0.45),
    });
  }

  await pdfDoc.destroy();
  return pages;
}

/**
 * Renders all pages of a PDF document to high-quality images sequentially.
 * Cleans up canvas and page resources after each page to avoid memory leaks.
 */
export async function renderPDFToImages(
  pdfBytes: Uint8Array,
  options: RenderToImagesOptions,
  onProgress?: (current: number, total: number) => void
): Promise<RenderedImageResult[]> {
  if (typeof document === 'undefined') {
    throw new Error('Görsel render işlemi tarayıcı / pencere ortamında çalışır.');
  }

  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    cMapUrl: getLocalCMapUrl(),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const results: RenderedImageResult[] = [];

  const scale = (options.dpi || 150) / 72;
  const mimeType = options.format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = options.format === 'png' ? undefined : 0.92;
  const ext = options.format === 'png' ? 'png' : 'jpg';

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error(`Sayfa ${pageNum} için canvas oluşturulamadı.`);
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          viewport,
        }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => {
            if (b) resolve(b);
            else reject(new Error(`Sayfa ${pageNum} görsel verisi alınamadı.`));
          }, mimeType, quality);
        });

        const arrayBuffer = await blob.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);

        // Immediate memory cleanup
        canvas.width = 0;
        canvas.height = 0;

        results.push({
          pageNum,
          blob,
          data,
          filename: `sayfa_${String(pageNum).padStart(3, '0')}.${ext}`,
        });

        if (onProgress) {
          onProgress(pageNum, totalPages);
        }
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await pdfDoc.destroy();
  }

  return results;
}

/**
 * Helper to convert unsupported image formats (WebP, BMP, GIF, etc.) to standard PNG bytes via Canvas
 */
export async function convertImageToPng(data: Uint8Array, type: string): Promise<Uint8Array> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return data;
  }

  return new Promise((resolve, reject) => {
    const blob = new Blob([data as unknown as BlobPart], { type: type || 'image/png' });
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Canvas context oluşturulamadı.'));
        return;
      }

      ctx.drawImage(img, 0, 0);
      canvas.toBlob((b) => {
        if (!b) {
          reject(new Error('Görsel PNG formatına dönüştürülemedi.'));
          return;
        }
        b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))).catch(reject);
      }, 'image/png');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Görsel yüklenemedi veya format desteklenmiyor.'));
    };

    img.src = url;
  });
}

/**
 * Reorder, rotate and filter pages using pdf-lib
 */
export async function exportModifiedPdf(
  originalPdfBytes: Uint8Array,
  pageItems: PageItem[]
): Promise<Uint8Array> {
  const sourceDoc = await PDFDocument.load(originalPdfBytes);
  const targetDoc = await PDFDocument.create();

  for (const item of pageItems) {
    const [copiedPage] = await targetDoc.copyPages(sourceDoc, [item.originalIndex]);
    const currentAngle = copiedPage.getRotation().angle;
    copiedPage.setRotation(degrees((currentAngle + item.rotation) % 360));
    targetDoc.addPage(copiedPage);
  }

  return await targetDoc.save({ useObjectStreams: true });
}

/**
 * Merge multiple PDF documents into a single PDF
 */
export async function mergePdfs(pdfBuffers: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const mergedDoc = await PDFDocument.create();

  for (const item of pdfBuffers) {
    const isEncrypted = await checkIfEncrypted(item.data);
    if (isEncrypted) {
      throw new Error(`"${item.name}" dosyası şifreli olduğu için birleştirilemez.`);
    }

    const doc = await PDFDocument.load(item.data);
    const copiedPages = await mergedDoc.copyPages(doc, doc.getPageIndices());
    copiedPages.forEach((page) => mergedDoc.addPage(page));
  }

  return await mergedDoc.save({ useObjectStreams: true });
}

/**
 * Split a PDF into ranges
 */
export async function splitPdfIntoRanges(
  originalBytes: Uint8Array,
  ranges: { start: number; end: number; name: string }[]
): Promise<{ filename: string; data: Uint8Array }[]> {
  const sourceDoc = await PDFDocument.load(originalBytes);
  const totalPages = sourceDoc.getPageCount();
  const results: { filename: string; data: Uint8Array }[] = [];

  for (const range of ranges) {
    const targetDoc = await PDFDocument.create();
    const startIndex = Math.max(0, range.start - 1);
    const endIndex = Math.min(totalPages - 1, range.end - 1);

    if (startIndex <= endIndex) {
      const indices: number[] = [];
      for (let i = startIndex; i <= endIndex; i++) {
        indices.push(i);
      }

      const copiedPages = await targetDoc.copyPages(sourceDoc, indices);
      copiedPages.forEach((page) => targetDoc.addPage(page));

      const bytes = await targetDoc.save({ useObjectStreams: true });
      results.push({
        filename: range.name.endsWith('.pdf') ? range.name : `${range.name}.pdf`,
        data: bytes,
      });
    }
  }

  return results;
}

/**
 * Split PDF using parsed page range list
 */
export async function splitPdfByParsedRanges(
  originalBytes: Uint8Array,
  parsedRanges: PageRangeParsed[]
): Promise<{ filename: string; data: Uint8Array; pageCount: number }[]> {
  const sourceDoc = await PDFDocument.load(originalBytes);
  const results: { filename: string; data: Uint8Array; pageCount: number }[] = [];

  for (const range of parsedRanges) {
    const targetDoc = await PDFDocument.create();
    const copiedPages = await targetDoc.copyPages(sourceDoc, range.pageIndices);
    copiedPages.forEach((page) => targetDoc.addPage(page));

    const bytes = await targetDoc.save({ useObjectStreams: true });
    results.push({
      filename: range.name,
      data: bytes,
      pageCount: range.pageIndices.length,
    });
  }

  return results;
}

/**
 * Convert Image files to a unified PDF with page size & orientation options
 */
export async function imagesToPdf(
  images: { name: string; data: Uint8Array; type: string }[],
  options: { pageSize?: 'A4' | 'fit'; orientation?: 'portrait' | 'landscape' } = {}
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const pageSize = options.pageSize || 'A4';
  const orientation = options.orientation || 'portrait';

  for (const img of images) {
    let rawData = img.data;
    let isPng = img.type.includes('png');
    const isJpg = img.type.includes('jpeg') || img.type.includes('jpg');

    if (!isPng && !isJpg) {
      // Convert webp, bmp, gif, etc. to standard PNG
      rawData = await convertImageToPng(img.data, img.type);
      isPng = true;
    }

    let embeddedImage;
    if (isPng) {
      embeddedImage = await pdfDoc.embedPng(rawData);
    } else {
      embeddedImage = await pdfDoc.embedJpg(rawData);
    }

    const { width: imgW, height: imgH } = embeddedImage;

    if (pageSize === 'A4') {
      const [a4W, a4H] = orientation === 'landscape' ? [PageSizes.A4[1], PageSizes.A4[0]] : PageSizes.A4;
      const page = pdfDoc.addPage([a4W, a4H]);

      // Calculate scale to fit page with 20pt margin
      const margin = 20;
      const availW = a4W - margin * 2;
      const availH = a4H - margin * 2;
      const scale = Math.min(availW / imgW, availH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;

      page.drawImage(embeddedImage, {
        x: (a4W - drawW) / 2,
        y: (a4H - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    } else {
      // Exact image dimensions
      const page = pdfDoc.addPage([imgW, imgH]);
      page.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: imgW,
        height: imgH,
      });
    }
  }

  return await pdfDoc.save({ useObjectStreams: true });
}

function transliterateWinAnsi(text: string): string {
  return text
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g');
}

async function renderWatermarkPng(
  text: string,
  size: number,
  color: { r: number; g: number; b: number },
  opacity: number,
  diagonal: boolean
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const scale = 2;
  const fontSize = size * scale;
  const font = `900 ${fontSize}px "Segoe UI", Arial, sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) {
    throw new Error('Filigran için canvas oluşturulamadı.');
  }
  measureCtx.font = font;
  const metrics = measureCtx.measureText(text);
  const textW = Math.max(metrics.width, fontSize);
  const textH = fontSize * 1.25;

  const angle = diagonal ? -Math.PI / 4 : 0;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const padding = 24 * scale;
  const canvasW = Math.ceil(textW * cos + textH * sin + padding * 2);
  const canvasH = Math.ceil(textW * sin + textH * cos + padding * 2);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Filigran çizim bağlamı oluşturulamadı.');
  }

  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.rotate(angle);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${opacity})`;
  ctx.fillText(text, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Filigran PNG verisi oluşturulamadı.'));
    }, 'image/png');
  });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;

  return { bytes, width: canvasW / scale, height: canvasH / scale };
}

/**
 * Add Text Watermark to all pages of a PDF
 */
export async function addWatermark(
  pdfBytes: Uint8Array,
  text: string,
  options: {
    opacity?: number;
    size?: number;
    color?: { r: number; g: number; b: number };
    diagonal?: boolean;
  } = {}
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();

  const opacity = options.opacity ?? 0.25;
  const size = options.size ?? 48;
  const c = options.color ?? { r: 0.9, g: 0.2, b: 0.2 };
  const diagonal = options.diagonal ?? true;

  if (typeof document !== 'undefined') {
    const { bytes, width: wmW, height: wmH } = await renderWatermarkPng(
      text,
      size,
      c,
      opacity,
      diagonal
    );
    const wmImage = await pdfDoc.embedPng(bytes);

    for (const page of pages) {
      const { width: pageW, height: pageH } = page.getSize();
      const fitScale = Math.min(1, (pageW * 0.9) / wmW, (pageH * 0.9) / wmH);
      const drawW = wmW * fitScale;
      const drawH = wmH * fitScale;

      page.drawImage(wmImage, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  } else {
    const safeText = transliterateWinAnsi(text);
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    for (const page of pages) {
      const { width, height } = page.getSize();
      const textWidth = font.widthOfTextAtSize(safeText, size);
      const textHeight = font.heightAtSize(size);

      page.drawText(safeText, {
        x: width / 2 - textWidth / 2,
        y: height / 2 - textHeight / 2,
        size,
        font,
        color: rgb(c.r, c.g, c.b),
        opacity,
        rotate: diagonal ? degrees(45) : degrees(0),
      });
    }
  }

  return await pdfDoc.save({ useObjectStreams: true });
}

/**
 * Add Page Numbers to PDF footer
 */
export async function addPageNumbers(
  pdfBytes: Uint8Array,
  format: 'sayfa' | 'simple' = 'sayfa'
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const total = pages.length;

  pages.forEach((page, index) => {
    const { width } = page.getSize();
    const current = index + 1;
    const text = format === 'sayfa' ? `Sayfa ${current} / ${total}` : `${current}`;
    const fontSize = 10;
    const textWidth = font.widthOfTextAtSize(text, fontSize);

    page.drawText(text, {
      x: width / 2 - textWidth / 2,
      y: 20,
      size: fontSize,
      font,
      color: rgb(0.3, 0.3, 0.3),
      opacity: 0.8,
    });
  });

  return await pdfDoc.save({ useObjectStreams: true });
}
