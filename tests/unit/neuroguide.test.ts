import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAIN_CONNECTIONS,
  BRAIN_REGIONS,
  BRAIN_REGION_GROUP_LABELS,
  BRAIN_CONNECTION_TYPE_META,
  connectionsForRegion,
} from '@/research/brainAnatomy';
import { getReference } from '@/research/referenceRegistry';
import { listRunnableModels } from '@/experiments/catalog';
import { LAB_GUIDES, getLabGuide } from '@/neuroguide/labGuides';
import {
  MODEL_GUIDES,
  getModelGuide,
  guidesForLaboratory,
  listModelGuides,
  resolveGuideReferences,
  searchModelGuides,
} from '@/neuroguide/modelGuides';

const ALL_MODEL_IDS = [
  'neurogenesis-lif',
  'memora-stdp',
  'memora-hopfield',
  'neurosynth-artificial-network',
  'neurosynth-spiking-network',
  'neurosynth-rate-vs-timing',
  'cognition-ddm',
  'waves-synthetic-spectrum',
  'neuropath-basal-ganglia',
  'neurochem-release-occupancy',
];

const ALL_LAB_IDS = [
  'neurogenesis',
  'memora',
  'neurosynth',
  'cognition',
  'neuropath',
  'neuroscape',
  'waves',
  'neurochem',
  'discovery',
  'neuroguide',
];

describe('NEUROGUIDE grounded model explanations', () => {
  it('covers all ten registered models and all ten laboratories with curated guides', () => {
    expect(listModelGuides()).toHaveLength(10);
    expect(new Set(MODEL_GUIDES.map((guide) => guide.modelId)).size).toBe(10);
    expect(MODEL_GUIDES.map((guide) => guide.modelId).sort()).toEqual([...ALL_MODEL_IDS].sort());
    expect(LAB_GUIDES).toHaveLength(10);
    expect(new Set(LAB_GUIDES.map((guide) => guide.labId)).size).toBe(10);
    expect(LAB_GUIDES.map((guide) => guide.labId).sort()).toEqual([...ALL_LAB_IDS].sort());
    expect(listRunnableModels().map((adapter) => adapter.modelId).sort()).toEqual([...ALL_MODEL_IDS].sort());

    for (const lab of LAB_GUIDES) {
      expect(lab.labName.length, lab.labId).toBeGreaterThan(3);
      expect(lab.overview.length, lab.labId).toBeGreaterThan(40);
      expect(lab.questions.length, lab.labId).toBeGreaterThanOrEqual(3);
      for (const question of lab.questions) {
        expect(question.question.length).toBeGreaterThan(8);
        expect(question.answer.length).toBeGreaterThan(40);
        expect(question.answer, `${lab.labId}/${question.id}`).not.toMatch(/undefined|NaN|lorem|TODO/);
      }
      for (const docPath of lab.docPaths) {
        expect(existsSync(resolve(process.cwd(), docPath)), `${lab.labId}: ${docPath}`).toBe(true);
      }
      for (const modelId of lab.modelIds) expect(getModelGuide(modelId), `${lab.labId}: ${modelId}`).toBeDefined();
    }
    expect(getLabGuide('neuroscape')?.modelIds).toEqual([]);
    expect(getLabGuide('neuroguide')?.questions.map((q) => q.id)).toContain('no-ai');
  });

  it('uses actual model metadata, schemas, limitations, and references for every guide', () => {
    const adapters = new Map(listRunnableModels().map((adapter) => [adapter.modelId, adapter]));
    for (const guide of MODEL_GUIDES) {
      const adapter = adapters.get(guide.modelId)!;
      expect(adapter, guide.modelId).toBeDefined();
      expect(guide.modelName).toBe(adapter.modelName);
      expect(guide.modelVersion).toBe(adapter.modelVersion);
      expect(guide.laboratoryId).toBe(adapter.laboratoryId);
      expect(guide.laboratoryName).toBe(adapter.laboratoryName);
      expect(guide.description).toBe(adapter.description);
      expect(guide.limitations).toEqual([...adapter.limitations]);
      expect(guide.limitations.length).toBeGreaterThan(0);
      expect(guide.references).toEqual([...adapter.references]);
      expect(guide.parameters.map((spec) => spec.key)).toEqual(adapter.parameters.map((spec) => spec.key));

      // Required explanation sections are substantive and curated.
      expect(guide.concept.length, guide.modelId).toBeGreaterThan(60);
      expect(guide.biologicalMeaning.length, guide.modelId).toBeGreaterThan(60);
      expect(guide.equations.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.variables.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.assumptions.length, guide.modelId).toBeGreaterThan(2);
      expect(guide.numericalMethod.length, guide.modelId).toBeGreaterThan(60);
      expect(guide.outputs.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.outputInterpretation.length, guide.modelId).toBeGreaterThan(0);
      for (const variable of guide.variables) {
        expect(variable.symbol.length).toBeGreaterThan(0);
        expect(variable.meaning.length).toBeGreaterThan(2);
        expect(variable.unit.length).toBeGreaterThan(0);
      }

      // Parameter interpretation covers every actual schema key with meaning, direction, and caveats.
      for (const spec of guide.parameters) {
        const note = guide.parameterNotes[spec.key];
        expect(note, `${guide.modelId}.${spec.key} missing note`).toBeDefined();
        expect(note!.meaning.length, `${guide.modelId}.${spec.key} meaning`).toBeGreaterThan(20);
        expect(note!.increase.length, `${guide.modelId}.${spec.key} increase`).toBeGreaterThan(20);
        expect(note!.decrease.length, `${guide.modelId}.${spec.key} decrease`).toBeGreaterThan(20);
        expect(note!.caveat.length, `${guide.modelId}.${spec.key} caveat`).toBeGreaterThan(20);
        for (const text of [note!.meaning, note!.increase, note!.decrease, note!.caveat]) {
          expect(text).not.toMatch(/undefined|NaN|TODO|lorem/i);
        }
      }

      // References must resolve to verified registry entries and match stored kind/DOI.
      const resolved = resolveGuideReferences(guide);
      expect(resolved.missing, `${guide.modelId} unresolved refs`).toEqual([]);
      expect(resolved.resolved.length).toBe(guide.references.length);
      for (const entry of resolved.resolved) {
        const source = getReference(entry.id)!;
        expect(entry.title).toBe(source.title);
        expect(entry.year).toBe(source.year);
        expect(entry.source).toBe(source.source);
        expect(entry.doi).toBe(source.doi ?? null);
        expect(entry.url).toBe(source.url ?? null);
      }

      // Documentation paths exist in the repository.
      expect(existsSync(resolve(process.cwd(), guide.docPath)), `${guide.modelId}: ${guide.docPath}`).toBe(true);
      // Directional notes avoid universal biological claims and mention conditionality/model scope.
      const allNotes = Object.values(guide.parameterNotes).map((note) => note.caveat).join(' ');
      expect(allNotes).toMatch(/model|range|depend|valid|caveat|assuming|caveat/i);
    }
  });

  it('keeps every guide on defined clinical scope and uses no AI or network claims', () => {
    const dangerous = /\b(cure|cures|prescribe|prescribes|prescribed|treatment plan)\b/i;
    for (const guide of MODEL_GUIDES) {
      const text = JSON.stringify(guide);
      expect(text, guide.modelId).not.toMatch(dangerous);
      expect(text, guide.modelId).not.toMatch(/(can|will|does) diagnose|used to diagnose|diagnoses? (the|a) (patient|disease|condition)/i);
      // NEUROSCAPE must not be presented as a registered computational model.
      expect(text.toLowerCase()).not.toMatch(/neuroscape.*(registered|runnable) (scientific )?model/);
    }
    for (const lab of LAB_GUIDES) {
      const text = JSON.stringify(lab);
      expect(text, lab.labId).not.toMatch(dangerous);
    }
    const neuroguideLab = getLabGuide('neuroguide')!;
    expect(neuroguideLab.overview).toMatch(/without AI services, network calls/i);
    expect(neuroguideLab.questions.find((q) => q.id === 'content-sources')?.answer).toMatch(
      /parameter ranges, defaults, references, and limitations are read from the registered model metadata/i,
    );
    expect(getLabGuide('neuroscape')?.overview).toMatch(/not a registered computational model/i);
  });

  it('supports search across model names, parameters, and concepts', () => {
    expect(searchModelGuides('')).toHaveLength(10);
    expect(searchModelGuides('drift rate').map((guide) => guide.modelId)).toContain('cognition-ddm');
    expect(searchModelGuides('receptorKd').map((guide) => guide.modelId)).toContain('neurochem-release-occupancy');
    expect(searchModelGuides('hopfield').map((guide) => guide.modelId)).toContain('memora-hopfield');
    expect(searchModelGuides('zzzz-no-such-term')).toHaveLength(0);
    expect(guidesForLaboratory('neurosynth')).toHaveLength(3);
    expect(guidesForLaboratory('discovery')).toHaveLength(0);
  });
});

