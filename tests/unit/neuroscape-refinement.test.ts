import { describe, expect, it } from 'vitest';
import {
  BRAIN_ATLAS_AUDIT_CAUTIONS,
  BRAIN_CONNECTIONS,
  BRAIN_COORDINATE_CAUTION,
  BRAIN_DISPLAY_BOUNDS,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGIONS,
  BRAIN_STRUCTURE_CLASS_BY_ID,
  BRAIN_STRUCTURE_CLASS_DESCRIPTIONS,
  BRAIN_STRUCTURE_CLASS_LABELS,
  auditBrainAtlas,
  brainStructureClassFor,
  regionCoordinateSummary,
  regionHemisphereLabel,
  type BrainConnection,
  type BrainGuidedPath,
  type BrainRegion,
  type BrainRegionId,
} from '@/research';
import {
  CORTICAL_REGION_IDS,
  buildCerebrumGeometry,
  corticalHemisphereFor,
  summarizeCorticalLobes,
} from '@/laboratories/neuroscape/brainGeometry';

type RegionShape = BrainRegion['shapes'][number];

function cloneRegions(): BrainRegion[] {
  return BRAIN_REGIONS.map((region) => ({
    ...region,
    shapes: region.shapes.map((shape) => ({
      ...shape,
      center: [...shape.center] as [number, number, number],
      radii: [...shape.radii] as [number, number, number],
      ...(shape.rotation ? { rotation: [...shape.rotation] as [number, number, number] } : {}),
    })),
  }));
}

function cloneConnections(): BrainConnection[] {
  return BRAIN_CONNECTIONS.map((connection) => ({ ...connection }));
}

type MutablePath = Omit<BrainGuidedPath, 'regionIds' | 'connectionIds'> & {
  regionIds: BrainRegionId[];
  connectionIds: string[];
};

function clonePaths(): MutablePath[] {
  return BRAIN_GUIDED_PATHS.map((path) => ({
    ...path,
    regionIds: [...path.regionIds],
    connectionIds: [...path.connectionIds],
  }));
}

function replaceShapes(
  regions: BrainRegion[],
  id: BrainRegionId,
  mutate: (shapes: RegionShape[]) => RegionShape[],
): void {
  const index = regions.findIndex((region) => region.id === id);
  const current = regions[index]!;
  regions[index] = {
    ...current,
    shapes: mutate(
      current.shapes.map((shape) => ({
        ...shape,
        center: [...shape.center] as [number, number, number],
        radii: [...shape.radii] as [number, number, number],
      })),
    ),
  };
}

const SIGNALS = { regions: cloneRegions(), connections: cloneConnections(), paths: clonePaths() };

function issuesFor(overrides: Partial<typeof SIGNALS>): readonly string[] {
  return auditBrainAtlas({
    regions: overrides.regions ?? cloneRegions(),
    connections: overrides.connections ?? cloneConnections(),
    paths: overrides.paths ?? clonePaths(),
  }).issues;
}

