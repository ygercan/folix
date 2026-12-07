import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { PDFDocument } from 'pdf-lib';
import { getLocalCMapUrl } from './pdfCore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface TextChunk {
  str: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface PageTextData {
  pageNumber: number;
  text: string;
  lines: string[];
  chunks?: TextChunk[];
}

export interface SmartDocument {
  id: string;
  documentIndex: number;
  startPage: number;
  endPage: number;
  pageCount: number;
  detectedValues: Record<string, string>;
  proposedFilename: string;
  customFilename: string;
  selected: boolean;
  rawLines: string[];
}

export type SmartPresetType = 'fatura' | 'bordro' | 'custom';

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Turkish characters to simple lowercase for reliable matching
 */
export function cleanTurkish(str: string): string {
  if (!str) return '';
  return str
    .replace(/[İIıi]/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .toLowerCase();
}

/**
 * Patterns that should NEVER be accepted as recipient or seller names (e-Invoice metadata, tax headers, etc.)
 */
export const RECIPIENT_BLACKLIST_PATTERNS: RegExp[] = [
  /senaryo/i,
  /earsivfatura/i,
  /earsiv/i,
  /e-arsiv/i,
  /efatura/i,
  /e-fatura/i,
  /fatura\s*tipi/i,
  /fatura\s*türü/i,
  /\bsatış\b/i,
  /\bsatis\b/i,
  /\biade\b/i,
  /tevkifat/i,
  /istisna/i,
  /özelleştirme/i,
  /ozellestirme/i,
  /profil\s*id/i,
  /fatura\s*no/i,
  /belge\s*no/i,
  /fatura\s*tarihi/i,
  /düzenleme\s*tarihi/i,
  /düzenleme\s*zamanı/i,
  /duzenleme\s*tarihi/i,
  /duzenleme\s*zamani/i,
  /ettn/i,
  /karekod/i,
  /irsaliye/i,
  /sipariş/i,
  /siparis/i,
  /ödeme/i,
  /odeme/i,
  /\bvkn\b/i,
  /\btckn\b/i,
  /vergi\s*dairesi/i,
  /vergi\s*no/i,
  /\bvergi\b/i,
  /\badres\b/i,
  /\bmah\b/i,
  /\bcad\b/i,
  /\bsok\b/i,
  /\btel\b/i,
  /\btelefon\b/i,
  /\bfaks\b/i,
  /\bweb\b/i,
  /e-?posta/i,
  /\bemail\b/i,
  /mersis/i,
  /ticaret\s*sicil/i,
  /sayfa\s*no/i,
  /\bsayfa\b/i,
  /para\s*birimi/i,
  /döviz/i,
  /doviz/i,
  /\biban\b/i,
  /\bbanka\b/i,
  /toplam\s*tutar/i,
  /ödenecek\s*tutar/i,
  /genel\s*toplam/i,
  /\bmatrah\b/i,
  /\bkdv\b/i,
  /\biskonto\b/i,
  /mal\s*hizmet/i,
  /birim\s*fiyat/i,
  /\bmiktar\b/i,
  /teslim\s*eden/i,
  /teslim\s*alan/i,
  /gelir\s*idaresi/i,
  /\bgib\b/i,
  /portal/i,
];

export function isBlacklistedRecipient(candidate?: string): boolean {
  if (!candidate) return true;
  const clean = candidate.trim().toLowerCase();
  if (clean.length < 3) return true;

  // If it consists only of digits and symbols, it's not a company or personal name
  if (/^[\d\s.,;:#/\\()_\-]+$/.test(clean)) return true;

  for (const pattern of RECIPIENT_BLACKLIST_PATTERNS) {
    if (pattern.test(clean)) {
      return true;
    }
  }
  return false;
}

export function cleanExtractedName(name: string): string {
  return name
    .replace(/(?:\s+VKN|\s+TCKN|\s+Vergi|\s+Tarih|\s+Tel|\s+Adres|\s+Web|\s+E-Posta)[\s:].*$/i, '')
    .replace(/(?:Senaryo|Fatura Tipi|Fatura No|Fatura Tarihi|ETTN|Özelleştirme)[\s:].*$/i, '')
    .replace(/[<>:"/\\|?*\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract structured lines and chunks from page using coordinates.
 * Handles multi-column layouts by splitting large horizontal gaps (>50pt) into separate lines.
 */
export async function extractAllPagesText(
  pdfBytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<PageTextData[]> {
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    cMapUrl: getLocalCMapUrl(),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const results: PageTextData[] = [];

  try {
    for (let i = 1; i <= numPages; i++) {
      const page = await pdfDoc.getPage(i);
      try {
        const content = await page.getTextContent();

        interface RawItem {
          str: string;
          transform: number[];
          width?: number;
          height?: number;
        }

        const items = (content.items as RawItem[]).filter(
          (it) => it && it.str && it.str.trim().length > 0
        );

        const chunks: TextChunk[] = items.map((it) => ({
          str: it.str.trim(),
          x: it.transform[4],
          y: it.transform[5],
          width: it.width,
          height: it.height,
        }));

        // Sort top-to-bottom (y descending), then left-to-right (x ascending)
        items.sort((a, b) => {
          const yDiff = b.transform[5] - a.transform[5];
          if (Math.abs(yDiff) > 3.5) return yDiff;
          return a.transform[4] - b.transform[4];
        });

        const lines: string[] = [];
        let currentLine: string[] = [];
        let lastY: number | null = null;
        let lastX: number | null = null;

        for (const it of items) {
          const x = it.transform[4];
          const y = it.transform[5];

          // New line if Y changes significantly (> 4 pt) OR if there is a column jump (> 50 pt gap across middle)
          const isNewY = lastY === null || Math.abs(y - lastY) > 4;
          const isColumnJump = lastX !== null && x > 280 && lastX < 260 && x - lastX > 50;

          if (isNewY || isColumnJump) {
            if (currentLine.length > 0) lines.push(currentLine.join(' '));
            currentLine = [it.str.trim()];
            lastY = y;
            lastX = x;
          } else {
            currentLine.push(it.str.trim());
            lastX = x;
          }
        }
        if (currentLine.length > 0) lines.push(currentLine.join(' '));

        const fullText = lines.join('\n');

        results.push({
          pageNumber: i,
          text: fullText,
          lines,
          chunks,
        });

        if (onProgress) {
          onProgress(i, numPages);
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

const COMPANY_SUFFIX_REGEX = /(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ|ŞTİ\.|A\.S\.|LTD\.|TİC\. VE SAN\.|SAN\. VE TİC\.|HOLDİNG|GAYRİMENKUL|MÜŞAVİRLİK|İNŞAAT|LOJİSTİK|OTOMOTİV|TURİZM|TEKSTİL|GIDA|İLETİŞİM|TEKNOLOJİ|PAZARLAMA)/i;

/**
 * Intelligent Issuer / Seller (Satıcı) Extractor with spatial coordinate analysis and multi-tier heuristics
 */
export function extractSaticiFromPage(
  pageData: PageTextData,
  customKeyword?: string
): { satici: string | null; saticiVkn?: string } {
  const { lines, chunks } = pageData;
  let saticiVkn: string | undefined;

  // 1. User custom keyword
  if (customKeyword && customKeyword.trim().length > 0) {
    const kwClean = cleanTurkish(customKeyword.trim());
    for (let i = 0; i < lines.length; i++) {
      const lineClean = cleanTurkish(lines[i]);
      const idx = lineClean.indexOf(kwClean);
      if (idx !== -1) {
        const origLine = lines[i];
        let after = cleanExtractedName(origLine.substring(idx + customKeyword.trim().length).replace(/^[:\s-]+/, ''));
        if (after.length > 2 && !isBlacklistedRecipient(after)) {
          return { satici: after, saticiVkn };
        }
        for (let k = 1; k <= 4 && i + k < lines.length; k++) {
          const cand = cleanExtractedName(lines[i + k].trim());
          if (cand.length > 2 && !isBlacklistedRecipient(cand)) {
            return { satici: cand, saticiVkn };
          }
        }
      }
    }
  }

  // 2. Spatial Left Column Analysis (Items located in header area, above SAYIN / ALICI)
  if (chunks && chunks.length > 0) {
    const leftChunks = chunks
      .filter((c) => c.x < 360 && c.str && c.str.trim().length > 0)
      .sort((a, b) => {
        const yDiff = b.y - a.y;
        if (Math.abs(yDiff) > 3) return yDiff;
        return a.x - b.x;
      });

    const spatialLines: { y: number; text: string }[] = [];
    let curGroup: TextChunk[] = [];
    let curY: number | null = null;

    for (const c of leftChunks) {
      if (curY === null || Math.abs(c.y - curY) <= 4) {
        curGroup.push(c);
        if (curY === null) curY = c.y;
      } else {
        curGroup.sort((a, b) => a.x - b.x);
        spatialLines.push({
          y: curY,
          text: curGroup.map((x) => x.str.trim()).join(' '),
        });
        curGroup = [c];
        curY = c.y;
      }
    }
    if (curGroup.length > 0 && curY !== null) {
      curGroup.sort((a, b) => a.x - b.x);
      spatialLines.push({
        y: curY,
        text: curGroup.map((x) => x.str.trim()).join(' '),
      });
    }

    // Find the SAYIN / ALICI index
    const labelRegex = /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ]|fatura\s*ed[iİ]len)\b/i;
    let sayinIdx = -1;
    for (let i = 0; i < spatialLines.length; i++) {
      if (labelRegex.test(spatialLines[i].text.trim())) {
        sayinIdx = i;
        break;
      }
    }

    // Seller lines are ABOVE sayinIdx (or top half if no sayinIdx)
    const upperLimit = sayinIdx !== -1 ? sayinIdx : Math.min(spatialLines.length, 6);

    // Scan for seller VKN in upper lines
    for (let i = 0; i < upperLimit; i++) {
      const vMatch = spatialLines[i].text.match(/(?:VKN|TCKN|Vergi)?[\s:]*([1-9][0-9]{9,10})\b/i);
      if (vMatch && !saticiVkn) {
        saticiVkn = vMatch[1];
        break;
      }
    }

    // Look for explicit seller label in upper spatial lines
    for (let i = 0; i < upperLimit; i++) {
      const lineText = spatialLines[i].text.trim();
      const matchLabel = lineText.match(/^(?:sat[ıi]c[ıi]|d[üu]zenleyen|g[öo]nderen)(?:\s*b[iİ]lg[iİ]ler[iİ])?[\s.:]+(.+)$/i);
      if (matchLabel && matchLabel[1]) {
        const cand = cleanExtractedName(matchLabel[1]);
        if (!isBlacklistedRecipient(cand)) {
          return { satici: cand, saticiVkn };
        }
      }
    }

    // Look for company suffix in upper spatial lines
    for (let i = 0; i < upperLimit; i++) {
      const lineText = spatialLines[i].text.trim();
      const cand = cleanExtractedName(lineText);

      if (!isBlacklistedRecipient(cand) && COMPANY_SUFFIX_REGEX.test(cand)) {
        let finalName = cand;
        // Check if previous line is the beginning of the title (e.g. line 0: TRENDYOL PAZARYERİ, line 1: ELEKTRONİK İLETİŞİM A.Ş.)
        if (i > 0) {
          const prev = spatialLines[i - 1].text.trim();
          if (!isBlacklistedRecipient(prev) && !/(?:fatura|earsiv|efatura|sayin|alici)/i.test(prev)) {
            finalName = cleanExtractedName(`${prev} ${cand}`);
          }
        }
        // Check if next line is continuation (and still before SAYIN)
        if (i + 1 < upperLimit) {
          const next = spatialLines[i + 1].text.trim();
          if (COMPANY_SUFFIX_REGEX.test(next) || /^(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ŞTİ\.|A\.S\.|LTD\.)/i.test(next)) {
            finalName = cleanExtractedName(`${finalName} ${next}`);
          }
        }
        return { satici: finalName, saticiVkn };
      }
    }

    // If no explicit company suffix found, take the first non-blacklisted line above SAYIN
    for (let i = 0; i < upperLimit; i++) {
      const cand = cleanExtractedName(spatialLines[i].text.trim());
      if (!isBlacklistedRecipient(cand) && cand.length >= 4 && !/(?:fatura|arsiv|earsiv|efatura)/i.test(cand)) {
        return { satici: cand, saticiVkn };
      }
    }
  }

  // 3. Fallback: Search lines before SAYIN / ALICI in pageData.lines
  let sayinLineIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])\b/i.test(lines[i].trim())) {
      sayinLineIdx = i;
      break;
    }
  }

  const limit = sayinLineIdx !== -1 ? sayinLineIdx : Math.min(lines.length, 8);

  for (let i = 0; i < limit; i++) {
    const vMatch = lines[i].match(/(?:VKN|TCKN|Vergi)?[\s:]*([1-9][0-9]{9,10})\b/i);
    if (vMatch && !saticiVkn) {
      saticiVkn = vMatch[1];
      break;
    }
  }

  for (let i = 0; i < limit; i++) {
    const cand = cleanExtractedName(lines[i].trim());
    if (!isBlacklistedRecipient(cand) && COMPANY_SUFFIX_REGEX.test(cand)) {
      let finalName = cand;
      if (i > 0) {
        const prev = cleanExtractedName(lines[i - 1].trim());
        if (!isBlacklistedRecipient(prev) && !/(?:fatura|arsiv)/i.test(prev)) {
          finalName = `${prev} ${cand}`;
        }
      }
      return { satici: finalName, saticiVkn };
    }
  }

  return { satici: null, saticiVkn };
}

// Backward-compatible helper
export function extractSaticiFromLines(lines: string[], customKeyword?: string): string | null {
  const res = extractSaticiFromPage({ pageNumber: 1, text: lines.join('\n'), lines }, customKeyword);
  return res.satici;
}

/**
 * Intelligent Recipient (Alıcı) Extractor with spatial coordinate analysis and multi-tier heuristics
 */
export function extractAliciFromPage(
  pageData: PageTextData,
  customKeyword?: string
): { alici: string | null; buyerVkn?: string } {
  const { lines, chunks } = pageData;
  let buyerVkn: string | undefined;

  // 1. User custom keyword
  if (customKeyword && customKeyword.trim().length > 0) {
    const kwClean = cleanTurkish(customKeyword.trim());
    for (let i = 0; i < lines.length; i++) {
      const lineClean = cleanTurkish(lines[i]);
      const idx = lineClean.indexOf(kwClean);
      if (idx !== -1) {
        const origLine = lines[i];
        let after = origLine.substring(idx + customKeyword.trim().length).replace(/^[:\s-]+/, '').trim();
        after = cleanExtractedName(after);
        if (after.length > 2 && !isBlacklistedRecipient(after)) {
          return { alici: after, buyerVkn };
        }
        for (let k = 1; k <= 4 && i + k < lines.length; k++) {
          const cand = cleanExtractedName(lines[i + k].trim());
          if (cand.length > 2 && !isBlacklistedRecipient(cand)) {
            return { alici: cand, buyerVkn };
          }
        }
      }
    }
  }

  // 2. High-Accuracy Spatial Analysis on Left Column (x < 360 pt)
  // In Turkish invoices, Buyer/Alıcı info is located in the left column
  if (chunks && chunks.length > 0) {
    const leftChunks = chunks
      .filter((c) => c.x < 360 && c.str && c.str.trim().length > 0)
      .sort((a, b) => {
        const yDiff = b.y - a.y;
        if (Math.abs(yDiff) > 3) return yDiff;
        return a.x - b.x;
      });

    // Group left chunks into lines
    const spatialLines: { y: number; text: string }[] = [];
    let curGroup: TextChunk[] = [];
    let curY: number | null = null;

    for (const c of leftChunks) {
      if (curY === null || Math.abs(c.y - curY) <= 4) {
        curGroup.push(c);
        if (curY === null) curY = c.y;
      } else {
        curGroup.sort((a, b) => a.x - b.x);
        spatialLines.push({
          y: curY,
          text: curGroup.map((x) => x.str.trim()).join(' '),
        });
        curGroup = [c];
        curY = c.y;
      }
    }
    if (curGroup.length > 0 && curY !== null) {
      curGroup.sort((a, b) => a.x - b.x);
      spatialLines.push({
        y: curY,
        text: curGroup.map((x) => x.str.trim()).join(' '),
      });
    }

    const labelRegex = /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ]|fatura\s*ed[iİ]len)(?:\s*:)?$/i;
    const inlineRegex = /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ]|fatura\s*ed[iİ]len)[\s.:]+(.+)$/i;

    for (let i = 0; i < spatialLines.length; i++) {
      const lineText = spatialLines[i].text.trim();
      const inlineMatch = lineText.match(inlineRegex);

      if (inlineMatch && inlineMatch[1]) {
        const cand = cleanExtractedName(inlineMatch[1]);
        if (!isBlacklistedRecipient(cand)) {
          // Look for buyer VKN below
          for (let j = i + 1; j < Math.min(spatialLines.length, i + 6); j++) {
            const vMatch = spatialLines[j].text.match(/\b([1-9][0-9]{9,10})\b/);
            if (vMatch) buyerVkn = vMatch[1];
          }
          return { alici: cand, buyerVkn };
        }
      }

      if (labelRegex.test(lineText) || /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])\b/i.test(lineText)) {
        const labelY = spatialLines[i].y;
        for (let j = i + 1; j < spatialLines.length; j++) {
          if (labelY - spatialLines[j].y > 180) break;
          const cand = cleanExtractedName(spatialLines[j].text.trim());

          if (!isBlacklistedRecipient(cand) && cand.length >= 3) {
            let finalName = cand;

            // Check if next line is a continuation (e.g. line 1: OĞUZATA GAYRİMENKUL, line 2: YATIRIM A.Ş.)
            if (j + 1 < spatialLines.length && labelY - spatialLines[j + 1].y <= 180) {
              const nextLine = spatialLines[j + 1].text.trim();
              if (
                /^(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ŞTİ\.|A\.S\.|LTD\.|TİC\.|SAN\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ)/i.test(
                  nextLine
                )
              ) {
                finalName = cleanExtractedName(`${cand} ${nextLine}`);
              }
            }

            // Look for buyer VKN/TCKN in the following lines of this buyer box
            for (let k = j + 1; k < Math.min(spatialLines.length, j + 6); k++) {
              const vMatch = spatialLines[k].text.match(/(?:VKN|TCKN|Vergi|T\.C\.)?[\s:]*([1-9][0-9]{9,10})\b/i);
              if (vMatch) {
                buyerVkn = vMatch[1];
                break;
              }
            }

            return { alici: finalName, buyerVkn };
          }
        }
      }
    }
  }

  // 3. Fallback: Search in sequential text lines after buyer keywords
  const buyerKeywords = [
    'sayin / to',
    'sayin/to',
    'sayin',
    'alici bilgileri',
    'alici unvani',
    'alici ünvanı',
    'alici adi',
    'alici adı',
    'alici',
    'musteri bilgileri',
    'musteri unvani',
    'musteri',
    'fatura edilen',
    'kime',
    'muhatap',
  ];

  for (let i = 0; i < lines.length; i++) {
    const lineClean = cleanTurkish(lines[i]);

    for (const kw of buyerKeywords) {
      const matchIdx = lineClean.indexOf(kw);
      if (matchIdx !== -1) {
        const origLine = lines[i];
        let after = cleanExtractedName(origLine.substring(matchIdx + kw.length).replace(/^[:\s-]+/, ''));

        if (after.length > 2 && !isBlacklistedRecipient(after)) {
          return { alici: after, buyerVkn };
        }

        // Lookahead up to 5 lines skipping any blacklisted lines or address headers
        for (let k = 1; k <= 5 && i + k < lines.length; k++) {
          const cand = cleanExtractedName(lines[i + k].trim());
          if (!isBlacklistedRecipient(cand) && cand.length >= 3) {
            return { alici: cand, buyerVkn };
          }
        }
      }
    }
  }

  // 4. Fallback: Search for any company name suffix in the document (excluding known issuer/portal words)
  for (const line of lines) {
    const cand = cleanExtractedName(line);
    if (isBlacklistedRecipient(cand)) continue;

    if (COMPANY_SUFFIX_REGEX.test(cand)) {
      if (!/(?:gib|gelir idaresi|portal|teslim eden|duzenleyen)/i.test(cleanTurkish(cand))) {
        return { alici: cand, buyerVkn };
      }
    }
  }

  return { alici: null, buyerVkn };
}

