import { describe, expect, it } from 'vitest';
import {
  CORTICAL_REGION_IDS,
  buildBrainstemGeometry,
  buildCerebellumGeometry,
  buildCerebrumGeometry,
  classifyCorticalRegion,
  corticalLobeWeights,
} from '@/laboratories/neuroscape/brainGeometry';

function bounds(geometry: { computeBoundingBox: () => void; boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null }) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  return {
    width: box.max.x - box.min.x,
    height: box.max.y - box.min.y,
    depth: box.max.z - box.min.z,
  };
}

describe('NEUROSCAPE procedural brain geometry', () => {
  it('builds one continuous cortical shell with four labelled lobes', () => {
    const { geometry, faceRegions } = buildCerebrumGeometry();
    const index = geometry.getIndex();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    expect(index).not.toBeNull();
    expect(faceRegions).toHaveLength(index!.count / 3);
    expect(position.count).toBeGreaterThan(5000);
    expect(position.count).toBeLessThan(20000);
    expect(normal.count).toBe(position.count);

    for (let vertex = 0; vertex < position.count; vertex += 1) {
      expect(Number.isFinite(position.getX(vertex))).toBe(true);
      expect(Number.isFinite(position.getY(vertex))).toBe(true);
      expect(Number.isFinite(position.getZ(vertex))).toBe(true);
      expect(Number.isFinite(normal.getX(vertex))).toBe(true);
      expect(Number.isFinite(normal.getY(vertex))).toBe(true);
      expect(Number.isFinite(normal.getZ(vertex))).toBe(true);
    }

    const counts = Object.fromEntries(CORTICAL_REGION_IDS.map((id) => [id, 0])) as Record<string, number>;
    for (const region of faceRegions) counts[region] = (counts[region] ?? 0) + 1;
    for (const id of CORTICAL_REGION_IDS) {
      expect(counts[id], id).toBeGreaterThan(500);
    }

    const { width, height, depth } = bounds(geometry);
    expect(width).toBeGreaterThan(2.5);
    expect(width).toBeLessThan(3.4);
    expect(height).toBeGreaterThan(1.6);
    expect(height).toBeLessThan(2.4);
    expect(depth).toBeGreaterThan(3);
    expect(depth).toBeLessThan(4.1);
    geometry.dispose();
  });

  it('uses a smooth partition of cortical lobe weights consistent with click classification', () => {
    const samples: readonly [number, number, number, string][] = [
      [1.3, -0.6, 0.2, 'temporal'],
      [0, 0.5, -1.6, 'occipital'],
      [0.8, 0.7, 1.2, 'frontal'],
      [0.8, 0.9, -0.2, 'parietal'],
    ];
    for (const [x, y, z, expected] of samples) {
      const weights = corticalLobeWeights(x, y, z);
      const sum = CORTICAL_REGION_IDS.reduce((total, id) => total + weights[id], 0);
      expect(sum).toBeCloseTo(1, 10);
      for (const id of CORTICAL_REGION_IDS) {
        expect(weights[id]).toBeGreaterThanOrEqual(0);
        expect(weights[id]).toBeLessThanOrEqual(1);
      }
      expect(classifyCorticalRegion(x, y, z)).toBe(expected);
    }
    // Every grid sample stays on the simplex of lobe weights.
    for (const x of [-1, -0.4, 0, 0.5, 1.1]) {
      for (const y of [-0.7, -0.1, 0.5, 0.9]) {
        for (const z of [-1.4, -0.4, 0.3, 1.1]) {
          const weights = corticalLobeWeights(x, y, z);
          const sum = CORTICAL_REGION_IDS.reduce((total, id) => total + weights[id], 0);
          expect(sum).toBeCloseTo(1, 10);
        }
      }
    }
  });

  it('builds shaped cerebellum and brainstem meshes with finite geometry', () => {
    const cerebellum = buildCerebellumGeometry();
    const cerebellumSize = bounds(cerebellum);
    expect(cerebellum.getAttribute('position').count).toBeGreaterThan(2000);
    expect(cerebellumSize.width).toBeGreaterThan(1.4);
    expect(cerebellumSize.width).toBeLessThan(2.2);
    expect(cerebellumSize.height).toBeGreaterThan(0.5);
    expect(cerebellumSize.height).toBeLessThan(1);
    expect(cerebellumSize.depth).toBeGreaterThan(0.8);
    expect(cerebellumSize.depth).toBeLessThan(1.4);

    const brainstem = buildBrainstemGeometry();
    const brainstemSize = bounds(brainstem);
    expect(brainstem.getAttribute('position').count).toBeGreaterThan(500);
    expect(brainstemSize.width).toBeGreaterThan(0.5);
    expect(brainstemSize.width).toBeLessThan(1.1);
    expect(brainstemSize.height).toBeGreaterThan(1.3);
    expect(brainstemSize.height).toBeLessThan(1.9);
    expect(brainstemSize.depth).toBeGreaterThan(0.4);
    expect(brainstemSize.depth).toBeLessThan(1);

    cerebellum.dispose();
    brainstem.dispose();
  });
});
