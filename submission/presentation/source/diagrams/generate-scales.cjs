#!/usr/bin/env node
/**
 * Generates four small editorial schematic illustrations for slide 2:
 *   scale-neuron.svg, scale-synapse.svg, scale-memory.svg, scale-cognition.svg
 *
 * These are labelled schematic illustrations (not experimental data), drawn
 * from the same model forms NEUROVERSE implements. Deterministic output.
 * Run: node generate-scales.cjs
 */
const fs = require('fs');
const path = require('path');

const INK = '#18252B';
const MUTED = '#56666C';
const LINE = 'rgba(24,37,43,0.22)';
const FAINT = 'rgba(24,37,43,0.12)';
const JADE = '#4C7872';
const JADE_SOFT = '#DDE6E2';
const ORANGE = '#D4703A';
const ORANGE_SOFT = '#F5E2D4';
const PAPER = '#F3F0E8';
const MONO = "font-family=\"'IBM Plex Mono', monospace\"";
const W = 332;
const H = 190;

const r2 = (v) => (Math.round(v * 10) / 10).toString();

// Embed IBM Plex Mono (SIL OFL) so the SVGs keep their typography when used
// standalone or through an <img> element.
const MONO_B64 = fs
  .readFileSync(path.join(__dirname, '..', 'assets', 'fonts', 'ibm-plex-mono-latin-500-normal.woff2'))
  .toString('base64');
const FONT_STYLE = `<style>@font-face { font-family: 'IBM Plex Mono'; font-weight: 500; src: url(data:font/woff2;base64,${MONO_B64}) format('woff2'); } text { font-weight: 500; }</style>`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(label, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">
  ${FONT_STYLE}
${body}
</svg>
`;
}

/* ------------------------------------------------------------------ */
/* 1 · NEURON — membrane trace + schematic neuron                      */
/* ------------------------------------------------------------------ */
function neuronSvg() {
  // LIF-like schematic trace: integrate, spike at threshold, reset, decay.
  const base = 72;
  const threshold = 27;
  const pts = [];
  let x = 14;
  pts.push([x, base]);
  for (let spike = 0; spike < 3; spike += 1) {
    const rise = 27;
    for (let i = 1; i <= 8; i += 1) {
      const t = i / 8;
      // Gentle convex integration toward threshold, then a short spike peak.
      pts.push([x + rise * t, base - (base - threshold) * Math.pow(t, 1.45) - 7 * t]);
    }
    x += rise;
    pts.push([x, base + 5]);
    const decay = 31;
    for (let i = 1; i <= 10; i += 1) {
      const t = i / 10;
      pts.push([x + decay * t, base + 5 * Math.exp(-4.2 * t)]);
    }
    x += decay;
    if (spike < 2) pts.push([x, base]);
  }
  pts.push([x + 40, base]);
  const trace = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${r2(p[0])} ${r2(p[1])}`).join(' ');
  const area = `${trace} L ${r2(pts[pts.length - 1][0])} ${base} L 14 ${base} Z`;

  return wrap(
    'Schematic illustration of a leaky integrate-and-fire neuron: an orange membrane-potential trace with three spikes crossing a dashed threshold, above a line drawing of a neuron with dendrites, soma, myelinated axon and terminals.',
    `  <defs>
    <clipPath id="n-clip"><rect x="0" y="0" width="${W}" height="92"/></clipPath>
  </defs>

  <!-- Membrane trace -->
  <g>
    <line x1="14" y1="${base}" x2="${W - 10}" y2="${base}" stroke="${FAINT}" stroke-width="1"/>
    <line x1="14" y1="${threshold}" x2="${W - 10}" y2="${threshold}" stroke="${JADE}" stroke-opacity="0.65" stroke-width="1" stroke-dasharray="3 4"/>
    <path d="${area}" fill="${ORANGE}" fill-opacity="0.09" clip-path="url(#n-clip)"/>
    <path d="${trace}" fill="none" stroke="${ORANGE}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>
    <text x="14" y="15" ${MONO} font-size="10" fill="${MUTED}" letter-spacing="1.2">V(t)</text>
    <text x="${W - 10}" y="${threshold - 6}" ${MONO} font-size="10" fill="${JADE}" text-anchor="end" letter-spacing="0.6">threshold</text>
    <text x="${W - 10}" y="${base + 14}" ${MONO} font-size="10" fill="${MUTED}" text-anchor="end" letter-spacing="0.6">time →</text>
  </g>

  <!-- Schematic neuron -->
  <g fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <!-- dendrites -->
    <path d="M62 146 C50 144 42 138 30 136 M36 137 C32 128 28 122 20 116 M28 135 C22 140 16 142 10 148"/>
    <path d="M63 138 C56 126 48 118 42 104 M48 113 C46 104 42 98 36 92 M50 116 C56 110 58 102 58 94"/>
    <path d="M72 133 C74 122 80 114 84 102 M80 114 C86 110 92 109 98 104"/>
    <path d="M63 154 C52 160 44 166 32 170 M40 164 C34 170 28 174 20 176"/>
    <!-- axon -->
    <path d="M91 146 C106 146 116 144 130 144 L206 144"/>
    <!-- terminals -->
    <path d="M206 144 C218 144 228 134 242 130 M206 144 L240 146 M206 144 C218 152 228 160 240 164"/>
  </g>
  <!-- myelin sheaths -->
  <g fill="${JADE_SOFT}" stroke="${JADE}" stroke-width="1.2">
    <rect x="112" y="137" width="26" height="14" rx="7"/>
    <rect x="146" y="137" width="26" height="14" rx="7"/>
    <rect x="180" y="137" width="20" height="14" rx="7"/>
  </g>
  <!-- soma -->
  <circle cx="74" cy="146" r="16" fill="${JADE_SOFT}" stroke="${INK}" stroke-width="1.6"/>
  <circle cx="74" cy="146" r="5" fill="${JADE}"/>
  <!-- terminal boutons -->
  <g fill="${ORANGE}">
    <circle cx="244" cy="129" r="3.2"/>
    <circle cx="242" cy="146" r="3.2"/>
    <circle cx="242" cy="165" r="3.2"/>
  </g>
  <g ${MONO} font-size="10" fill="${MUTED}" letter-spacing="1.2">
    <text x="10" y="185">DENDRITES</text>
    <text x="168" y="128" text-anchor="middle">AXON</text>
    <text x="248" y="185" text-anchor="middle">TERMINALS</text>
  </g>`,
  );
}

