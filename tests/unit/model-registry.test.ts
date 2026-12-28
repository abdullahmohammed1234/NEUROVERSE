import { describe, expect, it } from 'vitest';
import {
  ENGINE_SPEC_VERSION,
  createReproducibilityRecord,
  validateExperimentConfiguration,
  validationResult,
  validationSuccess,
  type ExperimentConfiguration,
  type SimulationModel,
  type SimulationParameters,
  type SimulationResult,
  type SimulationState,
} from '@/engine/core';
import {
  ModelRegistry,
  modelRegistry,
  validateModelDefinition,
  type AnySimulationModel,
} from '@/engine/registry';
import { registerBuiltInModels } from '@/app/bootstrap/registerModels';

/* ---------------------------------------------------------------- test models */

interface RelayParams extends SimulationParameters {
  threshold: number;
}

interface RelayData {
  value: number;
  spikes: number;
}

type RelayState = SimulationState<RelayData>;
type RelayResult = SimulationResult<{ finalValue: number; spikes: number }>;

/** A narrow typed test model. Not a scientific model; used only to exercise contracts. */
function createRelayModel(id = 'relay-unit'): SimulationModel<RelayParams, RelayResult, RelayState> {
  return {
    id,
    name: 'Relay Unit (test model)',
    version: '1.0.0',
    description: 'Test-only model used to exercise the registry.',
    parameters: [
      { key: 'threshold', label: 'Threshold', description: 'Level at which a count is recorded', defaultValue: 1, unit: 'mV' },
    ],
    references: ['gerstner-2014'],
    limitations: ['Test model only. It does not represent a neuron.'],
    validate(params) {
      if (!(params.threshold > 0)) {
        return validationResult([{ path: 'threshold', message: 'Threshold must be greater than zero.', severity: 'error' }]);
      }
      return validationSuccess();
    },
    initialize(params, seed) {
      return { time: 0, step: 0, data: { value: (seed % 5) * 0.1, spikes: params.threshold > 100 ? 1 : 0 } };
    },
    step(state, dt) {
      const value = state.data.value + dt;
      const crossed = value >= 1 && state.data.value < 1;
      return {
        time: state.time + dt,
        step: state.step + 1,
        data: { value: crossed ? 0 : value, spikes: state.data.spikes + (crossed ? 1 : 0) },
      };
    },
    getResults(state) {
      return {
        modelId: id,
        modelVersion: '1.0.0',
        seed: 0,
        settings: { dt: 0.1, duration: state.time, unit: 'ms' },
        completed: true,
        data: { finalValue: state.data.value, spikes: state.data.spikes },
      };
    },
  };
}

function asAnyModel(overrides: Record<string, unknown>): AnySimulationModel {
  return { ...createRelayModel(), ...overrides } as unknown as AnySimulationModel;
}

/* ---------------------------------------------------------------------- tests */

