import {
  BRAIN_CONNECTIONS,
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_CONNECTION_TYPE_ORDER,
  BRAIN_REGION_BY_ID,
  type BrainConnection,
  type BrainConnectionType,
  type BrainGuidedPath,
  type BrainRegionId,
} from '@/research';

/**
 * NEUROSCAPE interaction helpers.
 *
 * These functions only filter, group, and order the curated anatomy registry.
 * They never add connections, infer anatomy, or turn functional associations
 * into anatomical edges.
 */

export type ConnectionTypeFilter = 'all' | BrainConnectionType;
export type RegionConnectionDirection = 'incoming' | 'outgoing' | 'reciprocal';

export const CONNECTION_TYPE_FILTERS: readonly {
  readonly id: ConnectionTypeFilter;
  readonly label: string;
}[] = [
  { id: 'all', label: 'All connections' },
  ...BRAIN_CONNECTION_TYPE_ORDER.map((type) => ({
    id: type,
    label: BRAIN_CONNECTION_TYPE_META[type].label,
  })),
];

/** Filter connections by one explicit type, or return all curated entries. */
export function filterConnectionsByType(
  connections: readonly BrainConnection[],
  filter: ConnectionTypeFilter,
): BrainConnection[] {
  if (filter === 'all') return [...connections];
  return connections.filter((connection) => connection.type === filter);
}

/** Count curated connections by filter, including the total under `all`. */
export function connectionTypeCounts(
  connections: readonly BrainConnection[] = BRAIN_CONNECTIONS,
): Record<ConnectionTypeFilter, number> {
  const counts: Record<ConnectionTypeFilter, number> = {
    all: connections.length,
    anatomical: 0,
    'educational-pathway': 0,
    'functional-association': 0,
  };
  for (const connection of connections) counts[connection.type] += 1;
  return counts;
}

/**
 * Direction of a curated connection relative to one region.
 * Undirected (reciprocal) entries are labelled reciprocal, not forced into one
 * direction.
 */
export function regionConnectionDirection(
  connection: BrainConnection,
  regionId: BrainRegionId,
): RegionConnectionDirection | null {
  if (connection.from !== regionId && connection.to !== regionId) return null;
  if (!connection.directed) return 'reciprocal';
  return connection.from === regionId ? 'outgoing' : 'incoming';
}

export function directionLabel(direction: RegionConnectionDirection): string {
  switch (direction) {
    case 'incoming':
      return 'Incoming';
    case 'outgoing':
      return 'Outgoing';
    case 'reciprocal':
      return 'Reciprocal';
  }
}

/** Short relation label for lists when a region is selected. */
export function connectionRelationLabel(
  connection: BrainConnection,
  selectedRegionId: BrainRegionId | null,
): string | null {
  if (!selectedRegionId) return null;
  const direction = regionConnectionDirection(connection, selectedRegionId);
  if (direction === 'incoming') return 'Incoming to selected region';
  if (direction === 'outgoing') return 'Outgoing from selected region';
  if (direction === 'reciprocal') return 'Reciprocal with selected region';
  return null;
}

export interface RegionConnectionGroups {
  readonly outgoing: readonly BrainConnection[];
  readonly incoming: readonly BrainConnection[];
  readonly reciprocal: readonly BrainConnection[];
}

/** Split the curated connections of one region into direction-aware groups. */
export function connectionsByDirectionForRegion(
  regionId: BrainRegionId,
  connections: readonly BrainConnection[] = BRAIN_CONNECTIONS,
): RegionConnectionGroups {
  const outgoing: BrainConnection[] = [];
  const incoming: BrainConnection[] = [];
  const reciprocal: BrainConnection[] = [];
  for (const connection of connections) {
    const direction = regionConnectionDirection(connection, regionId);
    if (direction === 'outgoing') outgoing.push(connection);
    else if (direction === 'incoming') incoming.push(connection);
    else if (direction === 'reciprocal') reciprocal.push(connection);
  }
  return { outgoing, incoming, reciprocal };
}

export interface GuidedTourStep {
  readonly index: number;
  readonly kind: 'region' | 'connection';
  readonly regionId: BrainRegionId;
  readonly connectionId: string | null;
  readonly title: string;
  readonly detail: string;
  readonly meta: string;
}

/**
 * Build a deterministic step sequence for one existing guided path.
 * Region steps visit the path's regions in order; connection steps visit the
 * path's curated connections in order. No new regions or edges are created.
 */
export function buildGuidedTour(path: BrainGuidedPath): GuidedTourStep[] {
  const steps: GuidedTourStep[] = [];
  const connectionById = new Map(BRAIN_CONNECTIONS.map((connection) => [connection.id, connection]));
  for (const regionId of path.regionIds) {
    const region = BRAIN_REGION_BY_ID[regionId];
    steps.push({
      index: steps.length,
      kind: 'region',
      regionId,
      connectionId: null,
      title: region.name,
      detail: region.location,
      meta: `Region ${steps.filter((step) => step.kind === 'region').length} of ${path.regionIds.length}`,
    });
  }
  for (const connectionId of path.connectionIds) {
    const connection = connectionById.get(connectionId);
    if (!connection) continue;
    steps.push({
      index: steps.length,
      kind: 'connection',
      regionId: connection.from,
      connectionId: connection.id,
      title: connection.label,
      detail: connection.description,
      meta: `Connection · ${BRAIN_CONNECTION_TYPE_META[connection.type].label}`,
    });
  }
  return steps;
}