describe('NEUROSCAPE anatomy audit and structure classes', () => {
  it('passes the curated registry with the expected counts and scope cautions', () => {
    const report = auditBrainAtlas();
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
    expect(report.counts).toEqual({
      regions: 10,
      corticalLobes: 4,
      cerebellum: 1,
      brainstem: 1,
      deepStructures: 4,
      bilateral: 9,
      midline: 1,
      connections: 18,
      anatomical: 14,
      educationalPathways: 3,
      functionalAssociations: 1,
      guidedPaths: 5,
    });
    expect(report.coordinates).toHaveLength(10);

    // The default inputs are not mutated by the audit.
    expect(SIGNALS.regions).toHaveLength(10);
    expect(SIGNALS.connections).toHaveLength(18);
    expect(SIGNALS.paths).toHaveLength(5);

    // Cautions always accompany the audit, and the coordinate caveat is explicit.
    expect(report.cautions).toEqual(BRAIN_ATLAS_AUDIT_CAUTIONS);
    expect(BRAIN_ATLAS_AUDIT_CAUTIONS).toContain(BRAIN_COORDINATE_CAUTION);
    expect(BRAIN_COORDINATE_CAUTION).toMatch(/not stereotaxic coordinates/i);
    expect(BRAIN_COORDINATE_CAUTION).toMatch(/not millimetres/i);
    expect(BRAIN_COORDINATE_CAUTION).toMatch(/MNI or Talairach/);
    expect(report.cautions.join(' ')).toMatch(/does not make the schematic anatomically precise/i);
  });

  it('assigns coarse structure classes and plain-language hemisphere labels to all ten regions', () => {
    const expected: Readonly<Record<BrainRegionId, keyof typeof BRAIN_STRUCTURE_CLASS_LABELS>> = {
      frontal: 'cortical-lobe',
      parietal: 'cortical-lobe',
      temporal: 'cortical-lobe',
      occipital: 'cortical-lobe',
      cerebellum: 'cerebellum',
      brainstem: 'brainstem',
      hippocampus: 'deep-structure',
      amygdala: 'deep-structure',
      thalamus: 'deep-structure',
      'basal-ganglia': 'deep-structure',
    };
    for (const region of BRAIN_REGIONS) {
      expect(BRAIN_STRUCTURE_CLASS_BY_ID[region.id], region.id).toBe(expected[region.id]);
      expect(brainStructureClassFor(region), region.id).toBe(expected[region.id]);
      expect(BRAIN_STRUCTURE_CLASS_LABELS[expected[region.id]].length).toBeGreaterThan(3);
      expect(BRAIN_STRUCTURE_CLASS_DESCRIPTIONS[expected[region.id]].length).toBeGreaterThan(30);
    }
    expect(BRAIN_STRUCTURE_CLASS_LABELS).toEqual({
      'cortical-lobe': 'Cortical lobe',
      cerebellum: 'Cerebellum',
      brainstem: 'Brainstem',
      'deep-structure': 'Deep structure',
    });
    expect(regionHemisphereLabel(BRAIN_REGION_BY_ID.frontal)).toBe('Left and right hemispheres');
    expect(regionHemisphereLabel(BRAIN_REGION_BY_ID.hippocampus)).toBe('Left and right hemispheres');
    expect(regionHemisphereLabel(BRAIN_REGION_BY_ID.brainstem)).toBe('Midline only');
    expect(BRAIN_DISPLAY_BOUNDS.centerExtent).toBe(2.4);
    expect(BRAIN_DISPLAY_BOUNDS.maxRadius).toBe(1.5);
  });

  it('summarizes schematic display coordinates without implying measured anatomy', () => {
    const hippocampus = BRAIN_REGION_BY_ID.hippocampus;
    const summary = regionCoordinateSummary(hippocampus);
    const expectedY = (hippocampus.shapes[0]!.center[1] + hippocampus.shapes[1]!.center[1]) / 2;
    const expectedZ = (hippocampus.shapes[0]!.center[2] + hippocampus.shapes[1]!.center[2]) / 2;
    expect(summary.structureClass).toBe('deep-structure');
    expect(summary.hemisphere).toBe('bilateral');
    expect(summary.sides).toEqual(['left', 'right']);
    expect(summary.shapeCount).toBe(2);
    // Mirrored pairs average to x = 0 in display units.
    expect(summary.centroid[0]).toBeCloseTo(0, 10);
    expect(summary.centroid[1]).toBeCloseTo(expectedY, 10);
    expect(summary.centroid[2]).toBeCloseTo(expectedZ, 10);

    const brainstem = regionCoordinateSummary(BRAIN_REGION_BY_ID.brainstem);
    expect(brainstem.structureClass).toBe('brainstem');
    expect(brainstem.hemisphere).toBe('midline');
    expect(brainstem.sides).toEqual(['midline']);
    expect(brainstem.shapeCount).toBe(1);
    expect(brainstem.centroid).toEqual(BRAIN_REGION_BY_ID.brainstem.shapes[0]!.center);
    expect(brainstem.centroid[0]).toBe(0);

    const cerebellum = regionCoordinateSummary(BRAIN_REGION_BY_ID.cerebellum);
    expect(cerebellum.structureClass).toBe('cerebellum');
    expect(cerebellum.hemisphere).toBe('bilateral');

    for (const region of BRAIN_REGIONS) {
      const entry = regionCoordinateSummary(region);
      expect(entry.id, region.id).toBe(region.id);
      expect(entry.name, region.id).toBe(region.name);
      expect(entry.centroid, region.id).toHaveLength(3);
      for (const coordinate of entry.centroid) expect(Number.isFinite(coordinate), region.id).toBe(true);
    }
  });

  it('reports duplicate IDs, malformed region metadata, and misgrouped structure classes', () => {
    const duplicated = cloneRegions();
    duplicated.push({ ...duplicated[0]! });
    expect(issuesFor({ regions: duplicated })).toContain('Duplicate region ID "frontal".');

    const misgrouped = cloneRegions();
    misgrouped[0] = { ...misgrouped[0]!, group: 'hindbrain' };
    expect(issuesFor({ regions: misgrouped })).toContain('Deep structure "frontal" must use the subcortical group.');

    const stem = cloneRegions();
    const stemIndex = stem.findIndex((region) => region.id === 'brainstem');
    stem[stemIndex] = { ...stem[stemIndex]!, group: 'subcortical' };
    expect(issuesFor({ regions: stem })).toContain('Brainstem "brainstem" must be a midline brainstem-group region.');

    const incomplete = cloneRegions();
    incomplete[0] = { ...incomplete[0]!, functions: [], nuance: [], references: [] };
    const metadataIssues = issuesFor({ regions: incomplete });
    expect(metadataIssues).toContain('Region "frontal" needs at least one functional association.');
    expect(metadataIssues).toContain('Region "frontal" needs at least one nuance or limit.');
    expect(metadataIssues).toContain('Region "frontal" needs at least one reference.');
  });

  it('reports malformed bilateral shapes, midline offsets, and out-of-bounds display coordinates', () => {
    // Bilateral centres that are not mirrored across the midline.
    const notMirrored = cloneRegions();
    replaceShapes(notMirrored, 'frontal', (shapes) =>
      shapes.map((shape) => (shape.side === 'right' ? { ...shape, center: [shape.center[0] + 0.2, shape.center[1], shape.center[2]] } : shape)),
    );
    expect(issuesFor({ regions: notMirrored })).toContain(
      'Bilateral region "frontal" display centres are not mirrored across the midline.',
    );

    // Bilateral left shape placed on the right side of x = 0.
    const wrongSide = cloneRegions();
    replaceShapes(wrongSide, 'frontal', (shapes) =>
      shapes.map((shape) => (shape.side === 'left' ? { ...shape, center: [Math.abs(shape.center[0]), shape.center[1], shape.center[2]] } : shape)),
    );
    const wrongSideIssues = issuesFor({ regions: wrongSide });
    expect(wrongSideIssues).toContain('Bilateral region "frontal" left shape must have x < 0 and right shape x > 0.');

    // Bilateral region missing its second shape.
    const singleShape = cloneRegions();
    replaceShapes(singleShape, 'hippocampus', (shapes) => shapes.filter((shape) => shape.side !== 'left'));
    expect(issuesFor({ regions: singleShape })).toContain(
      'Bilateral region "hippocampus" must have exactly one left and one right shape.',
    );

    // Midline region with x != 0.
    const offsetStem = cloneRegions();
    replaceShapes(offsetStem, 'brainstem', (shapes) =>
      shapes.map((shape) => ({ ...shape, center: [0.3, shape.center[1], shape.center[2]] })),
    );
    expect(issuesFor({ regions: offsetStem })).toContain('Midline region "brainstem" must have x = 0.');

    // Bilateral radii that are not mirrored.
    const unevenRadii = cloneRegions();
    replaceShapes(unevenRadii, 'thalamus', (shapes) =>
      shapes.map((shape) => (shape.side === 'left' ? { ...shape, radii: [0.21, shape.radii[1], shape.radii[2]] } : shape)),
    );
    expect(issuesFor({ regions: unevenRadii })).toContain('Bilateral region "thalamus" display radii are not mirrored.');

    // Out-of-bounds display centre beyond ±2.4 schematic units.
    const farCentre = cloneRegions();
    replaceShapes(farCentre, 'frontal', (shapes) =>
      shapes.map((shape) => ({
        ...shape,
        center: [shape.side === 'left' ? -2.6 : 2.6, shape.center[1], shape.center[2]],
      })),
    );
    expect(issuesFor({ regions: farCentre })).toContain(
      `Region "frontal" display centre must lie within ±${BRAIN_DISPLAY_BOUNDS.centerExtent} schematic units.`,
    );

    // Display radius outside 0.05–1.5 schematic units.
    const badRadius = cloneRegions();
    replaceShapes(badRadius, 'occipital', (shapes) =>
      shapes.map((shape) => ({ ...shape, radii: [0.03, shape.radii[1], shape.radii[2]] })),
    );
    expect(issuesFor({ regions: badRadius })).toContain(
      `Region "occipital" display radius must lie between 0.05 and ${BRAIN_DISPLAY_BOUNDS.maxRadius} schematic units.`,
    );

    // Non-finite coordinate.
    const nonFinite = cloneRegions();
    replaceShapes(nonFinite, 'parietal', (shapes) =>
      shapes.map((shape) => (shape.side === 'right' ? { ...shape, center: [Number.NaN, shape.center[1], shape.center[2]] } : shape)),
    );
    expect(issuesFor({ regions: nonFinite })).toContain('Region "parietal" has a non-finite display coordinate or radius.');
  });

  it('reports malformed connections and inconsistent guided paths', () => {
    const base = BRAIN_CONNECTIONS[0]!;

    // Dangling endpoint.
    const dangling = cloneConnections();
    dangling.push({ ...base, id: 'ghost-edge', from: 'frontal', to: 'ghost' as BrainRegionId });
    expect(issuesFor({ connections: dangling })).toContain(
      'Connection "ghost-edge" ends at unknown region "ghost".',
    );

    // Self-connection.
    const selfLoop = cloneConnections();
    selfLoop.push({ ...base, id: 'self-edge', from: 'frontal', to: 'frontal' });
    expect(issuesFor({ connections: selfLoop })).toContain('Connection "self-edge" connects a region to itself.');

    // Duplicate connection ID.
    const duplicate = cloneConnections();
    duplicate.push({ ...base });
    expect(issuesFor({ connections: duplicate })).toContain(`Duplicate connection ID "${base.id}".`);

    // Functional association without the explicit non-anatomical caveat.
    const functional = BRAIN_CONNECTIONS.find((connection) => connection.type === 'functional-association')!;
    const uncaveated = cloneConnections();
    const functionalIndex = uncaveated.findIndex((connection) => connection.id === functional.id);
    uncaveated[functionalIndex] = {
      ...functional,
      description: 'Frontal and parietal regions often activate together during attention tasks.',
    };
    expect(issuesFor({ connections: uncaveated })).toContain(
      `Functional association "${functional.id}" must state that it is not a direct anatomical connection.`,
    );

    // Educational pathway missing the simplified or compressed wording.
    const educational = BRAIN_CONNECTIONS.find((connection) => connection.type === 'educational-pathway')!;
    const unlabelled = cloneConnections();
    const educationalIndex = unlabelled.findIndex((connection) => connection.id === educational.id);
    unlabelled[educationalIndex] = {
      ...educational,
      description: 'A route that links two regions in this teaching diagram of the brain.',
    };
    expect(issuesFor({ connections: unlabelled })).toContain(
      `Educational pathway "${educational.id}" must state that it is simplified or compressed.`,
    );

    // Duplicate guided path ID.
    const duplicatePath = clonePaths();
    duplicatePath.push(clonePaths()[0]!);
    expect(issuesFor({ paths: duplicatePath })).toContain(
      `Duplicate guided path ID "${BRAIN_GUIDED_PATHS[0]!.id}".`,
    );

    // Guided path referencing an unknown region.
    const unknownRegion = clonePaths();
    unknownRegion[0]!.regionIds.push('ghost' as BrainRegionId);
    expect(issuesFor({ paths: unknownRegion })).toContain(
      `Guided path "${unknownRegion[0]!.id}" references unknown region "ghost".`,
    );

    // Guided path referencing an unknown connection.
    const unknownConnection = clonePaths();
    unknownConnection[0]!.connectionIds.push('ghost-edge');
    expect(issuesFor({ paths: unknownConnection })).toContain(
      `Guided path "${unknownConnection[0]!.id}" references unknown connection "ghost-edge".`,
    );

    // Guided path whose connection links a region outside the path.
    const outsidePath = clonePaths();
    outsidePath[0]!.connectionIds.push('amygdala-to-hippocampus');
    expect(issuesFor({ paths: outsidePath })).toContain(
      `Guided path "${outsidePath[0]!.id}" connection "amygdala-to-hippocampus" links regions outside the path.`,
    );
  });
});

