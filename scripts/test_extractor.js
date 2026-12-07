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

function extractAliciFromLines(originalLines, customKeyword) {
  // 1. If custom keyword specified
  if (customKeyword && customKeyword.trim()) {
    const kwClean = cleanTurkish(customKeyword.trim());
    for (let i = 0; i < originalLines.length; i++) {
      const lineClean = cleanTurkish(originalLines[i]);
      const idx = lineClean.indexOf(kwClean);
      if (idx !== -1) {
        const origLine = originalLines[i];
        const after = origLine.substring(idx + customKeyword.trim().length).replace(/^[:\s-]+/, '').trim();
        if (after.length > 2) return cleanExtractedName(after);
        if (i + 1 < originalLines.length) return cleanExtractedName(originalLines[i + 1]);
      }
    }
  }

  // Common keywords in Turkish invoices (ordered longest/most specific first!)
  const keywords = [
    'sayin / to', 'sayin/to',
    'alici bilgileri', 'alici unvani', 'alici ünvanı', 'alici adi', 'alici',
    'musteri bilgileri', 'musteri unvani', 'musteri ünvanı', 'musteri adi', 'musteri',
    'cari unvani', 'cari ünvanı', 'cari unvan', 'cari adi', 'cari hesap', 'cari',
    'ticaret unvani', 'ticaret ünvanı', 'firma adi', 'sirket adi', 'kime',
    'sayin'
  ];

  for (let i = 0; i < originalLines.length; i++) {
    const lineClean = cleanTurkish(originalLines[i]);
    for (const kw of keywords) {
      const matchIdx = lineClean.indexOf(kw);
      if (matchIdx !== -1) {
        const origLine = originalLines[i];
        const after = origLine.substring(matchIdx + kw.length).replace(/^[:\s-]+/, '').trim();

        // If name is on same line
        if (after.length > 2 && !isStopword(cleanTurkish(after))) {
          return cleanExtractedName(after);
        }

        // If keyword is alone on the line, name is on next line
        if (i + 1 < originalLines.length) {
          const next = originalLines[i + 1].trim();
          if (next.length > 2 && !isStopword(cleanTurkish(next))) {
            return cleanExtractedName(next);
          }
        }
      }
    }
  }

  // Fallback: look for company suffixes in the text
  for (const line of originalLines) {
    if (/(?:A\.Ş\.|LTD\.\s*ŞTİ\.|ANONİM ŞİRKETİ|LİMİTED ŞİRKETİ|ŞTİ\.|A\.S\.|LTD\.|TİC\. VE SAN\.|HOLDİNG)/i.test(line)) {
      if (!/(?:fatura|e-arsiv|e-fatura|gib|portal)/i.test(line)) {
        return cleanExtractedName(line);
      }
    }
  }

  return null;
}

function isStopword(cleanStr) {
  return /^(vkn|tckn|vergi|tarih|adres|tel|sayfa|hizmet|toplam|odenecek|duzenleme)/.test(cleanStr);
}

function cleanExtractedName(name) {
  return name
    .replace(/(?:\s+VKN|\s+TCKN|\s+Vergi|\s+Tarih|\s+Tel|\s+Adres|\s+Web|\s+E-Posta)[\s:].*$/i, '')
    .replace(/[<>:"/\\|?*\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

const tests = [
  'e-Arşiv Fatura\nSAYIN\nACME TEKNOLOJİ TİCARET A.Ş.\nVKN: 1234567890',
  'e-Fatura\nALICI : BİLGE YAZILIM LTD. ŞTİ.\nVKN: 9876543210',
  'CARİ ÜNVANI: TRENDYOL PAZARYERİ A.Ş.\nVKN: 3333',
  'SAYIN: GÖKHAN YILMAZ\nTCKN: 11111111111',
  'Müşteri Bilgileri\nANADOLU ANONİM TÜRK SİGORTA ŞİRKETİ\nAdres: Maslak',
  'ALICI UNVANI : KÖRFEZ LOJİSTİK SANAYİ VE TİCARET LİMİTED ŞİRKETİ VKN: 4444',
  'SAYIN / TO\nVODAFONE TELEKOMÜNİKASYON A.Ş.\nİSTANBUL'
];

tests.forEach((t, i) => {
  const lines = t.split('\n');
  console.log(`Test ${i + 1}: [${extractAliciFromLines(lines)}]`);
});
