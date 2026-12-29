import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import {
  CHALLENGE_SCHEMA_VERSION,
  CHALLENGE_STORAGE_KEY,
  isChallengeId,
  type ChallengeAttempt,
  type ChallengeConfig,
  type ChallengeCriterion,
  type ChallengeId,
  type ChallengeMetric,
  type ChallengeProgressRecord,
  type ChallengeStatus,
} from './types';

/**
 * NEUROCHALLENGES local progress store.
 *
 * Stored separately from per-lab run history (`neuroverse.history`) and the
 * DISCOVERY experiment library (`neuroverse.experiments`). Only compact
 * attempt summaries and the last submitted configuration are kept; no model
 * sample arrays, leaderboard, or user identity is stored.
 */
interface PersistedChallengeProgress {
  progress: Record<string, ChallengeProgressRecord>;
}

export interface ChallengeStoreState {
  progress: Record<string, ChallengeProgressRecord>;
  /** Mark a not-started challenge as in progress when the user first edits a control. */
  markStarted: (challengeId: string) => void;
  /** Record one actual engine run; completion is retained if a later attempt fails. */
  recordAttempt: (attempt: ChallengeAttempt) => ChallengeProgressRecord;
  /** Reset one challenge to not started. */
  resetChallenge: (challengeId: string) => void;
  /** Reset all local challenge progress. */
  resetAll: () => void;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeText(value: unknown, maxLength: number): string | null {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength ? value : null;
}

function safeTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

function sanitizeConfig(value: unknown): ChallengeConfig | null {
  if (!isRecordObject(value)) return null;
  const entries = Object.entries(value);
  if (entries.length === 0 || entries.length > 32) return null;
  const cleaned: ChallengeConfig = {};
  for (const [key, item] of entries) {
    if (key.length === 0 || key.length > 100) return null;
    if (typeof item === 'number' && Number.isFinite(item)) {
      cleaned[key] = item;
    } else if (typeof item === 'string' && item.length <= 200) {
      cleaned[key] = item;
    } else {
      return null;
    }
  }
  return cleaned;
}

function sanitizeMetrics(value: unknown): ChallengeMetric[] | null {
  if (!Array.isArray(value) || value.length > 40) return null;
  const metrics: ChallengeMetric[] = [];
  for (const item of value) {
    if (!isRecordObject(item)) return null;
    const label = safeText(item.label, 200);
    const metricValue = typeof item.value === 'string' && item.value.length <= 500 ? item.value : null;
    if (label === null || metricValue === null) return null;
    metrics.push({ label, value: metricValue });
  }
  return metrics;
}

function sanitizeCriteria(value: unknown): ChallengeCriterion[] | null {
  if (!Array.isArray(value) || value.length > 30) return null;
  const criteria: ChallengeCriterion[] = [];
  for (const item of value) {
    if (!isRecordObject(item)) return null;
    const label = safeText(item.label, 400);
    const actual = typeof item.actual === 'string' && item.actual.length <= 400 ? item.actual : null;
    if (label === null || actual === null || typeof item.met !== 'boolean') return null;
    criteria.push({ label, actual, met: item.met });
  }
  return criteria;
}

/** Sanitize one persisted attempt. Returns null for malformed records. */
export function sanitizeChallengeAttempt(value: unknown, expectedId?: ChallengeId): ChallengeAttempt | null {
  if (!isRecordObject(value)) return null;
  if (!isChallengeId(value.challengeId)) return null;
  if (expectedId !== undefined && value.challengeId !== expectedId) return null;
  const modelId = safeText(value.modelId, 120);
  const modelVersion = safeText(value.modelVersion, 40);
  const ranAt = safeTimestamp(value.ranAt);
  const config = sanitizeConfig(value.config);
  const metrics = sanitizeMetrics(value.metrics);
  const criteria = sanitizeCriteria(value.criteria);
  const explanation = safeText(value.explanation, 5000);
  if (
    modelId === null ||
    modelVersion === null ||
    ranAt === null ||
    config === null ||
    metrics === null ||
    criteria === null ||
    explanation === null ||
    typeof value.passed !== 'boolean'
  ) {
    return null;
  }
  if (!Array.isArray(value.guidance) || value.guidance.length > 20) return null;
  const guidance: string[] = [];
  for (const item of value.guidance) {
    if (typeof item !== 'string' || item.length > 1500) return null;
    guidance.push(item);
  }
  return {
    challengeId: value.challengeId,
    modelId,
    modelVersion,
    ranAt,
    config,
    passed: value.passed,
    metrics,
    criteria,
    explanation,
    guidance,
  };
}

function sanitizeProgressRecord(value: unknown, challengeId: ChallengeId): ChallengeProgressRecord | null {
  if (!isRecordObject(value)) return null;
  if (value.challengeId !== challengeId) return null;
  if (typeof value.attempts !== 'number' || !Number.isInteger(value.attempts) || value.attempts < 0 || value.attempts > 100000) {
    return null;
  }
  const updatedAt = safeTimestamp(value.updatedAt);
  if (updatedAt === null) return null;
  const startedAt = safeTimestamp(value.startedAt) ?? updatedAt;
  const passed = value.passed === true;
  const attempts = value.attempts;
  const status: Exclude<ChallengeStatus, 'not-started'> = passed
    ? 'completed'
    : attempts > 0
      ? 'attempted'
      : 'in-progress';
  const lastAttempt = value.lastAttempt === null || value.lastAttempt === undefined
    ? null
    : sanitizeChallengeAttempt(value.lastAttempt, challengeId);
  if (value.lastAttempt !== null && value.lastAttempt !== undefined && lastAttempt === null) return null;
  const completedAt = passed ? (safeTimestamp(value.completedAt) ?? updatedAt) : null;
  return {
    challengeId,
    status,
    attempts,
    passed,
    startedAt,
    completedAt,
    updatedAt,
    lastAttempt,
  };
}

/**
 * Defensively sanitize persisted challenge progress. Unknown challenge IDs,
 * malformed records, non-finite numbers, bad timestamps, and invalid attempts
 * are dropped instead of being trusted on hydration.
 */
export function sanitizeChallengeProgress(value: unknown): Record<string, ChallengeProgressRecord> {
  if (!isRecordObject(value)) return {};
  const cleaned: Record<string, ChallengeProgressRecord> = {};
  let count = 0;
  for (const [key, item] of Object.entries(value)) {
    if (count >= 64) break;
    if (!isChallengeId(key)) continue;
    const record = sanitizeProgressRecord(item, key);
    if (record) {
      cleaned[key] = record;
      count += 1;
    }
  }
  return cleaned;
}

/** Migrate the persisted shape (`{ progress }`) to the current store shape. */
export function migratePersistedChallenges(persisted: unknown): PersistedChallengeProgress {
  if (isRecordObject(persisted)) {
    return { progress: sanitizeChallengeProgress(persisted.progress) };
  }
  return { progress: {} };
}

function createSafeStorage(): PersistStorage<PersistedChallengeProgress> {
  return {
    getItem: (name) => {
      if (typeof localStorage === 'undefined') return null;
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        const migrated = migratePersistedChallenges(parsed.state);
        return { state: migrated, version };
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        // Storage may be unavailable or full; in-memory progress still works.
      }
    },
    removeItem: (name) => {
      if (typeof localStorage === 'undefined') return;
      try {
        localStorage.removeItem(name);
      } catch {
        // Ignore storage failures.
      }
    },
  };
}

