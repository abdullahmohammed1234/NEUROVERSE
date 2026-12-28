/** Shared formatting and summary-comparison helpers used across laboratories. */

export function formatDecimal(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function formatSigned(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const text = formatDecimal(value, digits);
  return value > 0 ? `+${text}` : text;
}

export function formatRecordTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Compare a recomputed summary with a stored summary. Numbers agree when they
 * are within a relative tolerance of 1e-9 (absolute 1e-9 near zero); arrays
 * must have equal length and objects equal key sets. Used by Reopen to check
 * recomputation against the stored record on the same runtime.
 */
export function summariesMatch(a: unknown, b: unknown, tolerance = 1e-9): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => summariesMatch(item, b[index], tolerance));
  }
  if (isPlainObject(a) || isPlainObject(b)) {
    if (!isPlainObject(a) || !isPlainObject(b)) return false;
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key) => Object.prototype.hasOwnProperty.call(b, key) && summariesMatch(a[key], b[key], tolerance));
  }
  return a === b;
}
