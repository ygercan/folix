import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fs from 'fs/promises';

async function createSamplePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await doc.embedFont(StandardFonts.Helvetica);

  const colors = [
    { r: 0.95, g: 0.45, b: 0.1 },  // Orange
    { r: 0.2, g: 0.6, b: 0.9 },   // Blue
    { r: 0.2, g: 0.8, b: 0.4 },   // Green
    { r: 0.8, g: 0.2, b: 0.5 },   // Purple
    { r: 0.4, g: 0.4, b: 0.4 },   // Gray
  ];

  for (let i = 1; i <= 5; i++) {
    const page = doc.addPage([595, 842]); // A4
    const color = colors[i - 1];

    // Header banner
    page.drawRectangle({
      x: 0,
      y: 760,
      width: 595,
      height: 82,
      color: rgb(color.r, color.g, color.b),
    });

    page.drawText(`PDF MASTER - TEST BELGESI`, {
      x: 50,
      y: 795,
      size: 20,
      font,
      color: rgb(1, 1, 1),
    });

    page.drawText(`SAYFA ${i} / 5`, {
      x: 50,
      y: 650,
      size: 32,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });

    page.drawText(
      `Bu ornek sayfa, sayfa dondurme, siralama, bolme ve filigran testleri icin uretilmistir.`,
      {
        x: 50,
        y: 600,
        size: 13,
        font: regularFont,
        color: rgb(0.3, 0.3, 0.3),
      }
    );

    page.drawRectangle({
      x: 50,
      y: 200,
      width: 495,
      height: 350,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 1,
      color: rgb(0.98, 0.98, 0.98),
    });

    page.drawText(`Icerik Kutusu #${i}`, {
      x: 70,
      y: 510,
      size: 16,
      font,
      color: rgb(color.r, color.g, color.b),
    });
  }

  const pdfBytes = await doc.save();
  await fs.writeFile('ornek_test_belgesi.pdf', pdfBytes);
  console.log('ornek_test_belgesi.pdf basariyla olusturuldu!');
}

createSamplePdf();
