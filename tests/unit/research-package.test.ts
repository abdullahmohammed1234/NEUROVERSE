import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import { defaultCircuitConfig, DEFAULT_CIRCUIT_SETTINGS } from '@/engine/networks/circuit';
import { defaultSignalLabConfig } from '@/engine/signals/waves/signalLab';
import { canonicalHash, canonicalJson } from '@/utils/canonicalHash';
import { executeExperiment, getExperimentAdapter } from '@/experiments/catalog';
import {
  MAX_RESEARCH_PACKAGE_CHARS,
  RESEARCH_PACKAGE_FORMAT,
  buildResearchPackageReport,
  canRecomputeResearchPackage,
  circuitConfigurationHash,
  createCircuitResearchPackage,
  createExperimentResearchPackage,
  createSignalLabResearchPackage,
  experimentConfigurationHash,
  exportResearchPackageJson,
  parseResearchPackageImport,
  recomputeResearchPackage,
  sanitizeStoredResearchPackages,
  signalLabConfigurationHash,
  validateResearchPackage,
  type ResearchPackage,
  type ResearchPackageSubject,
} from '@/experiments/researchPackage';

const ISO = '2026-01-01T00:00:00.000Z';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function makeExperimentRecord() {
  const draft = {
    parameters: { corticalInput: 1.2, directPathwayGain: 1, indirectPathwayGain: 1, subthalamicDrive: 1, dopamineModulation: 1 },
    settings: { dt: 1, duration: 100, unit: 'ms' as const },
    initialCondition: null,
  };
  return executeExperiment(
    {
      title: 'Cortical input test',
      researchQuestion: 'How does cortical input change the reduced basal ganglia output?',
      description: 'Unit test experiment for research packaging.',
      modelId: 'neuropath-basal-ganglia',
      parameters: draft.parameters,
      settings: draft.settings,
      initialCondition: draft.initialCondition,
    },
    {
      id: 'exp-package-test',
      createdAt: ISO,
      executedAt: ISO,
      computeTimeMs: 1,
      appVersion: APP_VERSION,
      origin: 'local',
    },
  ).record;
}

function experimentPackage(): ResearchPackage {
  return createExperimentResearchPackage(makeExperimentRecord(), {
    packageId: 'pkg-experiment-test',
    createdAt: ISO,
    hypothesis: 'Higher cortical input increases cortical activity in the reduced circuit.',
  });
}

describe('canonical configuration hashes', () => {
  it('is stable under key order and changes with content', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] })).toBe('{"a":[2,{"c":3,"d":4}],"b":1}');
    const a = canonicalHash({ b: 1, a: [2, { d: 4, c: 3 }] }, 'domain');
    const b = canonicalHash({ a: [2, { c: 3, d: 4 }], b: 1 }, 'domain');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(canonicalHash({ b: 2, a: [2, { d: 4, c: 3 }] }, 'domain')).not.toBe(a);
    expect(canonicalHash({ b: 1, a: [2, { d: 4, c: 3 }] }, 'other-domain')).not.toBe(a);
  });
});

