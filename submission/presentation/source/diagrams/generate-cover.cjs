#!/usr/bin/env node
/**
 * Generates cover-connectome.svg: an original, deterministic editorial
 * illustration of a brain-shaped neural connectome for the NEUROVERSE deck.
 *
 * It is a schematic illustration, not anatomical or experimental data.
 * Run: node generate-cover.cjs
 */
const fs = require('fs');
const path = require('path');

const W = 760;
const H = 900;

// Deterministic PRNG (same mulberry32 family the application uses).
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
const rng = mulberry32(20261230);
const rand = (min, max) => min + (max - min) * rng();

// Brain side profile (facing left); schematic outline control points.
const OUTLINE = [
  [150, 420], [156, 350], [192, 280], [250, 220], [330, 180], [420, 160],
  [512, 170], [588, 206], [640, 262], [668, 336], [662, 404], [640, 448],
  [620, 486], [590, 522], [544, 538], [512, 552],
  [500, 594], [486, 634], [464, 654], [444, 646], [438, 610], [428, 574],
  [396, 556], [336, 562], [258, 554], [196, 518], [160, 468],
];

function closedCatmullRom(points, tension = 0.5) {
  const n = points.length;
  const p = (i) => points[(i + n) % n];
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const c1x = p1[0] + ((p2[0] - p0[0]) * tension) / 3;
    const c1y = p1[1] + ((p2[1] - p0[1]) * tension) / 3;
    const c2x = p2[0] - ((p3[0] - p1[0]) * tension) / 3;
    const c2y = p2[1] - ((p3[1] - p1[1]) * tension) / 3;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d} Z`;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function distToPolygon(x, y, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    if (d < best) best = d;
  }
  return best;
}

// Centroid and scaled contour copies for an editorial contour-line effect.
const cx = OUTLINE.reduce((s, p) => s + p[0], 0) / OUTLINE.length;
const cy = OUTLINE.reduce((s, p) => s + p[1], 0) / OUTLINE.length;
function scaledOutline(k, dx = 0, dy = 0) {
  return closedCatmullRom(OUTLINE.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * k + dy]));
}

const outlinePath = closedCatmullRom(OUTLINE);

// Sample nodes inside the outline (margin 16 px, minimum spacing 33 px).
const nodes = [];
const MARGIN = 15;
const MIN_SPACING = 31;
let attempts = 0;
while (nodes.length < 122 && attempts < 12000) {
  attempts += 1;
  const x = rand(146, 682);
  const y = rand(150, 680);
  if (!pointInPolygon(x, y, OUTLINE)) continue;
  if (distToPolygon(x, y, OUTLINE) < MARGIN) continue;
  if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < MIN_SPACING)) continue;
  nodes.push({ x, y, degree: 0 });
}

// Named anchor positions for hub nodes (nearest sampled node to each anchor).
const anchors = {
  frontal: [232, 372],
  motor: [344, 268],
  parietal: [478, 244],
  temporal: [286, 462],
  occipital: [604, 360],
  deep: [430, 390],
  cerebellum: [560, 498],
  brainstem: [462, 622],
};
const hubs = {};
const used = new Set();
const hubOrder = ['frontal', 'motor', 'parietal', 'temporal', 'occipital', 'deep', 'cerebellum', 'brainstem'];
for (const key of hubOrder) {
  const [ax, ay] = anchors[key];
  let best = null;
  let bestD = Infinity;
  for (const node of nodes) {
    if (used.has(node)) continue;
    const d = Math.hypot(node.x - ax, node.y - ay);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  if (best) {
    best.hub = key;
    used.add(best);
    hubs[key] = best;
  }
}

// Active signal pathway: frontal -> motor -> parietal -> occipital (orange).
const activeKeys = ['frontal', 'motor', 'parietal', 'occipital'];
const activeNodes = activeKeys.map((k) => hubs[k]).filter(Boolean);
const activePairs = new Set();
for (let i = 0; i < activeNodes.length - 1; i += 1) {
  activePairs.add(`${nodes.indexOf(activeNodes[i])}-${nodes.indexOf(activeNodes[i + 1])}`);
}

// Edges: each node to its nearest neighbours, deduplicated, max degree 4.
const edges = [];
const seen = new Set();
for (let i = 0; i < nodes.length; i += 1) {
  const a = nodes[i];
  const nearest = nodes
    .map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) }))
    .filter((e) => e.j !== i)
    .sort((e1, e2) => e1.d - e2.d);
  const take = a.hub ? 2 : 2;
  for (let k = 0; k < take; k += 1) {
    const j = nearest[k].j;
    if (nearest[k].d > 118) break;
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const b = nodes[j];
    if (a.degree >= 4 || b.degree >= 4) continue;
    a.degree += 1;
    b.degree += 1;
    edges.push({ a: i, b: j, d: nearest[k].d });
  }
}

// Render helpers.
const serif = (v) => (Math.round(v * 10) / 10).toString();
function curvedEdge(a, b, bend) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const nx = -(b.y - a.y);
  const ny = b.x - a.x;
  const len = Math.hypot(nx, ny) || 1;
  const cxp = mx + (nx / len) * bend;
  const cyp = my + (ny / len) * bend;
  return `M ${serif(a.x)} ${serif(a.y)} Q ${serif(cxp)} ${serif(cyp)} ${serif(b.x)} ${serif(b.y)}`;
}

function buildEdgesSvg() {
  const parts = [];
  // Active path first so grey edges draw over it lightly.
  for (const pair of activePairs) {
    const [i, j] = pair.split('-').map(Number);
    const d = curvedEdge(nodes[i], nodes[j], (i + j) % 2 ? 26 : -26);
    parts.push(`<path d="${d}" fill="none" stroke="#F0925C" stroke-opacity="0.14" stroke-width="7" stroke-linecap="round"/>`);
    parts.push(`<path d="${d}" fill="none" stroke="#F0925C" stroke-opacity="0.92" stroke-width="1.7" stroke-linecap="round"/>`);
  }
  for (const edge of edges) {
    const key = `${edge.a}-${edge.b}`;
    if (activePairs.has(key)) continue;
    const a = nodes[edge.a];
    const b = nodes[edge.b];
    const bend = rand(-0.34, 0.34) * edge.d;
    const d = curvedEdge(a, b, bend);
    const hasHub = Boolean(a.hub || b.hub);
    const strong = hasHub || rng() > 0.78;
    const stroke = hasHub ? '#7FA8A2' : '#EAE5D9';
    const opacity = hasHub ? rand(0.2, 0.36) : strong ? rand(0.14, 0.24) : rand(0.07, 0.14);
    const width = hasHub ? rand(0.9, 1.25) : strong ? 0.95 : 0.7;
    parts.push(
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="${opacity.toFixed(2)}" stroke-width="${width.toFixed(2)}" stroke-linecap="round"/>`,
    );
  }
  return parts.join('\n    ');
}