/* ------------------------------------------------------------------ */
/* 2 · SYNAPSE — spike-timing-dependent plasticity window              */
/* ------------------------------------------------------------------ */
function synapseSvg() {
  const x0 = 166;
  const y0 = 104;
  const amp = 56;
  const tauX = 38;
  const plus = [];
  const minus = [];
  for (let i = 0; i <= 36; i += 1) {
    const dx = i * 3.8;
    plus.push([x0 + dx, y0 - amp * Math.exp(-dx / tauX)]);
    minus.push([x0 - dx, y0 + amp * Math.exp(-dx / tauX)]);
  }
  const plusD = plus.map((p, i) => `${i === 0 ? 'M' : 'L'} ${r2(p[0])} ${r2(p[1])}`).join(' ');
  const minusD = minus
    .slice()
    .reverse()
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${r2(p[0])} ${r2(p[1])}`)
    .join(' ');
  const plusArea = `${plusD} L ${r2(plus[plus.length - 1][0])} ${y0} L ${x0} ${y0} Z`;
  const minusArea = `${minusD} L ${r2(minus[minus.length - 1][0])} ${y0} L ${x0} ${y0} Z`;

  return wrap(
    'Schematic illustration of a spike-timing-dependent plasticity window: an orange potentiation curve above the time axis for pre-before-post pairs, and a jade depression curve below the axis for post-before-pre pairs.',
    `  <!-- curves -->
  <path d="${plusArea}" fill="${ORANGE}" fill-opacity="0.10"/>
  <path d="${minusArea}" fill="${JADE}" fill-opacity="0.12"/>
  <path d="${plusD}" fill="none" stroke="${ORANGE}" stroke-width="2.4" stroke-linecap="round"/>
  <path d="${minusD}" fill="none" stroke="${JADE}" stroke-width="2.4" stroke-linecap="round"/>

  <!-- axes -->
  <line x1="24" y1="${y0}" x2="${W - 16}" y2="${y0}" stroke="${INK}" stroke-opacity="0.55" stroke-width="1.2"/>
  <line x1="${x0}" y1="30" x2="${x0}" y2="170" stroke="${INK}" stroke-opacity="0.55" stroke-width="1.2"/>
  <path d="M ${W - 16} ${y0} l -7 -3.6 v 7.2 Z" fill="${INK}" fill-opacity="0.55"/>
  <path d="M ${x0} 30 l -3.6 7 h 7.2 Z" fill="${INK}" fill-opacity="0.55"/>

  <g ${MONO} font-size="10" letter-spacing="0.7">
    <text x="${W - 18}" y="46" fill="${ORANGE}" text-anchor="end">pre → post</text>
    <text x="16" y="46" fill="${JADE}">post → pre</text>
    <text x="${W - 18}" y="${y0 + 19}" fill="${MUTED}" text-anchor="end">Δt</text>
    <text x="${x0 - 10}" y="44" fill="${MUTED}" text-anchor="end">Δw</text>
    <text x="16" y="184" fill="${MUTED}">Δw = ±A · exp(∓Δt / τ)</text>
  </g>`,
  );
}

/* ------------------------------------------------------------------ */
/* 3 · MEMORY — pattern, corrupted cue, recall                         */
/* ------------------------------------------------------------------ */
function memorySvg() {
  const pattern = [
    [1, 1, 0, 1, 1],
    [1, 0, 1, 0, 1],
    [0, 1, 1, 1, 0],
    [1, 0, 1, 0, 1],
    [1, 1, 0, 1, 1],
  ];
  const flipped = new Set(['0-1', '2-2', '4-3']);
  const cell = 13;
  const gap = 3;
  const gridW = 5 * cell + 4 * gap;

  function grid(ox, oy, mode) {
    const out = [];
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const on = pattern[r][c] === 1;
        const x = ox + c * (cell + gap);
        const y = oy + r * (cell + gap);
        const key = `${r}-${c}`;
        if (mode === 'cue') {
          if (flipped.has(key)) {
            out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${on ? PAPER : ORANGE_SOFT}" stroke="${ORANGE}" stroke-width="1.7"/>`);
          } else {
            out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${on ? INK : 'none'}" stroke="${on ? INK : LINE}" stroke-width="1"/>`);
          }
        } else if (mode === 'recall') {
          if (flipped.has(key)) {
            out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${JADE}"/>`);
          } else {
            out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${on ? INK : 'none'}" stroke="${on ? INK : LINE}" stroke-width="1"/>`);
          }
        } else {
          out.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${on ? INK : 'none'}" stroke="${on ? INK : LINE}" stroke-width="1"/>`);
        }
      }
    }
    return out.join('');
  }

  const xs = [12, 128, 244];
  const oy = 44;
  const midY = oy + 38;
  function arrow(x1, x2, label) {
    return `<g stroke="${MUTED}" stroke-width="1.2" fill="none">
      <line x1="${x1 + 3}" y1="${midY}" x2="${x2 - 8}" y2="${midY}"/>
      <path d="M ${x2 - 4} ${midY} l -6 -3.2 v 6.4 Z" fill="${MUTED}" stroke="none"/>
    </g>
    <text x="${(x1 + x2) / 2}" y="${midY + 17}" ${MONO} font-size="9.5" fill="${MUTED}" text-anchor="middle" letter-spacing="0.2">${label}</text>`;
  }

  return wrap(
    'Schematic illustration of associative memory recall: a stored 5 by 5 binary pattern, a cue with three flipped cells marked in orange, and the recalled pattern with those cells restored in jade.',
    `  <g ${MONO} font-size="10" fill="${MUTED}" letter-spacing="1">
    <text x="${xs[0]}" y="28">STORED</text>
    <text x="${xs[1]}" y="28">CUE · 3 FLIPS</text>
    <text x="${xs[2]}" y="28">RECALLED</text>
  </g>
  ${grid(xs[0], oy, 'stored')}
  ${grid(xs[1], oy, 'cue')}
  ${grid(xs[2], oy, 'recall')}
  ${arrow(xs[0] + gridW, xs[1], 'flip')}
  ${arrow(xs[1] + gridW, xs[2], 'recall')}
  <line x1="12" y1="142" x2="${W - 12}" y2="142" stroke="${FAINT}" stroke-width="1"/>
  <text x="166" y="160" ${MONO} font-size="10" fill="${MUTED}" text-anchor="middle">A corrupted cue settles back to the stored pattern.</text>
  <text x="12" y="182" ${MONO} font-size="10" fill="${MUTED}">w_ij = (1/N) · Σ x_i x_j</text>`,
  );
}

