/**
 * M10 EXPERIMENT DESIGNER — structured hypothesis and protocol layer.
 *
 * A protocol is a separately versioned planning document. It never executes a
 * model or claims that a hypothesis is proven. A valid protocol can prepopulate
 * the existing M5 Experiment Studio configuration (config only, no results).
 */
import { APP_VERSION } from '@/config/app';
import type {
  SimulationParameterSpec,
  SimulationParameterValue,
  SimulationParameters,
  ValidationResult,
} from '@/engine/core';
import { validationIssue, validationResult } from '@/engine/core';
import {
  clonedDefaultParameters,
  getExperimentAdapter,
  listRunnableModels,
  settingsForDraft,
} from './catalog';
import type { ExperimentDraft } from './types';

export const PROTOCOL_SCHEMA_VERSION = 1;
export const PROTOCOL_EXPORT_FORMAT = 'neuroverse.protocol';
export const PROTOCOL_STORAGE_KEY = 'neuroverse.protocols';
export const PROTOCOL_STORAGE_SCHEMA_VERSION = 1;
export const MAX_SAVED_PROTOCOLS = 24;

export interface ProtocolDraft {
  readonly title: string;
  readonly researchQuestion: string;
  readonly hypothesis: string;
  readonly background: string;
  readonly modelId: string;
  readonly independentVariableKey: string;
  readonly independentMin: number;
  readonly independentMax: number;
  readonly plannedValue: number;
  readonly dependentVariable: string;
  readonly controlledNotes: string;
  readonly plannedAnalysis: string;
  readonly expectedLimitations: string;
  readonly seedMode: 'fixed' | 'increment';
  readonly baseSeed: number;
  readonly initialCondition: number | null;
}