// Backward-compatible helper
export function extractAliciFromLines(lines: string[], customKeyword?: string): string | null {
  const res = extractAliciFromPage({ pageNumber: 1, text: lines.join('\n'), lines }, customKeyword);
  return res.alici;
}

/**
 * Intelligent Personel Extractor for Payroll documents
 */
export function extractBordroFromLines(lines: string[], customKeyword?: string): { adSoyad?: string; tckn?: string } {
  let adSoyad: string | undefined;
  let tckn: string | undefined;

  // Find TCKN (11 digits not starting with 0)
  for (const line of lines) {
    const tcknMatch = line.match(/\b([1-9][0-9]{10})\b/);
    if (tcknMatch) {
      tckn = tcknMatch[1];
      break;
    }
  }

  // Find Personel Name
  const keywords = ['adi soyadi', 'personel adi', 'calisan adi', 'personel', 'adi'];
  if (customKeyword && customKeyword.trim().length > 0) {
    keywords.unshift(cleanTurkish(customKeyword.trim()));
  }
  for (let i = 0; i < lines.length; i++) {
    const lineClean = cleanTurkish(lines[i]);
    for (const kw of keywords) {
      const idx = lineClean.indexOf(kw);
      if (idx !== -1) {
        const origLine = lines[i];
        const after = origLine.substring(idx + kw.length).replace(/^[:\s-]+/, '').trim();
        if (after.length > 2 && !isBlacklistedRecipient(after)) {
          adSoyad = cleanExtractedName(after);
          break;
        }
        if (i + 1 < lines.length) {
          const next = lines[i + 1].trim();
          if (next.length > 2 && !isBlacklistedRecipient(next)) {
            adSoyad = cleanExtractedName(next);
            break;
          }
        }
      }
    }
    if (adSoyad) break;
  }

  return { adSoyad, tckn };
}

