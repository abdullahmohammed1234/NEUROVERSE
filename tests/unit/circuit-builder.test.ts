import { describe, expect, it } from 'vitest';
import {
  BASAL_GANGLIA_POPULATION_IDS,
  DEFAULT_BASAL_GANGLIA_PARAMETERS,
  DEFAULT_BASAL_GANGLIA_SETTINGS,
  runBasalGangliaSimulation,
  summarizeBasalGangliaResult,
} from '@/engine/networks/basal-ganglia';
import {
  CIRCUIT_MAX_CONNECTIONS,
  CIRCUIT_MAX_POPULATIONS,
  CIRCUIT_PRESETS,
  DEFAULT_CIRCUIT_SETTINGS,
  addCircuitConnection,
  addCircuitPopulation,
  buildCircuitRecord,
  cloneCircuitConfig,
  createCircuitHistory,
  defaultCircuitConfig,
  exportCircuitRecordJson,
  getCircuitPreset,
  parseCircuitImport,
  pushCircuitHistory,
  redoCircuitHistory,
  removeCircuitConnection,
  removeCircuitPopulation,
  renameCircuit,
  runCircuitSimulation,
  summarizeCircuitResult,
  undoCircuitHistory,
  updateCircuitConnection,
  updateCircuitPopulation,
  validateCircuitConfig,
  validateCircuitConfiguration,
  validateCircuitSettings,
} from '@/engine/networks/circuit';

