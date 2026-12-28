/**
 * Validation primitives shared by the scientific engine.
 * Engine code must stay independent of React and application code.
 */

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  /** Dot-separated path to the offending field, for example `settings.dt`. */
  readonly path: string;
  readonly message: string;
  readonly severity: ValidationSeverity;
}

export interface ValidationResult {
  /** True when the value has no issues of severity `error`. Warnings do not fail validation. */
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}

export function validationIssue(
  path: string,
  message: string,
  severity: ValidationSeverity = 'error',
): ValidationIssue {
  return { path, message, severity };
}

export function validationSuccess(): ValidationResult {
  return { valid: true, issues: [] };
}

export function validationResult(issues: readonly ValidationIssue[]): ValidationResult {
  return {
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues: [...issues],
  };
}

export function mergeValidationResults(...results: readonly ValidationResult[]): ValidationResult {
  return validationResult(results.flatMap((result) => result.issues));
}
