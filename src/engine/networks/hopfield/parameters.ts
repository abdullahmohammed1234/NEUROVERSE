import type {
  SimulationParameterSpec,
  SimulationParameters,
  SimulationSettings,
} from '../../core/simulation';
import {
  mergeValidationResults,
  validationIssue,
  validationResult,
  type ValidationIssue,
  type ValidationResult,
} from '../../core/validation';

/**
 * Hebbian associative memory (Hopfield-style binary network).
 *
 * Patterns are bipolar vectors x^μ ∈ {−1, +1}^N, encoded row-major as strings
 * of '+' and '-' separated by '/'. Weights use the conventional outer-product
 * rule with 1/N normalisation and zero self-connections:
 *
 *     w_ij = (1 / N) Σ_μ x_i^μ x_j^μ   (i ≠ j),   w_ii = 0
 *
 * Retrieval updates each neuron toward sign(h_i), h_i = Σ_j w_ij s_j. Ties
 * (h_i = 0) keep the neuron's current state.
 *
 * Units: states and patterns are dimensionless (+1 / −1). Weights are
 * dimensionless (1/N normalised). Energy E = −(1/2) Σ_{i,j} w_ij s_i s_j is
 * dimensionless. Iterations are discrete update sweeps.
 *
 * Pure data and pure functions only; no React or DOM.
 */

export const HOPFIELD_MODEL_ID = 'memora-hopfield';
export const HOPFIELD_MODEL_VERSION = '1.0.0';
export const HOPFIELD_MODEL_NAME = 'Hebbian associative memory (Hopfield network)';
export const HOPFIELD_EXPERIMENT_ID = 'memora-hopfield-recall';

export const HOPFIELD_GRID_SIZES = [6, 8, 10, 12] as const;
export const HOPFIELD_MIN_GRID_SIZE = 4;
export const HOPFIELD_MAX_GRID_SIZE = 12;
export const HOPFIELD_MAX_PATTERNS = 6;
export const HOPFIELD_MAX_SEED = 4294967295;
export const HOPFIELD_MAX_ITERATIONS = 100;
export const HOPFIELD_UPDATE_MODES = ['asynchronous', 'synchronous'] as const;
export const HOPFIELD_INIT_MODES = ['cue', 'inverted'] as const;
export const HOPFIELD_TIME_EPSILON = 1e-9;

export type HopfieldUpdateMode = (typeof HOPFIELD_UPDATE_MODES)[number];
export type HopfieldInitMode = (typeof HOPFIELD_INIT_MODES)[number];

export interface HopfieldParameters extends SimulationParameters {
  /** Side length of the square neuron grid; N = gridSize². Even integer, 4–12. */
  gridSize: number;
  /** Stored patterns joined by '/', each row-major with '+' and '-' characters. */
  patternsEncoded: string;
  /** Zero-based index of the stored pattern used as the recall target. */
  targetIndex: number;
  /** Independent bit-flip probability per neuron for cue corruption, 0–0.5. */
  noiseProbability: number;
  /** Seed for mulberry32 used by cue corruption. Recorded but unused when p = 0. */
  seed: number;
  /** Retrieval starts from the corrupted cue or from its sign-inverted copy. */
  initMode: HopfieldInitMode;
  /** Asynchronous = one neuron at a time (cyclic sweep); synchronous = all at once. */
  updateMode: HopfieldUpdateMode;
}

/** Row-major cell count for a grid. */
export function hopfieldNeuronCount(gridSize: number): number {
  return gridSize * gridSize;
}

/**
 * Three orthogonal, balanced preset patterns for any even grid size:
 * quadrants (2×2 block checkerboard), vertical split, horizontal split.
 * Each has exactly half +1 and half −1 and zero overlap with the other two.
 */
export function defaultHopfieldPatterns(gridSize: number): number[][] {
  const n = hopfieldNeuronCount(gridSize);
  const half = Math.floor(gridSize / 2);
  const quadrants: number[] = [];
  const vertical: number[] = [];
  const horizontal: number[] = [];
  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      quadrants.push((row < half) === (col < half) ? 1 : -1);
      vertical.push(col < half ? 1 : -1);
      horizontal.push(row < half ? 1 : -1);
    }
  }
  if (n < 1) return [];
  return [quadrants, vertical, horizontal];
}

/** Encode patterns as '+/-' rows joined by '/'. */
export function encodeHopfieldPatterns(patterns: readonly (readonly number[])[]): string {
  return patterns
    .map((pattern) => pattern.map((value) => (value >= 0 ? '+' : '-')).join(''))
    .join('/');
}

