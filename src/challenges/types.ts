import type { ValidationResult } from '@/engine/core';
import type { ChartSeries } from '@/experiments/types';

/** Versioned local-progress store key. Separate from history and DISCOVERY libraries. */
export const CHALLENGE_STORAGE_KEY = 'neuroverse.challenges';
export const CHALLENGE_SCHEMA_VERSION = 1;

export const CHALLENGE_IDS = [
  'make-neuron-fire',
  'discover-stdp-window',
  'recover-memory',
  'decode-decision',
  'restore-circuit-balance',
  'recover-signal',
  'explore-clearance',
  'train-network',
] as const;

export type ChallengeId = (typeof CHALLENGE_IDS)[number];

export function isChallengeId(value: unknown): value is ChallengeId {
  return typeof value === 'string' && (CHALLENGE_IDS as readonly string[]).includes(value);
}

export type ChallengeDifficulty = 'Introductory' | 'Intermediate';

export type ChallengeStatus = 'not-started' | 'in-progress' | 'attempted' | 'completed';

export type ChallengeConfigValue = number | string;
export type ChallengeConfig = Record<string, ChallengeConfigValue>;

export interface ChallengeFieldOption {
  readonly value: string;
  readonly label: string;
}

export interface ChallengeFieldSpec {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly unit?: string;
  readonly kind: 'number' | 'select';
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly options?: readonly ChallengeFieldOption[];
  readonly defaultValue: ChallengeConfigValue;
}

export interface ChallengeMetric {
  readonly label: string;
  readonly value: string;
}

export interface ChallengeCriterion {
  readonly label: string;
  readonly actual: string;
  readonly met: boolean;
}

/** The explicit objective-function result for one actual engine run. */
export interface ChallengeEvaluation {
  readonly passed: boolean;
  readonly headline: string;
  readonly explanation: string;
  readonly guidance: readonly string[];
  readonly criteria: readonly ChallengeCriterion[];
}

/**
 * Actual output from one challenge run. Every numeric value comes from the
 * existing model engine for the submitted configuration; no target is
 * simulated, estimated, or filled in after a failure.
 */
export interface ChallengeRunOutcome {
  readonly challengeId: ChallengeId;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly modelName: string;
  readonly laboratoryId: string;
  readonly config: ChallengeConfig;
  readonly ranAt: string;
  readonly computationMs: number;
  readonly metrics: readonly ChallengeMetric[];
  readonly series: readonly ChartSeries[];
  readonly evaluation: ChallengeEvaluation;
}

/** Compact persisted record of one attempt (no large sample arrays). */
export interface ChallengeAttempt {
  readonly challengeId: ChallengeId;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly ranAt: string;
  readonly config: ChallengeConfig;
  readonly passed: boolean;
  readonly metrics: readonly ChallengeMetric[];
  readonly criteria: readonly ChallengeCriterion[];
  readonly explanation: string;
  readonly guidance: readonly string[];
}

export interface ChallengeProgressRecord {
  readonly challengeId: ChallengeId;
  readonly status: Exclude<ChallengeStatus, 'not-started'>;
  readonly attempts: number;
  /** True once any attempt met the objective; a later failure never removes it. */
  readonly passed: boolean;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly updatedAt: string;
  readonly lastAttempt: ChallengeAttempt | null;
}

export interface ChallengeDefinition {
  readonly id: ChallengeId;
  readonly title: string;
  readonly difficulty: ChallengeDifficulty;
  readonly topic: string;
  readonly researchQuestion: string;
  readonly background: string;
  readonly instructions: readonly string[];
  readonly startingConfiguration: ChallengeConfig;
  readonly constraints: readonly string[];
  readonly objective: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly modelName: string;
  readonly laboratoryId: string;
  readonly laboratoryName: string;
  readonly fields: readonly ChallengeFieldSpec[];
  readonly references: readonly string[];
  readonly limitations: readonly string[];
  readonly validateConfig: (config: ChallengeConfig) => ValidationResult;
  readonly run: (config: ChallengeConfig) => ChallengeRunOutcome;
  readonly solutionExplanation: string;
}

export function statusLabel(status: ChallengeStatus): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'attempted':
      return 'Attempted';
    case 'in-progress':
      return 'In progress';
    default:
      return 'Not started';
  }
}
