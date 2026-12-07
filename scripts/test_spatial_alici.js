// Simulation of exact PDF chunks extracted from user's invoices

const RECIPIENT_BLACKLIST = [
  /senaryo/i,
  /fatura\s*tipi/i,
  /fatura\s*türü/i,
  /özelleştirme/i,
  /ozellestirme/i,
  /ettn/i,
  /\bsatış\b/i,
  /\bsatis\b/i,
  /\biade\b/i,
  /earsiv/i,
  /e-arsiv/i,
  /efatura/i,
  /e-fatura/i,
  /fatura\s*no/i,
  /belge\s*no/i,
  /irsaliye/i,
  /sipariş/i,
  /siparis/i,
  /tevkifat/i,
  /istisna/i,
  /ticari\s*fatura/i,
  /temel\s*fatura/i,
  /düzenleme\s*tarihi/i,
  /düzenleme\s*zamanı/i,
  /\btarih\b/i,
  /\bvkn\b/i,
  /\btckn\b/i,
  /vergi\s*dairesi/i,
  /ödenecek\s*tutar/i,
  /toplam\s*tutar/i,
  /genel\s*toplam/i,
  /kdv/i,
  /matrah/i,
  /para\s*birimi/i,
  /döviz/i,
  /doviz/i,
  /iban/i,
  /banka/i,
  /sayfa\s*no/i,
  /\bsayfa\b/i,
  /mersis/i,
  /ticaret\s*sicil/i,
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

function extractRecipientFromChunksAndLines(chunks, lines) {
  // Strategy 1: Spatial Analysis on Left Column (x < 360)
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

    // Look for SAYIN / ALICI / MÜŞTERİ in spatialLines
    const labelRegex = /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])(?:\s*:)?$/i;
    const inlineRegex = /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])[\s.:]+(.+)$/i;

    for (let i = 0; i < spatialLines.length; i++) {
      const lineText = spatialLines[i].text.trim();
      const inlineMatch = lineText.match(inlineRegex);

      if (inlineMatch && inlineMatch[1]) {
        const cand = cleanExtractedName(inlineMatch[1]);
        if (!isBlacklisted(cand)) {
          return cand;
        }
      }

      if (labelRegex.test(lineText) || /^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])\b/i.test(lineText)) {
        const labelY = spatialLines[i].y;
        // Search next lines below this label (down to 180 pt)
        for (let j = i + 1; j < spatialLines.length; j++) {
          if (labelY - spatialLines[j].y > 180) break;
          const cand = cleanExtractedName(spatialLines[j].text.trim());
          if (!isBlacklisted(cand) && cand.length >= 3) {
            // Also check if line j+1 is a continuation of company name (e.g. line 1: OĞUZATA GAYRİMENKUL, line 2: YATIRIM A.Ş.)
            if (j + 1 < spatialLines.length && labelY - spatialLines[j + 1].y <= 180) {
              const nextLine = spatialLines[j + 1].text.trim();
              if (
                /^(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ŞTİ\.|A\.S\.|LTD\.|TİC\.|SAN\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ)/i.test(
                  nextLine
                )
              ) {
                return cleanExtractedName(`${cand} ${nextLine}`);
              }
            }
            return cand;
          }
        }
      }
    }

    // Fallback in spatial lines: search for company suffix in left column
    for (const sLine of spatialLines) {
      const cand = cleanExtractedName(sLine.text.trim());
      if (
        !isBlacklisted(cand) &&
        /(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ|ŞTİ\.|A\.S\.|LTD\.|HOLDİNG|GAYRİMENKUL)/i.test(
          cand
        )
      ) {
        if (!/(?:gib|gelir idaresi|portal|duzenleyen)/i.test(cand)) {
          return cand;
        }
      }
    }
  }

  // Strategy 2: Text Lines Fallback
  if (lines && lines.length > 0) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (/^(?:say[ıi]n|al[ıi]c[ıi]|m[üu][şs]ter[iİ])\b/i.test(line)) {
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
          const cand = cleanExtractedName(lines[j].trim());
          if (!isBlacklisted(cand) && cand.length >= 3) {
            return cand;
          }
        }
      }
    }
  }

  return null;
}

// SIMULATE Invoice #1:
// Left Column:
//   Y=700, X=50: "SAYIN"
//   Y=685, X=50: "OĞUZATA GAYRİMENKUL YATIRIM"
//   Y=670, X=50: "A.Ş."
//   Y=655, X=50: "Atatürk Cad. No: 12"
// Right Column:
//   Y=705, X=380: "Özelleştirme No: TR1.2"
//   Y=695, X=380: "Senaryo: EARSIVFATURA"
//   Y=680, X=380: "Fatura Tipi: SATIS"
//   Y=665, X=380: "Fatura No: EVA2026000000019"
//   Y=650, X=380: "Fatura Tarihi: 14.10.2026"

const chunksInvoice1 = [
  { str: 'SAYIN', x: 50, y: 700 },
  { str: 'Özelleştirme No: TR1.2', x: 380, y: 705 },
  { str: 'Senaryo: EARSIVFATURA', x: 380, y: 695 },
  { str: 'OĞUZATA GAYRİMENKUL YATIRIM', x: 50, y: 685 },
  { str: 'Fatura Tipi: SATIS', x: 380, y: 680 },
  { str: 'A.Ş.', x: 50, y: 670 },
  { str: 'Fatura No: EVA2026000000019', x: 380, y: 665 },
  { str: 'Atatürk Cad. No: 12', x: 50, y: 655 },
  { str: 'Fatura Tarihi: 14.10.2026', x: 380, y: 650 },
];

console.log('Result for Invoice #1:');
console.log(extractRecipientFromChunksAndLines(chunksInvoice1, []));