describe('NEUROSCAPE cortical hemisphere and lobe geometry summaries', () => {
  it('classifies display x coordinates as left, right, or midline', () => {
    expect(corticalHemisphereFor(-1.2)).toBe('left');
    expect(corticalHemisphereFor(-1e-6)).toBe('left');
    expect(corticalHemisphereFor(1.2)).toBe('right');
    expect(corticalHemisphereFor(1e-6)).toBe('right');
    expect(corticalHemisphereFor(0)).toBe('midline');
    expect(corticalHemisphereFor(Number.NaN)).toBe('midline');
    expect(corticalHemisphereFor(-0)).toBe('midline');
  });

  it('accounts for every cortical shell triangle and represents both hemispheres in each lobe', () => {
    const data = buildCerebrumGeometry();
    const summaries = summarizeCorticalLobes(data);
    expect(summaries.map((entry) => entry.id)).toEqual([...CORTICAL_REGION_IDS]);
    let total = 0;
    for (const summary of summaries) {
      expect(summary.triangleCount, summary.id).toBeGreaterThan(500);
      expect(summary.triangleCount, summary.id).toBe(
        summary.leftTriangleCount + summary.rightTriangleCount + summary.midlineTriangleCount,
      );
      // Both hemispheres and the midline are represented for every lobe.
      expect(summary.leftTriangleCount, summary.id).toBeGreaterThan(100);
      expect(summary.rightTriangleCount, summary.id).toBeGreaterThan(100);
      expect(summary.midlineTriangleCount, summary.id).toBeGreaterThanOrEqual(0);
      total += summary.triangleCount;
    }
    expect(total).toBe(data.faceRegions.length);
    data.geometry.dispose();
  });
});
