// Simulation of the exact layout from user's invoices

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

function isStopword(cleanStr) {
  // Enhanced, comprehensive stopword list
  return /^(senaryo|earsiv|efatura|fatura|ozellestirme|profil|duzenleme|ettn|karekod|irsaliye|siparis|odeme|vkn|tckn|vergi|adres|tel|sayfa|hizmet|toplam|tutar|odenecek|matrah|kdv|mersis|ticaret sicil|web|eposta|email|iban|banka|sube|para)/.test(
    cleanStr
  ) ||
  /(senaryo|earsivfatura|fatura tipi|satis|istisna|iade|tevkifat|duzenleme tarihi|duzenleme zamani|ozellestirme no|ettn)/.test(
    cleanStr
  );
}

function cleanExtractedName(name) {
  return name
    .replace(/(?:\s+VKN|\s+TCKN|\s+Vergi|\s+Tarih|\s+Tel|\s+Adres|\s+Web|\s+E-Posta)[\s:].*$/i, '')
    .replace(/[<>:"/\\|?*\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

// Old buggy extractor
function oldExtractAlici(lines) {
  const keywords = ['sayin', 'alici'];
  for (let i = 0; i < lines.length; i++) {
    const lineClean = cleanTurkish(lines[i]);
    for (const kw of keywords) {
      const matchIdx = lineClean.indexOf(kw);
      if (matchIdx !== -1) {
        const origLine = lines[i];
        const after = origLine.substring(matchIdx + kw.length).replace(/^[:\s-]+/, '').trim();
        if (after.length > 2 && !oldIsStopword(cleanTurkish(after))) {
          return cleanExtractedName(after);
        }
        if (i + 1 < lines.length) {
          const next = lines[i + 1].trim();
          if (next.length > 2 && !oldIsStopword(cleanTurkish(next))) {
            return cleanExtractedName(next);
          }
        }
      }
    }
  }
  return null;
}

function oldIsStopword(cleanStr) {
  return /^(vkn|tckn|vergi|tarih|adres|tel|sayfa|hizmet|toplam|odenecek|duzenleme|ettn)/.test(cleanStr);
}

// New robust extractor
function newExtractAlici(lines, customKeyword) {
  // 1. User custom keyword
  if (customKeyword && customKeyword.trim().length > 0) {
    const kwClean = cleanTurkish(customKeyword.trim());
    for (let i = 0; i < lines.length; i++) {
      const lineClean = cleanTurkish(lines[i]);
      const idx = lineClean.indexOf(kwClean);
      if (idx !== -1) {
        const origLine = lines[i];
        const after = origLine.substring(idx + customKeyword.trim().length).replace(/^[:\s-]+/, '').trim();
        if (after.length > 2 && !isStopword(cleanTurkish(after))) {
          return cleanExtractedName(after);
        }
        for (let k = 1; k <= 3 && i + k < lines.length; k++) {
          const next = lines[i + k].trim();
          if (next.length > 2 && !isStopword(cleanTurkish(next))) {
            return cleanExtractedName(next);
          }
        }
      }
    }
  }

  // 2. High-priority Company Suffix Search (Definite company match!)
  // In Turkish invoices, if a line has A.Ş., LTD. ŞTİ., etc., and is NOT the seller/header, it is the buyer!
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineClean = cleanTurkish(line);

    // Skip header / seller / system lines
    if (isStopword(lineClean)) continue;

    if (
      /(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ|ŞTİ\.|A\.S\.|LTD\.|TİC\. VE SAN\.|HOLDİNG|GAYRİMENKUL|MÜŞAVİRLİK|İNŞAAT|LOJİSTİK)/i.test(
        line
      )
    ) {
      // Make sure it's not the invoice issuing portal/tax office
      if (!/(?:gib|gelir idaresi|portal|teslim eden|duzenleyen)/i.test(lineClean)) {
        return cleanExtractedName(line);
      }
    }
  }

  // 3. Keyword-based extraction with multi-line lookahead (skipping metadata & stopwords)
  const keywords = [
    'sayin / to',
    'sayin/to',
    'alici bilgileri',
    'alici unvani',
    'alici ünvanı',
    'alici adi',
    'alici adı',
    'musteri bilgileri',
    'musteri unvani',
    'musteri ünvanı',
    'musteri adi',
    'musteri adı',
    'cari unvani',
    'cari ünvanı',
    'fatura edilen',
    'sayin',
    'alici',
    'musteri',
    'cari',
  ];

  for (let i = 0; i < lines.length; i++) {
    const lineClean = cleanTurkish(lines[i]);

    for (const kw of keywords) {
      const matchIdx = lineClean.indexOf(kw);
      if (matchIdx !== -1) {
        const origLine = lines[i];
        const after = origLine.substring(matchIdx + kw.length).replace(/^[:\s-]+/, '').trim();

        // Check if after keyword is a valid name
        if (after.length > 2 && !isStopword(cleanTurkish(after))) {
          return cleanExtractedName(after);
        }

        // Lookahead up to 4 lines to skip any interleaved metadata or empty lines
        for (let k = 1; k <= 4 && i + k < lines.length; k++) {
          const cand = lines[i + k].trim();
          const candClean = cleanTurkish(cand);
          if (cand.length > 2 && !isStopword(candClean)) {
            return cleanExtractedName(cand);
          }
        }
      }
    }
  }

  return null;
}

// Test sample matching the user's invoice #1
const sampleLinesInvoice1 = [
  'e-Arşiv Fatura',
  'Özelleştirme No: TR1.2',
  'SAYIN',
  'Senaryo: EARSIVFATURA',
  'Fatura Tipi: SATIS',
  'OĞUZATA GAYRİMENKUL YATIRIM A.Ş.',
  'VKN: 8400047686',
  'Fatura No: EVA2026000000019',
  'Fatura Tarihi: 14.10.2026'
];

// Test sample matching the user's invoice #2
const sampleLinesInvoice2 = [
  'ALICI',
  'Fatura Tipi: SATIS',
  'Senaryo: EARSIVFATURA',
  'ACME PAZARLAMA SANAYİ TİCARET LTD. ŞTİ.',
  'Fatura No: EVA2026000000020'
];

console.log('--- ESKİ ALICI ÇIKARICI ---');
console.log('Invoice 1 Eski:', oldExtractAlici(sampleLinesInvoice1));
console.log('Invoice 2 Eski:', oldExtractAlici(sampleLinesInvoice2));

console.log('\n--- YENİ GELİŞMİŞ ALICI ÇIKARICI ---');
console.log('Invoice 1 Yeni:', newExtractAlici(sampleLinesInvoice1));
console.log('Invoice 2 Yeni:', newExtractAlici(sampleLinesInvoice2));