/**
 * Analyze extracted page texts and group pages into documents
 */
export function analyzePagesForDocuments(
  pageTexts: PageTextData[],
  preset: SmartPresetType,
  namingTemplate: string,
  customKeyword?: string,
  customAliciKeyword?: string,
  customSaticiKeyword?: string
): SmartDocument[] {
  const documents: SmartDocument[] = [];
  let currentDoc: Partial<SmartDocument> | null = null;

  // Regex patterns
  // Turkish e-Fatura / e-Arşiv number: 3 chars + 4 digit year + 9-13 digit number (e.g. GIB2024000001234, EVA2026000000019)
  const faturaNoRegex = /\b([A-Z0-9]{3}20\d{9,13})\b/i;
  const dateRegex = /\b(\d{2}[./-]\d{2}[./-]\d{4})\b/;
  const generalVknRegex = /(?:VKN|TCKN|Vergi No|T\.C\.)[\s:]*([0-9]{10,11})\b/i;

  for (let i = 0; i < pageTexts.length; i++) {
    const page = pageTexts[i];
    const text = page.text;
    const lines = page.lines;
    let isNewDocument = false;
    const values: Record<string, string> = {};

    if (preset === 'fatura') {
      const matchFatura = text.match(faturaNoRegex);
      if (matchFatura) {
        const fNo = matchFatura[1].toUpperCase();
        if (!currentDoc || currentDoc.detectedValues?.FATURA_NO !== fNo) {
          values['FATURA_NO'] = fNo;
          isNewDocument = true;
        }
      }

      // Robust spatial & blacklist-aware Satıcı extraction
      const { satici: foundSatici, saticiVkn } = extractSaticiFromPage(page, customSaticiKeyword);
      if (foundSatici) {
        values['SATICI'] = sanitizeFilename(foundSatici);
      }
      if (saticiVkn) {
        values['SATICI_VKN'] = saticiVkn;
      }

      // Robust spatial & blacklist-aware Alıcı and Buyer VKN extraction
      const { alici: foundAlici, buyerVkn } = extractAliciFromPage(page, customAliciKeyword);
      if (foundAlici) {
        values['ALICI'] = sanitizeFilename(foundAlici);
      }

      // Prioritize Buyer's VKN, fallback to general page VKN
      if (buyerVkn) {
        values['VKN'] = buyerVkn;
        values['ALICI_VKN'] = buyerVkn;
      } else {
        const matchVkn = text.match(generalVknRegex);
        if (matchVkn) {
          values['VKN'] = matchVkn[1];
          values['ALICI_VKN'] = matchVkn[1];
        }
      }

      const matchDate = text.match(dateRegex);
      if (matchDate) {
        values['TARIH'] = matchDate[1].replace(/[./]/g, '-');
      }
    } else if (preset === 'bordro') {
      const bordroData = extractBordroFromLines(lines, customKeyword);
      if (bordroData.tckn) {
        if (!currentDoc || currentDoc.detectedValues?.TCKN !== bordroData.tckn) {
          values['TCKN'] = bordroData.tckn;
          isNewDocument = true;
        }
      }

      if (bordroData.adSoyad) {
        values['AD_SOYAD'] = sanitizeFilename(bordroData.adSoyad);
      }

      const matchDate = text.match(dateRegex);
      if (matchDate) {
        values['DONEM'] = matchDate[1];
      }
    } else if (preset === 'custom') {
      if (customKeyword && customKeyword.trim().length > 0) {
        const kw = customKeyword.trim();
        const kwIdx = cleanTurkish(text).indexOf(cleanTurkish(kw));
        if (kwIdx !== -1) {
          isNewDocument = true;
          const snippet = text.substring(kwIdx + kw.length, kwIdx + kw.length + 35).trim();
          values['DEGER'] = sanitizeFilename(snippet.split(/[\n\r]/)[0] || `Belge_${documents.length + 1}`);
        }
      } else {
        isNewDocument = true;
      }
    }

    if (i === 0) {
      isNewDocument = true;
    }

    if (isNewDocument) {
      if (currentDoc) {
        currentDoc.endPage = page.pageNumber - 1;
        currentDoc.pageCount = currentDoc.endPage - (currentDoc.startPage || 1) + 1;
        documents.push(finalizeDocument(currentDoc as SmartDocument, namingTemplate));
      }

      currentDoc = {
        id: `doc-${documents.length + 1}-${Date.now()}`,
        documentIndex: documents.length + 1,
        startPage: page.pageNumber,
        endPage: page.pageNumber,
        pageCount: 1,
        detectedValues: values,
        selected: true,
        rawLines: lines,
      };
    } else {
      if (currentDoc) {
        currentDoc.endPage = page.pageNumber;
        currentDoc.pageCount = (currentDoc.pageCount || 1) + 1;
        // Merge values if missing in first page
        for (const [k, v] of Object.entries(values)) {
          if (!currentDoc.detectedValues?.[k]) {
            currentDoc.detectedValues = { ...currentDoc.detectedValues, [k]: v };
          }
        }
      }
    }
  }

  if (currentDoc) {
    currentDoc.endPage = pageTexts[pageTexts.length - 1].pageNumber;
    currentDoc.pageCount = (currentDoc.endPage || 1) - (currentDoc.startPage || 1) + 1;
    documents.push(finalizeDocument(currentDoc as SmartDocument, namingTemplate));
  }

  return documents;
}

