import type { SimulationModel, SimulationParameterSpec } from '@/engine/core';

export interface VariableRow {
  readonly symbol: string;
  readonly meaning: string;
  readonly unit: string;
}

export interface ParameterNote {
  /** Scientific meaning in the implemented model. */
  readonly meaning: string;
  /** What increasing the value generally does in this model. */
  readonly increase: string;
  /** What decreasing the value generally does in this model. */
  readonly decrease: string;
  /** Conditions where the direction depends on other parameters, or scope caveats. */
  readonly caveat: string;
}

interface ModelLike extends SimulationModel {
  readonly parameters: readonly SimulationParameterSpec[];
}

export interface ModelGuideContent {
  readonly docPath: string;
  readonly concept: string;
  readonly biologicalMeaning: string;
  readonly equations: readonly string[];
  readonly variables: readonly VariableRow[];
  readonly assumptions: readonly string[];
  readonly numericalMethod: string;
  readonly outputs: readonly string[];
  readonly outputInterpretation: readonly string[];
  readonly parameterNotes: Readonly<Record<string, ParameterNote>>;
}

export interface ModelGuide extends ModelGuideContent {
  readonly modelId: string;
  readonly modelName: string;
  readonly modelVersion: string;
  readonly laboratoryId: string;
  readonly laboratoryName: string;
  readonly description: string;
  readonly parameters: readonly SimulationParameterSpec[];
  readonly references: readonly string[];
  readonly limitations: readonly string[];
}

export interface GuideQuestion {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface LabGuide {
  readonly labId: string;
  readonly labName: string;
  readonly overview: string;
  readonly modelIds: readonly string[];
  readonly docPaths: readonly string[];
  readonly questions: readonly GuideQuestion[];
}

export function defineModelGuide(
  model: ModelLike,
  laboratoryId: string,
  laboratoryName: string,
  content: ModelGuideContent,
): ModelGuide {
  return {
    modelId: model.id,
    modelName: model.name,
    modelVersion: model.version,
    laboratoryId,
    laboratoryName,
    description: model.description,
    parameters: model.parameters,
    references: model.references,
    limitations: model.limitations,
    ...content,
  };
}