describe('model registry', () => {
  it('registers the ten built-in models once at bootstrap', () => {
    registerBuiltInModels();
    registerBuiltInModels(); // idempotent
    expect(modelRegistry.size).toBe(10);

    const expected: ReadonlyArray<[string, string, string]> = [
      ['neurogenesis-lif', 'neurogenesis', '1.0.0'],
      ['memora-stdp', 'memora', '1.0.0'],
      ['memora-hopfield', 'memora', '1.0.0'],
      ['neurosynth-artificial-network', 'neurosynth', '1.0.0'],
      ['neurosynth-spiking-network', 'neurosynth', '1.0.0'],
      ['neurosynth-rate-vs-timing', 'neurosynth', '1.0.0'],
      ['cognition-ddm', 'cognition', '1.0.0'],
      ['waves-synthetic-spectrum', 'waves', '1.0.0'],
      ['neuropath-basal-ganglia', 'neuropath', '1.0.0'],
      ['neurochem-release-occupancy', 'neurochem', '1.0.0'],
    ];
    expect(new Set(expected.map(([modelId]) => modelId)).size).toBe(10);
    for (const [modelId, laboratoryId, version] of expected) {
      const registration = modelRegistry.get(modelId);
      expect(registration, modelId).toBeDefined();
      expect(registration?.laboratoryId).toBe(laboratoryId);
      expect(registration?.model.version).toBe(version);
      expect(registration?.model.references.length).toBeGreaterThan(0);
      expect(registration?.model.limitations.length).toBeGreaterThan(0);
      expect(validateModelDefinition(registration!.model).valid).toBe(true);
      for (const referenceId of registration!.model.references) {
        expect(referenceId.trim().length).toBeGreaterThan(0);
      }
    }

    expect(modelRegistry.listByLaboratory('neurogenesis').map((entry) => entry.model.id)).toEqual([
      'neurogenesis-lif',
    ]);
    expect(modelRegistry.listByLaboratory('memora').map((entry) => entry.model.id)).toEqual([
      'memora-hopfield',
      'memora-stdp',
    ]);
    expect(modelRegistry.listByLaboratory('neurosynth').map((entry) => entry.model.id)).toEqual([
      'neurosynth-artificial-network',
      'neurosynth-rate-vs-timing',
      'neurosynth-spiking-network',
    ]);
    expect(modelRegistry.listByLaboratory('cognition').map((entry) => entry.model.id)).toEqual([
      'cognition-ddm',
    ]);
    expect(modelRegistry.listByLaboratory('waves').map((entry) => entry.model.id)).toEqual([
      'waves-synthetic-spectrum',
    ]);
    expect(modelRegistry.listByLaboratory('neuropath').map((entry) => entry.model.id)).toEqual([
      'neuropath-basal-ganglia',
    ]);
    expect(modelRegistry.listByLaboratory('neurochem').map((entry) => entry.model.id)).toEqual([
      'neurochem-release-occupancy',
    ]);
    // NEUROSCAPE is an anatomy explorer, not a simulation model.
    expect(modelRegistry.listByLaboratory('neuroscape')).toEqual([]);
    expect(modelRegistry.list().some((entry) => entry.model.id.includes('neuroscape'))).toBe(false);
    expect(expected.some(([, laboratoryId]) => laboratoryId === 'neuroscape')).toBe(false);
  });

  it('registers a typed model with its laboratory and exposes lookups', () => {
    const registry = new ModelRegistry();
    const model = createRelayModel();
    const registration = registry.register({ model, laboratoryId: 'neurogenesis' });

    expect(registration.model).toBe(model);
    expect(registration.laboratoryId).toBe('neurogenesis');
    expect(Number.isNaN(Date.parse(registration.registeredAt))).toBe(false);
    expect(registry.size).toBe(1);
    expect(registry.has('relay-unit')).toBe(true);
    expect(registry.get('relay-unit')?.model.name).toBe('Relay Unit (test model)');
    expect(registry.getModel('relay-unit')).toBe(model);
    expect(registry.get('missing')).toBeUndefined();
    expect(registry.getModel('missing')).toBeUndefined();
  });

  it('runs a registered model through the contract without a hidden engine', () => {
    const registry = new ModelRegistry([{ model: createRelayModel(), laboratoryId: 'neurogenesis' }]);
    const model = registry.getModel('relay-unit');
    expect(model).toBeDefined();
    if (!model) return;

    const params: RelayParams = { threshold: 1 };
    expect(model.validate(params).valid).toBe(true);

    const initial = model.initialize(params, 7) as RelayState;
    const next = model.step(initial, 0.5, params) as RelayState;

    // step() must be pure: the previous state is untouched.
    expect(initial.step).toBe(0);
    expect(initial.time).toBe(0);
    expect(initial.data.value).toBeCloseTo(0.2);
    expect(next.step).toBe(1);
    expect(next.time).toBeCloseTo(0.5);
    expect(next.data.value).toBeCloseTo(0.7);

    const result = model.getResults(next) as RelayResult;
    expect(result.modelId).toBe('relay-unit');
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.completed).toBe(true);
  });

  it('is deterministic for the same parameters and seed', () => {
    const model = createRelayModel();
    const params: RelayParams = { threshold: 1 };
    expect(model.initialize(params, 42)).toEqual(model.initialize(params, 42));
    expect(model.initialize(params, 42)).not.toEqual(model.initialize(params, 43));
  });

  it('rejects duplicate model IDs', () => {
    const registry = new ModelRegistry();
    registry.register({ model: createRelayModel(), laboratoryId: 'neurogenesis' });
    expect(() => registry.register({ model: createRelayModel(), laboratoryId: 'memora' })).toThrow(/already registered/);
    expect(registry.size).toBe(1);
  });

  it('requires a laboratory ID', () => {
    const registry = new ModelRegistry();
    expect(() => registry.register({ model: createRelayModel(), laboratoryId: '  ' })).toThrow(/laboratoryId is required/);
  });

  it('validates model definitions before registration', () => {
    expect(validateModelDefinition(createRelayModel()).valid).toBe(true);
    expect(validateModelDefinition(asAnyModel({ id: 'Bad ID' })).valid).toBe(false);
    expect(validateModelDefinition(asAnyModel({ name: '  ' })).valid).toBe(false);
    expect(validateModelDefinition(asAnyModel({ version: 'v1' })).valid).toBe(false);
    expect(validateModelDefinition(asAnyModel({ references: [] })).valid).toBe(false);
    expect(validateModelDefinition(asAnyModel({ limitations: [] })).valid).toBe(false);
    expect(validateModelDefinition(asAnyModel({ step: undefined })).valid).toBe(false);

    const registry = new ModelRegistry();
    expect(() => registry.register({ model: asAnyModel({ version: '1' }), laboratoryId: 'neurogenesis' })).toThrow(
      /Invalid model definition/,
    );
    expect(() =>
      registry.register({ model: asAnyModel({ references: [] }), laboratoryId: 'neurogenesis' }),
    ).toThrow(/references/);
    expect(registry.size).toBe(0);
  });

  it('lists models sorted by ID and filters by laboratory', () => {
    const registry = new ModelRegistry();
    registry.register({ model: createRelayModel('zeta-unit'), laboratoryId: 'memora' });
    registry.register({ model: createRelayModel('alpha-unit'), laboratoryId: 'neurogenesis' });
    registry.register({ model: createRelayModel('mid-unit'), laboratoryId: 'neurogenesis' });

    expect(registry.list().map((entry) => entry.model.id)).toEqual(['alpha-unit', 'mid-unit', 'zeta-unit']);
    expect(registry.listByLaboratory('neurogenesis').map((entry) => entry.model.id)).toEqual([
      'alpha-unit',
      'mid-unit',
    ]);
    expect(registry.listByLaboratory('waves')).toEqual([]);
  });

  it('unregisters and clears entries', () => {
    const registry = new ModelRegistry([
      { model: createRelayModel('alpha-unit'), laboratoryId: 'neurogenesis' },
      { model: createRelayModel('beta-unit'), laboratoryId: 'memora' },
    ]);
    expect(registry.unregister('alpha-unit')).toBe(true);
    expect(registry.unregister('alpha-unit')).toBe(false);
    expect(registry.size).toBe(1);
    registry.clear();
    expect(registry.size).toBe(0);
    expect(registry.list()).toEqual([]);
  });
});

