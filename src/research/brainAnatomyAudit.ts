/**
 * NEUROSCAPE — structural, connection, and display-coordinate audit.
 *
 * These checks only verify the internal consistency and stated limits of the
 * curated schematic data. They do not validate anatomy against a stereotaxic
 * atlas, a scan, or a connectome. Display coordinates are arbitrary schematic
 * units, not millimetres and not MNI/Talairach coordinates.
 */
import {
  BRAIN_CONNECTIONS,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGIONS,
  type BrainConnection,
  type BrainConnectionType,
  type BrainGuidedPath,
  type BrainRegion,
  type BrainRegionId,
} from './brainAnatomy';

export type BrainStructureClass = 'cortical-lobe' | 'cerebellum' | 'brainstem' | 'deep-structure';

export const BRAIN_STRUCTURE_CLASS_LABELS: Readonly<Record<BrainStructureClass, string>> = {
  'cortical-lobe': 'Cortical lobe',
  cerebellum: 'Cerebellum',
  brainstem: 'Brainstem',
  'deep-structure': 'Deep structure',
};

export const BRAIN_STRUCTURE_CLASS_DESCRIPTIONS: Readonly<Record<BrainStructureClass, string>> = {
  'cortical-lobe': 'One of four schematic lobes mapped onto the unified folded cortical shell.',
  cerebellum: 'Separate folded hindbrain mesh positioned inferior and posterior to the occipital lobes, with bilateral hemispheres and a midline vermis.',
  brainstem: 'Separate tapered midline stalk mesh beneath the diencephalon, including a pons bulge and narrower medulla.',
  'deep-structure': 'Coarse bilateral display volume inside the cerebrum, revealed when the cortical shell fades on selection.',
};

/** Display-only bounds for schematic centres and radii (not anatomical limits). */
export const BRAIN_DISPLAY_BOUNDS = {
  centerExtent: 2.4,
  maxRadius: 1.5,
} as const;

export const BRAIN_COORDINATE_CAUTION =
  'Shape centres and radii are display parameters in schematic units chosen for a readable teaching diagram. They are not stereotaxic coordinates, not millimetres, not MNI or Talairach space, and not measurements from any brain.';

/** Coarse structure class used by the viewer and fallback descriptions. */
export function brainStructureClassFor(region: BrainRegion): BrainStructureClass {
  if (region.group === 'cerebral-cortex') return 'cortical-lobe';
  if (region.id === 'cerebellum') return 'cerebellum';
  if (region.group === 'brainstem' || region.id === 'brainstem') return 'brainstem';
  return 'deep-structure';
}

export const BRAIN_STRUCTURE_CLASS_BY_ID: Readonly<Record<BrainRegionId, BrainStructureClass>> =
  Object.fromEntries(BRAIN_REGIONS.map((region) => [region.id, brainStructureClassFor(region)])) as Record<
    BrainRegionId,
    BrainStructureClass
  >;

export interface RegionCoordinateSummary {
  readonly id: BrainRegionId;
  readonly name: string;
  readonly structureClass: BrainStructureClass;
  readonly hemisphere: 'bilateral' | 'midline';
  readonly sides: readonly ('left' | 'right' | 'midline')[];
  /** Mean of the stored shape centres; zero on x for mirrored bilateral pairs. */
  readonly centroid: readonly [number, number, number];
  readonly shapeCount: number;
}

/** Plain-language hemisphere representation for a region. */
export function regionHemisphereLabel(region: Pick<BrainRegion, 'bilateral'>): string {
  return region.bilateral ? 'Left and right hemispheres' : 'Midline only';
}

/** Summarize the display representation of one region without implying real coordinates. */
export function regionCoordinateSummary(region: BrainRegion): RegionCoordinateSummary {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const shape of region.shapes) {
    x += shape.center[0];
    y += shape.center[1];
    z += shape.center[2];
  }
  const count = Math.max(1, region.shapes.length);
  return {
    id: region.id,
    name: region.name,
    structureClass: brainStructureClassFor(region),
    hemisphere: region.bilateral ? 'bilateral' : 'midline',
    sides: region.shapes.map((shape) => shape.side),
    centroid: [x / count, y / count, z / count],
    shapeCount: region.shapes.length,
  };
}

