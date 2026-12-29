import { describe, expect, it } from 'vitest';
import {
  getAvailabilityMeta,
  getLaboratory,
  getOpenLaboratory,
  isLaboratoryId,
  LABORATORIES,
  listLaboratoriesByAvailability,
} from '@/laboratories/registry';

const EXPECTED_IDS = [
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

const EXPECTED_NAMES = [
  'NEUROGENESIS',
  'MEMORA',
  'NEUROSYNTH',
  'COGNITION',
  'NEUROPATH',
  'NEUROSCAPE',
  'WAVES',
  'NEUROCHEM',
  'DISCOVERY',
  'NEUROGUIDE',
];

describe('laboratory registry', () => {
  it('contains exactly the ten planned laboratories in editorial order', () => {
    expect(LABORATORIES).toHaveLength(10);
    expect(LABORATORIES.map((laboratory) => laboratory.id)).toEqual(EXPECTED_IDS);
    expect(LABORATORIES.map((laboratory) => laboratory.name)).toEqual(EXPECTED_NAMES);
    expect(LABORATORIES.map((laboratory) => laboratory.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('has unique IDs, names, and routes', () => {
    expect(new Set(LABORATORIES.map((laboratory) => laboratory.id)).size).toBe(10);
    expect(new Set(LABORATORIES.map((laboratory) => laboratory.name)).size).toBe(10);
    expect(new Set(LABORATORIES.map((laboratory) => laboratory.route)).size).toBe(10);
  });

  it('gives every laboratory complete, well-formed metadata', () => {
    for (const laboratory of LABORATORIES) {
      expect(laboratory.route).toBe(`/labs/${laboratory.id}`);
      expect(laboratory.icon).toBe(laboratory.id);
      expect(laboratory.category.trim().length).toBeGreaterThan(0);
      expect(laboratory.shortDescription.trim().length).toBeGreaterThan(10);
      expect(laboratory.description.trim().length).toBeGreaterThan(40);
      expect(laboratory.topics.length).toBeGreaterThanOrEqual(3);
      expect(laboratory.topics.every((topic) => topic.trim().length > 0)).toBe(true);
      expect(new Set(laboratory.topics).size).toBe(laboratory.topics.length);
      expect(laboratory.plannedExperiments.length).toBeGreaterThanOrEqual(1);
      expect(laboratory.milestone).toMatch(/^M\d+$/);
      for (const experiment of laboratory.plannedExperiments) {
        expect(experiment.title.trim().length).toBeGreaterThan(0);
        expect(experiment.description.trim().length).toBeGreaterThan(20);
        expect(experiment.milestone).toMatch(/^(M\d+|Future)$/);
      }
      expect(['available', 'preview', 'in-development']).toContain(laboratory.availability);
    }
  });

  it('marks all ten laboratories as available, including the M5 DISCOVERY and NEUROGUIDE integration laboratories', () => {
    const available = listLaboratoriesByAvailability('available');
    expect(available.map((laboratory) => laboratory.id)).toEqual([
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
    ]);
    expect(getOpenLaboratory()?.id).toBe('neurogenesis');
    const byId = new Map(available.map((laboratory) => [laboratory.id, laboratory]));

    expect(byId.get('neurogenesis')?.milestone).toBe('M1');
    expect(byId.get('neurogenesis')?.statusSummary).toMatch(/leaky integrate-and-fire/i);
    expect(byId.get('memora')?.milestone).toBe('M2');
    expect(byId.get('memora')?.statusSummary).toMatch(/STDP/i);
    expect(byId.get('memora')?.statusSummary).toMatch(/Associative memory/i);
    expect(byId.get('memora')?.statusSummary).toMatch(/Hebbian/i);
    expect(byId.get('neurosynth')?.milestone).toBe('M3');
    expect(byId.get('neurosynth')?.statusSummary).toMatch(/artificial feedforward network/i);
    expect(byId.get('neurosynth')?.statusSummary).toMatch(/spiking network/i);
    expect(byId.get('neurosynth')?.statusSummary).toMatch(/rate-versus-timing/i);
    expect(byId.get('cognition')?.milestone).toBe('M3');
    expect(byId.get('cognition')?.statusSummary).toMatch(/drift diffusion model/i);
    expect(byId.get('cognition')?.statusSummary).toMatch(/single-trial/i);
    expect(byId.get('cognition')?.statusSummary).toMatch(/multi-trial/i);
    expect(byId.get('neuropath')?.milestone).toBe('M4');
    expect(byId.get('neuropath')?.statusSummary).toMatch(/basal ganglia/i);
    expect(byId.get('neuropath')?.statusSummary).toMatch(/dopamine/i);
    expect(byId.get('neuropath')?.statusSummary).toMatch(/deterministic/i);
    expect(byId.get('neuropath')?.description).toMatch(/not a model of Parkinson's disease/i);
    expect(byId.get('neuroscape')?.milestone).toBe('M4');
    expect(byId.get('neuroscape')?.statusSummary).toMatch(/brain explorer/i);
    expect(byId.get('neuroscape')?.statusSummary).toMatch(/ten regions/i);
    expect(byId.get('neuroscape')?.statusSummary).toMatch(/three explicit connection types/i);
    expect(byId.get('neuroscape')?.statusSummary).toMatch(/not recorded as a scientific experiment/i);
    expect(byId.get('neuroscape')?.description).toMatch(/not a simulation model/i);
    expect(byId.get('waves')?.milestone).toBe('M2');
    expect(byId.get('waves')?.statusSummary).toMatch(/synthetic/i);
    expect(byId.get('neurochem')?.milestone).toBe('M4');
    expect(byId.get('neurochem')?.statusSummary).toMatch(/release/i);
    expect(byId.get('neurochem')?.statusSummary).toMatch(/occupancy/i);
    expect(byId.get('neurochem')?.statusSummary).toMatch(/neurotransmitter profiles/i);
    expect(byId.get('neurochem')?.statusSummary).toMatch(/deterministic/i);
    for (const laboratory of available) {
      expect(laboratory.statusSummary).toBeTruthy();
      expect(laboratory.integrityNote).toBeTruthy();
    }
    for (const experiment of byId.get('memora')?.plannedExperiments ?? []) {
      expect(experiment.milestone).toBe('Future');
    }
    for (const experiment of byId.get('waves')?.plannedExperiments ?? []) {
      expect(experiment.milestone).toBe('Future');
    }
    for (const experiment of byId.get('neurosynth')?.plannedExperiments ?? []) {
      expect(experiment.milestone).toBe('Future');
    }
    for (const experiment of byId.get('cognition')?.plannedExperiments ?? []) {
      expect(experiment.milestone).toBe('Future');
    }
    for (const id of ['neuropath', 'neuroscape', 'neurochem', 'discovery', 'neuroguide'] as const) {
      for (const experiment of byId.get(id)?.plannedExperiments ?? []) {
        expect(experiment.milestone, `${id}: ${experiment.title}`).toBe('Future');
      }
    }
    expect(byId.get('discovery')?.milestone).toBe('M5');
    expect(byId.get('discovery')?.statusSummary).toMatch(/experiment studio/i);
    expect(byId.get('discovery')?.statusSummary).toMatch(/ten registered models/i);
    expect(byId.get('discovery')?.integrityNote).toMatch(/never executed automatically/i);
    expect(byId.get('neuroguide')?.milestone).toBe('M5');
    expect(byId.get('neuroguide')?.statusSummary).toMatch(/ten registered models/i);
    expect(byId.get('neuroguide')?.statusSummary).toMatch(/no AI service/i);
    expect(byId.get('neuroguide')?.integrityNote).toMatch(/never provide medical/i);
    expect(byId.get('neuroscape')?.description).toMatch(/not a simulation model/i);
    expect(listLaboratoriesByAvailability('preview')).toHaveLength(0);
    expect(listLaboratoriesByAvailability('in-development')).toHaveLength(0);
  });

  it('keeps availability labels honest about what exists', () => {
    const availableMeta = getAvailabilityMeta('available');
    const previewMeta = getAvailabilityMeta('preview');
    const upcomingMeta = getAvailabilityMeta('in-development');
    expect(availableMeta.label).toBe('Available');
    expect(availableMeta.detail).toMatch(/registered scientific model/i);
    expect(previewMeta.detail).toMatch(/no complete simulation model/i);
    expect(upcomingMeta.label).toBe('In development');
    expect(upcomingMeta.detail).toMatch(/no working functionality/i);
    expect(availableMeta.tone).toBe('positive');
    expect(upcomingMeta.tone).toBe('neutral');
  });

  it('looks up laboratories by ID and rejects unknown IDs', () => {
    expect(getLaboratory('waves')?.name).toBe('WAVES');
    expect(getLaboratory('does-not-exist')).toBeUndefined();
    expect(isLaboratoryId('memory')).toBe(false);
    expect(isLaboratoryId('discovery')).toBe(true);
  });

  it('marks NEUROPATH, NEUROSCAPE, NEUROCHEM, and WAVES with explicit integrity notes', () => {
    expect(getLaboratory('neuropath')?.integrityNote).toMatch(/not provide medical information/i);
    expect(getLaboratory('neuropath')?.integrityNote).toMatch(/must not be used/i);
    expect(getLaboratory('neuropath')?.integrityNote).toMatch(/not a model of Parkinson's disease/i);
    expect(getLaboratory('neuroscape')?.integrityNote).toMatch(/simplified schematics/i);
    expect(getLaboratory('neuroscape')?.integrityNote).toMatch(/not.*surgical references/i);
    expect(getLaboratory('neuroscape')?.integrityNote).toMatch(/not a simulation model/i);
    expect(getLaboratory('neurochem')?.integrityNote).toMatch(/arbitrary/i);
    expect(getLaboratory('neurochem')?.integrityNote).toMatch(/does not describe any specific drug/i);
    expect(getLaboratory('neurochem')?.integrityNote).toMatch(/does not provide medical advice/i);
    expect(getLaboratory('waves')?.integrityNote).toMatch(/not patient recordings/i);
    expect(getLaboratory('waves')?.integrityNote).toMatch(/not clinical EEG/i);
  });
});
