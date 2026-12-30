#!/usr/bin/env node
/**
 * Build the NEUROVERSE submission presentation from the editable HTML source.
 *
 * Inputs
 *   deck.html + deck.css + assets/fonts/* + diagrams/*.svg + ../../screenshots/*.png
 *
 * Outputs (in submission/presentation/)
 *   NEUROVERSE_Submission_Presentation.pdf    vector PDF, 10 pages, 1600×900 px each
 *   NEUROVERSE_Submission_Presentation.pptx   10 slides (13.333×7.5 in), full-bleed
 *                                             renders + speaker notes + alt text
 *   source/renders/slide-01.png … slide-10.png  1600×900 preview renders
 *
 * Requirements
 *   Node.js 20+, `npm install` in this folder (playwright + pptxgenjs),
 *   and a Chromium browser for Playwright (`npx playwright install chromium`).
 *
 * Run from anywhere:  node submission/presentation/source/build.cjs
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const PptxGenJS = require('pptxgenjs');
const { DECK, SLIDES } = require('./content.cjs');

const SOURCE = __dirname;
const PRESENTATION = path.resolve(SOURCE, '..');
const DECK_URL = 'file:///' + path.join(SOURCE, 'deck.html').replace(/\\/g, '/');
const OUT_PPTX = path.join(PRESENTATION, 'NEUROVERSE_Submission_Presentation.pptx');
const OUT_PDF = path.join(PRESENTATION, 'NEUROVERSE_Submission_Presentation.pdf');
const PREVIEW_DIR = path.join(SOURCE, 'renders');
const PPTX_TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'nv-deck-pptx-'));

const SLIDE_W = 1600;
const SLIDE_H = 900;

async function prepare(page) {
  await page.goto(DECK_URL, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            }),
      ),
    );
  });
  await page.waitForTimeout(350);
}

async function main() {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  const browser = await chromium.launch();

  // 1 · Slide PNG renders for the PPTX (2560×1440, crisp at 192 DPI).
  const pptxPage = await browser.newPage({
    viewport: { width: SLIDE_W, height: SLIDE_H },
    deviceScaleFactor: 1.6,
  });
  await prepare(pptxPage);
  const pptxImages = [];
  const slideCount = SLIDES.length;
  for (let i = 0; i < slideCount; i += 1) {
    const n = String(i + 1).padStart(2, '0');
    const file = path.join(PPTX_TMP, `slide-${n}.png`);
    await pptxPage.locator('.slide').nth(i).screenshot({ path: file });
    pptxImages.push(file);
  }
  await pptxPage.close();

  // 2 · 1600×900 preview renders for review.
  const previewPage = await browser.newPage({
    viewport: { width: SLIDE_W, height: SLIDE_H },
    deviceScaleFactor: 1,
  });
  await prepare(previewPage);
  for (let i = 0; i < slideCount; i += 1) {
    const n = String(i + 1).padStart(2, '0');
    await previewPage.locator('.slide').nth(i).screenshot({ path: path.join(PREVIEW_DIR, `slide-${n}.png`) });
  }

  // 3 · Vector PDF (text selectable, fonts embedded, one slide per page).
  await previewPage.emulateMedia({ media: 'print' });
  await previewPage.pdf({
    path: OUT_PDF,
    width: `${SLIDE_W}px`,
    height: `${SLIDE_H}px`,
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
    preferCSSPageSize: true,
  });
  await previewPage.close();
  await browser.close();

  // 4 · PowerPoint deck: one full-bleed slide image per slide, plus editable
  //     speaker notes and alt text. (Full-bleed renders preserve the custom
  //     typography on machines without the fonts installed; the HTML source
  //     stays editable and rebuilds all three outputs.)
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 × 7.5 in
  pptx.author = DECK.author;
  pptx.company = DECK.company;
  pptx.title = DECK.title;
  pptx.subject = DECK.subject;
  pptx.lang = 'en-US';
  pptx.theme = { headFontFace: 'Georgia', bodyFontFace: 'Calibri', lang: 'en-US' };

  SLIDES.forEach((meta, i) => {
    const slide = pptx.addSlide();
    slide.background = { color: meta.bg };
    slide.addImage({
      path: pptxImages[i],
      x: 0,
      y: 0,
      w: 13.333333,
      h: 7.5,
      altText: meta.alt,
    });
    slide.addNotes(meta.notes);
  });

  await pptx.writeFile({ fileName: OUT_PPTX });

  // 5 · Summary.
  const kb = (f) => `${(fs.statSync(f).size / 1024).toFixed(0)} KB`;
  console.log('Built presentation:');
  console.log(`  ${path.basename(OUT_PDF)}  ${kb(OUT_PDF)}`);
  console.log(`  ${path.basename(OUT_PPTX)}  ${kb(OUT_PPTX)}`);
  console.log(`  ${slideCount} slides · preview renders in ${path.relative(process.cwd(), PREVIEW_DIR)}`);
  fs.rmSync(PPTX_TMP, { recursive: true, force: true });
}

main().catch((error) => {
  console.error(error);
  fs.rmSync(PPTX_TMP, { recursive: true, force: true });
  process.exit(1);
});