function currentIso(): string {
  return new Date().toISOString();
}

/** Status helper: missing record means not started. */
export function getChallengeStatus(
  progress: Readonly<Record<string, ChallengeProgressRecord>>,
  challengeId: string,
): ChallengeStatus {
  return progress[challengeId]?.status ?? 'not-started';
}

export const useChallengeStore = create<ChallengeStoreState>()(
  persist(
    (set, get) => ({
      progress: {},
      markStarted: (challengeId) => {
        if (!isChallengeId(challengeId)) return;
        const existing = get().progress[challengeId];
        if (existing) return;
        const now = currentIso();
        const record: ChallengeProgressRecord = {
          challengeId,
          status: 'in-progress',
          attempts: 0,
          passed: false,
          startedAt: now,
          completedAt: null,
          updatedAt: now,
          lastAttempt: null,
        };
        set({ progress: { ...get().progress, [challengeId]: record } });
      },
      recordAttempt: (attempt) => {
        if (!isChallengeId(attempt.challengeId)) {
          throw new Error(`Unknown challenge ID "${String(attempt.challengeId)}".`);
        }
        const sanitized = sanitizeChallengeAttempt(attempt, attempt.challengeId);
        if (!sanitized) {
          throw new Error('Cannot record a malformed challenge attempt.');
        }
        const existing = get().progress[sanitized.challengeId];
        const passed = (existing?.passed ?? false) || sanitized.passed;
        const attempts = (existing?.attempts ?? 0) + 1;
        const status: Exclude<ChallengeStatus, 'not-started'> = passed
          ? 'completed'
          : 'attempted';
        const record: ChallengeProgressRecord = {
          challengeId: sanitized.challengeId,
          status,
          attempts,
          passed,
          startedAt: existing?.startedAt ?? sanitized.ranAt,
          completedAt: passed ? (existing?.completedAt ?? sanitized.ranAt) : null,
          updatedAt: sanitized.ranAt,
          lastAttempt: sanitized,
        };
        set({ progress: { ...get().progress, [sanitized.challengeId]: record } });
        return record;
      },
      resetChallenge: (challengeId) => {
        if (!isChallengeId(challengeId)) return;
        const next = { ...get().progress };
        delete next[challengeId];
        set({ progress: next });
      },
      resetAll: () => set({ progress: {} }),
    }),
    {
      name: CHALLENGE_STORAGE_KEY,
      version: CHALLENGE_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ progress: state.progress }),
      migrate: (persisted) => migratePersistedChallenges(persisted),
      merge: (persisted, current) => ({
        ...current,
        progress: sanitizeChallengeProgress(
          isRecordObject(persisted) ? persisted.progress : undefined,
        ),
      }),
    },
  ),
);
