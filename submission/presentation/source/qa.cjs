#!/usr/bin/env node
/**
 * Layout self-check for the editable deck (deck.html).
 *
 * Checks that every font and image loads, that each slide is exactly 1600×900,
 * that no visible element extends outside its slide, that no element with
 * overflow:hidden is clipped, and that the page reports no errors or failed
 * requests. Writes 1600×900 renders to an output folder for review.
 *
 * Usage:  node qa.cjs [outputDir]
 * Exit code 0 = clean, 1 = at least one unexpected issue.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const DECK_URL = 'file:///' + path.join(__dirname, 'deck.html').replace(/\\/g, '/');
const OUT_DIR = process.argv[2] || path.join(os.tmpdir(), 'neuroverse-deck-qa');

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));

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
  await page.waitForTimeout(400);

  const info = await page.evaluate(() => {
    const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight} ${f.style}`);
    const badImages = [...document.querySelectorAll('img')]
      .filter((i) => !i.complete || i.naturalWidth === 0)
      .map((i) => i.getAttribute('src'));
    const slides = [];
    for (const slide of document.querySelectorAll('.slide')) {
      const sr = slide.getBoundingClientRect();
      const issues = [];
      // The cover art is intentionally taller than the slide and is clipped by
      // overflow:hidden (its generator sets the bleed on purpose).
      const hasBleedArt = Boolean(slide.querySelector('.cover-art'));
      if (slide.offsetWidth !== 1600 || slide.offsetHeight !== 900) issues.push(`slide size ${slide.offsetWidth}x${slide.offsetHeight}`);
      if (!hasBleedArt && (slide.scrollWidth > slide.clientWidth + 1 || slide.scrollHeight > slide.clientHeight + 1)) {
        issues.push(`slide scroll ${slide.scrollWidth}x${slide.scrollHeight} vs client ${slide.clientWidth}x${slide.clientHeight}`);
      }
      let checked = 0;
      for (const el of slide.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        checked += 1;
        const cls = String(el.getAttribute('class') || '');
        const bleed = /cover-art|cover-vignette/.test(cls) || Boolean(el.closest('.cover-art'));
        if (!bleed && (r.left < sr.left - 1.5 || r.top < sr.top - 1.5 || r.right > sr.right + 1.5 || r.bottom > sr.bottom + 1.5)) {
          const txt = (el.textContent || '').trim().slice(0, 40).replace(/\s+/g, ' ');
          issues.push(`OUT_OF_BOUNDS <${el.tagName.toLowerCase()} class="${cls}"> [${Math.round(r.left - sr.left)},${Math.round(r.top - sr.top)} -> ${Math.round(r.right - sr.left)},${Math.round(r.bottom - sr.top)}] "${txt}"`);
        }
        if (cs.overflowX === 'hidden' && el.tagName !== 'IMG' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
          issues.push(`CLIPPED-X <${el.tagName.toLowerCase()} class="${cls}"> scrollW ${el.scrollWidth} > clientW ${el.clientWidth}`);
        }
        if (cs.overflowY === 'hidden' && el.tagName !== 'IMG' && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1) {
          issues.push(`CLIPPED-Y <${el.tagName.toLowerCase()} class="${cls}"> scrollH ${el.scrollHeight} > clientH ${el.clientHeight}`);
        }
        if (cls.split(/\s+/).includes('fc') && el.scrollWidth > el.clientWidth + 1) {
          issues.push(`FOOTER_CENTER_OVERFLOW scrollW ${el.scrollWidth} > clientW ${el.clientWidth}`);
        }
      }
      slides.push({ id: slide.id, issues, checked });
    }
    return { loaded: [...new Set(loaded)], badImages, slides };
  });

  let failures = 0;
  console.log(`Fonts loaded: ${info.loaded.length}`);
  info.loaded.forEach((f) => console.log('   ' + f));
  console.log(`Bad images: ${info.badImages.length ? info.badImages.join(', ') : 'none'}`);
  failures += info.badImages.length;
  for (const s of info.slides) {
    console.log(`[${s.id}] elements=${s.checked} issues=${s.issues.length}`);
    s.issues.forEach((x) => console.log('   - ' + x));
    failures += s.issues.length;
  }
  console.log(`Page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  failures += errors.length;
  failures += info.slides.length === 10 ? 0 : 1;

  const slides = await page.$$('.slide');
  for (let i = 0; i < slides.length; i += 1) {
    const n = String(i + 1).padStart(2, '0');
    await slides[i].screenshot({ path: path.join(OUT_DIR, `slide-${n}.png`) });
  }
  await browser.close();
  console.log(`Rendered ${slides.length} slides to ${OUT_DIR}`);
  if (failures > 0) {
    console.error(`QA FAILED: ${failures} issue(s)`);
    process.exit(1);
  }
  console.log('QA PASSED');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