describe('Track A — reproducible research packages', () => {
  it('creates an experiment package with identity, configuration hash, provenance, methods, report, and stored outputs', () => {
    const pkg = experimentPackage();
    expect(pkg.format).toBe(RESEARCH_PACKAGE_FORMAT);
    expect(pkg.schemaVersion).toBe(1);
    expect(pkg.packageId).toBe('pkg-experiment-test');
    expect(pkg.subjectType).toBe('experiment');
    expect(pkg.provenance.origin).toBe('original');
    expect(pkg.configurationHash).toMatch(/^[0-9a-f]{16}$/);
    expect(pkg.configurationHash).toBe(experimentConfigurationHash(makeExperimentRecord()));
    expect(pkg.application).toEqual({ name: 'NEUROVERSE', version: APP_VERSION });
    expect(pkg.engineSpecVersion).toBe(ENGINE_SPEC_VERSION);
    expect(pkg.researchQuestion).toMatch(/cortical input/i);
    expect(pkg.hypothesis).toMatch(/Higher cortical input/);
    expect(pkg.methods.length).toBeGreaterThan(0);
    expect(pkg.limitations.length).toBeGreaterThan(0);
    expect(pkg.references.length).toBeGreaterThan(0);
    expect(pkg.subject.kind).toBe('experiment');
    if (pkg.subject.kind === 'experiment') {
      expect(pkg.subject.experiment.summary).toBeDefined();
      expect(pkg.subject.experiment.output).not.toBeNull();
    }
    expect(pkg.reportMarkdown).toContain('# NEUROVERSE research package');
    expect(pkg.reportMarkdown).toContain(pkg.configurationHash);
    expect(pkg.reportMarkdown).toContain('No model, signal generator, or integrator was executed');
    expect(pkg.reportMarkdown).toContain('## Limitations');
    expect(validateResearchPackage(clone(pkg)).pkg).not.toBeNull();
  });

  it('round-trips export/import, preserves provenance, and distinguishes imported vs recomputed results', () => {
    const pkg = experimentPackage();
    const json = exportResearchPackageJson(pkg, '2026-01-02T00:00:00.000Z');
    expect(JSON.parse(json).format).toBe(RESEARCH_PACKAGE_FORMAT);
    const imported = parseResearchPackageImport(json, '2026-01-03T00:00:00.000Z');
    expect(imported.ok).toBe(true);
    expect(imported.pkg).toBeDefined();
    const importedPkg = imported.pkg!;
    expect(importedPkg.packageId).toBe(pkg.packageId);
    expect(importedPkg.createdAt).toBe(pkg.createdAt);
    expect(importedPkg.configurationHash).toBe(pkg.configurationHash);
    expect(importedPkg.provenance.origin).toBe('imported');
    expect(importedPkg.provenance.importedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(importedPkg.provenance.exportedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(importedPkg.provenance.recomputeMatchesStored).toBeUndefined();
    expect(importedPkg.provenance.notes.some((note) => /not executed or independently reproduced/i.test(note))).toBe(true);
    expect(imported.warnings.join(' ')).toMatch(/Nothing was executed automatically/i);
    expect(imported.warnings.join(' ')).toMatch(/not presented as independently reproduced/i);
    if (importedPkg.subject.kind === 'experiment') {
      expect(importedPkg.subject.experiment.origin).toBe('imported');
    }
    expect(canRecomputeResearchPackage(importedPkg).supported).toBe(true);
    expect(importedPkg.reportMarkdown ?? '').not.toMatch(/Recomputed in this build/);

    // Explicit recomputation succeeds and agrees for a deterministic model.
    const recomputed = recomputeResearchPackage(importedPkg, {
      now: new Date('2026-01-04T00:00:00.000Z'),
      computeTimeMs: 2.5,
      appVersion: APP_VERSION,
    });
    expect(recomputed.ok).toBe(true);
    expect(recomputed.matchesStored).toBe(true);
    expect(recomputed.package.provenance.origin).toBe('recomputed');
    expect(recomputed.package.provenance.recomputeMatchesStored).toBe(true);
    expect(recomputed.package.provenance.recomputedAt).toBe('2026-01-04T00:00:00.000Z');
    expect(recomputed.package.configurationHash).toBe(pkg.configurationHash);
    // Imported provenance and notes are preserved after recomputation.
    expect(recomputed.package.provenance.importedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(recomputed.package.provenance.notes.some((note) => /Imported from a portable research package/.test(note))).toBe(true);
    expect(recomputed.package.reportMarkdown ?? '').toMatch(/Recomputed in this build/);
    if (recomputed.package.subject.kind === 'experiment') {
      expect(recomputed.package.subject.experiment.origin).toBe('recomputed');
      expect(recomputed.package.subject.experiment.execution.computeTimeMs).toBe(2.5);
    }
    // Recomputed package still validates and re-imports as imported data.
    // A prior recomputation claim belongs to the source build: import clears it,
    // keeps a provenance note, and regenerates the report with imported status.
    const reimported = parseResearchPackageImport(exportResearchPackageJson(recomputed.package));
    expect(reimported.ok).toBe(true);
    expect(reimported.pkg?.provenance.origin).toBe('imported');
    expect(reimported.pkg?.provenance.recomputedAt).toBeUndefined();
    expect(reimported.pkg?.provenance.recomputeMatchesStored).toBeUndefined();
    expect(reimported.pkg?.provenance.notes.some((note) => /prior recomputation.*not verified on import/i.test(note))).toBe(true);
    expect(reimported.pkg?.reportMarkdown ?? '').toContain('Imported stored results');
    expect(reimported.pkg?.reportMarkdown ?? '').not.toContain('**Status:** Recomputed results');
  });

  it('rejects malformed packages, tampering, missing metadata, invalid seeds/outputs and oversized files', () => {
    const pkg = experimentPackage();
    const base = JSON.parse(exportResearchPackageJson(pkg)) as Record<string, unknown>;
    expect(parseResearchPackageImport('').ok).toBe(false);
    expect(parseResearchPackageImport('{bad json').ok).toBe(false);
    expect(parseResearchPackageImport('[]').ok).toBe(false);
    expect(parseResearchPackageImport('x'.repeat(MAX_RESEARCH_PACKAGE_CHARS + 1)).ok).toBe(false);

    const wrongFormat = clone(base);
    wrongFormat.format = 'neuroverse.experiment';
    expect(parseResearchPackageImport(JSON.stringify(wrongFormat)).ok).toBe(false);

    const wrongSchema = clone(base);
    wrongSchema.schemaVersion = 2;
    expect(parseResearchPackageImport(JSON.stringify(wrongSchema)).ok).toBe(false);

    for (const key of ['packageId', 'createdAt', 'engineSpecVersion', 'methods', 'configurationHash', 'provenance', 'subject']) {
      const missing = clone(base);
      delete missing[key];
      const result = parseResearchPackageImport(JSON.stringify(missing));
      expect(result.ok, `missing ${key}`).toBe(false);
    }

    // Tampered parameter without updating the hash → hash inconsistency.
    const tamperedParam = clone(base) as { subject: { experiment: { parameters: Record<string, number> } } };
    tamperedParam.subject.experiment.parameters.corticalInput = 1.5;
    const hashResult = parseResearchPackageImport(JSON.stringify(tamperedParam));
    expect(hashResult.ok).toBe(false);
    expect(hashResult.errors.join(' ')).toMatch(/Configuration hash does not match/i);

    // Tampered parameter with a recomputed hash → model validation rejects the invalid value.
    const invalidParam = clone(base) as { configurationHash: string; subject: { experiment: { parameters: Record<string, number> } } };
    invalidParam.subject.experiment.parameters.corticalInput = 99;
    invalidParam.configurationHash = experimentConfigurationHash(invalidParam.subject.experiment as never);
    const invalidResult = parseResearchPackageImport(JSON.stringify(invalidParam));
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.errors.join(' ')).toMatch(/must lie between 0 and 2/i);

    // Invalid seed/randomness metadata for a deterministic model (hash updated to isolate the check).
    const tamperedSeed = clone(base) as { configurationHash: string; subject: { experiment: { seed: number } } };
    tamperedSeed.subject.experiment.seed = 12;
    tamperedSeed.configurationHash = experimentConfigurationHash(tamperedSeed.subject.experiment as never);
    const seedResult = parseResearchPackageImport(JSON.stringify(tamperedSeed));
    expect(seedResult.ok).toBe(false);
    expect(seedResult.errors.join(' ')).toMatch(/seed|randomness/i);

    // Malformed stored output.
    const tamperedOutput = clone(base) as { subject: { experiment: { output: unknown } } };
    tamperedOutput.subject.experiment.output = { bad: 'shape' };
    expect(parseResearchPackageImport(JSON.stringify(tamperedOutput)).ok).toBe(false);

    // Malformed summary value type.
    const tamperedSummary = clone(base) as { subject: { experiment: { summary: Record<string, unknown> } } };
    tamperedSummary.subject.experiment.summary.corticalInput = 'not-a-number';
    expect(parseResearchPackageImport(JSON.stringify(tamperedSummary)).ok).toBe(false);

    // Tampered configuration hash value.
    const badHash = clone(base);
    badHash.configurationHash = '0000000000000000';
    expect(parseResearchPackageImport(JSON.stringify(badHash)).ok).toBe(false);

    // Malformed provenance.
    const badProvenance = clone(base) as { provenance: Record<string, unknown> };
    badProvenance.provenance.origin = 'unknown';
    expect(parseResearchPackageImport(JSON.stringify(badProvenance)).ok).toBe(false);
  });

  it('archives unsupported model versions and engine specs, and reports inconsistent engine metadata', () => {
    const pkg = experimentPackage();
    // Unsupported model version with a consistent hash and metadata.
    const futureModel = clone(pkg) as unknown as {
      configurationHash: string;
      subject: { experiment: { modelVersion: string } };
      provenance: { origin: string };
    };
    futureModel.subject.experiment.modelVersion = '9.9.9';
    futureModel.configurationHash = experimentConfigurationHash(futureModel.subject.experiment as never);
    const futureResult = parseResearchPackageImport(JSON.stringify(futureModel));
    expect(futureResult.ok).toBe(true);
    expect(futureResult.pkg?.provenance.origin).toBe('archived');
    expect(futureResult.warnings.join(' ')).toMatch(/not installed|archived/i);
    expect(canRecomputeResearchPackage(futureResult.pkg!).supported).toBe(false);
    const futureRecompute = recomputeResearchPackage(futureResult.pkg!);
    expect(futureRecompute.ok).toBe(false);
    expect(futureRecompute.matchesStored).toBeNull();

    // Unsupported engine spec: both the package and execution metadata agree on 0.1.0.
    const oldEngine = clone(pkg) as unknown as {
      engineSpecVersion: string;
      subject: { experiment: { execution: { engineVersion: string } } };
    };
    oldEngine.engineSpecVersion = '0.1.0';
    oldEngine.subject.experiment.execution.engineVersion = '0.1.0';
    const oldEngineResult = parseResearchPackageImport(JSON.stringify(oldEngine));
    expect(oldEngineResult.ok).toBe(true);
    expect(oldEngineResult.pkg?.provenance.origin).toBe('archived');
    expect(oldEngineResult.warnings.join(' ')).toMatch(/engine specification 0\.1\.0 is not supported/i);
    expect(canRecomputeResearchPackage(oldEngineResult.pkg!).supported).toBe(false);

    // Inconsistent engine versions: package declares one spec, execution metadata another.
    const inconsistent = clone(pkg) as unknown as { engineSpecVersion: string };
    inconsistent.engineSpecVersion = '0.1.0';
    const inconsistentResult = parseResearchPackageImport(JSON.stringify(inconsistent));
    expect(inconsistentResult.ok).toBe(false);
    expect(inconsistentResult.errors.join(' ')).toMatch(/Inconsistent engine versions/i);
  });

  it('packages and recomputes Signal Lab multichannel experiments with strict validation', () => {
    const config = defaultSignalLabConfig();
    const pkg = createSignalLabResearchPackage(config, {
      packageId: 'pkg-signal-test',
      createdAt: ISO,
      hypothesis: 'The 10 Hz component appears in both channels.',
    });
    expect(pkg.subjectType).toBe('signal-lab');
    expect(pkg.provenance.origin).toBe('original');
    expect(pkg.configurationHash).toBe(signalLabConfigurationHash(config));
    expect(pkg.limitations.join(' ')).toMatch(/not patient recordings, clinical EEG/i);
    if (pkg.subject.kind !== 'signal-lab') throw new Error('Expected signal-lab subject');
    expect(pkg.subject.output.summary.channels).toHaveLength(2);
    expect(pkg.subject.output.summary.crossCorrelations).toHaveLength(1);
    expect(pkg.subject.output.compact.timesS.length).toBeLessThanOrEqual(240);
    expect(pkg.subject.output.compact.channelSignalsMv).toHaveLength(2);
    expect(pkg.subject.output.compact.channelSignalsMv[0]!.length).toBe(pkg.subject.output.compact.timesS.length);

    const json = exportResearchPackageJson(pkg);
    const imported = parseResearchPackageImport(json);
    expect(imported.ok).toBe(true);
    expect(imported.pkg?.provenance.origin).toBe('imported');
    if (imported.pkg?.subject.kind === 'signal-lab') {
      expect(imported.pkg.subject.config).toEqual(config);
      expect(imported.pkg.subject.output.summary).toEqual(pkg.subject.output.summary);
    }
    const recomputed = recomputeResearchPackage(imported.pkg!);
    expect(recomputed.ok).toBe(true);
    expect(recomputed.matchesStored).toBe(true);
    expect(recomputed.package.provenance.recomputeMatchesStored).toBe(true);
    expect(recomputed.package.provenance.origin).toBe('recomputed');

    // Tampered config without hash update → hash error.
    const tampered = JSON.parse(json) as { subject: { config: { channels: { components: { amplitudeMv: number }[] }[] } } };
    tampered.subject.config.channels[0]!.components[0]!.amplitudeMv = 0.7;
    expect(parseResearchPackageImport(JSON.stringify(tampered)).ok).toBe(false);

    // Tampered config made invalid (frequency above Nyquist), with hash updated to isolate validation.
    const invalid = JSON.parse(json) as {
      configurationHash: string;
      subject: { config: { channels: { components: { frequencyHz: number }[] }[] } };
    };
    invalid.subject.config.channels[0]!.components[0]!.frequencyHz = 900;
    invalid.configurationHash = signalLabConfigurationHash(invalid.subject.config as never);
    const invalidResult = parseResearchPackageImport(JSON.stringify(invalid));
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.errors.join(' ')).toMatch(/Nyquist/i);

    // Tampered compact samples: non-increasing time axis.
    const badCompact = JSON.parse(json) as { subject: { output: { compact: { timesS: number[] } } } };
    badCompact.subject.output.compact.timesS[1] = badCompact.subject.output.compact.timesS[0]!;
    expect(parseResearchPackageImport(JSON.stringify(badCompact)).ok).toBe(false);

    // Tampered summary seed metadata.
    const badSeed = JSON.parse(json) as { subject: { output: { summary: { channels: { seedUsed: number | null }[] } } } };
    badSeed.subject.output.summary.channels[0]!.seedUsed = 999;
    expect(parseResearchPackageImport(JSON.stringify(badSeed)).ok).toBe(false);

    // Wrong subject kind.
    const mismatched = JSON.parse(json) as { subjectType: string };
    mismatched.subjectType = 'circuit';
    expect(parseResearchPackageImport(JSON.stringify(mismatched)).ok).toBe(false);
  });

  it('packages and recomputes circuit configurations with strict validation', () => {
    const config = defaultCircuitConfig();
    const settings = { ...DEFAULT_CIRCUIT_SETTINGS, dt: 0.5, duration: 200 };
    const pkg = createCircuitResearchPackage(config, settings, {
      packageId: 'pkg-circuit-test',
      createdAt: ISO,
      hypothesis: 'The baseline circuit settles to a stable activity pattern.',
    });
    expect(pkg.subjectType).toBe('circuit');
    expect(pkg.configurationHash).toBe(circuitConfigurationHash(config, settings));
    expect(pkg.methods.join(' ')).toMatch(/Explicit Euler integration/);
    expect(pkg.limitations.join(' ')).toMatch(/clinical or predictive validity/i);
    if (pkg.subject.kind !== 'circuit') throw new Error('Expected circuit subject');
    expect(pkg.subject.output.summary.nodeIds).toEqual(config.populations.map((population) => population.id));
    expect(pkg.subject.output.compact.activities).toHaveLength(config.populations.length);
    expect(pkg.subject.output.compact.timesMs.length).toBeLessThanOrEqual(240);

    const json = exportResearchPackageJson(pkg);
    const imported = parseResearchPackageImport(json);
    expect(imported.ok).toBe(true);
    expect(imported.pkg?.provenance.origin).toBe('imported');
    const recomputed = recomputeResearchPackage(imported.pkg!);
    expect(recomputed.ok).toBe(true);
    expect(recomputed.matchesStored).toBe(true);

    // Reset demo: package output must match a fresh run of the same configuration after recompute.
    if (recomputed.package.subject.kind === 'circuit') {
      expect(recomputed.package.subject.output.summary).toEqual(pkg.subject.output.summary);
    }

    // Tampered configuration weight (hash updated) → range validation error.
    const invalid = JSON.parse(json) as {
      configurationHash: string;
      subject: { config: { connections: { weight: number }[] } };
    };
    invalid.subject.config.connections[0]!.weight = 9;
    invalid.configurationHash = circuitConfigurationHash(invalid.subject.config as never, settings);
    const invalidResult = parseResearchPackageImport(JSON.stringify(invalid));
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.errors.join(' ')).toMatch(/weight magnitude must lie between/i);

    // Tampered summary activity length.
    const badSummary = JSON.parse(json) as { subject: { output: { summary: { finalActivities: number[] } } } };
    badSummary.subject.output.summary.finalActivities.pop();
    expect(parseResearchPackageImport(JSON.stringify(badSummary)).ok).toBe(false);

    // Tampered compact series.
    const badCompact = JSON.parse(json) as { subject: { output: { compact: { activities: number[][] } } } };
    badCompact.subject.output.compact.activities[0]!.pop();
    expect(parseResearchPackageImport(JSON.stringify(badCompact)).ok).toBe(false);

    // Tampered settings (duration) without hash update.
    const badSettings = JSON.parse(json) as { subject: { settings: { duration: number } } };
    badSettings.subject.settings.duration = 500;
    expect(parseResearchPackageImport(JSON.stringify(badSettings)).ok).toBe(false);
  });

  it('sanitizes stored packages defensively and keeps reports self-contained', () => {
    const experiment = experimentPackage();
    const signal = createSignalLabResearchPackage(defaultSignalLabConfig(), { packageId: 'pkg-signal-2', createdAt: ISO });
    const invalid = { ...clone(experiment), packageId: 'bad-one', configurationHash: 'bad' };
    const duplicate = clone(experiment);
    const sanitized = sanitizeStoredResearchPackages([experiment, invalid, duplicate, signal, null, 42]);
    expect(sanitized.map((item) => item.packageId)).toEqual(['pkg-experiment-test', 'pkg-signal-2']);
    expect(sanitizeStoredResearchPackages('not-an-array')).toEqual([]);

    const report = buildResearchPackageReport(signal);
    expect(report).toContain('## Identity');
    expect(report).toContain('## Model and configuration');
    expect(report).toContain('## Methods');
    expect(report).toContain('## Stored results');
    expect(report).toContain('## Limitations');
    expect(report).toContain('## References');
    expect(report).toContain('Cross-correlation');
    expect(report).toContain('Synthetic');
    expect(report).toContain('not evidence of anatomical or functional connectivity');
    // The report builder is deterministic for fixed package data.
    expect(buildResearchPackageReport(signal)).toBe(report);

    // Subject hash helpers reject nothing by themselves but produce stable 16-hex digests.
    const signalSubject: ResearchPackageSubject = signal.subject;
    expect(canonicalHash(signalSubject.kind, 'test')).toMatch(/^[0-9a-f]{16}$/);
    expect(getExperimentAdapter('neuropath-basal-ganglia')?.modelId).toBe('neuropath-basal-ganglia');
  });
});
