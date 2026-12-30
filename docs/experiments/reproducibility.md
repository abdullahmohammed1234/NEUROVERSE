# Reproducibility, export, import, comparison, and reports

This document covers the portable format and the reproducibility guarantees and limits of DISCOVERY. It is aligned with `src/experiments/importExport.ts`, `src/experiments/compare.ts`, `src/experiments/report.ts`, and `src/laboratories/discovery/`.

## Three distinct ideas

DISCOVERY keeps these separate in its UI, stored metadata, and reports:

1. **Reproducing a configuration** restores the same model ID and version, parameters, initial conditions, numerical settings, and seed.
2. **Recomputing** actually runs the current engine with that configuration to obtain fresh results. Recompute is always an explicit user action and saves results with `origin: 'recomputed'`.
3. **Bit-identical output** means the new numbers match the stored numbers exactly. Seeded models are designed to repeat on the same runtime, and the recompute check compares summaries within tolerance (relative 1e-9, absolute 1e-9 near zero). NEUROVERSE does not promise cross-platform, cross-browser, or cross-engine-version bit-for-bit determinism because floating-point functions such as `exp`, `sin`, `cos`, and `log` can differ between runtimes.

Imported results remain labelled **imported** until the user explicitly recomputes them. Archived imports from unavailable model versions cannot be recomputed and say so.

## Reproducibility warnings

The UI and reports show warnings when:

- an imported file was written by a different application version or engine specification version;
- a saved record’s stored application/engine version differs from the current build;
- a recomputed summary differs from the stored summary;
- a record is archived because its model version is unavailable;
- a record uses seeded randomness (repeats on the same runtime, not guaranteed bit-identical everywhere).

## Export format

JSON export uses a versioned, self-describing envelope produced by `exportExperimentJson`:

```json
{
  "format": "neuroverse.experiment",
  "exportSchemaVersion": 1,
  "exportedAt": "2026-12-28T12:00:00.000Z",
  "application": { "name": "NEUROVERSE", "version": "0.5.0" },
  "engineSpecVersion": "0.2.0",
  "experiment": { "schemaVersion": 1, "...": "complete ExperimentRecord" }
}
```

The record includes the experiment identity, model ID and version, parameters, initial conditions, settings, seed and randomness, execution metadata, actual summary, compact actual output, verified reference IDs, limitations, and timestamps. The exported file is large enough to understand what was run and includes actual stored results, not only configuration.

## Import rules and safety

`parseExperimentImport` reads the file as data with `JSON.parse` only. It never uses dynamic code evaluation and never executes a model automatically.

Validation order:

1. Reject empty or non-JSON text, files over 2,000,000 characters, non-object JSON, wrong `format`, unsupported `exportSchemaVersion`, malformed envelope timestamps/application/engine fields.
2. Require every record field; validate types, bounds, JSON safety, timestamps, model ID/version format, laboratory ID, references, limitations, and origin.
3. If the model or model version is unavailable in this build, keep a structurally valid record as **archived** (`execution.status: 'archived'`, `origin: 'imported'`, `archivedReason` set, warnings attached). No model validation is claimed for an unavailable implementation.
4. If the model version is available, laboratory ownership, model validator (parameters, settings, initial conditions), summary structure, output structure, randomness metadata, and seed agreement are checked. Any failure rejects the import with specific errors.

Import success adds the record to the DISCOVERY library only. If the ID collides with an existing library record, the imported copy gets a suffixed ID so the existing record is not overwritten. Nothing is written to `neuroverse.history`, and no simulation runs during import.

## Model-version behaviour

- Same model ID and same version: direct comparison and recomputation are available if the stored output passes the current schema.
- Same model ID, different version: preserved as archived on import; direct comparison is rejected with an explanation because output schemas may not be compatible; recomputation is unavailable.
- Unknown model: archived on import; comparison and recomputation unavailable.
- A record with an archived status for a model version that is actually installed is rejected on import (archival is reserved for unavailable versions).

## Comparison rules

`compareExperiments` allows direct comparison only when:

- both records are completed (not archived);
- both use the same model ID **and** the same model version;
- both have outputs accepted by the current schema check.

Compatible comparison reports:

- all compared parameters, initial conditions, timestep, duration, settings unit, seed, and randomness, with differing rows highlighted;
- formatted actual metric rows from the model adapter and numeric deltas (B − A) for common top-level numeric summary fields;
- differences between matching stored chart series: final stored y difference and, when the sampled grids match, maximum pointwise |Δy|. The UI labels these as differences between compact stored points, not full-resolution reruns.

Different models are rejected explicitly: their parameters, units, and output definitions differ, and NEUROVERSE does not invent a shared metric. Cross-model comparison is not implemented. Archived/unavailable records are rejected. Metrics with different definitions are never silently treated as the same quantity.

## Report contents and export

`buildExperimentReport` consumes a validated saved record and builds sections A–G:

- **A. Experiment identity:** title, ID, creation/execution dates, origin, status, research question, description.
- **B. Model information:** laboratory, model name/ID/version, scientific purpose from registered metadata, availability.
- **C. Methods:** model parameters from the actual schema, initial conditions, numerical settings, timestep, duration, seed and randomness metadata, execution metadata, numerical method note.
- **D. Results:** actual output metrics, actual chart series rendered from stored points, sampled data tables in Markdown, and stored summary JSON.
- **E. Interpretation:** model-adapter grounded interpretation of the actual stored values, with an explicit observation-versus-interpretation note.
- **F. Limitations:** model limitations from registered metadata plus scope caveats, archived status, and determinism limits.
- **G. References:** resolved verified references with DOI/URL links only when present in the registry; unresolved IDs are surfaced, not shown as verified sources.

Markdown is available via copy and download. The report view uses print styles (`@media print` hides site chrome and action bars) so **Print / Save PDF** in the browser produces a print-friendly PDF; no PDF library is bundled.

Reports are computational learning and exploration artifacts. They are not peer-reviewed research papers, do not claim scientific validation, and must not be used for medical, diagnostic, or treatment decisions. Missing optional values (description, output, execution time, etc.) are shown as “Not available” or explicit no-data messages instead of invented values.

## Research packages

Phase 2 adds portable, inspectable research packages (`neuroverse.research-package`, schema 1) in DISCOVERY → Packages, WAVES → Signal Lab, and NEUROPATH → Circuit Builder. A package bundles identity, research question and hypothesis, the model or synthetic configuration with its seed/randomness policy, a 16-hex configuration hash, stored outputs and compact series, provenance, methods, limitations, references, and an optional Markdown report. Packages stay in the separate local library `neuroverse.research-packages` (schema 1, up to 16).

- **Origin is explicit:** `original` (created locally), `imported` (stored data from a file; nothing executed), `recomputed` (explicitly re-run in this build, with a stored match/mismatch flag), and `archived` (inspection only because the engine specification or packaged experiment model version is unsupported here).
- **Import is data-only:** files are strictly validated (format, schema, IDs, timestamps, subject configuration and outputs with the real validators, configuration hash, size limits) and never executed. Unsupported engine or model versions are archived; configuration-hash mismatches, malformed files, and duplicate package IDs are rejected without changing the library.
- **Recompute is explicit:** it re-runs the installed engine on the packaged configuration, compares fresh outputs with stored outputs within tolerance 1e-9, replaces stored outputs, and records whether they matched. A mismatch is shown, never hidden.
- **Hash scope:** the configuration hash is 64-bit FNV-1a over canonical JSON of the configuration only (sorted keys, domain separation). It is a non-cryptographic integrity check, not a signature.

Full schema, limits, validation order, and UI behaviour: [research-packages.md](research-packages.md).