/**
 * Decode an encoded pattern string. Returns null when malformed for the grid
 * size (wrong pattern length, wrong character, or inconsistent lengths).
 */
export function decodeHopfieldPatterns(
  encoded: string,
  gridSize: number,
): number[][] | null {
  if (typeof encoded !== 'string' || encoded.length === 0) return null;
  const n = hopfieldNeuronCount(gridSize);
  const chunks = encoded.split('/');
  const patterns: number[][] = [];
  for (const chunk of chunks) {
    if (chunk.length !== n) return null;
    const pattern: number[] = [];
    for (const char of chunk) {
      if (char === '+') pattern.push(1);
      else if (char === '-') pattern.push(-1);
      else return null;
    }
    patterns.push(pattern);
  }
  return patterns;
}

export const DEFAULT_HOPFIELD_GRID_SIZE = 10;
export const DEFAULT_HOPFIELD_PARAMETERS: Readonly<HopfieldParameters> = Object.freeze({
  gridSize: DEFAULT_HOPFIELD_GRID_SIZE,
  patternsEncoded: encodeHopfieldPatterns(defaultHopfieldPatterns(DEFAULT_HOPFIELD_GRID_SIZE)),
  targetIndex: 0,
  noiseProbability: 0.2,
  seed: 1,
  initMode: 'cue',
  updateMode: 'asynchronous',
});

/** Default retrieval settings: 20 iterations. */
export const DEFAULT_HOPFIELD_SETTINGS: Readonly<SimulationSettings> = Object.freeze({
  dt: 1,
  duration: 20,
  unit: 'steps',
});

export type HopfieldParameterKey = keyof HopfieldParameters & string;

