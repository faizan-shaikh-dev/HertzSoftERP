export const renderCertificatePdf = async (html) => {
  const puppeteerModule = await import('puppeteer');
  const browser = await puppeteerModule.default.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    const pdfHtml = String(html || '').replace(/@import\s+url\([^;]+\);?/gi, '');
    await page.setContent(pdfHtml, { waitUntil: 'load', timeout: 30000 });
    await page.emulateMediaType('print');
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 }
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
};
