import { BufferAttribute, BufferGeometry, LatheGeometry, SphereGeometry, Vector2 } from 'three';
import type { BrainRegionId } from '@/research/brainAnatomy';

/**
 * Procedural anatomical geometry for NEUROSCAPE.
 *
 * The shapes here are display geometry only. They are deterministic,
 * deliberately simplified, and do not use scan data or stereotaxic
 * coordinates. The main silhouette is one continuous folded cortical shell;
 * lobe triangles are labelled for selection, and subcortical structures keep
 * their curated region shapes from `src/research/brainAnatomy.ts`.
 */

export type CorticalRegionId = Extract<BrainRegionId, 'frontal' | 'parietal' | 'temporal' | 'occipital'>;

export const CORTICAL_REGION_IDS: readonly CorticalRegionId[] = [
  'frontal',
  'parietal',
  'temporal',
  'occipital',
];

const LOBE_BLEND_WIDTH = 0.07;

export interface CerebrumGeometryData {
  readonly geometry: BufferGeometry;
  /** Region label for each triangle, in geometry face order. */
  readonly faceRegions: readonly CorticalRegionId[];
}

export type CorticalHemisphere = 'left' | 'right' | 'midline';

/** Schematic hemisphere label for a display x coordinate (x > 0 right, x < 0 left). */
export function corticalHemisphereFor(x: number): CorticalHemisphere {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-9) return 'midline';
  return x < 0 ? 'left' : 'right';
}

export interface CorticalLobeSummary {
  readonly id: CorticalRegionId;
  readonly triangleCount: number;
  readonly leftTriangleCount: number;
  readonly rightTriangleCount: number;
  readonly midlineTriangleCount: number;
}

