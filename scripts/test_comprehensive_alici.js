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

const STOPWORD_REGEX = new RegExp(
  '\\b(' +
    [
      'senaryo',
      'earsivfatura',
      'earsiv',
      'efatura',
      'fatura tipi',
      'fatura no',
      'fatura tarihi',
      'fatura',
      'ozellestirme no',
      'ozellestirme',
      'profil id',
      'profil',
      'ettn',
      'karekod',
      'satis',
      'iade',
      'tevkifat',
      'istisna',
      'duzenleme tarihi',
      'duzenleme zamani',
      'duzenleme',
      'irsaliye no',
      'irsaliye tarihi',
      'irsaliye',
      'siparis no',
      'siparis tarihi',
      'siparis',
      'odeme sekli',
      'odeme',
      'vkn',
      'tckn',
      'vergi dairesi',
      'vergi no',
      'vergi',
      'adres',
      'mah\\.',
      'cad\\.',
      'sok\\.',
      'apt\\.',
      'no\\.',
      'tel',
      'telefon',
      'faks',
      'web',
      'eposta',
      'e-posta',
      'email',
      'mersis no',
      'mersis',
      'ticaret sicil no',
      'ticaret sicil',
      'sayfa no',
      'sayfa',
      'page',
      'para birimi',
      'doviz',
      'kur',
      'iban',
      'banka',
      'sube',
      'toplam tutar',
      'toplam',
      'tutar',
      'matrah',
      'kdv',
      'iskonto',
      'odenecek tutar',
      'odenecek',
      'yazi ile',
      'teslim eden',
      'teslim alan',
      'mal hizmet',
      'birim fiyat',
      'miktar',
      'aciklama',
      'not',
    ].join('|') +
    ')\\b',
  'i'
);

function isStopword(cleanStr) {
  if (!cleanStr || cleanStr.length < 2) return true;
  // If line starts with stopword or heavily matches invoice metadata terms
  return STOPWORD_REGEX.test(cleanStr);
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

function extractAliciFromLines(lines, customKeyword) {
  // 1. Custom keyword if given by user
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
        for (let k = 1; k <= 4 && i + k < lines.length; k++) {
          const cand = lines[i + k].trim();
          if (cand.length > 2 && !isStopword(cleanTurkish(cand))) {
            return cleanExtractedName(cand);
          }
        }
      }
    }
  }

  // 2. High-Confidence Search: Find explicit "SAYIN" or "ALICI" block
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
    'musteri ünvanı',
    'musteri adi',
    'musteri adı',
    'musteri',
    'fatura edilen',
    'kime',
    'muhatap',
  ];

  for (let i = 0; i < lines.length; i++) {
    const lineClean = cleanTurkish(lines[i]);

    for (const kw of buyerKeywords) {
      // Must match as word boundary or start of line
      const matchIdx = lineClean.indexOf(kw);
      if (matchIdx !== -1) {
        const origLine = lines[i];
        let after = origLine.substring(matchIdx + kw.length).replace(/^[:\s-]+/, '').trim();

        // Strip any metadata from the right side of 'after' (e.g. if merged with Senaryo: ...)
        after = cleanExtractedName(after);

        if (after.length > 2 && !isStopword(cleanTurkish(after))) {
          return after;
        }

        // Search the next 1 to 5 lines following SAYIN/ALICI for the company or person name
        for (let k = 1; k <= 5 && i + k < lines.length; k++) {
          let cand = lines[i + k].trim();
          cand = cleanExtractedName(cand);
          const candClean = cleanTurkish(cand);

          // If it matches a stopword or metadata, skip to next line!
          if (isStopword(candClean) || cand.length < 3) {
            continue;
          }

          // Found a valid candidate!
          return cand;
        }
      }
    }
  }

  // 3. Fallback: Search for any company name suffix in the document (excluding known issuer/portal words)
  for (const line of lines) {
    const cleanLine = cleanTurkish(line);
    if (isStopword(cleanLine)) continue;

    if (COMPANY_SUFFIX_REGEX.test(line)) {
      if (!/(?:gib|gelir idaresi|portal|teslim|duzenleyen)/i.test(cleanLine)) {
        return cleanExtractedName(line);
      }
    }
  }

  return null;
}

// TEST 1: The user's Invoice #1 where 'Senaryo: EARSIVFATURA' was on the next line
const lines1 = [
  'e-Arşiv Fatura',
  'Özelleştirme No: TR1.2',
  'SAYIN',
  'Senaryo: EARSIVFATURA',
  'Fatura Tipi: SATIS',
  'OĞUZATA GAYRİMENKUL YATIRIM A.Ş.',
  'Adres: Barbaros Mah. Ataşehir / İstanbul',
  'VKN: 8400047686',
  'Fatura No: EVA2026000000019',
  'Fatura Tarihi: 14.10.2026',
];

// TEST 2: The user's Invoice #2 where 'Fatura Tipi: SATIS' was next to ALICI
const lines2 = [
  'e-Arşiv Fatura',
  'ALICI',
  'Fatura Tipi: SATIS',
  'Senaryo: EARSIVFATURA',
  'ACME PAZARLAMA VE TİCARET LTD. ŞTİ.',
  'VKN: 8400047686',
  'Fatura No: EVA2026000000020',
];

// TEST 3: Merged line case ("SAYIN Senaryo: EARSIVFATURA")
const lines3 = [
  'SAYIN Senaryo: EARSIVFATURA',
  'OĞUZATA GAYRİMENKUL YATIRIM A.Ş. Fatura Tipi: SATIS',
  'Fatura No: EVA2026000000019',
];

// TEST 4: Individual person buyer (TCKN)
const lines4 = [
  'e-Arşiv Fatura',
  'SAYIN',
  'Senaryo: EARSIVFATURA',
  'Fatura No: EVA2026000000021',
  'GÖKHAN YILMAZ',
  'TCKN: 12345678901',
];

console.log('Test 1 (Invoice #1):', extractAliciFromLines(lines1));
console.log('Test 2 (Invoice #2):', extractAliciFromLines(lines2));
console.log('Test 3 (Merged):', extractAliciFromLines(lines3));
console.log('Test 4 (Person):', extractAliciFromLines(lines4));