describe('experiment configuration and reproducibility contracts', () => {
  const validConfiguration: ExperimentConfiguration = {
    laboratoryId: 'neurogenesis',
    modelId: 'lif-neuron',
    modelVersion: '1.0.0',
    parameters: { threshold: -54, tau: 10 },
    initialConditions: { v: -70 },
    seed: 12345,
    settings: { dt: 0.1, duration: 200, unit: 'ms' },
  };

  it('accepts a complete experiment configuration', () => {
    expect(validateExperimentConfiguration(validConfiguration)).toEqual(validationSuccess());
  });

  it('reports clear issue paths for invalid configurations', () => {
    const check = (patch: Partial<ExperimentConfiguration>) =>
      validateExperimentConfiguration({ ...validConfiguration, ...patch });

    expect(check({ laboratoryId: 'NEURO GENESIS' }).issues[0]?.path).toBe('laboratoryId');
    expect(check({ modelId: 'LIF' }).issues[0]?.path).toBe('modelId');
    expect(check({ modelVersion: '' }).issues[0]?.path).toBe('modelVersion');
    expect(check({ seed: -1 }).issues[0]?.path).toBe('seed');
    expect(check({ seed: 1.5 }).issues[0]?.path).toBe('seed');
    expect(check({ settings: { dt: 0, duration: 200, unit: 'ms' } }).issues[0]?.path).toBe('settings.dt');
    expect(check({ settings: { dt: 0.1, duration: -5, unit: 'ms' } }).issues[0]?.path).toBe('settings.duration');
    expect(check({ parameters: { threshold: Number.NaN } }).issues[0]?.path).toBe('parameters.threshold');
    expect(check({ initialConditions: { v: Number.POSITIVE_INFINITY } }).issues[0]?.path).toBe(
      'initialConditions.v',
    );
    expect(check({ seed: -1 }).valid).toBe(false);
  });

  it('records every ingredient needed to rebuild a run', () => {
    const record = createReproducibilityRecord({
      experimentId: 'n-01-lif-step',
      appVersion: '0.1.0',
      results: { completed: true, output: { spikes: [21.4, 39.8] } },
      ...validConfiguration,
      references: ['abbott-1999', 'gerstner-2014'],
      limitations: ['Point neuron without ion-channel dynamics.'],
      recordedAt: '2026-12-27T10:00:00.000Z',
    });

    expect(record.schemaVersion).toBe(1);
    expect(record.engineVersion).toBe(ENGINE_SPEC_VERSION);
    expect(record.recordedAt).toBe('2026-12-27T10:00:00.000Z');
    expect(record.appVersion).toBe('0.1.0');
    expect(record.modelId).toBe('lif-neuron');
    expect(record.modelVersion).toBe('1.0.0');
    expect(record.seed).toBe(12345);
    expect(record.parameters).toEqual({ threshold: -54, tau: 10 });
    expect(record.initialConditions).toEqual({ v: -70 });
    expect(record.settings).toEqual({ dt: 0.1, duration: 200, unit: 'ms' });
    expect(record.references).toEqual(['abbott-1999', 'gerstner-2014']);
    expect(record.limitations).toEqual(['Point neuron without ion-channel dynamics.']);
    expect(record.results).toEqual({ completed: true, output: { spikes: [21.4, 39.8] } });
  });

  it('defaults results to null before a run and freezes the record', () => {
    const record = createReproducibilityRecord({
      experimentId: 'n-01-lif-step',
      appVersion: '0.1.0',
      ...validConfiguration,
      parameters: { threshold: -54, sweeps: [1, 2, 3] },
      references: ['abbott-1999'],
      limitations: ['Point neuron without ion-channel dynamics.'],
    });

    expect(record.results).toBeNull();
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record.parameters)).toBe(true);
    expect(Object.isFrozen(record.settings)).toBe(true);
    expect(() => {
      (record.parameters as Record<string, unknown>).threshold = 0;
    }).toThrow(TypeError);
  });

  it('clones inputs so later mutations cannot change a record', () => {
    const parameters = { threshold: -54, sweeps: [1, 2, 3] };
    const settings = { dt: 0.1, duration: 200, unit: 'ms' as const };
    const record = createReproducibilityRecord({
      experimentId: 'n-01-lif-step',
      appVersion: '0.1.0',
      ...validConfiguration,
      parameters,
      settings,
      references: ['abbott-1999'],
      limitations: ['Point neuron without ion-channel dynamics.'],
    });

    parameters.threshold = 0;
    parameters.sweeps.push(4);
    settings.dt = 99;

    expect(record.parameters.threshold).toBe(-54);
    expect(record.parameters.sweeps).toEqual([1, 2, 3]);
    expect(record.settings.dt).toBe(0.1);
  });
});
