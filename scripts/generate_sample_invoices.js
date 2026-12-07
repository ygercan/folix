import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fs from 'fs/promises';

async function createSampleInvoicesPdf() {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const invoices = [
    {
      no: 'GIB2024000001001',
      alici: 'ACME TEKNOLOJI A.S.',
      vkn: '1234567890',
      tarih: '12.10.2024',
      pages: 2, // 2-page invoice!
    },
    {
      no: 'GIB2024000001002',
      alici: 'BILGE YAZILIM LTD. STI.',
      vkn: '9876543210',
      tarih: '13.10.2024',
      pages: 1,
    },
    {
      no: 'EAR2024000009999',
      alici: 'DOGUS HOLDING A.S.',
      vkn: '5555444433',
      tarih: '14.10.2024',
      pages: 1,
    },
    {
      no: 'EAR2024000010000',
      alici: 'KORFEZ LOJISTIK SANAYI',
      vkn: '3332221110',
      tarih: '14.10.2024',
      pages: 1,
    },
  ];

  let overallPageNum = 1;

  for (const inv of invoices) {
    for (let p = 1; p <= inv.pages; p++) {
      const page = doc.addPage([595, 842]); // A4

      // Header Box
      page.drawRectangle({
        x: 40,
        y: 720,
        width: 515,
        height: 80,
        borderColor: rgb(0.8, 0.8, 0.8),
        borderWidth: 1,
        color: rgb(0.96, 0.96, 0.98),
      });

      page.drawText('e-ARSIV FATURA', {
        x: 60,
        y: 760,
        size: 18,
        font: fontBold,
        color: rgb(0.1, 0.2, 0.5),
      });

      page.drawText(`Fatura No: ${inv.no}`, {
        x: 320,
        y: 765,
        size: 13,
        font: fontBold,
        color: rgb(0.1, 0.1, 0.1),
      });

      page.drawText(`Fatura Tarihi: ${inv.tarih}`, {
        x: 320,
        y: 745,
        size: 10,
        font: fontReg,
        color: rgb(0.3, 0.3, 0.3),
      });

      page.drawText(`Sayfa: ${p} / ${inv.pages}`, {
        x: 320,
        y: 730,
        size: 10,
        font: fontReg,
        color: rgb(0.3, 0.3, 0.3),
      });

      // Recipient box
      page.drawRectangle({
        x: 40,
        y: 600,
        width: 515,
        height: 100,
        borderColor: rgb(0.85, 0.85, 0.85),
        borderWidth: 1,
      });

      page.drawText('Sayin: ' + inv.alici, {
        x: 60,
        y: 660,
        size: 12,
        font: fontBold,
        color: rgb(0.15, 0.15, 0.15),
      });

      page.drawText(`VKN: ${inv.vkn}`, {
        x: 60,
        y: 635,
        size: 11,
        font: fontReg,
        color: rgb(0.3, 0.3, 0.3),
      });

      page.drawText(`Vergi Dairesi: Maslak V.D. - Istanbul`, {
        x: 60,
        y: 615,
        size: 10,
        font: fontReg,
        color: rgb(0.4, 0.4, 0.4),
      });

      // Items table placeholder
      page.drawRectangle({
        x: 40,
        y: 200,
        width: 515,
        height: 380,
        borderColor: rgb(0.85, 0.85, 0.85),
        borderWidth: 1,
      });

      page.drawText(`Hizmet Kalemleri (Sayfa ${p})`, {
        x: 60,
        y: 550,
        size: 11,
        font: fontBold,
        color: rgb(0.2, 0.2, 0.2),
      });

      page.drawText(`Toplu fatura dosyasinda toplam ${overallPageNum}. sayfadasiniz.`, {
        x: 60,
        y: 520,
        size: 10,
        font: fontReg,
        color: rgb(0.5, 0.5, 0.5),
      });

      overallPageNum++;
    }
  }

  const pdfBytes = await doc.save();
  await fs.writeFile('toplu_faturalar_ornek.pdf', pdfBytes);
  console.log('toplu_faturalar_ornek.pdf olusturuldu!');
}

createSampleInvoicesPdf();