export const HOPFIELD_PARAMETER_SPECS: readonly SimulationParameterSpec<HopfieldParameterKey>[] = [
  {
    key: 'gridSize',
    label: 'Grid size',
    description: 'Side length of the square neuron grid; network size N = gridSize².',
    unit: 'neurons/side',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.gridSize,
    min: HOPFIELD_MIN_GRID_SIZE,
    max: HOPFIELD_MAX_GRID_SIZE,
    step: 2,
    options: HOPFIELD_GRID_SIZES.map(String),
  },
  {
    key: 'patternsEncoded',
    label: 'Stored patterns',
    description: 'Bipolar patterns (+1/−1) encoded row-major as "+"/"-" rows separated by "/".',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.patternsEncoded,
  },
  {
    key: 'targetIndex',
    label: 'Target pattern',
    description: 'Zero-based index of the stored pattern to recall.',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.targetIndex,
    min: 0,
    max: HOPFIELD_MAX_PATTERNS - 1,
    step: 1,
  },
  {
    key: 'noiseProbability',
    label: 'Flip probability',
    description: 'Probability that one cue bit is flipped, per neuron, using a seeded generator.',
    unit: 'probability',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.noiseProbability,
    min: 0,
    max: 0.5,
    step: 0.01,
  },
  {
    key: 'seed',
    label: 'Noise seed',
    description: 'Seed for mulberry32 cue corruption. Not used when the flip probability is 0.',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.seed,
    min: 0,
    max: 1000000,
    step: 1,
  },
  {
    key: 'initMode',
    label: 'Retrieval initialization',
    description: 'Start retrieval from the corrupted cue or from the sign-inverted cue.',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.initMode,
    options: HOPFIELD_INIT_MODES,
  },
  {
    key: 'updateMode',
    label: 'Update mode',
    description: 'Asynchronous sequential sweeps or synchronous parallel updates.',
    defaultValue: DEFAULT_HOPFIELD_PARAMETERS.updateMode,
    options: HOPFIELD_UPDATE_MODES,
  },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkFinite(issues: ValidationIssue[], path: string, value: unknown, label: string): boolean {
  if (!isFiniteNumber(value)) {
    issues.push(validationIssue(path, `${label} must be a finite number.`));
    return false;
  }
  return true;
}

/** Validate Hopfield network and retrieval parameters. */
export function validateHopfieldParameters(params: HopfieldParameters): ValidationResult {
  const issues: ValidationIssue[] = [];

  const gridValid = checkFinite(issues, 'gridSize', params.gridSize, 'Grid size');
  if (gridValid) {
    if (
      !Number.isInteger(params.gridSize) ||
      params.gridSize < HOPFIELD_MIN_GRID_SIZE ||
      params.gridSize > HOPFIELD_MAX_GRID_SIZE ||
      params.gridSize % 2 !== 0
    ) {
      issues.push(
        validationIssue(
          'gridSize',
          `Grid size must be an even integer between ${HOPFIELD_MIN_GRID_SIZE} and ${HOPFIELD_MAX_GRID_SIZE}.`,
        ),
      );
    }
  }

  checkFinite(issues, 'noiseProbability', params.noiseProbability, 'Flip probability');
  if (isFiniteNumber(params.noiseProbability)) {
    if (params.noiseProbability < 0 || params.noiseProbability > 0.5) {
      issues.push(validationIssue('noiseProbability', 'Flip probability must lie between 0 and 0.5.'));
    }
  }
  checkFinite(issues, 'seed', params.seed, 'Noise seed');
  if (isFiniteNumber(params.seed)) {
    if (!Number.isInteger(params.seed) || params.seed < 0 || params.seed > HOPFIELD_MAX_SEED) {
      issues.push(validationIssue('seed', `Noise seed must be an integer between 0 and ${HOPFIELD_MAX_SEED}.`));
    }
  }
  if (!HOPFIELD_INIT_MODES.includes(params.initMode)) {
    issues.push(validationIssue('initMode', 'Retrieval initialization must be "cue" or "inverted".'));
  }
  if (!HOPFIELD_UPDATE_MODES.includes(params.updateMode)) {
    issues.push(validationIssue('updateMode', 'Update mode must be "asynchronous" or "synchronous".'));
  }

  let patterns: number[][] | null = null;
  if (gridValid && isFiniteNumber(params.gridSize) && Number.isInteger(params.gridSize) && params.gridSize >= HOPFIELD_MIN_GRID_SIZE) {
    patterns = decodeHopfieldPatterns(params.patternsEncoded, params.gridSize);
    if (!patterns) {
      issues.push(
        validationIssue(
          'patternsEncoded',
          'Stored patterns must be valid "+"/"-" strings, each with one sign per neuron (gridSize² signs).',
        ),
      );
    } else if (patterns.length < 1 || patterns.length > HOPFIELD_MAX_PATTERNS) {
      issues.push(
        validationIssue(
          'patternsEncoded',
          `Store between 1 and ${HOPFIELD_MAX_PATTERNS} patterns.`,
        ),
      );
      patterns = null;
    }
  } else if (!gridValid) {
    issues.push(
      validationIssue('patternsEncoded', 'Stored patterns cannot be checked until the grid size is valid.'),
    );
  }

  const targetValid = checkFinite(issues, 'targetIndex', params.targetIndex, 'Target pattern index');
  if (targetValid) {
    const patternCount = patterns?.length;
    if (!Number.isInteger(params.targetIndex) || params.targetIndex < 0) {
      issues.push(validationIssue('targetIndex', 'Target pattern index must be a non-negative integer.'));
    } else if (patternCount !== undefined && params.targetIndex >= patternCount) {
      issues.push(
        validationIssue(
          'targetIndex',
          `Target pattern index must be less than the number of stored patterns (${patternCount}).`,
        ),
      );
    }
  }

  return validationResult(issues);
}

/**
 * Validate retrieval settings. One iteration = dt = 1 sweep; duration is the
 * iteration limit in steps.
 */
export function validateHopfieldSettings(settings: SimulationSettings): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (settings.unit !== 'steps') {
    issues.push(validationIssue('unit', 'Hopfield retrieval runs in discrete iterations (unit must be "steps").'));
  }
  const dtFinite = checkFinite(issues, 'dt', settings.dt, 'Iteration size');
  const durationFinite = checkFinite(issues, 'duration', settings.duration, 'Iteration limit');
  if (dtFinite && settings.dt !== 1) {
    issues.push(validationIssue('dt', 'Each Hopfield iteration advances exactly 1 step (dt must be 1).'));
  }
  if (durationFinite) {
    if (
      !Number.isInteger(settings.duration) ||
      settings.duration < 1 ||
      settings.duration > HOPFIELD_MAX_ITERATIONS
    ) {
      issues.push(
        validationIssue(
          'duration',
          `Iteration limit must be an integer between 1 and ${HOPFIELD_MAX_ITERATIONS}.`,
        ),
      );
    }
  }
  return validationResult(issues);
}

export function validateHopfieldConfiguration(
  params: HopfieldParameters,
  settings: SimulationSettings = DEFAULT_HOPFIELD_SETTINGS,
): ValidationResult {
  return mergeValidationResults(validateHopfieldParameters(params), validateHopfieldSettings(settings));
}