export interface BrainAtlasAuditCounts {
  readonly regions: number;
  readonly corticalLobes: number;
  readonly cerebellum: number;
  readonly brainstem: number;
  readonly deepStructures: number;
  readonly bilateral: number;
  readonly midline: number;
  readonly connections: number;
  readonly anatomical: number;
  readonly educationalPathways: number;
  readonly functionalAssociations: number;
  readonly guidedPaths: number;
}

export interface BrainAtlasAuditReport {
  /** True when no structural consistency issue was found. */
  readonly ok: boolean;
  /** Structural consistency issues. Empty for the curated registry. */
  readonly issues: readonly string[];
  /** Non-blocking scope reminders that always accompany the audit. */
  readonly cautions: readonly string[];
  readonly counts: BrainAtlasAuditCounts;
  readonly coordinates: readonly RegionCoordinateSummary[];
}

export const BRAIN_ATLAS_AUDIT_CAUTIONS: readonly string[] = [
  BRAIN_COORDINATE_CAUTION,
  'Structure classes (cortical lobe, cerebellum, brainstem, deep structure) are coarse teaching categories. They are not a histological or developmental classification.',
  'The curated connections are a small educational subset, not a connectome. Functional associations are explicitly not anatomical edges.',
  'Passing these internal consistency checks does not make the schematic anatomically precise or suitable for diagnosis, surgery, or clinical decisions.',
];

function isFiniteTuple(value: readonly number[], length: number): boolean {
  return value.length === length && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry));
}

function closeEnough(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9;
}

const CONNECTION_TYPES: readonly BrainConnectionType[] = [
  'anatomical',
  'educational-pathway',
  'functional-association',
];

/**
 * Audit the curated NEUROSCAPE registry for unique IDs, complete metadata,
 * mirrored bilateral shapes, midline placement, finite in-bounds display
 * coordinates, valid connection endpoints, classification wording, and valid
 * guided-path references. Deterministic and side-effect free.
 */