/** Count cortical shell triangles per lobe and schematic hemisphere. */
export function summarizeCorticalLobes(data: CerebrumGeometryData): CorticalLobeSummary[] {
  const position = data.geometry.getAttribute('position') as BufferAttribute;
  const index = data.geometry.getIndex();
  const counts = new Map<CorticalRegionId, { left: number; right: number; midline: number }>();
  for (const id of CORTICAL_REGION_IDS) counts.set(id, { left: 0, right: 0, midline: 0 });
  if (index) {
    for (let face = 0; face < index.count; face += 3) {
      const region = data.faceRegions[face / 3];
      if (!region) continue;
      const a = index.getX(face);
      const b = index.getX(face + 1);
      const c = index.getX(face + 2);
      const centroidX = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
      const bucket = counts.get(region)!;
      bucket[corticalHemisphereFor(centroidX)] += 1;
    }
  }
  return CORTICAL_REGION_IDS.map((id) => {
    const bucket = counts.get(id)!;
    return {
      id,
      triangleCount: bucket.left + bucket.right + bucket.midline,
      leftTriangleCount: bucket.left,
      rightTriangleCount: bucket.right,
      midlineTriangleCount: bucket.midline,
    };
  });
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function superellipsoid(
  x0: number,
  y0: number,
  z0: number,
  ax: number,
  ay: number,
  az: number,
  power: number,
): [number, number, number] {
  const norm = Math.pow(
    Math.pow(Math.abs(x0), power) + Math.pow(Math.abs(y0), power) + Math.pow(Math.abs(z0), power),
    1 / power,
  );
  const scale = 1 / Math.max(0.0001, norm);
  return [x0 * scale * ax, y0 * scale * ay, z0 * scale * az];
}

/**
 * Smooth schematic lobe weights (sum to 1) for a point on the cortical shell.
 * The boundaries follow the lateral, parieto-occipital, and central sulci in
 * simplified form; they are display coordinates, not a parcellation atlas.
 */
export function corticalLobeWeights(
  x: number,
  y: number,
  z: number,
): Readonly<Record<CorticalRegionId, number>> {
  const ax = Math.abs(x);
  const sylvianY = -0.2 - 0.155 * z;
  const temporal =
    smoothstep(sylvianY + LOBE_BLEND_WIDTH, sylvianY - LOBE_BLEND_WIDTH, y) *
    smoothstep(0.46, 0.6, ax) *
    smoothstep(-1.2, -1.06, z) *
    smoothstep(1.38, 1.24, z);

  const occipitalBoundary = -0.58 + 0.14 * y + 0.03 * ax;
  const occipitalRaw = smoothstep(
    occipitalBoundary + LOBE_BLEND_WIDTH,
    occipitalBoundary - LOBE_BLEND_WIDTH,
    z,
  );

  const centralZ = 0.2 - 0.2 * y;
  const frontalRaw = smoothstep(centralZ - LOBE_BLEND_WIDTH, centralZ + LOBE_BLEND_WIDTH, z);

  // Resolve overlaps in the same priority order as the schematic regions:
  // temporal, then occipital, then frontal versus parietal.
  const afterTemporal = 1 - temporal;
  const occipital = occipitalRaw * afterTemporal;
  const afterOccipital = afterTemporal - occipital;
  const frontal = frontalRaw * afterOccipital;
  const parietal = afterOccipital - frontal;
  return { frontal, parietal, temporal, occipital };
}

/**
 * Assign a triangle centroid to one of the four cortical lobes. The planes are
 * intentionally simple schematic boundaries, not anatomical parcellation.
 */
export function classifyCorticalRegion(x: number, y: number, z: number): CorticalRegionId {
  const weights = corticalLobeWeights(x, y, z);
  let best: CorticalRegionId = 'frontal';
  for (const id of CORTICAL_REGION_IDS) {
    if (weights[id] > weights[best]) best = id;
  }
  return best;
}

/** Build the unified folded cortical shell and label each triangle by lobe. */
export function buildCerebrumGeometry(): CerebrumGeometryData {
  const geometry = new SphereGeometry(1, 128, 88);
  const position = geometry.getAttribute('position') as BufferAttribute;

  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const rawX = position.getX(vertex);
    const rawY = position.getY(vertex);
    const rawZ = position.getZ(vertex);
    const length = Math.hypot(rawX, rawY, rawZ) || 1;
    const x0 = rawX / length;
    const y0 = rawY / length;
    const z0 = rawZ / length;
    const side = x0 >= 0 ? 1 : -1;
    const ax0 = Math.abs(x0);

    // A superellipsoid gives the cerebrum fuller frontoparietal and occipital
    // contours than a pure ellipsoid, without square corners.
    let [x, y, z] = superellipsoid(x0, y0, z0, 1.47, 1.0, 1.74, 2.45);

    // Narrow the frontal and occipital poles gently.
    const frontTaper = smoothstep(0.25, 1, z0);
    const backTaper = smoothstep(-0.35, -1, z0);
    x *= 1 - 0.11 * frontTaper - 0.06 * backTaper;
    y *= 1 - 0.07 * frontTaper - 0.05 * backTaper;
    if (y < 0) y *= 0.93;

    // Inferolateral temporal lobe bulge with an anterior temporal pole.
    const temporalBulge = Math.exp(
      -(
        ((ax0 - 0.82) / 0.28) ** 2 +
        ((y0 + 0.37) / 0.27) ** 2 +
        ((z0 - 0.2) / 0.36) ** 2
      ),
    );
    x += side * 0.16 * temporalBulge;
    y -= 0.045 * temporalBulge;
    z += 0.1 * temporalBulge;

    // Interhemispheric fissure along the dorsal midline.
    const medial = Math.exp(-((ax0 / 0.105) ** 2));
    x += side * 0.045 * medial;
    if (y0 > 0) y -= 0.06 * medial * smoothstep(0.05, 0.55, y0);

    // Smooth, deterministic gyral relief from a phase-warped gyroid field.
    // Unlike a single sine wave, the three coupled terms form meandering
    // ridges without horizontal banding. The tanh shaping rounds the crests
    // while keeping narrow sulcal valleys.
    const u = 12.5 * x0 + 2 * Math.sin(4.2 * z0 + 1.2 * y0);
    const v = 12.5 * y0 + 2 * Math.sin(4.2 * x0 + 1.2 * z0);
    const w = 12.5 * z0 + 2 * Math.sin(4.2 * y0 + 1.2 * x0);
    const gyroid =
      Math.sin(u) * Math.cos(v) + Math.sin(v) * Math.cos(w) + Math.sin(w) * Math.cos(u);
    // The zero-set of a gyroid is a continuous labyrinth of winding curves.
    // Raising the surface along that set produces gyri separated by sulci,
    // instead of isolated bumps or parallel stripes.
    const folded = 1 - 2 * smoothstep(0.08, 0.9, Math.abs(gyroid));

    // Major schematic sulci: lateral (Sylvian) fissure and central sulcus.
    const sylvianY0 = -0.2 - 0.27 * z0;
    const sylvian =
      Math.exp(-(((y0 - sylvianY0) / 0.065) ** 2)) *
      smoothstep(0.42, 0.68, ax0) *
      smoothstep(0.92, 0.55, z0) *
      smoothstep(-0.92, -0.55, z0);
    const centralZ0 = 0.22 - 0.2 * y0;
    const central =
      Math.exp(-(((z0 - centralZ0) / 0.058) ** 2)) *
      smoothstep(0.18, 0.42, ax0) *
      smoothstep(-0.05, 0.35, y0) *
      smoothstep(0.92, 0.55, z0);

    const displacement = 0.045 * folded - 0.12 * sylvian - 0.06 * central;
    x += x0 * displacement;
    y += y0 * displacement * 0.8;
    z += z0 * displacement;

    // Carve the interhemispheric fissure along the dorsal midline after the
    // gyral displacement so the two hemispheres read as separate halves from
    // superior and anterior views.
    const fissure = Math.exp(-((ax0 / 0.085) ** 2)) * smoothstep(-0.25, 0.3, y0);
    x += side * 0.05 * fissure;
    y -= 0.12 * fissure;

    position.setXYZ(vertex, x, y, z);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  const index = geometry.getIndex();
  if (!index) throw new Error('Cerebrum geometry must be indexed.');
  const faceRegions: CorticalRegionId[] = [];
  for (let face = 0; face < index.count; face += 3) {
    const a = index.getX(face);
    const b = index.getX(face + 1);
    const c = index.getX(face + 2);
    const cx = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
    const cy = (position.getY(a) + position.getY(b) + position.getY(c)) / 3;
    const cz = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    faceRegions.push(classifyCorticalRegion(cx, cy, cz));
  }

  return { geometry, faceRegions };
}

/**
 * Cerebellum: a flattened bilateral body with a midline vermian zone,
 * paravermal grooves, and horizontal folia. Local origin is the mesh centre;
 * the viewer positions it inferior and posterior to the occipital lobes.
 */
export function buildCerebellumGeometry(): BufferGeometry {
  const geometry = new SphereGeometry(1, 80, 56);
  const position = geometry.getAttribute('position') as BufferAttribute;

  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const rawX = position.getX(vertex);
    const rawY = position.getY(vertex);
    const rawZ = position.getZ(vertex);
    const length = Math.hypot(rawX, rawY, rawZ) || 1;
    const x0 = rawX / length;
    const y0 = rawY / length;
    const z0 = rawZ / length;
    const side = x0 >= 0 ? 1 : -1;
    const ax0 = Math.abs(x0);

    let [x, y, z] = superellipsoid(x0, y0, z0, 0.9, 0.35, 0.56, 2.3);
    const lateral = smoothstep(0.08, 0.55, ax0);
    x += side * 0.04 * lateral;
    y *= 0.82 + 0.18 * lateral;
    z *= 0.92 + 0.08 * lateral;
    if (y0 > 0.55) y -= 0.03 * (y0 - 0.55);

    const paravermal = Math.exp(-(((ax0 - 0.27) / 0.085) ** 2));
    const horizontalFissure = Math.exp(-(((y0 + 0.04) / 0.06) ** 2));
    const folia = Math.sin(16 * y0 + 1.2 * Math.sin(2.6 * z0 + 1.5 * side * ax0) + 0.5 * z0);
    const displacement = 0.0055 * folia - 0.012 * paravermal - 0.007 * horizontalFissure;
    x += x0 * displacement;
    y += y0 * displacement * 0.65;
    z += z0 * displacement;

    // A shallow midline cleft on the posterior surface separates the two
    // cerebellar hemispheres visually.
    const vermisCleft = Math.exp(-((ax0 / 0.1) ** 2)) * smoothstep(0.05, 0.65, -z0);
    z += 0.085 * vermisCleft;

    position.setXYZ(vertex, x, y, z);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/**
 * Brainstem: a lathed, tapered profile with a pons bulge and narrower medulla.
 * Local vertical extent is roughly -0.82 to +0.82; the viewer tilts and
 * positions it beneath the diencephalon.
 */
export function buildBrainstemGeometry(): BufferGeometry {
  const profile: [number, number][] = [
    [0.02, -1.0],
    [0.085, -0.97],
    [0.14, -0.87],
    [0.16, -0.72],
    [0.17, -0.52],
    [0.205, -0.35],
    [0.31, -0.2],
    [0.4, -0.06],
    [0.385, 0.08],
    [0.3, 0.2],
    [0.25, 0.34],
    [0.24, 0.5],
    [0.285, 0.7],
    [0.24, 0.88],
    [0.1, 0.97],
    [0.02, 1.0],
  ];
  const geometry = new LatheGeometry(
    profile.map(([radius, y]) => new Vector2(radius, y)),
    40,
  );
  geometry.scale(1.12, 0.8, 0.95);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
