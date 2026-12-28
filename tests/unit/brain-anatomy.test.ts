import { describe, expect, it } from 'vitest';
import {
  BRAIN_CONNECTIONS,
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_CONNECTION_TYPE_ORDER,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGION_IDS,
  BRAIN_REGION_GROUP_LABELS,
  BRAIN_REGIONS,
  BRAIN_SCHEMATIC_NOTE,
  connectionsForRegion,
  filterBrainRegions,
  regionAnchor,
  type BrainConnectionType,
} from '@/research/brainAnatomy';
import { requireReference } from '@/research/referenceRegistry';

const REQUIRED_REGIONS = [
  'frontal',
  'parietal',
  'temporal',
  'occipital',
  'cerebellum',
  'brainstem',
  'hippocampus',
  'amygdala',
  'thalamus',
  'basal-ganglia',
];

const CONNECTION_TYPES: readonly BrainConnectionType[] = [
  'anatomical',
  'educational-pathway',
  'functional-association',
];

describe('NEUROSCAPE brain anatomy registry', () => {
  it('registers exactly the ten curated regions with unique IDs and complete metadata', () => {
    expect(BRAIN_REGIONS).toHaveLength(10);
    expect(BRAIN_REGION_IDS).toEqual(REQUIRED_REGIONS);
    expect(new Set(BRAIN_REGION_IDS).size).toBe(10);
    for (const region of BRAIN_REGIONS) {
      expect(region.name.trim().length, region.id).toBeGreaterThan(2);
      expect(region.shortLabel.trim().length, region.id).toBeGreaterThan(1);
      expect(Object.keys(BRAIN_REGION_GROUP_LABELS), region.id).toContain(region.group);
      expect(region.location.length, region.id).toBeGreaterThan(40);
      expect(region.functions.length, region.id).toBeGreaterThanOrEqual(3);
      for (const item of region.functions) expect(item.trim().length, region.id).toBeGreaterThan(15);
      expect(region.nuance.length, region.id).toBeGreaterThanOrEqual(2);
      for (const item of region.nuance) expect(item.trim().length, region.id).toBeGreaterThan(25);
      expect(region.references.length, region.id).toBeGreaterThanOrEqual(1);
      for (const referenceId of region.references) {
        const reference = requireReference(referenceId);
        expect(reference.laboratoryIds, `${region.id} → ${referenceId}`).toContain('neuroscape');
      }
      expect(region.shapes.length, region.id).toBeGreaterThanOrEqual(1);
      expect(region.bilateral, region.id).toBe(region.shapes.length === 2);
      for (const shape of region.shapes) {
        for (const coordinate of shape.center) expect(Number.isFinite(coordinate), region.id).toBe(true);
        for (const radius of shape.radii) {
          expect(Number.isFinite(radius), region.id).toBe(true);
          expect(radius, region.id).toBeGreaterThan(0.05);
        }
        if (region.bilateral) {
          expect(['left', 'right']).toContain(shape.side);
        } else {
          expect(shape.side).toBe('midline');
          expect(shape.center[0]).toBe(0);
        }
        if (shape.rotation) {
          expect(shape.rotation).toHaveLength(3);
          for (const angle of shape.rotation) expect(Number.isFinite(angle), region.id).toBe(true);
        }
      }
      if (region.bilateral) {
        expect(region.shapes.map((shape) => shape.side).sort()).toEqual(['left', 'right']);
        // Left shape is mirrored to x < 0 and right to x > 0.
        const left = region.shapes.find((shape) => shape.side === 'left')!;
        const right = region.shapes.find((shape) => shape.side === 'right')!;
        expect(left.center[0]).toBeLessThan(0);
        expect(right.center[0]).toBeGreaterThan(0);
        expect(left.center[0]).toBeCloseTo(-right.center[0]!, 12);
        expect(left.center[1]).toBe(right.center[1]);
        expect(left.center[2]).toBe(right.center[2]);
        expect(left.radii).toEqual(right.radii);
      }
      const anchor = regionAnchor(region);
      expect(anchor).toHaveLength(3);
      for (const value of anchor) expect(Number.isFinite(value), region.id).toBe(true);
    }
    // Display data is cached by ID.
    expect(BRAIN_REGION_BY_ID['basal-ganglia'].name).toBe('Basal ganglia');
  });

  it('keeps region descriptions cautious about localisation and single-purpose claims', () => {
    const allText = BRAIN_REGIONS.map((region) => [region.location, ...region.functions, ...region.nuance].join(' ')).join(' ');
    expect(allText).not.toMatch(/solely responsible for|only responsible for|the brain's .* centre/i);
    expect(BRAIN_REGION_BY_ID.amygdala.nuance.join(' ')).toMatch(/not a single "fear centre"/i);
    expect(BRAIN_REGION_BY_ID.hippocampus.nuance.join(' ')).toMatch(/not a single "memory centre"/i);
    expect(BRAIN_REGION_BY_ID['basal-ganglia'].nuance.join(' ')).toMatch(/teaching simplifications/i);
    expect(BRAIN_SCHEMATIC_NOTE).toMatch(/simplified educational schematic/i);
    expect(BRAIN_SCHEMATIC_NOTE).toMatch(/not.*stereotaxic/i);
    expect(BRAIN_SCHEMATIC_NOTE).toMatch(/must not be used for diagnosis/i);
  });

  it('defines valid curated connections with unique IDs, valid endpoints, and explicit types', () => {
    expect(BRAIN_CONNECTIONS.length).toBeGreaterThanOrEqual(12);
    const ids = new Set<string>();
    for (const connection of BRAIN_CONNECTIONS) {
      expect(ids.has(connection.id), connection.id).toBe(false);
      ids.add(connection.id);
      expect(BRAIN_REGION_IDS, connection.id).toContain(connection.from);
      expect(BRAIN_REGION_IDS, connection.id).toContain(connection.to);
      expect(connection.from, connection.id).not.toBe(connection.to);
      expect(CONNECTION_TYPES, connection.id).toContain(connection.type);
      expect(typeof connection.directed, connection.id).toBe('boolean');
      expect(connection.label.trim().length, connection.id).toBeGreaterThan(5);
      expect(connection.description.length, connection.id).toBeGreaterThan(50);
      expect(connection.references.length, connection.id).toBeGreaterThanOrEqual(1);
      for (const referenceId of connection.references) {
        const reference = requireReference(referenceId);
        expect(reference.laboratoryIds, `${connection.id} → ${referenceId}`).toContain('neuroscape');
      }
      // Only directed connections carry an arrow in their label.
      if (!connection.directed) expect(connection.label, connection.id).not.toContain('→');
      else expect(connection.label, connection.id).toContain('→');
    }
    // Every region has at least one curated connection.
    for (const id of BRAIN_REGION_IDS) {
      expect(connectionsForRegion(id).length, id).toBeGreaterThanOrEqual(1);
    }
    // All three connection types are represented, with meta and a legend for each.
    for (const type of CONNECTION_TYPES) {
      expect(BRAIN_CONNECTIONS.filter((connection) => connection.type === type).length, type).toBeGreaterThanOrEqual(1);
      expect(BRAIN_CONNECTION_TYPE_META[type].label.length, type).toBeGreaterThan(8);
      expect(BRAIN_CONNECTION_TYPE_META[type].legendLine.length, type).toBeGreaterThan(5);
      expect(BRAIN_CONNECTION_TYPE_META[type].description.length, type).toBeGreaterThan(40);
    }
    expect(BRAIN_CONNECTION_TYPE_ORDER).toEqual(CONNECTION_TYPES);
    expect(BRAIN_CONNECTIONS.filter((connection) => connection.type === 'anatomical').length).toBeGreaterThanOrEqual(8);
    expect(BRAIN_CONNECTIONS.filter((connection) => connection.type === 'educational-pathway').length).toBeGreaterThanOrEqual(2);
    // Functional associations must state that they are not direct anatomical connections.
    for (const association of BRAIN_CONNECTIONS.filter((connection) => connection.type === 'functional-association')) {
      expect(association.description, association.id).toMatch(/not a direct anatomical connection|not claimed|functional association/i);
    }
    // The amygdala–hippocampus connection is explicitly reciprocal.
    const amygdalaHippocampus = BRAIN_CONNECTIONS.find((connection) => connection.id === 'amygdala-to-hippocampus');
    expect(amygdalaHippocampus).toBeDefined();
    expect(amygdalaHippocampus?.directed).toBe(false);
    expect(amygdalaHippocampus?.type).toBe('anatomical');
  });

  it('matches the documented connection classification, endpoints, and simplification caveats', () => {
    const expectedTypes: Readonly<Record<string, BrainConnectionType>> = {
      'thalamus-to-frontal': 'anatomical',
      'thalamus-to-parietal': 'anatomical',
      'thalamus-to-occipital': 'anatomical',
      'thalamus-to-temporal': 'anatomical',
      'frontal-to-thalamus': 'anatomical',
      'thalamus-to-basal-ganglia': 'anatomical',
      'frontal-to-basal-ganglia': 'anatomical',
      'basal-ganglia-to-thalamus': 'anatomical',
      'cerebellum-to-thalamus': 'anatomical',
      'frontal-to-brainstem': 'anatomical',
      'brainstem-to-cerebellum': 'anatomical',
      'occipital-to-parietal': 'anatomical',
      'occipital-to-temporal': 'anatomical',
      'amygdala-to-hippocampus': 'anatomical',
      'hippocampus-to-thalamus': 'educational-pathway',
      'frontal-to-hippocampus': 'educational-pathway',
      'amygdala-to-frontal': 'educational-pathway',
      'hippocampus-to-parietal': 'functional-association',
    };
    expect(BRAIN_CONNECTIONS).toHaveLength(18);
    expect(BRAIN_CONNECTIONS.map((connection) => connection.id)).toEqual(Object.keys(expectedTypes));
    for (const connection of BRAIN_CONNECTIONS) {
      expect(connection.type, connection.id).toBe(expectedTypes[connection.id]);
      // The ID names its source and destination in order.
      expect(connection.id, connection.id).toBe(`${connection.from}-to-${connection.to}`);
    }
    const countOf = (type: BrainConnectionType) =>
      BRAIN_CONNECTIONS.filter((connection) => connection.type === type).length;
    expect(countOf('anatomical')).toBe(14);
    expect(countOf('educational-pathway')).toBe(3);
    expect(countOf('functional-association')).toBe(1);
    expect(BRAIN_CONNECTIONS.find((connection) => connection.id === 'frontal-to-brainstem')?.type).toBe('anatomical');

    // Educational pathways state that they are simplified.
    for (const connection of BRAIN_CONNECTIONS.filter((item) => item.type === 'educational-pathway')) {
      expect(connection.description, connection.id).toMatch(/simplified educational pathway/i);
    }
    for (const id of ['hippocampus-to-thalamus', 'frontal-to-hippocampus']) {
      expect(BRAIN_CONNECTIONS.find((connection) => connection.id === id)?.description, id).toMatch(
        /no single direct fibre is implied/i,
      );
    }
    expect(BRAIN_CONNECTIONS.find((connection) => connection.id === 'amygdala-to-frontal')?.description).toMatch(
      /direct projections from the basal amygdala/i,
    );
    // Anatomical entries that compress polysynaptic routes or fibre bundles keep their caveat.
    for (const id of [
      'thalamus-to-parietal',
      'thalamus-to-temporal',
      'brainstem-to-cerebellum',
      'occipital-to-parietal',
      'occipital-to-temporal',
    ]) {
      expect(BRAIN_CONNECTIONS.find((connection) => connection.id === id)?.description, id).toMatch(
        /simplified to one edge/i,
      );
    }
    expect(BRAIN_CONNECTIONS.find((connection) => connection.id === 'frontal-to-basal-ganglia')?.description).toMatch(
      /simplifies that input/i,
    );
    // The single functional association is explicitly not an anatomical connection.
    const association = BRAIN_CONNECTIONS.find((connection) => connection.id === 'hippocampus-to-parietal');
    expect(association?.type).toBe('functional-association');
    expect(association?.directed).toBe(false);
    expect(association?.description).toMatch(/not a direct anatomical connection/i);
    // Guided-path edge types agree with their notes.
    const hippocampalLoop = BRAIN_GUIDED_PATHS.find((path) => path.id === 'hippocampal-loop');
    expect(
      hippocampalLoop?.connectionIds.map(
        (id) => BRAIN_CONNECTIONS.find((connection) => connection.id === id)?.type,
      ),
    ).toEqual(['educational-pathway', 'anatomical', 'educational-pathway']);
    expect(hippocampalLoop?.note).toMatch(/two of the three edges are simplified educational pathways/i);
    const amygdalaNetwork = BRAIN_GUIDED_PATHS.find((path) => path.id === 'amygdala-network');
    expect(
      amygdalaNetwork?.connectionIds.map(
        (id) => BRAIN_CONNECTIONS.find((connection) => connection.id === id)?.type,
      ),
    ).toEqual(['anatomical', 'educational-pathway']);
  });

  it('defines guided paths whose regions and connections are consistent', () => {
    expect(BRAIN_GUIDED_PATHS.length).toBeGreaterThanOrEqual(4);
    const pathIds = new Set<string>();
    for (const path of BRAIN_GUIDED_PATHS) {
      expect(pathIds.has(path.id), path.id).toBe(false);
      pathIds.add(path.id);
      expect(path.title.length, path.id).toBeGreaterThan(10);
      expect(path.description.length, path.id).toBeGreaterThan(50);
      expect(path.note.length, path.id).toBeGreaterThan(40);
      expect(path.regionIds.length, path.id).toBeGreaterThanOrEqual(2);
      expect(new Set(path.regionIds).size, path.id).toBe(path.regionIds.length);
      expect(path.connectionIds.length, path.id).toBeGreaterThanOrEqual(2);
      expect(new Set(path.connectionIds).size, path.id).toBe(path.connectionIds.length);
      for (const regionId of path.regionIds) expect(BRAIN_REGION_IDS, path.id).toContain(regionId);
      for (const connectionId of path.connectionIds) {
        const connection = BRAIN_CONNECTIONS.find((candidate) => candidate.id === connectionId);
        expect(connection, `${path.id} → ${connectionId}`).toBeDefined();
        expect(path.regionIds, `${path.id} → ${connectionId} source`).toContain(connection!.from);
        expect(path.regionIds, `${path.id} → ${connectionId} target`).toContain(connection!.to);
      }
    }
    // Spinal/brainstem and visual pathways exist as guided exploration topics.
    expect(BRAIN_GUIDED_PATHS.map((path) => path.id)).toEqual([
      'basal-ganglia-loop',
      'visual-streams',
      'cerebellar-loop',
      'hippocampal-loop',
      'amygdala-network',
    ]);
  });

  it('filters regions by search text and group without losing the full list', () => {
    expect(filterBrainRegions('', 'all')).toHaveLength(10);
    expect(filterBrainRegions('   ', 'all')).toHaveLength(10);
    expect(filterBrainRegions('', 'cerebral-cortex').map((region) => region.id)).toEqual([
      'frontal',
      'parietal',
      'temporal',
      'occipital',
    ]);
    expect(filterBrainRegions('', 'subcortical').map((region) => region.id)).toEqual([
      'hippocampus',
      'amygdala',
      'thalamus',
      'basal-ganglia',
    ]);
    expect(filterBrainRegions('', 'hindbrain').map((region) => region.id)).toEqual(['cerebellum']);
    expect(filterBrainRegions('', 'brainstem').map((region) => region.id)).toEqual(['brainstem']);

    const memory = filterBrainRegions('MEMORY', 'all').map((region) => region.id);
    expect(memory).toContain('hippocampus');
    expect(memory).toContain('amygdala');
    const visual = filterBrainRegions('visual', 'all').map((region) => region.id);
    expect(visual).toContain('occipital');
    expect(visual).toContain('temporal');
    const basalGanglia = filterBrainRegions('basal ganglia', 'all').map((region) => region.id);
    expect(basalGanglia).toContain('basal-ganglia');
    const subcorticalMemory = filterBrainRegions('memory', 'subcortical').map((region) => region.id);
    expect(subcorticalMemory).toContain('hippocampus');
    expect(subcorticalMemory).toContain('amygdala');
    expect(subcorticalMemory).not.toContain('frontal');
    expect(subcorticalMemory).not.toContain('cerebellum');
    expect(filterBrainRegions('no-such-region-xyz', 'all')).toHaveLength(0);
  });
});