export function auditBrainAtlas(
  input: {
    readonly regions?: readonly BrainRegion[];
    readonly connections?: readonly BrainConnection[];
    readonly paths?: readonly BrainGuidedPath[];
  } = {},
): BrainAtlasAuditReport {
  const regions = input.regions ?? BRAIN_REGIONS;
  const connections = input.connections ?? BRAIN_CONNECTIONS;
  const paths = input.paths ?? BRAIN_GUIDED_PATHS;
  const issues: string[] = [];

  const regionIds = new Set<string>();
  for (const region of regions) {
    if (regionIds.has(region.id)) issues.push(`Duplicate region ID "${region.id}".`);
    regionIds.add(region.id);
    if (region.name.trim().length < 3) issues.push(`Region "${region.id}" needs a descriptive name.`);
    if (region.shortLabel.trim().length < 2) issues.push(`Region "${region.id}" needs a short label.`);
    if (region.location.trim().length < 20) issues.push(`Region "${region.id}" needs a location description.`);
    if (region.functions.length === 0) issues.push(`Region "${region.id}" needs at least one functional association.`);
    if (region.nuance.length === 0) issues.push(`Region "${region.id}" needs at least one nuance or limit.`);
    if (region.references.length === 0) issues.push(`Region "${region.id}" needs at least one reference.`);

    const structureClass = brainStructureClassFor(region);
    if (structureClass === 'cortical-lobe' && region.group !== 'cerebral-cortex') {
      issues.push(`Cortical lobe "${region.id}" must use the cerebral-cortex group.`);
    }
    if (structureClass === 'cerebellum' && region.group !== 'hindbrain') {
      issues.push(`Cerebellum "${region.id}" must use the hindbrain group.`);
    }
    if (structureClass === 'brainstem' && (region.group !== 'brainstem' || region.bilateral)) {
      issues.push(`Brainstem "${region.id}" must be a midline brainstem-group region.`);
    }
    if (structureClass === 'deep-structure' && region.group !== 'subcortical') {
      issues.push(`Deep structure "${region.id}" must use the subcortical group.`);
    }

    if (region.shapes.length === 0) {
      issues.push(`Region "${region.id}" needs at least one display shape.`);
      continue;
    }
    if (region.bilateral) {
      const sides = region.shapes.map((shape) => shape.side);
      if (region.shapes.length !== 2 || !sides.includes('left') || !sides.includes('right')) {
        issues.push(`Bilateral region "${region.id}" must have exactly one left and one right shape.`);
      } else {
        const left = region.shapes.find((shape) => shape.side === 'left')!;
        const right = region.shapes.find((shape) => shape.side === 'right')!;
        if (!(left.center[0] < 0) || !(right.center[0] > 0)) {
          issues.push(`Bilateral region "${region.id}" left shape must have x < 0 and right shape x > 0.`);
        }
        if (!closeEnough(left.center[0], -right.center[0]) || !closeEnough(left.center[1], right.center[1]) || !closeEnough(left.center[2], right.center[2])) {
          issues.push(`Bilateral region "${region.id}" display centres are not mirrored across the midline.`);
        }
        if (!closeEnough(left.radii[0], right.radii[0]) || !closeEnough(left.radii[1], right.radii[1]) || !closeEnough(left.radii[2], right.radii[2])) {
          issues.push(`Bilateral region "${region.id}" display radii are not mirrored.`);
        }
      }
    } else if (region.shapes.length !== 1 || region.shapes[0]!.side !== 'midline') {
      issues.push(`Midline region "${region.id}" must have exactly one midline shape.`);
    }

    for (const shape of region.shapes) {
      if (!isFiniteTuple(shape.center, 3) || !isFiniteTuple(shape.radii, 3)) {
        issues.push(`Region "${region.id}" has a non-finite display coordinate or radius.`);
        continue;
      }
      if (shape.radii.some((radius) => radius <= 0.05 || radius > BRAIN_DISPLAY_BOUNDS.maxRadius)) {
        issues.push(
          `Region "${region.id}" display radius must lie between 0.05 and ${BRAIN_DISPLAY_BOUNDS.maxRadius} schematic units.`,
        );
      }
      if (shape.center.some((coordinate) => Math.abs(coordinate) > BRAIN_DISPLAY_BOUNDS.centerExtent)) {
        issues.push(
          `Region "${region.id}" display centre must lie within ±${BRAIN_DISPLAY_BOUNDS.centerExtent} schematic units.`,
        );
      }
      if (!region.bilateral && shape.side === 'midline' && shape.center[0] !== 0) {
        issues.push(`Midline region "${region.id}" must have x = 0.`);
      }
      if (shape.rotation) {
        if (!isFiniteTuple(shape.rotation, 3)) {
          issues.push(`Region "${region.id}" has a non-finite display rotation.`);
        }
      }
    }
  }

  const connectionIds = new Set<string>();
  const directedPairs = new Set<string>();
  const typeCounts: Record<BrainConnectionType, number> = {
    anatomical: 0,
    'educational-pathway': 0,
    'functional-association': 0,
  };
  for (const connection of connections) {
    if (connectionIds.has(connection.id)) issues.push(`Duplicate connection ID "${connection.id}".`);
    connectionIds.add(connection.id);
    if (!regionIds.has(connection.from)) {
      issues.push(`Connection "${connection.id}" starts at unknown region "${connection.from}".`);
    }
    if (!regionIds.has(connection.to)) {
      issues.push(`Connection "${connection.id}" ends at unknown region "${connection.to}".`);
    }
    if (connection.from === connection.to) {
      issues.push(`Connection "${connection.id}" connects a region to itself.`);
    }
    if (!CONNECTION_TYPES.includes(connection.type)) {
      issues.push(`Connection "${connection.id}" uses an unsupported type "${String(connection.type)}".`);
    } else {
      typeCounts[connection.type] += 1;
    }
    if (typeof connection.directed !== 'boolean') {
      issues.push(`Connection "${connection.id}" must state whether it is directed.`);
    }
    const pairKey = `${connection.from}->${connection.to}`;
    if (directedPairs.has(pairKey)) {
      issues.push(`Duplicate directed connection from "${connection.from}" to "${connection.to}".`);
    }
    directedPairs.add(pairKey);
    if (connection.label.trim().length < 4) issues.push(`Connection "${connection.id}" needs a label.`);
    if (connection.description.trim().length < 20) issues.push(`Connection "${connection.id}" needs a description.`);
    if (connection.references.length === 0) issues.push(`Connection "${connection.id}" needs at least one reference.`);
    if (connection.type === 'functional-association' && !/not a direct anatomical|functional association/i.test(connection.description)) {
      issues.push(`Functional association "${connection.id}" must state that it is not a direct anatomical connection.`);
    }
    if (connection.type === 'educational-pathway' && !/simplified|compressed|educational/i.test(connection.description)) {
      issues.push(`Educational pathway "${connection.id}" must state that it is simplified or compressed.`);
    }
    if (connection.type === 'functional-association' && connection.label.toLowerCase().startsWith('anatomical')) {
      issues.push(`Functional association "${connection.id}" must not be labelled as anatomical.`);
    }
  }

  const pathIds = new Set<string>();
  for (const path of paths) {
    if (pathIds.has(path.id)) issues.push(`Duplicate guided path ID "${path.id}".`);
    pathIds.add(path.id);
    if (path.title.trim().length < 4) issues.push(`Guided path "${path.id}" needs a title.`);
    if (path.description.trim().length < 20) issues.push(`Guided path "${path.id}" needs a description.`);
    if (path.note.trim().length < 20) issues.push(`Guided path "${path.id}" needs a caution note.`);
    const pathRegions = new Set<string>();
    if (path.regionIds.length === 0) issues.push(`Guided path "${path.id}" visits no regions.`);
    for (const regionId of path.regionIds) {
      if (!regionIds.has(regionId)) issues.push(`Guided path "${path.id}" references unknown region "${regionId}".`);
      pathRegions.add(regionId);
    }
    if (path.connectionIds.length === 0) issues.push(`Guided path "${path.id}" emphasises no connections.`);
    for (const connectionId of path.connectionIds) {
      const connection = connections.find((candidate) => candidate.id === connectionId);
      if (!connection) {
        issues.push(`Guided path "${path.id}" references unknown connection "${connectionId}".`);
        continue;
      }
      if (!pathRegions.has(connection.from) || !pathRegions.has(connection.to)) {
        issues.push(`Guided path "${path.id}" connection "${connectionId}" links regions outside the path.`);
      }
    }
  }

  const coordinates = regions.map((region) => regionCoordinateSummary(region));
  const counts: BrainAtlasAuditCounts = {
    regions: regions.length,
    corticalLobes: coordinates.filter((entry) => entry.structureClass === 'cortical-lobe').length,
    cerebellum: coordinates.filter((entry) => entry.structureClass === 'cerebellum').length,
    brainstem: coordinates.filter((entry) => entry.structureClass === 'brainstem').length,
    deepStructures: coordinates.filter((entry) => entry.structureClass === 'deep-structure').length,
    bilateral: regions.filter((region) => region.bilateral).length,
    midline: regions.filter((region) => !region.bilateral).length,
    connections: connections.length,
    anatomical: typeCounts.anatomical,
    educationalPathways: typeCounts['educational-pathway'],
    functionalAssociations: typeCounts['functional-association'],
    guidedPaths: paths.length,
  };

  return {
    ok: issues.length === 0,
    issues,
    cautions: BRAIN_ATLAS_AUDIT_CAUTIONS,
    counts,
    coordinates,
  };
}