/** First region step for a region inside a guided tour, or null when absent. */
export function findRegionTourStep(path: BrainGuidedPath, regionId: BrainRegionId): number | null {
  const steps = buildGuidedTour(path);
  const index = steps.findIndex((step) => step.kind === 'region' && step.regionId === regionId);
  return index >= 0 ? index : null;
}

/** Clamp a requested tour index to the valid range for a path. */
export function clampTourStepIndex(path: BrainGuidedPath, index: number): number {
  const steps = buildGuidedTour(path);
  if (steps.length === 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.min(steps.length - 1, Math.max(0, Math.round(index)));
}

/* ----------------------------------------------------- related study links */

export interface RegionModelLink {
  readonly modelId: string;
  readonly modelName: string;
  /** Explicit caveat: a conceptual link, not a simulation of this region. */
  readonly note: string;
}

/**
 * Existing computational models that are defensible conceptual or laboratory
 * links for a region. Entries are associations; none is presented as an
 * anatomical model of the region. Regions without a defensible model link
 * return an empty list instead of a forced association.
 */
export const REGION_MODEL_LINKS: Readonly<Record<BrainRegionId, readonly RegionModelLink[]>> = {
  frontal: [
    {
      modelId: 'cognition-ddm',
      modelName: 'Drift diffusion model of two-choice decisions',
      note: 'Decision-making tasks engage frontal and parietal circuits. The DDM is an abstract evidence-accumulation model, not a frontal-lobe or biophysical model.',
    },
  ],
  parietal: [],
  temporal: [],
  occipital: [],
  cerebellum: [],
  brainstem: [],
  hippocampus: [
    {
      modelId: 'memora-hopfield',
      modelName: 'Hebbian associative memory (Hopfield network)',
      note: 'A computational analogy for pattern completion and associative recall, not a model of hippocampal circuitry.',
    },
    {
      modelId: 'memora-stdp',
      modelName: 'Pair-based spike-timing-dependent plasticity (STDP)',
      note: 'A phenomenological synaptic plasticity rule. It does not simulate hippocampal anatomy or spatial navigation.',
    },
  ],
  amygdala: [
    {
      modelId: 'memora-stdp',
      modelName: 'Pair-based spike-timing-dependent plasticity (STDP)',
      note: 'Associative emotional learning involves synaptic plasticity, but this generic pair rule is not an amygdala model.',
    },
  ],
  thalamus: [
    {
      modelId: 'neuropath-basal-ganglia',
      modelName: 'Reduced basal ganglia rate circuit',
      note: 'The reduced loop includes a thalamus population. It is an educational firing-rate circuit, not a model of thalamic nuclei.',
    },
  ],
  'basal-ganglia': [
    {
      modelId: 'neuropath-basal-ganglia',
      modelName: 'Reduced basal ganglia rate circuit',
      note: 'The closest registered model: a seven-population rate circuit with simplified direct, indirect, and hyperdirect pathways. Educational only, not clinical.',
    },
  ],
};

export function relatedModelLinksForRegion(regionId: BrainRegionId): readonly RegionModelLink[] {
  return REGION_MODEL_LINKS[regionId];
}

export interface RegionExplorationLink {
  readonly to: string;
  readonly label: string;
  readonly note: string;
}

/**
 * Valid, existing routes for further study. NEUROSCAPE is not offered as a
 * DISCOVERY model, so DISCOVERY links go to its studio or library only.
 */
export function explorationLinksForRegion(regionId: BrainRegionId): readonly RegionExplorationLink[] {
  const links: RegionExplorationLink[] = [
    {
      to: `/labs/neuroguide?region=${regionId}`,
      label: 'NEUROGUIDE atlas entry',
      note: 'Read the curated explanation for this region from the same atlas registry.',
    },
  ];
  if (regionId === 'basal-ganglia' || regionId === 'thalamus') {
    links.push({
      to: '/labs/neuropath',
      label: 'Open NEUROPATH',
      note:
        regionId === 'basal-ganglia'
          ? 'Run the reduced basal ganglia rate circuit and inspect pathway effects in the lab.'
          : 'The reduced rate circuit includes a thalamus population; it is not a detailed thalamic model.',
    });
  }
  if (regionId === 'hippocampus' || regionId === 'amygdala') {
    links.push({
      to: '/labs/memora',
      label: 'Open MEMORA',
      note: 'Explore STDP and associative memory as conceptual context, not as an anatomical simulation.',
    });
  }
  links.push({
    to: '/labs/discovery?tab=library',
    label: 'Open DISCOVERY Library',
    note: 'Inspect saved experiments from registered models. NEUROSCAPE is an explorer and is not listed as a runnable model.',
  });
  return links;
}

/** Region IDs in display order for the navigator; exported for tests. */
export function regionIdsForTour(path: BrainGuidedPath): readonly BrainRegionId[] {
  return path.regionIds;
}