/* ------------------------------------------------------------------ */
/* 4 · COGNITION — drift diffusion trajectories to bounds              */
/* ------------------------------------------------------------------ */
function cognitionSvg() {
  const upper = 42;
  const lower = 152;
  const startX = 40;
  const mid = (upper + lower) / 2;
  const rng = mulberry32(2026);
  const paths = [];
  for (let p = 0; p < 8; p += 1) {
    let x = startX;
    let y = mid + (rng() - 0.5) * 4;
    const drift = p % 3 === 0 ? 0.4 : -0.42 - rng() * 0.3;
    const noise = 6.4 + rng() * 1.6;
    const pts = [[x, y]];
    let hit = null;
    while (x < 306) {
      x += 2.4;
      y += drift + (rng() - 0.5) * noise * 2;
      if (y <= upper) {
        y = upper;
        pts.push([x, y]);
        hit = 'upper';
        break;
      }
      if (y >= lower) {
        y = lower;
        pts.push([x, y]);
        hit = 'lower';
        break;
      }
      pts.push([x, y]);
    }
    paths.push({ pts, hit, idx: p });
  }
  const toD = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${r2(p[0])} ${r2(p[1])}`).join(' ');
  const faint = paths.filter((p) => p.idx !== 2).map((p) => `<path d="${toD(p.pts)}" fill="none" stroke="${INK}" stroke-opacity="0.24" stroke-width="1.1" stroke-linejoin="round"/>`).join('\n    ');
  const hero = paths[2];
  const heroEnd = hero.pts[hero.pts.length - 1];

  return wrap(
    'Schematic illustration of evidence accumulation: several noisy decision trajectories between two dashed bounds; one orange trajectory reaches the upper bound and a jade trajectory reaches the lower bound.',
    `  <!-- bounds -->
  <line x1="32" y1="${upper}" x2="312" y2="${upper}" stroke="${JADE}" stroke-width="1.3" stroke-dasharray="4 4"/>
  <line x1="32" y1="${lower}" x2="312" y2="${lower}" stroke="${JADE}" stroke-width="1.3" stroke-dasharray="4 4"/>
  <line x1="32" y1="24" x2="32" y2="166" stroke="${INK}" stroke-opacity="0.4" stroke-width="1"/>
  <line x1="32" y1="166" x2="316" y2="166" stroke="${INK}" stroke-opacity="0.4" stroke-width="1"/>
  <g ${MONO} font-size="10" fill="${JADE}" letter-spacing="0.6">
    <text x="310" y="${upper - 6}" text-anchor="end">+a</text>
    <text x="310" y="${lower + 13}" text-anchor="end">−a</text>
  </g>
  <g ${MONO} font-size="10" fill="${MUTED}">
    <text x="14" y="30">evidence</text>
    <text x="312" y="181" text-anchor="end">time →</text>
  </g>
  <circle cx="${startX}" cy="${mid}" r="2.6" fill="${INK}" fill-opacity="0.6"/>
  <!-- noisy trajectories -->
  <g>
    ${faint}
  </g>
  <path d="${toD(hero.pts)}" fill="none" stroke="${ORANGE}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="${r2(heroEnd[0])}" cy="${r2(heroEnd[1])}" r="4.6" fill="${ORANGE}"/>
  <text x="${r2(heroEnd[0]) - 8}" y="${upper - 6}" ${MONO} font-size="10" fill="${ORANGE}" text-anchor="end">decision</text>
  <text x="42" y="184" ${MONO} font-size="10" fill="${MUTED}">dx = v · dt + σ · dW</text>`,
  );
}

const dir = __dirname;
const files = {
  'scale-neuron.svg': neuronSvg(),
  'scale-synapse.svg': synapseSvg(),
  'scale-memory.svg': memorySvg(),
  'scale-cognition.svg': cognitionSvg(),
};
for (const [name, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(dir, name), svg, 'utf8');
  console.log('wrote', name, `${svg.length} bytes`);
}
