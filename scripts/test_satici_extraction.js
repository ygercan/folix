function cleanTurkish(str) {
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

const RECIPIENT_BLACKLIST = [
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

function isBlacklisted(str) {
  if (!str || str.trim().length < 3) return true;
  for (const rx of RECIPIENT_BLACKLIST) {
    if (rx.test(str)) return true;
  }
  return false;
}

function cleanExtractedName(name) {
  return name
    .replace(/(?:\s+VKN|\s+TCKN|\s+Vergi|\s+Tarih|\s+Tel|\s+Adres|\s+Web|\s+E-Posta)[\s:].*$/i, '')
    .replace(/(?:Senaryo|Fatura Tipi|Fatura No|Fatura Tarihi|ETTN|Özelleştirme)[\s:].*$/i, '')
    .replace(/[<>:"/\\|?*\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

const COMPANY_SUFFIX_REGEX = /(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ|ŞTİ\.|A\.S\.|LTD\.|TİC\. VE SAN\.|SAN\. VE TİC\.|HOLDİNG|GAYRİMENKUL|MÜŞAVİRLİK|İNŞAAT|LOJİSTİK|OTOMOTİV|TURİZM|TEKSTİL|GIDA|İLETİŞİM|TEKNOLOJİ|PAZARLAMA)/i;

function extractSaticiFromPage(pageData, customKeyword) {
  const { lines, chunks } = pageData;
  let saticiVkn;

  // 1. Custom user keyword
  if (customKeyword && customKeyword.trim().length > 0) {
    const kwClean = cleanTurkish(customKeyword.trim());
    for (let i = 0; i < lines.length; i++) {
      const lineClean = cleanTurkish(lines[i]);
      const idx = lineClean.indexOf(kwClean);
      if (idx !== -1) {
        const origLine = lines[i];
        let after = cleanExtractedName(origLine.substring(idx + customKeyword.trim().length).replace(/^[:\s-]+/, ''));
        if (after.length > 2 && !isBlacklisted(after)) {
          return { satici: after, saticiVkn };
        }
        for (let k = 1; k <= 4 && i + k < lines.length; k++) {
          const cand = cleanExtractedName(lines[i + k].trim());
          if (cand.length > 2 && !isBlacklisted(cand)) {
            return { satici: cand, saticiVkn };
          }
        }
      }
    }
  }

  // 2. Spatial Left Column Analysis (Items above SAYIN / ALICI)
  if (chunks && chunks.length > 0) {
    const leftChunks = chunks
      .filter((c) => c.x < 360 && c.str && c.str.trim().length > 0)
      .sort((a, b) => {
        const yDiff = b.y - a.y;
        if (Math.abs(yDiff) > 3) return yDiff;
        return a.x - b.x;
      });

    // Group left chunks into lines
    const spatialLines = [];
    let curGroup = [];
    let curY = null;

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
        if (!isBlacklisted(cand)) {
          return { satici: cand, saticiVkn };
        }
      }
    }

    // Look for company suffix in upper spatial lines
    for (let i = 0; i < upperLimit; i++) {
      const lineText = spatialLines[i].text.trim();
      const cand = cleanExtractedName(lineText);

      if (!isBlacklisted(cand) && COMPANY_SUFFIX_REGEX.test(cand)) {
        let finalName = cand;
        // Check if previous line is the beginning of the title (e.g. line 0: TRENDYOL PAZARYERİ, line 1: ELEKTRONİK İLETİŞİM A.Ş.)
        if (i > 0) {
          const prev = spatialLines[i - 1].text.trim();
          if (!isBlacklisted(prev) && !/(?:fatura|earsiv|efatura|sayin|alici)/i.test(prev)) {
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
      if (!isBlacklisted(cand) && cand.length >= 4 && !/(?:fatura|arsiv|earsiv|efatura)/i.test(cand)) {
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
    if (!isBlacklisted(cand) && COMPANY_SUFFIX_REGEX.test(cand)) {
      let finalName = cand;
      if (i > 0) {
        const prev = cleanExtractedName(lines[i - 1].trim());
        if (!isBlacklisted(prev) && !/(?:fatura|arsiv)/i.test(prev)) {
          finalName = `${prev} ${cand}`;
        }
      }
      return { satici: finalName, saticiVkn };
    }
  }

  return { satici: null, saticiVkn };
}

// TEST
const chunksTest = [
  // SELLER SECTION (Y = 800 to 740, X = 50)
  { str: 'TRENDYOL PAZARYERİ', x: 50, y: 790 },
  { str: 'ELEKTRONİK İLETİŞİM A.Ş.', x: 50, y: 775 },
  { str: 'Büyükdere Cad. No: 200 Şişli / İstanbul', x: 50, y: 760 },
  { str: 'VKN: 8400047686', x: 50, y: 745 },

  // INVOICE METADATA RIGHT (Y = 800 to 720, X = 380)
  { str: 'e-Arşiv Fatura', x: 380, y: 795 },
  { str: 'Senaryo: EARSIVFATURA', x: 380, y: 780 },
  { str: 'Fatura Tipi: SATIS', x: 380, y: 765 },
  { str: 'Fatura No: EVA2026000000019', x: 380, y: 750 },
  { str: 'Fatura Tarihi: 14.10.2026', x: 380, y: 735 },

  // BUYER SECTION (Y = 700 to 640, X = 50)
  { str: 'SAYIN', x: 50, y: 700 },
  { str: 'OĞUZATA GAYRİMENKUL YATIRIM', x: 50, y: 685 },
  { str: 'A.Ş.', x: 50, y: 670 },
  { str: 'Barbaros Mah. Ataşehir / İstanbul', x: 50, y: 655 },
  { str: 'VKN: 1112223334', x: 50, y: 640 },
];

const linesTest = [
  'TRENDYOL PAZARYERİ',
  'ELEKTRONİK İLETİŞİM A.Ş.',
  'Büyükdere Cad. No: 200 Şişli / İstanbul',
  'VKN: 8400047686',
  'e-Arşiv Fatura',
  'Senaryo: EARSIVFATURA',
  'Fatura Tipi: SATIS',
  'Fatura No: EVA2026000000019',
  'SAYIN',
  'OĞUZATA GAYRİMENKUL YATIRIM A.Ş.',
  'Barbaros Mah. Ataşehir / İstanbul',
  'VKN: 1112223334',
];

const res = extractSaticiFromPage({ lines: linesTest, chunks: chunksTest });
console.log('Satıcı Sonucu:');
console.log('Satıcı Unvanı:', res.satici);
console.log('Satıcı VKN:', res.saticiVkn);
