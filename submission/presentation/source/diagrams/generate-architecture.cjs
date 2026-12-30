#!/usr/bin/env node
/**
 * Generates architecture-slide.svg — the presentation-scale architecture
 * diagram for slide 8. Its content is a faithful summary of the real
 * architecture documented in submission/ARCHITECTURE.md:
 *   UI (React/TypeScript/Router/Tailwind/Zustand) -> research adapters ->
 *   model registry -> pure engine, with a passive visualization layer and
 *   browser-local persistence.
 *
 * Fonts (IBM Plex Mono, DM Sans — SIL OFL) are embedded as base64 so the SVG
 * renders identically standalone, in an <img>, and inside the PDF.
 * Run: node generate-architecture.cjs
 */
const fs = require('fs');
const path = require('path');

const W = 1424;
const H = 452;

const C = {
  bg: '#101A1F',
  box: '#142228',
  boxStroke: '#2B3D43',
  engine: '#0C171C',
  engineStroke: '#3A5A56',
  chip: '#1A2B31',
  chipStroke: '#33474D',
  paper: '#EAE5D9',
  soft: '#C2CAC8',
  muted: '#92A2A3',
  jade: '#9CC0BA',
  jadeSoft: '#7FA8A2',
  orange: '#F0925C',
  orangeSoft: '#F4A877',
  line: '#293A40',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fontData(file) {
  return fs.readFileSync(path.join(__dirname, '..', 'assets', 'fonts', file)).toString('base64');
}
const style = `<style>
    @font-face { font-family: 'IBNV Mono'; font-weight: 500; src: url(data:font/woff2;base64,${fontData('ibm-plex-mono-latin-500-normal.woff2')}) format('woff2'); }
    @font-face { font-family: 'IBNV Mono'; font-weight: 600; src: url(data:font/woff2;base64,${fontData('ibm-plex-mono-latin-600-normal.woff2')}) format('woff2'); }
    @font-face { font-family: 'IBNV Sans'; font-weight: 400; src: url(data:font/woff2;base64,${fontData('dm-sans-latin-400-normal.woff2')}) format('woff2'); }
    @font-face { font-family: 'IBNV Sans'; font-weight: 600; src: url(data:font/woff2;base64,${fontData('dm-sans-latin-600-normal.woff2')}) format('woff2'); }
    .m { font-family: 'IBNV Mono', 'IBM Plex Mono', Consolas, monospace; font-weight: 500; }
    .m6 { font-family: 'IBNV Mono', 'IBM Plex Mono', Consolas, monospace; font-weight: 600; }
    .s { font-family: 'IBNV Sans', 'DM Sans', 'Segoe UI', sans-serif; font-weight: 400; }
    .s6 { font-family: 'IBNV Sans', 'DM Sans', 'Segoe UI', sans-serif; font-weight: 600; }
  </style>`;

const out = [];

function box(x, y, w, h, { fill = C.box, stroke = C.boxStroke, rx = 4, sw = 1.2 } = {}) {
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
}
function label(x, y, text, fill = C.orange, size = 12, weight = 'm6', spacing = 1.5) {
  out.push(`<text x="${x}" y="${y}" class="${weight}" font-size="${size}" fill="${fill}" letter-spacing="${spacing}">${esc(text)}</text>`);
}
function rightLabel(xRight, y, text, fill = C.muted, size = 12, spacing = 1.2) {
  out.push(`<text x="${xRight}" y="${y}" class="m" font-size="${size}" fill="${fill}" letter-spacing="${spacing}" text-anchor="end">${esc(text)}</text>`);
}
function body(x, y, text, { fill = C.soft, size = 14.5, weight = 's', spacing = 0 } = {}) {
  out.push(`<text x="${x}" y="${y}" class="${weight}" font-size="${size}" fill="${fill}" letter-spacing="${spacing}">${esc(text)}</text>`);
}
function arrowDown(x, y1, y2, color = C.orange) {
  out.push(`<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 - 6}" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`);
  out.push(`<path d="M ${x} ${y2} l -4.2 -7 h 8.4 Z" fill="${color}"/>`);
}
function arrowUp(x, y1, y2, color = C.orange) {
  out.push(`<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 + 6}" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`);
  out.push(`<path d="M ${x} ${y2} l -4.2 7 h 8.4 Z" fill="${color}"/>`);
}
function arrowRight(x1, x2, y, color = C.orange) {
  out.push(`<line x1="${x1}" y1="${y}" x2="${x2 - 6}" y2="${y}" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`);
  out.push(`<path d="M ${x2} ${y} l -7 -4.2 v 8.4 Z" fill="${color}"/>`);
}
function flowLabel(x, y, text) {
  out.push(`<text x="${x}" y="${y}" class="m" font-size="10" fill="${C.muted}" letter-spacing="1.1" text-anchor="start">${esc(text)}</text>`);
}

/* ---------------- 01 · Application & UI (full width) ---------------- */
box(0, 0, W, 84, { fill: '#182A30', stroke: '#3B555C' });
label(18, 27, '01', C.orange, 12.5);
label(42, 27, '· APPLICATION & UI', C.paper, 12.5);
body(18, 54, 'React 19 · TypeScript 7 · React Router 7 lazy routes · Tailwind CSS 4 · Zustand 5', { fill: C.paper, size: 15.5 });
body(18, 74, 'Public pages · 10 laboratory workspaces · DISCOVERY · NEUROGUIDE · shared scientific components', { fill: C.soft, size: 13.5 });
rightLabel(W - 18, 54, 'NO BACKEND · NO TELEMETRY · NO AI SERVICE', C.jade, 11.5, 1.4);
rightLabel(W - 18, 73, 'VITE 8 STATIC BUILD · 269 MODULES', C.muted, 11.5, 1.4);

/* ---------------- 02 · Research & experiments ---------------- */
box(0, 108, 640, 112);
label(18, 134, '02', C.orange, 12.5);
label(42, 134, '· RESEARCH & EXPERIMENTS', C.paper, 12.5);
body(18, 160, 'Typed adapters (one per model) · Parameter Lab 1D sweeps & 2D grids', { size: 14.5 });
body(18, 181, 'Comparison (same model ID + version) · A–K reports · research packages', { size: 14.5 });
body(18, 204, 'Adapters add no equations · schema v1 packages with hash + recompute · NEUROGUIDE', { fill: C.muted, size: 13 });

/* ---------------- 03 · Storage & provenance ---------------- */
box(660, 108, 400, 112);
label(678, 134, '03', C.orange, 12.5);
label(702, 134, '· STORAGE & PROVENANCE', C.paper, 12.5);
body(678, 160, 'Zustand stores · localStorage libraries', { size: 14 });
body(678, 181, 'Schema versions · caps · validated hydration', { size: 14 });
body(678, 204, 'Write failures: memory fallback · retry', { fill: C.muted, size: 13 });

/* ---------------- 04 · Model registry ---------------- */
box(0, 244, 1060, 52, { fill: '#14252B', stroke: '#35515A' });
label(18, 275, '04', C.orange, 12.5);
label(42, 275, '· MODEL REGISTRY', C.paper, 12.5);
body(246, 276, '10 registered models · model v1.0.0 · engine spec 0.2.0', { fill: C.paper, size: 14.5 });
rightLabel(1042, 275, 'PARAMETERS · VALIDATION · OUTPUTS · LIMITS · REFERENCES', C.muted, 10.5, 1.0);

/* ---------------- 05 · Pure scientific engine ---------------- */
box(0, 320, 1060, 132, { fill: C.engine, stroke: C.engineStroke, sw: 1.4 });
label(18, 347, '05', C.jade, 12.5);
label(42, 347, '· PURE SCIENTIFIC ENGINE', C.jade, 12.5);
rightLabel(1042, 347, 'NO REACT · NO DOM · PURE FUNCTIONS · EXPLICIT SEEDS', C.muted, 11, 1.2);

function chips(items, y) {
  let x = 18;
  for (const text of items) {
    const w = Math.round(text.length * 7.8 + 22);
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="28" rx="3" fill="${C.chip}" stroke="${C.chipStroke}" stroke-width="1"/>`);
    out.push(`<text x="${x + 11}" y="${y + 18.5}" class="m" font-size="13" fill="${C.paper}">${esc(text)}</text>`);
    x += w + 8;
  }
}
chips(['LIF neuron', 'STDP', 'Hopfield', 'ANN + backprop', 'Spiking network (LIF)', 'Rate vs timing', 'Drift diffusion', 'Basal ganglia'], 362);
chips(['General circuit engine', 'WAVES FFT · PSD · STFT', 'NEUROCHEM release–occupancy', 'Seeded mulberry32'], 398);

/* ---------------- Visualization (passive right column) ---------------- */
box(1084, 108, 340, 344, { fill: '#122026', stroke: '#2E474E' });
label(1104, 136, 'VISUALIZATION LAYER', C.orange, 12, 'm6', 1.5);
body(1104, 166, 'Draws. Never computes.', { fill: C.paper, size: 19.5, weight: 's6' });
body(1104, 196, 'Hand-built SVG plots · 2D canvas', { size: 14 });
body(1104, 217, 'Schematics · figure captions', { size: 14 });
body(1104, 238, 'Lazy Three.js + React Three Fiber', { size: 14 });
body(1104, 259, 'DOM navigator · WebGL fallback', { size: 14 });
out.push(`<line x1="1104" y1="282" x2="1404" y2="282" stroke="${C.line}" stroke-width="1"/>`);
label(1104, 306, 'DATA FLOW', C.jade, 11, 'm6', 1.3);
body(1104, 329, 'In: computed outputs + stored series', { fill: C.soft, size: 13.5 });
body(1104, 350, 'Out: figures · 3D schematic · controls', { fill: C.soft, size: 13.5 });
out.push(`<rect x="1104" y="374" width="300" height="58" rx="3" fill="#1A2E2C" stroke="#3E5E59" stroke-width="1"/>`);
body(1118, 396, 'Isolated in its own chunk: Three.js', { fill: C.jade, size: 13 });
body(1118, 416, 'loads only when a 3D view opens.', { fill: C.jade, size: 13 });

/* ---------------- Arrows & flow labels ---------------- */
// UI -> Research (calls)
arrowDown(300, 86, 106);
flowLabel(312, 101, 'CALLS VALIDATED OPERATIONS');
// UI -> Visualization (renders inside pages)
arrowDown(1254, 86, 106);
flowLabel(1266, 101, 'RENDERS VIEWS');
// Research <-> Storage (saved records)
arrowRight(642, 658, 160);
arrowRight(658, 642, 174);
// Storage -> Visualization (stored series)
arrowRight(1062, 1082, 196, C.jadeSoft);
// Research -> Registry
arrowDown(300, 222, 242);
flowLabel(312, 237, 'READS REGISTRY · RUNS REAL ENGINES');
// Registry -> Engine
arrowDown(300, 298, 318);
flowLabel(312, 313, 'DISPATCHES PURE CALLS');
// Engine -> Visualization (computed outputs)
arrowRight(1062, 1082, 400, C.orange);

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="NEUROVERSE architecture: the application and UI call typed research adapters, which read the model registry and dispatch pure engine functions; the engine's computed outputs flow to a passive visualization layer; research records are persisted in browser-local storage with provenance; there is no backend, telemetry or AI service.">
  ${style}
  ${out.join('\n  ')}
</svg>
`;

fs.writeFileSync(path.join(__dirname, 'architecture-slide.svg'), svg, 'utf8');
console.log('architecture-slide.svg written:', svg.length, 'bytes');