export interface ExperimentProtocol {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly researchQuestion: string;
  readonly hypothesis: string;
  readonly background: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly laboratoryId: string;
  readonly independentVariable: {
    readonly key: string;
    readonly label: string;
    readonly unit: string;
    readonly min: number;
    readonly max: number;
    readonly plannedValue: number;
  };
  readonly dependentVariable: string;
  readonly controlledVariables: readonly string[];
  readonly controlledNotes: string;
  readonly parameterRanges: readonly { readonly key: string; readonly label: string; readonly min: number; readonly max: number; readonly unit: string }[];
  readonly initialConditions: Record<string, SimulationParameterValue>;
  readonly seedPolicy: {
    readonly mode: 'deterministic' | 'fixed' | 'increment';
    readonly baseSeed: number;
    readonly seedParameterKey: string | null;
    readonly description: string;
  };
  readonly plannedAnalysis: string;
  readonly expectedLimitations: readonly string[];
  readonly expectedLimitationsNotes: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProtocolValidation {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly result: ValidationResult;
}

function numericParameterSpecs(modelId: string): readonly SimulationParameterSpec[] {
  const adapter = getExperimentAdapter(modelId);
  if (!adapter) return [];
  return adapter.parameters.filter(
    (spec) => typeof spec.defaultValue === 'number' && spec.key !== 'seed' && Number.isFinite(spec.defaultValue as number),
  );
}

export function listIndependentVariables(modelId: string): readonly SimulationParameterSpec[] {
  return numericParameterSpecs(modelId);
}

export function listProtocolModels() {
  return listRunnableModels();
}

export function emptyProtocolDraft(modelId = ''): ProtocolDraft {
  const adapter = getExperimentAdapter(modelId);
  const spec = numericParameterSpecs(modelId)[0];
  const defaults = adapter ? clonedDefaultParameters(modelId) : {};
  const base = spec && typeof spec.defaultValue === 'number' ? spec.defaultValue : 0;
  const lower = spec?.min ?? base;
  const upper = spec?.max ?? base;
  const seedKey = adapter?.seed.mode === 'parameter' ? adapter.seed.parameterKey : null;
  const seedDefault = seedKey ? defaults[seedKey] : 0;
  return {
    title: '',
    researchQuestion: '',
    hypothesis: '',
    background: '',
    modelId,
    independentVariableKey: spec?.key ?? '',
    independentMin: lower,
    independentMax: upper,
    plannedValue: base,
    dependentVariable: '',
    controlledNotes: '',
    plannedAnalysis: '',
    expectedLimitations: adapter ? adapter.limitations.join('\n') : '',
    seedMode: 'fixed',
    baseSeed: typeof seedDefault === 'number' ? seedDefault : 0,
    initialCondition: adapter ? adapter.defaultInitialValue(defaults) : null,
  };
}

export function validateProtocolDraft(draft: ProtocolDraft): ProtocolValidation {
  const errors: string[] = [];
  const resultIssues = [];
  const adapter = getExperimentAdapter(draft.modelId);
  if (!adapter) {
    errors.push('Select one of the ten registered computational models.');
    resultIssues.push(validationIssue('modelId', 'Select a registered model.'));
  }
  if (!draft.title.trim()) errors.push('Protocol title is required.');
  else if (draft.title.length > 300) errors.push('Protocol title must be at most 300 characters.');
  if (!draft.researchQuestion.trim()) errors.push('Research question is required.');
  else if (draft.researchQuestion.length > 5000) errors.push('Research question must be at most 5,000 characters.');
  if (!draft.hypothesis.trim()) errors.push('Hypothesis is required.');
  else if (draft.hypothesis.length > 5000) errors.push('Hypothesis must be at most 5,000 characters.');
  if (draft.background.length > 10000) errors.push('Scientific background must be at most 10,000 characters.');
  if (!draft.dependentVariable.trim()) errors.push('Name the dependent variable or output metric to analyse.');
  else if (draft.dependentVariable.length > 1000) errors.push('Dependent variable must be at most 1,000 characters.');
  if (!draft.plannedAnalysis.trim()) errors.push('Planned analysis is required. State how outputs will be summarised and compared.');
  else if (draft.plannedAnalysis.length > 5000) errors.push('Planned analysis must be at most 5,000 characters.');
  if (draft.controlledNotes.length > 4000) errors.push('Controlled-variable notes must be at most 4,000 characters.');
  if (draft.expectedLimitations.length > 6000) errors.push('Expected limitations must be at most 6,000 characters.');
  if (!adapter) return { valid: false, errors, result: validationResult(resultIssues) };

  const spec = adapter.parameters.find((item) => item.key === draft.independentVariableKey);
  if (!spec || typeof spec.defaultValue !== 'number' || spec.key === 'seed') {
    errors.push('Choose an approved numeric model parameter as the independent variable (the seed and non-numeric fields are excluded).');
    resultIssues.push(validationIssue('independentVariableKey', 'Choose an approved numeric independent variable.'));
  } else {
    const min = spec.min ?? -Number.MAX_VALUE;
    const max = spec.max ?? Number.MAX_VALUE;
    if (!Number.isFinite(draft.independentMin)) errors.push('Independent-variable minimum must be a finite number.');
    if (!Number.isFinite(draft.independentMax)) errors.push('Independent-variable maximum must be a finite number.');
    if (!Number.isFinite(draft.plannedValue)) errors.push('Planned value must be a finite number.');
    if (Number.isFinite(draft.independentMin) && draft.independentMin < min) {
      errors.push(`Independent-variable minimum must be at least ${min} ${spec.unit ?? ''}`.trim() + '.');
    }
    if (Number.isFinite(draft.independentMax) && draft.independentMax > max) {
      errors.push(`Independent-variable maximum must be at most ${max} ${spec.unit ?? ''}`.trim() + '.');
    }
    if (Number.isFinite(draft.independentMin) && Number.isFinite(draft.independentMax) && draft.independentMin >= draft.independentMax) {
      errors.push('Independent-variable minimum must be less than the maximum.');
    }
    if (
      Number.isFinite(draft.plannedValue) &&
      ((Number.isFinite(draft.independentMin) && draft.plannedValue < draft.independentMin) ||
        (Number.isFinite(draft.independentMax) && draft.plannedValue > draft.independentMax))
    ) {
      errors.push('Planned value must lie inside the stated independent-variable range.');
    }
  }

  const seedParameterKey = adapter.seed.mode === 'parameter' ? adapter.seed.parameterKey : null;
  if (seedParameterKey) {
    const seedSpec = adapter.parameters.find((item) => item.key === seedParameterKey);
    if (!Number.isInteger(draft.baseSeed)) errors.push('Base seed must be an integer.');
    else if (seedSpec && typeof seedSpec.min === 'number' && draft.baseSeed < seedSpec.min) errors.push(`Base seed must be at least ${seedSpec.min}.`);
    else if (seedSpec && typeof seedSpec.max === 'number' && draft.baseSeed > seedSpec.max) errors.push(`Base seed must be at most ${seedSpec.max}.`);
  }
  if (adapter.initialCondition && draft.initialCondition !== null && !Number.isFinite(draft.initialCondition)) {
    errors.push('Planned initial condition must be a finite number.');
  }

  return { valid: errors.length === 0, errors, result: validationResult(resultIssues) };
}

function defaultSeedDescription(adapter: NonNullable<ReturnType<typeof getExperimentAdapter>>, draft: ProtocolDraft): string {
  if (adapter.seed.mode === 'none') {
    return 'The selected model is deterministic for these settings. No random seed is consumed; stored seed 0 is unused.';
  }
  if (draft.seedMode === 'increment') {
    return `${adapter.seed.label}: seeded randomness uses base seed ${draft.baseSeed}; planned repeated runs are described as incrementing the seed, but the studio preview stores only the base seed and never auto-runs a series.`;
  }
  return `${adapter.seed.label}: seeded randomness uses fixed base seed ${draft.baseSeed}. Repeats are expected to match on the same runtime only.`;
}

export function createProtocolFromDraft(
  draft: ProtocolDraft,
  existingIds: readonly { readonly id: string }[] = [],
  now = new Date().toISOString(),
): ExperimentProtocol {
  const validation = validateProtocolDraft(draft);
  if (!validation.valid) throw new Error(`Invalid experiment protocol. ${validation.errors.join(' ')}`);
  const adapter = getExperimentAdapter(draft.modelId)!;
  const defaults = clonedDefaultParameters(draft.modelId);
  const spec = numericParameterSpecs(draft.modelId).find((item) => item.key === draft.independentVariableKey)!;
  const literalKey = spec.key;
  const seedKey = adapter.seed.mode === 'parameter' ? adapter.seed.parameterKey : null;
  const seedMode = adapter.seed.mode === 'none' ? 'deterministic' : draft.seedMode;
  const initialConditions: Record<string, SimulationParameterValue> = {
    ...adapter.buildInitialConditions(defaults, draft.initialCondition),
  };
  const controlledVariables = adapter.parameters
    .filter((item) => item.key !== literalKey && item.key !== seedKey)
    .map((item) => `${item.label} (${item.key}) = ${String(defaults[item.key] ?? item.defaultValue)}${item.unit ? ` ${item.unit}` : ''}`);
  if (seedKey) controlledVariables.push(`${adapter.seed.label} (${seedKey}) = ${draft.baseSeed} · policy ${seedMode}`);
  const stamp = Date.now().toString(36);
  let id = `protocol-${stamp}`;
  let suffix = 1;
  while (existingIds.some((item) => item.id === id)) {
    id = `protocol-${stamp}-${suffix}`;
    suffix += 1;
  }
  return {
    schemaVersion: 1,
    id,
    title: draft.title.trim(),
    researchQuestion: draft.researchQuestion.trim(),
    hypothesis: draft.hypothesis.trim(),
    background: draft.background.trim(),
    modelId: adapter.modelId,
    modelVersion: adapter.modelVersion,
    laboratoryId: adapter.laboratoryId,
    independentVariable: {
      key: literalKey,
      label: spec.label,
      unit: spec.unit ?? '',
      min: draft.independentMin,
      max: draft.independentMax,
      plannedValue: draft.plannedValue,
    },
    dependentVariable: draft.dependentVariable.trim(),
    controlledVariables,
    controlledNotes: draft.controlledNotes.trim(),
    parameterRanges: numericParameterSpecs(draft.modelId).map((item) => ({
      key: item.key,
      label: item.label,
      min: item.min ?? item.defaultValue as number,
      max: item.max ?? item.defaultValue as number,
      unit: item.unit ?? '',
    })),
    initialConditions,
    seedPolicy: {
      mode: seedMode,
      baseSeed: seedKey ? draft.baseSeed : 0,
      seedParameterKey: seedKey,
      description: defaultSeedDescription(adapter, draft),
    },
    plannedAnalysis: draft.plannedAnalysis.trim(),
    expectedLimitations: draft.expectedLimitations.split(/\r?\n/).map((line) => line.replace(/^[-*]\s*/, '').trim()).filter(Boolean),
    expectedLimitationsNotes: draft.expectedLimitations.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

export function protocolToDraft(protocol: ExperimentProtocol): ExperimentDraft {
  const adapter = getExperimentAdapter(protocol.modelId);
  if (!adapter || adapter.modelVersion !== protocol.modelVersion) {
    throw new Error('This protocol targets a model or model version that is unavailable in this build.');
  }
  const parameters: SimulationParameters = clonedDefaultParameters(protocol.modelId);
  if (protocol.independentVariable.key in parameters) {
    parameters[protocol.independentVariable.key] = protocol.independentVariable.plannedValue;
  }
  if (adapter.seed.mode === 'parameter' && adapter.seed.parameterKey) {
    parameters[adapter.seed.parameterKey] = protocol.seedPolicy.baseSeed;
  }
  const initialKey = adapter.initialCondition?.key;
  const initial = initialKey ? protocol.initialConditions[initialKey] : null;
  const settings = settingsForDraft(adapter, parameters, adapter.defaultSettings(parameters));
  const description = [
    protocol.background ? `Background: ${protocol.background}` : '',
    `Hypothesis: ${protocol.hypothesis}`,
    `Protocol: independent variable ${protocol.independentVariable.label} (${protocol.independentVariable.key}), planned value ${protocol.independentVariable.plannedValue}${protocol.independentVariable.unit ? ` ${protocol.independentVariable.unit}` : ''}, planned range ${protocol.independentVariable.min}–${protocol.independentVariable.max}. Dependent variable: ${protocol.dependentVariable}.`,
    protocol.controlledNotes ? `Controlled variables: ${protocol.controlledNotes}` : '',
    `Planned analysis: ${protocol.plannedAnalysis}`,
    `Seed policy: ${protocol.seedPolicy.description}`,
    protocol.expectedLimitationsNotes ? `Expected limitations: ${protocol.expectedLimitationsNotes}` : '',
    `Protocol ID: ${protocol.id} (schema 1). This configuration was prepopulated from a protocol; no result or hypothesis confirmation is implied.`,
  ].filter(Boolean).join('\n\n');
  return {
    title: protocol.title,
    researchQuestion: `${protocol.researchQuestion}\n\nHypothesis: ${protocol.hypothesis}`,
    description,
    modelId: protocol.modelId,
    parameters,
    settings,
    initialCondition: typeof initial === 'number' ? initial : adapter.defaultInitialValue(parameters),
  };
}

export function protocolToMarkdown(protocol: ExperimentProtocol): string {
  const adapter = getExperimentAdapter(protocol.modelId);
  const lines: string[] = [];
  lines.push(`# Research protocol: ${protocol.title}`);
  lines.push('');
  lines.push('> NEUROVERSE structured experiment protocol (schema 1). This is a planning document. It does not execute a model, does not contain results, and does not show that a hypothesis is proven.');
  lines.push('');
  lines.push('## Research question');
  lines.push('');
  lines.push(protocol.researchQuestion);
  lines.push('');
  lines.push('## Hypothesis');
  lines.push('');
  lines.push(protocol.hypothesis);
  lines.push('');
  lines.push('## Scientific background');
  lines.push('');
  lines.push(protocol.background || 'No background was provided.');
  lines.push('');
  lines.push('## Model');
  lines.push('');
  lines.push(`${adapter?.modelName ?? protocol.modelId} (${protocol.modelId} v${protocol.modelVersion}), laboratory ${protocol.laboratoryId}.`);
  lines.push('');
  lines.push('## Variables and design');
  lines.push('');
  lines.push(`- Independent variable: ${protocol.independentVariable.label} (${protocol.independentVariable.key}), planned range ${protocol.independentVariable.min}–${protocol.independentVariable.max}${protocol.independentVariable.unit ? ` ${protocol.independentVariable.unit}` : ''}; planned studio value ${protocol.independentVariable.plannedValue}.`);
  lines.push(`- Dependent variable / output metric: ${protocol.dependentVariable}`);
  lines.push('- Controlled variables:');
  for (const item of protocol.controlledVariables) lines.push(`  - ${item}`);
  if (protocol.controlledNotes) lines.push(`  - Additional controls: ${protocol.controlledNotes}`);
  lines.push(`- Seed policy: ${protocol.seedPolicy.description}`);
  lines.push('');
  lines.push('### Parameter ranges');
  lines.push('');
  lines.push('| Parameter | Key | Declared range | Unit |');
  lines.push('| --- | --- | --- | --- |');
  for (const item of protocol.parameterRanges) {
    lines.push(`| ${item.label} | ${item.key} | ${item.min}–${item.max} | ${item.unit || '—'} |`);
  }
  lines.push('');
  lines.push('## Planned analysis');
  lines.push('');
  lines.push(protocol.plannedAnalysis);
  lines.push('');
  lines.push('## Expected limitations');
  lines.push('');
  if (protocol.expectedLimitations.length > 0) for (const item of protocol.expectedLimitations) lines.push(`- ${item}`);
  else lines.push('- None recorded.');
  if (protocol.expectedLimitationsNotes && protocol.expectedLimitations.length === 0) lines.push(protocol.expectedLimitationsNotes);
  lines.push('');
  lines.push('## Provenance');
  lines.push('');
  lines.push(`Protocol ID ${protocol.id} · schema ${protocol.schemaVersion} · created ${protocol.createdAt} · application ${APP_VERSION}. Model outputs obtained later must be distinguished from the hypothesis and prediction. A simulation result that matches the hypothesis is model output, not proof.`);
  lines.push('');
  return lines.join('\n');
}

export function protocolToMarkdownFilename(protocol: Pick<ExperimentProtocol, 'title' | 'id'>): string {
  const slug = protocol.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return `${slug || 'neuroverse-protocol'}-${protocol.id}.md`;
}

export function exportProtocolJson(protocol: ExperimentProtocol, exportedAt = new Date().toISOString()): string {
  return JSON.stringify(
    {
      format: PROTOCOL_EXPORT_FORMAT,
      exportSchemaVersion: PROTOCOL_SCHEMA_VERSION,
      exportedAt,
      application: { name: 'NEUROVERSE', version: APP_VERSION },
      protocol,
    },
    null,
    2,
  );
}
