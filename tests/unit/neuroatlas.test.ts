import { describe, expect, it } from 'vitest';
import {
  BRAIN_CONNECTIONS,
  BRAIN_CONNECTION_TYPE_ORDER,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_IDS,
  filterBrainRegions,
} from '@/research';
import {
  buildGuidedTour,
  clampTourStepIndex,
  CONNECTION_TYPE_FILTERS,
  connectionRelationLabel,
  connectionTypeCounts,
  connectionsByDirectionForRegion,
  explorationLinksForRegion,
  filterConnectionsByType,
  findRegionTourStep,
  REGION_MODEL_LINKS,
  regionConnectionDirection,
  relatedModelLinksForRegion,
} from '@/laboratories/neuroscape/atlasHelpers';

describe('NEUROSCAPE atlas helpers (M13)', () => {
  it('filters connections by explicit type without changing the curated registry or counts', () => {
    expect(BRAIN_CONNECTIONS).toHaveLength(18);
    expect(CONNECTION_TYPE_FILTERS.map((filter) => filter.id)).toEqual([
      'all',
      ...BRAIN_CONNECTION_TYPE_ORDER,
    ]);

    const counts = connectionTypeCounts(BRAIN_CONNECTIONS);
    expect(counts.all).toBe(18);
    expect(counts.anatomical).toBe(14);
    expect(counts['educational-pathway']).toBe(3);
    expect(counts['functional-association']).toBe(1);
    expect(counts.anatomical + counts['educational-pathway'] + counts['functional-association']).toBe(counts.all);

    for (const type of BRAIN_CONNECTION_TYPE_ORDER) {
      const filtered = filterConnectionsByType(BRAIN_CONNECTIONS, type);
      expect(filtered).toHaveLength(counts[type]);
      expect(filtered.every((connection) => connection.type === type)).toBe(true);
    }
    expect(filterConnectionsByType(BRAIN_CONNECTIONS, 'all')).toEqual(BRAIN_CONNECTIONS);
    expect(BRAIN_CONNECTIONS).toHaveLength(18);
  });

  it('labels incoming, outgoing, and reciprocal connections relative to a selected region', () => {
    const frontal = connectionsByDirectionForRegion('frontal');
    expect(frontal.outgoing.map((connection) => connection.id)).toEqual([
      'frontal-to-thalamus',
      'frontal-to-basal-ganglia',
      'frontal-to-brainstem',
      'frontal-to-hippocampus',
    ]);
    expect(frontal.incoming.map((connection) => connection.id)).toEqual([
      'thalamus-to-frontal',
      'amygdala-to-frontal',
    ]);
    expect(frontal.reciprocal).toHaveLength(0);

    const hippocampus = connectionsByDirectionForRegion('hippocampus');
    expect(hippocampus.outgoing.map((connection) => connection.id)).toContain('hippocampus-to-thalamus');
    expect(hippocampus.incoming.map((connection) => connection.id)).toContain('frontal-to-hippocampus');
    expect(hippocampus.reciprocal.map((connection) => connection.id)).toEqual(
      expect.arrayContaining(['amygdala-to-hippocampus', 'hippocampus-to-parietal']),
    );

    for (const connection of BRAIN_CONNECTIONS) {
      for (const regionId of BRAIN_REGION_IDS) {
        const direction = regionConnectionDirection(connection, regionId);
        if (connection.from !== regionId && connection.to !== regionId) {
          expect(direction).toBeNull();
        } else if (!connection.directed) {
          expect(direction).toBe('reciprocal');
        } else if (connection.from === regionId) {
          expect(direction).toBe('outgoing');
        } else {
          expect(direction).toBe('incoming');
        }
      }
    }

    expect(connectionRelationLabel(BRAIN_CONNECTIONS.find((item) => item.id === 'thalamus-to-frontal')!, 'frontal')).toBe(
      'Incoming to selected region',
    );
    expect(connectionRelationLabel(BRAIN_CONNECTIONS.find((item) => item.id === 'frontal-to-thalamus')!, 'frontal')).toBe(
      'Outgoing from selected region',
    );
    expect(
      connectionRelationLabel(BRAIN_CONNECTIONS.find((item) => item.id === 'amygdala-to-hippocampus')!, 'hippocampus'),
    ).toBe('Reciprocal with selected region');
    expect(connectionRelationLabel(BRAIN_CONNECTIONS[0]!, null)).toBeNull();
  });

  it('builds deterministic region and connection steps for every existing guided path', () => {
    for (const path of BRAIN_GUIDED_PATHS) {
      const steps = buildGuidedTour(path);
      expect(steps).toHaveLength(path.regionIds.length + path.connectionIds.length);
      expect(steps.map((step) => step.index)).toEqual(steps.map((_, index) => index));
      const regionSteps = steps.filter((step) => step.kind === 'region');
      const connectionSteps = steps.filter((step) => step.kind === 'connection');
      expect(regionSteps.map((step) => step.regionId)).toEqual([...path.regionIds]);
      expect(connectionSteps.map((step) => step.connectionId)).toEqual([...path.connectionIds]);
      for (const step of regionSteps) {
        expect(step.connectionId).toBeNull();
        expect(step.title.length).toBeGreaterThan(2);
        expect(step.detail.length).toBeGreaterThan(20);
      }
      for (const step of connectionSteps) {
        const connection = BRAIN_CONNECTIONS.find((item) => item.id === step.connectionId);
        expect(connection).toBeDefined();
        expect(step.regionId).toBe(connection!.from);
        expect(step.detail).toBe(connection!.description);
      }
      for (const regionId of path.regionIds) {
        const regionStep = findRegionTourStep(path, regionId);
        expect(regionStep).not.toBeNull();
        expect(steps[regionStep!]?.kind).toBe('region');
        expect(steps[regionStep!]?.regionId).toBe(regionId);
      }
      expect(clampTourStepIndex(path, -5)).toBe(0);
      expect(clampTourStepIndex(path, 999)).toBe(steps.length - 1);
      expect(clampTourStepIndex(path, Number.NaN)).toBe(0);
    }
    expect(buildGuidedTour(BRAIN_GUIDED_PATHS[0]!)).toEqual(buildGuidedTour(BRAIN_GUIDED_PATHS[0]!));
  });

  it('uses existing verified model and laboratory routes only, with honest caveats', () => {
    for (const regionId of BRAIN_REGION_IDS) {
      const links = explorationLinksForRegion(regionId);
      expect(links[0]?.to).toBe(`/labs/neuroguide?region=${regionId}`);
      expect(links.some((link) => link.to === '/labs/discovery?tab=library')).toBe(true);
      expect(explorationLinksForRegion(regionId)).toEqual(links);
      for (const link of links) expect(link.note.length).toBeGreaterThan(20);
    }

    const basalModels = relatedModelLinksForRegion('basal-ganglia');
    expect(basalModels.map((model) => model.modelId)).toEqual(['neuropath-basal-ganglia']);
    expect(basalModels[0]?.note).toMatch(/educational|not clinical/i);
    expect(explorationLinksForRegion('basal-ganglia').some((link) => link.to === '/labs/neuropath')).toBe(true);

    const hippocampalModels = relatedModelLinksForRegion('hippocampus');
    expect(hippocampalModels.map((model) => model.modelId)).toEqual(['memora-hopfield', 'memora-stdp']);
    for (const model of hippocampalModels) expect(model.note).toMatch(/not a model of hippocampal|does not simulate hippocampal/i);

    expect(relatedModelLinksForRegion('occipital')).toHaveLength(0);
    expect(REGION_MODEL_LINKS.occipital).toHaveLength(0);
    for (const regionId of BRAIN_REGION_IDS) {
      for (const model of REGION_MODEL_LINKS[regionId]) {
        expect(model.modelId.length).toBeGreaterThan(4);
        expect(model.note).toMatch(/not|educational|conceptual/i);
      }
    }
  });

  it('keeps region filtering unchanged for the ten-region registry', () => {
    expect(filterBrainRegions('', 'all')).toHaveLength(10);
    expect(filterBrainRegions('memory', 'subcortical').map((region) => region.id)).toEqual([
      'hippocampus',
      'amygdala',
    ]);
  });
});