function finalizeDocument(doc: SmartDocument, template: string): SmartDocument {
  let name = template;

  // Ensure SATICI has a fallback if missing, so it NEVER stays as literal {SATICI}
  if (!doc.detectedValues['SATICI'] || doc.detectedValues['SATICI'].trim() === '') {
    if (doc.detectedValues['SATICI_VKN']) {
      doc.detectedValues['SATICI'] = `VKN_${doc.detectedValues['SATICI_VKN']}`;
    } else {
      doc.detectedValues['SATICI'] = '';
    }
  }

  // Ensure ALICI has a smart fallback if missing, so it NEVER stays as literal {ALICI}
  if (!doc.detectedValues['ALICI'] || doc.detectedValues['ALICI'].trim() === '') {
    if (doc.detectedValues['VKN']) {
      doc.detectedValues['ALICI'] = `VKN_${doc.detectedValues['VKN']}`;
    } else if (doc.detectedValues['TCKN']) {
      doc.detectedValues['ALICI'] = `TCKN_${doc.detectedValues['TCKN']}`;
    } else {
      doc.detectedValues['ALICI'] = '';
    }
  }

  // Ensure FATURA_NO has fallback
  if (!doc.detectedValues['FATURA_NO']) {
    doc.detectedValues['FATURA_NO'] = `Fatura_${doc.documentIndex}`;
  }

  // Replace tokens in template
  const tokens: Record<string, string> = {
    INDEX: String(doc.documentIndex),
    SAYFA_BASLANGIC: String(doc.startPage),
    SAYFA_BITIS: String(doc.endPage),
    SAYFA_SAYISI: String(doc.pageCount),
    ...doc.detectedValues,
  };

  for (const [key, val] of Object.entries(tokens)) {
    const regex = new RegExp(`\\{${key}\\}`, 'gi');
    name = name.replace(regex, val || '');
  }

  // CRITICAL: Remove any unreplaced placeholders like {XYZ} so they NEVER appear in filename
  name = name.replace(/\{[A-Za-z0-9_]+\}/g, '');

  // Clean empty double underscores, hyphens, trailing dots or whitespace before appending .pdf
  name = name
    .replace(/\.pdf$/i, '')
    .replace(/_+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[_ .-]+|[_ .-]+$/g, '')
    .trim();

  name = sanitizeFilename(name);
  name = name.replace(/\.+$/, '').trim();
  if (!name) {
    name = `Belge_${doc.documentIndex}_Sayfa_${doc.startPage}`;
  }
  name = `${name}.pdf`;

  return {
    ...doc,
    proposedFilename: name,
    customFilename: name,
  };
}

/**
 * Generate actual PDF slices for the selected documents
 */
export async function executeBatchSplit(
  originalPdfBytes: Uint8Array,
  documents: SmartDocument[],
  onProgress?: (current: number, total: number) => void
): Promise<{ filename: string; data: Uint8Array; pageCount: number }[]> {
  const sourceDoc = await PDFDocument.load(originalPdfBytes);
  const selectedDocs = documents.filter((d) => d.selected);
  const results: { filename: string; data: Uint8Array; pageCount: number }[] = [];

  for (let i = 0; i < selectedDocs.length; i++) {
    const doc = selectedDocs[i];
    const targetDoc = await PDFDocument.create();

    const indices: number[] = [];
    for (let p = doc.startPage; p <= doc.endPage; p++) {
      indices.push(p - 1);
    }

    const copiedPages = await targetDoc.copyPages(sourceDoc, indices);
    copiedPages.forEach((p) => targetDoc.addPage(p));

    const bytes = await targetDoc.save({ useObjectStreams: true });
    results.push({
      filename: doc.customFilename || doc.proposedFilename,
      data: bytes,
      pageCount: doc.pageCount,
    });

    if (onProgress) {
      onProgress(i + 1, selectedDocs.length);
    }
  }

  return results;
}