describe('NEUROPATH circuit builder engine', () => {
  it('reproduces the fixed basal ganglia baseline exactly for its preset', () => {
    const preset = getCircuitPreset('basal-ganglia-baseline');
    expect(preset).toBeDefined();
    const circuitResult = runCircuitSimulation(preset!.config, DEFAULT_BASAL_GANGLIA_SETTINGS);
    const basalResult = runBasalGangliaSimulation(
      { ...DEFAULT_BASAL_GANGLIA_PARAMETERS },
      DEFAULT_BASAL_GANGLIA_SETTINGS,
    );
    for (const id of BASAL_GANGLIA_POPULATION_IDS) {
      expect(circuitResult.data.activities[id]).toEqual(basalResult.data.activities[id]);
    }
    const circuitSummary = summarizeCircuitResult(circuitResult);
    const basalSummary = summarizeBasalGangliaResult(basalResult);
    expect(circuitSummary.finalActivities).toEqual(basalSummary.finalActivities);
    expect(circuitSummary.meanActivities).toEqual(basalSummary.meanActivities);
    expect(circuitSummary.peakActivities).toEqual(basalSummary.peakActivities);
    expect(circuitSummary.stepCount).toBe(basalSummary.stepCount);
  });

  it('has only valid presets and the default config is valid', () => {
    expect(CIRCUIT_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of CIRCUIT_PRESETS) {
      const check = validateCircuitConfiguration(preset.config, DEFAULT_CIRCUIT_SETTINGS);
      expect(check.valid, preset.id).toBe(true);
    }
    expect(validateCircuitConfig(defaultCircuitConfig()).valid).toBe(true);
  });

  it('is deterministic and runs every preset', () => {
    for (const preset of CIRCUIT_PRESETS) {
      const settings = { dt: 0.5, duration: 100, unit: 'ms' as const };
      const a = runCircuitSimulation(preset.config, settings);
      const b = runCircuitSimulation(preset.config, settings);
      expect(a.data.activities).toEqual(b.data.activities);
      expect(a.seed).toBe(0);
      expect(a.data.randomness).toBe('none');
      expect(a.data.stepCount).toBe(200);
      expect(a.data.timesMs.length).toBe(201);
    }
  });

  it('integrates the documented Euler equation for a hand-computed case', () => {
    const config = {
      schemaVersion: 1 as const,
      name: 'Hand check',
      populations: [
        { id: 'a', name: 'A', type: 'cortex' as const, timeConstantMs: 10, externalInput: 1, initialActivity: 0 },
        { id: 'b', name: 'B', type: 'striatum' as const, timeConstantMs: 10, externalInput: 0, initialActivity: 0.5 },
      ],
      connections: [
        { id: 'a-to-b', from: 'a', to: 'b', sign: 'excitatory' as const, weight: 0.5 },
      ],
    };
    const result = runCircuitSimulation(config, { dt: 0.5, duration: 100, unit: 'ms' });
    const dt = 0.5;
    const tau = 10;
    const a1 = 0 + (dt / tau) * (1 - 0);
    const bDrive = Math.max(0, 0.5 * 0);
    const b1 = 0.5 + (dt / tau) * (bDrive - 0.5);
    expect(result.data.activities.a?.[1]).toBeCloseTo(a1, 12);
    expect(result.data.activities.b?.[1]).toBeCloseTo(b1, 12);
    // Deterministic seed field and non-negative activities.
    expect(result.data.activities.a?.every((value) => value >= 0)).toBe(true);
  });

  it('rejects invalid graphs, parameter ranges, dangling connections, duplicates and limits', () => {
    const base = defaultCircuitConfig();
    expect(validateCircuitConfig({ ...base, populations: base.populations.slice(0, 1) }).valid).toBe(false);
    expect(validateCircuitConfig({ ...base, connections: [] }).valid).toBe(true);
    expect(
      validateCircuitConfig({
        ...base,
        connections: [...base.connections, { id: 'dangling', from: 'cortex', to: 'missing', sign: 'excitatory', weight: 0.5 }],
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        connections: [...base.connections, { id: 'self', from: 'cortex', to: 'cortex', sign: 'excitatory', weight: 0.5 }],
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        connections: [
          ...base.connections,
          { id: 'dup-pair', from: 'cortex', to: 'direct', sign: 'excitatory', weight: 0.5 },
        ],
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        populations: base.populations.map((population, index) =>
          index === 0 ? { ...population, timeConstantMs: 4 } : population,
        ),
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        populations: base.populations.map((population, index) =>
          index === 0 ? { ...population, externalInput: 3 } : population,
        ),
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        connections: base.connections.map((connection, index) =>
          index === 0 ? { ...connection, weight: 0 } : connection,
        ),
      }).valid,
    ).toBe(false);
    expect(
      validateCircuitConfig({
        ...base,
        populations: base.populations.map((population, index) =>
          index === 0 ? { ...population, type: 'unknown' as never } : population,
        ),
      }).valid,
    ).toBe(false);
    // Duplicate IDs and names.
    const dupId = cloneCircuitConfig(base);
    (dupId.populations[1] as { id: string }).id = 'cortex';
    expect(validateCircuitConfig(dupId).valid).toBe(false);
    const dupName = cloneCircuitConfig(base);
    (dupName.populations[1] as { name: string }).name = 'Cortex';
    expect(validateCircuitConfig(dupName).valid).toBe(false);
    // Connection id duplicate.
    expect(
      validateCircuitConfig({
        ...base,
        connections: [...base.connections, { id: base.connections[0]!.id, from: 'cortex', to: 'gpe', sign: 'excitatory', weight: 0.5 }],
      }).valid,
    ).toBe(false);
  });

  it('enforces node and edge count limits', () => {
    let config = defaultCircuitConfig();
    // 7 nodes → add up to 10, then reject.
    for (const type of ['cortex', 'thalamus', 'striatum'] as const) {
      const addition = addCircuitPopulation(config, type);
      expect(addition.ok).toBe(true);
      config = addition.config;
    }
    expect(config.populations.length).toBe(CIRCUIT_MAX_POPULATIONS);
    const tooMany = addCircuitPopulation(config, 'cortex');
    expect(tooMany.ok).toBe(false);
    expect(tooMany.config.populations.length).toBe(CIRCUIT_MAX_POPULATIONS);

    // Edge limit.
    let edgeConfig = defaultCircuitConfig();
    let guard = 0;
    while (edgeConfig.connections.length < CIRCUIT_MAX_CONNECTIONS && guard < 100) {
      guard += 1;
      const ids = edgeConfig.populations.map((p) => p.id);
      let added = false;
      for (const from of ids) {
        for (const to of ids) {
          if (from === to) continue;
          if (edgeConfig.connections.some((c) => c.from === from && c.to === to)) continue;
          const result = addCircuitConnection(edgeConfig, from, to, 'excitatory', 0.4);
          if (result.ok) {
            edgeConfig = result.config;
            added = true;
            break;
          }
        }
        if (added) break;
      }
      if (!added) break;
    }
    expect(edgeConfig.connections.length).toBe(CIRCUIT_MAX_CONNECTIONS);
    const rejected = addCircuitConnection(edgeConfig, 'cortex', 'stn', 'excitatory', 0.5);
    expect(rejected.ok).toBe(false);
  });

  it('validates settings ranges and step limits', () => {
    expect(validateCircuitSettings({ dt: 1, duration: 1000, unit: 'ms' }).valid).toBe(true);
    expect(validateCircuitSettings({ dt: 0.1, duration: 1000, unit: 'ms' }).valid).toBe(false);
    expect(validateCircuitSettings({ dt: 1, duration: 50, unit: 'ms' }).valid).toBe(false);
    expect(validateCircuitSettings({ dt: 1, duration: 5000, unit: 'ms' }).valid).toBe(false);
    expect(validateCircuitSettings({ dt: 1, duration: 1000, unit: 's' }).valid).toBe(false);
  });

  it('supports editing, safe deletion, error reporting and undo/redo history', () => {
    let history = createCircuitHistory(defaultCircuitConfig());
    let config = history.present;
    const added = addCircuitPopulation(config, 'stn');
    expect(added.ok).toBe(true);
    history = pushCircuitHistory(history, added.config);
    config = history.present;
    expect(config.populations.length).toBe(8);
    const newId = config.populations[config.populations.length - 1]!.id;

    const renamed = updateCircuitPopulation(config, newId, { name: 'Extra STN', timeConstantMs: 12 });
    expect(renamed.ok).toBe(true);
    history = pushCircuitHistory(history, renamed.config);
    config = history.present;
    expect(config.populations.find((p) => p.id === newId)?.timeConstantMs).toBe(12);

    const badEdit = updateCircuitPopulation(config, newId, { timeConstantMs: 999 });
    expect(badEdit.ok).toBe(false);
    expect(badEdit.message).toContain('time constant');

    const edge = addCircuitConnection(config, 'cortex', newId, 'excitatory', 0.6);
    expect(edge.ok).toBe(true);
    history = pushCircuitHistory(history, edge.config);
    config = history.present;
    const edgeId = config.connections[config.connections.length - 1]!.id;
    expect(edge.config.connections[config.connections.length - 1]!.id).toBe(edgeId);

    const editedEdge = updateCircuitConnection(config, edgeId, { sign: 'inhibitory', weight: 1.2 });
    expect(editedEdge.ok).toBe(true);
    expect(editedEdge.config.connections.find((c) => c.id === edgeId)?.weight).toBe(1.2);
    expect(updateCircuitConnection(config, edgeId, { weight: 5 }).ok).toBe(false);

    // Removing a node drops its attached edges.
    const removed = removeCircuitPopulation(editedEdge.config, newId);
    expect(removed.ok).toBe(true);
    expect(removed.config.connections.some((c) => c.id === edgeId)).toBe(false);
    expect(removed.config.populations.length).toBe(7);
    history = pushCircuitHistory(history, removed.config);

    // Undo / redo round-trip.
    const undone = undoCircuitHistory(history);
    expect(undone.present.populations.length).toBe(8);
    const redone = redoCircuitHistory(undone);
    expect(redone.present.populations.length).toBe(7);
    expect(redoCircuitHistory(redone).present).toEqual(redone.present);

    const removedEdge = removeCircuitConnection(defaultCircuitConfig(), 'cortex-to-direct');
    expect(removedEdge.ok).toBe(true);
    expect(removedEdge.config.connections.length).toBe(10);
    expect(removeCircuitConnection(defaultCircuitConfig(), 'missing').ok).toBe(false);

    // Minimum population count is enforced.
    const twoNode = getCircuitPreset('reciprocal-loop')!.config;
    const removedAtMin = removeCircuitPopulation(twoNode, 'cortex');
    expect(removedAtMin.ok).toBe(false);
    expect(removedAtMin.config.populations.length).toBe(2);

    expect(renameCircuit(twoNode, 'Renamed loop').ok).toBe(true);
    expect(renameCircuit(twoNode, '').ok).toBe(false);
  });

  it('serializes and imports circuit records with strict validation', () => {
    const preset = getCircuitPreset('cortico-thalamic-relay')!;
    const record = buildCircuitRecord(preset.config, { dt: 0.5, duration: 200, unit: 'ms' }, {
      id: 'circuit-test',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const json = exportCircuitRecordJson(record, '2026-01-01T01:00:00.000Z');
    const parsed = parseCircuitImport(json, '2026-01-01T02:00:00.000Z');
    expect(parsed.ok).toBe(true);
    expect(parsed.record?.origin).toBe('imported');
    expect(parsed.record?.config).toEqual(preset.config);
    expect(parsed.record?.settings).toEqual({ dt: 0.5, duration: 200, unit: 'ms' });
    expect(parsed.warnings.length).toBeGreaterThan(0);

    // Malformed JSON, wrong format, tampered config.
    expect(parseCircuitImport('{bad').ok).toBe(false);
    expect(parseCircuitImport(JSON.stringify({ format: 'other' })).ok).toBe(false);
    const wrongVersion = JSON.parse(json) as Record<string, unknown>;
    wrongVersion.exportSchemaVersion = 2;
    expect(parseCircuitImport(JSON.stringify(wrongVersion)).ok).toBe(false);
    const tampered = JSON.parse(json) as { circuit: { config: { connections: { weight: number }[] } } };
    tampered.circuit.config.connections[0]!.weight = 99;
    expect(parseCircuitImport(JSON.stringify(tampered)).ok).toBe(false);
    const dangling = JSON.parse(json) as { circuit: { config: { connections: { to: string }[] } } };
    dangling.circuit.config.connections[0]!.to = 'nowhere';
    expect(parseCircuitImport(JSON.stringify(dangling)).ok).toBe(false);
    expect(parseCircuitImport('x'.repeat(600_000)).ok).toBe(false);
  });
});