function buildNodesSvg() {
  const parts = [];
  for (const node of nodes) {
    if (node.hub && activeKeys.includes(node.hub)) continue;
    if (node.hub) {
      parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="13" fill="#7FA8A2" fill-opacity="0.09"/>`);
      parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="6.2" fill="#7FA8A2"/>`);
      parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="2.2" fill="#101A1F"/>`);
      continue;
    }
    const r = rand(1.1, 2.6);
    const hollow = rng() > 0.72 && r > 1.7;
    if (hollow) {
      parts.push(
        `<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="${r.toFixed(1)}" fill="none" stroke="#EAE5D9" stroke-opacity="0.55" stroke-width="0.8"/>`,
      );
    } else {
      parts.push(
        `<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="${r.toFixed(1)}" fill="#EAE5D9" fill-opacity="${rand(0.34, 0.72).toFixed(2)}"/>`,
      );
    }
  }
  // Active nodes with orange glow rings.
  for (const node of activeNodes) {
    parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="22" fill="#F0925C" fill-opacity="0.07"/>`);
    parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="12.5" fill="none" stroke="#F0925C" stroke-opacity="0.4" stroke-width="1"/>`);
    parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="5.6" fill="#F0925C"/>`);
    parts.push(`<circle cx="${serif(node.x)}" cy="${serif(node.y)}" r="1.9" fill="#101A1F"/>`);
  }
  return parts.join('\n    ');
}

// Small peripheral ticks (editorial registration marks) along the outer right edge.
function ticks() {
  const parts = [];
  for (let y = 190; y <= 700; y += 34) {
    parts.push(`<line x1="706" y1="${y}" x2="706" y2="${y + 9}" stroke="#EAE5D9" stroke-opacity="0.16" stroke-width="1"/>`);
  }
  return parts.join('\n    ');
}

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Schematic illustration of a brain-shaped neural connectome: nodes and curved connections in warm paper and jade on dark graphite, with one highlighted orange signal pathway.">
  <defs>
    <radialGradient id="glow" cx="50%" cy="48%" r="52%">
      <stop offset="0%" stop-color="#1D343B" stop-opacity="0.95"/>
      <stop offset="55%" stop-color="#15272D" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#101A1F" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <ellipse cx="430" cy="430" rx="380" ry="400" fill="url(#glow)"/>

  <!-- Peripheral registration ticks -->
  <g>
    ${ticks()}
  </g>

  <!-- Contour echoes of the outline -->
  <g fill="none" stroke="#EAE5D9" stroke-opacity="0.10" stroke-width="1">
    <path d="${scaledOutline(1.085)}"/>
    <path d="${scaledOutline(1.185)}" stroke-opacity="0.06"/>
  </g>
  <path d="${scaledOutline(1.3, 30, 0)}" fill="none" stroke="#7FA8A2" stroke-opacity="0.08" stroke-width="1" stroke-dasharray="1 7" stroke-linecap="round"/>

  <!-- Brain outline (schematic) -->
  <path d="${outlinePath}" fill="#101A1F" fill-opacity="0.35" stroke="#EAE5D9" stroke-opacity="0.42" stroke-width="1.35" stroke-linejoin="round"/>

  <!-- Connections -->
  <g>
    ${buildEdgesSvg()}
  </g>

  <!-- Nodes -->
  <g>
    ${buildNodesSvg()}
  </g>
</svg>
`;

fs.writeFileSync(path.join(__dirname, 'cover-connectome.svg'), svg, 'utf8');
console.log(`cover-connectome.svg written: ${nodes.length} nodes, ${edges.length} edges, ${activePairs.size} active links`);
