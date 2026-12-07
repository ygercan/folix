import fs from 'fs/promises';
import * as pdfjsLib from 'pdfjs-dist';

function sanitizeFilename(name) {
  return name.replace(/[<>:"/\\|?*\n\r\t]/g, '_').replace(/\s+/g, ' ').trim();
}

function analyzePagesForDocuments(pageTexts, preset, namingTemplate) {
  const documents = [];
  let currentDoc = null;

  const faturaNoRegex = /\b([A-Z0-9]{3}20\d{11})\b/i;
  const aliciRegex = /(?:Sayın|Alıcı|Müşteri|Unvan|Sayin|Alici)[\s:]*([A-ZÇĞİÖŞÜa-zçğıöşü0-9\s.,&'-]+?)(?=\s+(?:VKN|TCKN|Vergi|Fatura|Tarih|Tel|Adres|\n|\r|$))/i;
  const dateRegex = /\b(\d{2}[./-]\d{2}[./-]\d{4})\b/;
  const vknRegex = /(?:VKN|TCKN|Vergi No|T\.C\.)[\s:]*([0-9]{10,11})\b/i;

  for (let i = 0; i < pageTexts.length; i++) {
    const page = pageTexts[i];
    const text = page.text;
    let isNewDocument = false;
    const values = {};

    const matchFatura = text.match(faturaNoRegex);
    if (matchFatura) {
      const fNo = matchFatura[1].toUpperCase();
      // Check if this fatura no is different from currentDoc's fatura no!
      if (!currentDoc || currentDoc.detectedValues.FATURA_NO !== fNo) {
        values['FATURA_NO'] = fNo;
        isNewDocument = true;
      }
    }

    const matchAlici = text.match(aliciRegex);
    if (matchAlici) {
      values['ALICI'] = sanitizeFilename(matchAlici[1].trim());
    }

    const matchDate = text.match(dateRegex);
    if (matchDate) {
      values['TARIH'] = matchDate[1].replace(/[./]/g, '-');
    }

    const matchVkn = text.match(vknRegex);
    if (matchVkn) {
      values['VKN'] = matchVkn[1];
    }

    if (i === 0) {
      isNewDocument = true;
    }

    if (isNewDocument) {
      if (currentDoc) {
        currentDoc.endPage = page.pageNumber - 1;
        currentDoc.pageCount = currentDoc.endPage - currentDoc.startPage + 1;
        documents.push(finalizeDoc(currentDoc, namingTemplate));
      }

      currentDoc = {
        documentIndex: documents.length + 1,
        startPage: page.pageNumber,
        endPage: page.pageNumber,
        pageCount: 1,
        detectedValues: values,
      };
    } else {
      if (currentDoc) {
        currentDoc.endPage = page.pageNumber;
        currentDoc.pageCount = (currentDoc.pageCount || 1) + 1;
        currentDoc.detectedValues = { ...currentDoc.detectedValues, ...values };
      }
    }
  }

  if (currentDoc) {
    currentDoc.endPage = pageTexts[pageTexts.length - 1].pageNumber;
    currentDoc.pageCount = currentDoc.endPage - currentDoc.startPage + 1;
    documents.push(finalizeDoc(currentDoc, namingTemplate));
  }

  return documents;
}

function finalizeDoc(doc, template) {
  let name = template;
  const tokens = {
    INDEX: String(doc.documentIndex),
    SAYFA_BASLANGIC: String(doc.startPage),
    SAYFA_BITIS: String(doc.endPage),
    SAYFA_SAYISI: String(doc.pageCount),
    ...doc.detectedValues,
  };

  for (const [key, val] of Object.entries(tokens)) {
    name = name.replace(new RegExp(`\\{${key}\\}`, 'gi'), val || '');
  }

  name = name.replace(/_+/g, '_').replace(/^_|_$/g, '').trim();
  if (!name.endsWith('.pdf')) name += '.pdf';
  return { ...doc, proposedFilename: name };
}

async function run() {
  const bytes = await fs.readFile('toplu_faturalar_ornek.pdf');
  const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  console.log('PDF yuklendi. Toplam sayfa:', pdfDoc.numPages);

  const pageTexts = [];
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it) => it.str).join(' ');
    console.log(`Page ${i} text: [${text}]`);
    pageTexts.push({ pageNumber: i, text });
  }

  const docs = analyzePagesForDocuments(pageTexts, 'fatura', '{FATURA_NO}_{ALICI}');
  console.log('\n--- TESPIT EDILEN BELGELER (SONUC) ---');
  docs.forEach((d) => {
    console.log(`[Fatura #${d.documentIndex}] Sayfa: ${d.startPage}-${d.endPage} (${d.pageCount} sayfa)`);
    console.log(`  Fatura No: ${d.detectedValues.FATURA_NO} | Alıcı: ${d.detectedValues.ALICI} | VKN: ${d.detectedValues.VKN}`);
    console.log(`  Oluşacak Dosya Adı: "${d.proposedFilename}"\n`);
  });
}

run().catch(console.error);
