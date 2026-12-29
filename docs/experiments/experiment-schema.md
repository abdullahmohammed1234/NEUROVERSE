# DISCOVERY experiment schema and storage

This document describes the M5 saved-experiment record and its storage policy. The schema is implemented in `src/experiments/types.ts`, validated in `src/experiments/importExport.ts`, and stored by `src/stores/experimentLibraryStore.ts`.

## Relationship to run history

NEUROVERSE has separate browser-local stores. NEUROVERSE 1.0 (M6–M13) adds sweep, protocol, and challenge stores without changing the M5 experiment record or the history schema:

| Store | Key | Schema | Retention | Purpose |
| --- | --- | --- | --- | --- |
| Per-model run history (M1–M4) | `neuroverse.history` | 1 | 12 entries per model, 36 total | Compact reproducibility records for runs executed inside each laboratory workspace. Semantics are unchanged in M5. |
| DISCOVERY experiment library (M5) | `neuroverse.experiments` | 1 | 24 experiments total | Research experiments with title, question, description, configuration, actual compact results, provenance, and report input. |
| PARAMETER LAB sweep library (M6) | `neuroverse.sweeps` | 1 | 24 sweeps, max 25 points each | One-dimensional real sweeps, sensitivity, seed policy, provenance; separate from history/experiments. |
| Experiment protocols (M10) | `neuroverse.protocols` | 1 | 24 protocols | Planning documents only; no results or execution. |
| NeuroChallenges progress (M9) | `neuroverse.challenges` | 1 | Per-challenge attempts | Local attempt/completion progress and last actual metrics; no leaderboard. |

DISCOVERY does not write to `neuroverse.history` and does not modify the history codecs or limits. A laboratory run still creates history exactly as before. Saving in DISCOVERY stores a separate library record. Importing an experiment never writes run history.

The library is deliberately separate because an experiment record is larger and richer than a history entry: it holds the research question, description, full configuration, initial conditions, import/export provenance, and compact output series for comparison and reporting. Reusing the 36-entry history cap would mix two lifecycles and would change history semantics. The library does not silently evict records: when 24 experiments are saved, a new save or import is rejected with an explicit message until an experiment is deleted.

## Experiment record (schema version 1)

Every saved record is a JSON-safe object with these required fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `schemaVersion` | `1` | Experiment record schema version. Separate from export envelope version and history schema. |
| `id` | string | Unique experiment identifier (letters, digits, `.`, `:`, `_`, `-`). |
| `title` | string | Required, non-empty, at most 300 characters. |
| `researchQuestion` | string | Required research question or hypothesis, at most 5,000 characters. |
| `description` | string | Optional description, at most 10,000 characters. |
| `modelId` | string | Registered model ID (for example `neurogenesis-lif`). NEUROSCAPE has no model ID and is not runnable. |
| `modelVersion` | string | Semantic version of the model that produced the stored result. |
| `laboratoryId` | string | Laboratory owning the model. |
| `parameters` | object | Model parameters using the actual registered parameter schema values (finite numbers, strings, booleans, or lists of finite numbers). |
| `settings` | object | `dt`, `duration`, `unit` (`ms`, `s`, or `steps`), and optional `recordInterval`. For derived-settings models these are derived from parameters before execution. |
| `initialConditions` | object | Model-specific initial conditions derived from the configuration. LIF stores `voltage`; other models store their recorded initial descriptors. |
| `seed` | integer ≥ 0 | Seed stored with the result. Deterministic records store `0` (unused). |
| `randomness` | `deterministic` \| `seeded` | Whether randomness was consumed by this execution. |
| `execution` | object | `status` (`completed` or `archived`), `executedAt`, `computeTimeMs`, `stepCount`, `appVersion`, `engineVersion`. |
| `summary` | object | The actual compact run summary returned by the model summary function. |
| `output` | object \| null | Compact actual output series and small result tables used for charts and comparison. Display-downsampled to at most 240 points per series where needed; never fabricated. |
| `references` | string[] | Reference IDs from registered model metadata, resolved against the verified reference registry. |
| `limitations` | string[] | Limitation strings from registered model metadata. |
| `createdAt`, `updatedAt` | ISO-8601 strings | Creation and last-update timestamps. |
| `origin` | `local` \| `imported` \| `recomputed` | Provenance of the current result. |
| `importedAt` | ISO-8601 string (optional) | Set when a file import created the record. |
| `exportedAt` | ISO-8601 string (optional) | Set by export or preserved from the file. |
| `archivedReason` | string (optional) | Present on records archived because their model or model version is unavailable. |

## Execution and provenance

`executeExperiment` in `src/experiments/catalog.ts` validates the configuration with the model’s existing validator, calls the existing engine runner with that model’s real settings and seed, captures the summary and compact output, and builds a record with `origin: 'local'`. DISCOVERY never implements alternative model equations.

- **Local:** executed in this browser through an existing engine API.
- **Imported:** results came from a validated portable file and have not been recomputed in this build.
- **Recomputed:** an explicit user action re-ran the stored configuration through the current engine and compared summaries. A mismatch is reported as a warning, never hidden.

## Validation rules

Before a record can be stored or imported, the codec checks:

- required fields, field types and lengths, schema version, record ID format, ISO timestamps, and JSON-safe finite numbers;
- that the laboratory matches the model owner;
- that the stored model ID and model version are available, and that parameters, settings, and initial conditions pass the current model’s validator;
- that the summary and output pass model-specific structure checks;
- that `randomness` agrees with the stored summary and that a seeded record’s stored `seed` agrees with the seeded model parameter.

Records that fail for an unavailable model or model version are preserved as **archived** imports when structurally safe. Records that fail for a model version present in this build are rejected, including tampered parameters, summaries, or outputs.

## Storage failure behaviour

Hydration re-validates every stored record with `sanitizeStoredExperiments`: invalid entries are dropped, duplicate IDs are skipped, and valid records from now-unavailable versions are marked archived. If browser storage is blocked or full, the in-memory store continues to work for the current session; the user sees explicit save/import errors rather than silent data loss.
