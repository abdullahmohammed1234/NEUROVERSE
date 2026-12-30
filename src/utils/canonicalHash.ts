/**
 * Deterministic canonical serialization and a compact integrity hash.
 *
 * The hash is a 64-bit FNV-1a digest over a canonical JSON representation
 * (object keys sorted, undefined object entries omitted). It is a fast
 * non-cryptographic integrity checksum for detecting accidental or casual
 * tampering of configuration hashes. It is NOT a cryptographic signature and
 * must not be used for security authentication.
 */

/** Canonical JSON string: object keys sorted, undefined entries omitted, arrays kept in order. */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return 'null';
}

const FNV_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const FNV_MASK = 0xffffffffffffffffn;

/** 64-bit FNV-1a digest of a UTF-8 string as 16 lowercase hex characters. */
export function fnv1a64Hex(input: string): string {
  const bytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(input)
      : Uint8Array.from(input, (character) => character.charCodeAt(0) & 0xff);
  let hash = FNV_OFFSET_BASIS;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & FNV_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Domain-separated canonical integrity hash (16 lowercase hex characters). */
export function canonicalHash(value: unknown, domain = 'neuroverse'): string {
  return fnv1a64Hex(`${domain}\n${canonicalJson(value)}`);
}

export const CANONICAL_HASH_NOTE =
  'Configuration hashes are 64-bit FNV-1a integrity checksums over a canonical JSON serialization (sorted keys) of the configuration only. They detect accidental or casual modification of the configuration; they are not cryptographic signatures and do not authenticate the origin of a package.';