describe('NEUROGUIDE NEUROSCAPE grounding', () => {
  it('explains actual regions and connections through the anatomy registry data', () => {
    expect(BRAIN_REGIONS).toHaveLength(10);
    expect(BRAIN_CONNECTIONS.length).toBeGreaterThanOrEqual(18);
    const regionNames = BRAIN_REGIONS.map((region) => region.name);
    for (const name of ['Frontal lobe', 'Hippocampus', 'Thalamus', 'Basal ganglia']) {
      expect(regionNames).toContain(name);
    }
    for (const region of BRAIN_REGIONS) {
      expect(region.location.length).toBeGreaterThan(30);
      expect(region.functions.length).toBeGreaterThan(0);
      expect(region.nuance.length).toBeGreaterThan(0);
      expect(BRAIN_REGION_GROUP_LABELS[region.group]).toBeTruthy();
      for (const id of region.references) expect(getReference(id), `${region.id}: ${id}`).toBeDefined();
      const incident = connectionsForRegion(region.id);
      expect(incident.length, region.id).toBeGreaterThan(0);
    }
    for (const connection of BRAIN_CONNECTIONS) {
      expect(connection.label.length).toBeGreaterThan(3);
      expect(connection.description.length).toBeGreaterThan(30);
      expect(BRAIN_CONNECTION_TYPE_META[connection.type].label).toBeTruthy();
      expect(BRAIN_CONNECTION_TYPE_META[connection.type].description.length).toBeGreaterThan(30);
      for (const id of connection.references) expect(getReference(id), `${connection.id}: ${id}`).toBeDefined();
    }
    // Educational pathways and functional associations are explicitly distinguished.
    const types = new Set(BRAIN_CONNECTIONS.map((connection) => connection.type));
    expect(types.has('anatomical')).toBe(true);
    expect(types.has('educational-pathway')).toBe(true);
    expect(types.has('functional-association')).toBe(true);
    // Every explicit functional-association connection is explained as not a direct anatomical claim.
    expect(BRAIN_CONNECTION_TYPE_META['functional-association'].description).toMatch(/not claimed to be a direct anatomical connection/i);
  });
});
