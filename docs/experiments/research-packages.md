# Reproducible research packages (`neuroverse.research-package`)

This document describes the Phase 2 research-package format implemented in `src/experiments/researchPackage.ts`, `src/utils/canonicalHash.ts`, `src/stores/researchPackageStore.ts`, and `src/laboratories/discovery/ResearchPackages.tsx`. The package layer is additive: it does not change model equations, model versions (`1.0.0`), or the engine specification version (`0.2.0`).

## 1. Purpose and scope

A research package is a self-describing JSON bundle that captures **what was asked, what configuration produced the result, which build produced it, what outputs were stored, and where those outputs came from**. It covers three subject kinds:

| `subjectType` | Subject payload | Created from |
| --- | --- | --- |
| `experiment` | Saved schema-1 `ExperimentRecord` (parameters, settings, initial condition, seed, stored outputs, summary, compact series, limitations, references) | DISCOVERY → Packages → Create from a saved experiment |
| `signal-lab` | Valid `SignalLabConfig` plus packaged output: analysis summary, channel metadata, compact analysed samples (at most 240 points per series), cross-correlation summary, methods, limitations | WAVES → Signal Lab → Save as research package / Download package JSON |
| `circuit` | Valid `CircuitConfig` and simulation settings plus packaged output: summary, compact activity series (at most 240 time points), validation and reproducibility notes | NEUROPATH → Circuit Builder → Save as research package / Download package JSON |

Packages are portable data. They are **never executed on import**, and stored results are not presented as independently reproduced until an explicit **Recompute** succeeds.

## 2. Envelope and schema

Format identifier: `neuroverse.research-package`, `schemaVersion: 1`.

| Field | Type | Rules |
| --- | --- | --- |
| `format` | string | Must equal `neuroverse.research-package` |
| `schemaVersion` | number | Must equal `1`; unsupported versions are rejected |
| `packageId` | string | Lowercase kebab-case, at most 80 characters, unique in the local package library |
| `createdAt` | ISO-8601 string | Required |
| `exportedAt` | ISO-8601 string | Optional; set when exported |
| `application` | `{ name: 'NEUROVERSE', version }` | Version is compared with the running build; a mismatch is a warning, not a rejection |
| `engineSpecVersion` | semver string | Compared with the installed engine spec. A mismatch archives the package on import |
| `subjectType` | `'experiment' \| 'signal-lab' \| 'circuit'` | Must match `subject.kind` |
| `title` | string | Required, 1–300 characters |
| `description` | string | At most 10,000 characters (may be empty) |
| `researchQuestion` | string | Required, 1–5,000 characters |
| `hypothesis` | string | May be empty, at most 5,000 characters |
| `configurationHash` | string | 16 lowercase hexadecimal characters; see section 3 |
| `subject` | object | Validated per `subjectType` with the existing experiment, Signal Lab, or circuit validators |
| `provenance` | object | `origin`, optional `exportedAt`, `importedAt`, `recomputedAt`, `recomputeMatchesStored`, and bounded free-text `notes` |
| `methods` | string[] | Non-empty, at most 60 strings |
| `limitations` | string[] | At most 100 strings |
| `references` | string[] | Verified registry IDs relevant to the subject |
| `reportMarkdown` | string | Optional stored Markdown report (at most 200,000 characters) |

Size and count limits (enforced on validation and import):

- Total serialized package text: at most **1,500,000 characters**.
- Compact sample series: at most **240 points** per series (first and last points included; deterministic index selection).
- Stored Markdown report: at most **200,000 characters**.
- Local package library (`localStorage['neuroverse.research-packages']`, schema 1): at most **16 packages**.
- JSON nesting depth and collection sizes are bounded so malicious or corrupt files cannot cause unbounded work.

## 3. Configuration hash

`configurationHash` is an integrity checksum of the canonical configuration only (the experiment record configuration, Signal Lab configuration, or circuit configuration plus settings). It is computed as:

1. Canonical JSON: object keys sorted lexicographically, `undefined` omitted, arrays kept in order, and domain-separation tags per subject kind.
2. 64-bit FNV-1a over the UTF-8 canonical text, rendered as 16 lowercase hex characters.

This is a **non-cryptographic integrity check**. It detects accidental or casual edits to configuration fields and mismatched hash fields. It is not a signature and does not prove authorship. A hash mismatch between the stored hash and the recomputed hash rejects the import outright. Editing stored outputs only (without changing configuration) is caught by output validation and recompute comparison, not by the configuration hash.

## 4. Origin, provenance, and recompute

`provenance.origin` is always one of four values, shown with explicit labels in the UI:

| Origin | Label | Meaning |
| --- | --- | --- |
| `original` | Original stored results | Created in this browser from a saved experiment or explicit package creation; stored outputs were produced by the local engine |
| `imported` | Imported stored results | Loaded from a package file; nothing was executed; results are stored data and not yet reproduced |
| `recomputed` | Recomputed results | The package was explicitly recomputed in this build; `recomputeMatchesStored` records whether the fresh outputs agreed with the previous stored outputs within tolerance |
| `archived` | Archived / unsupported stored results | Stored for inspection only because the package engine specification or packaged experiment model version is unsupported in this build. Archived packages cannot be recomputed |

Behavior:

- **Imported packages** keep their stored configuration, hash, and outputs, and are always shown as imported stored results. A recomputation claim belongs to the build that ran it: if an imported file declares `recomputedAt` or `recomputeMatchesStored`, import clears both, records a provenance note that the claim was not verified on import, and regenerates a carried report from the normalized imported provenance. An imported package is therefore never shown as already reproduced in this build until Recompute is run here. Recompute is available only when the subject kind and versions are supported.
- **Archived packages** show an inspection-only notice and keep stored values visible. The Recompute control is disabled.
- **Explicit recompute** (`recomputeResearchPackage`) re-runs the installed engine on the packaged configuration, compares fresh outputs with the stored outputs within relative/absolute tolerance 1e-9, replaces the stored outputs and compact series, keeps the package ID, sets `origin: 'recomputed'`, records `recomputedAt`, and stores `recomputeMatchesStored: true | false`. A mismatch is shown as a warning; it is not hidden.
- Exporting a package does not run a model and does not change origin. Downloading the Markdown report exports the stored report only.
- Importing never writes to `neuroverse.history` or the experiment library. Creating a package from a saved experiment does not run the model; Signal Lab and Circuit Builder package creation does run their generator/integrator once on that explicit action and says so.

## 5. Import validation and safety

`parseResearchPackageImport(text, importedAt)` parses JSON as data only (no dynamic code evaluation, no network access). Validation rejects a file when any of these fail:

1. Non-JSON text, non-object JSON, wrong `format`, unsupported `schemaVersion`, or text over the character limit.
2. Missing required fields or wrong field types; invalid `packageId`, timestamps, application metadata, or `engineSpecVersion`; empty `methods`; out-of-range list sizes.
3. Subject validation with the real validators: experiment schema and model parameters/settings/seed/randomness/output; Signal Lab configuration and output consistency; circuit configuration and settings; compact series shapes and lengths.
4. Stored `configurationHash` not matching the hash of the packaged configuration.
5. For experiments: an archived record marked with an installed model version, or inconsistent model/engine metadata.

Compatibility handling, in order:

- Unsupported packaged experiment model/version or unsupported package `engineSpecVersion` (when the package and experiment engine versions agree) → the package is imported with `origin: 'archived'` and warnings; inspection only.
- Supported versions with a different application version → import succeeds with a warning.
- Duplicate `packageId` in the local library → import is rejected; the existing package is never overwritten.

The import UI shows rejected reasons (`package-import-errors`), warnings (`package-import-warnings`), and status feedback. Malformed files never change the library.

## 6. Library, UI, and reports

- **Library store:** `useResearchPackageStore` persists to `localStorage['neuroverse.research-packages']` (schema 1, at most 16 packages). Every entry is re-validated on hydration; invalid entries are dropped, duplicate IDs removed, and over-limit lists truncated. Packages with unavailable versions are kept as archived.
- **DISCOVERY → Packages tab** (`ResearchPackages.tsx`): create from a saved experiment (title, hypothesis, question override); import a JSON file; inspect metadata, provenance, configuration hash, subject details, compact series, warnings, and stored report; explicitly recompute with confirmation of matches or differences; download JSON and Markdown; delete with confirmation. The library count appears on the tab.
- **WAVES → Signal Lab:** save the current valid configuration as a package or prepare a JSON download. Creation explicitly runs the synthetic generator and stores actual results, compact samples, methods, limitations, and report.
- **NEUROPATH → Circuit Builder:** save the current valid circuit as a package or download package JSON. Creation explicitly runs the deterministic integrator once and stores actual results.
- **Reports:** `reportMarkdown` is generated from stored package fields (identity, question and hypothesis, configuration and hash, seed/randomness, methods, stored outputs, provenance including import/recompute history, limitations, references, and a plain not-peer-reviewed/not-clinical statement). It is data, never executed.

## 7. Tests

- `tests/unit/research-package.test.ts` (8 tests): schema and config-hash stability; round trip and export/import; malformed and tampered files (missing fields, wrong schema, bad hash, oversized text, invalid outputs); compatibility and archived versions; provenance transitions (original → imported → recomputed → re-imported, including clearing a prior recomputation claim and regenerating the report with imported status); recompute match and mismatch detection; library cap and hydration sanitization; Signal Lab and circuit package round trips.
- `tests/integration/research-packages.test.tsx`: create from a saved experiment, explicit recompute, import as stored data, malformed import rejection, confirmation delete, and no automatic execution or history writes.
- `tests/integration/signal-lab.test.tsx` and `tests/integration/circuit-builder.test.tsx`: package creation from Signal Lab and Circuit Builder.

## 8. Limitations

- The configuration hash is FNV-1a, not a cryptographic signature; it is not suitable for adversarial tamper-proofing. Output tampering is detected through recompute comparison, not through a checksum of the outputs.
- Recompute comparisons depend on the current runtime; floating-point functions can differ between browsers and platforms, and seeded runs are not promised to be bit-identical everywhere.
- Archived packages are deliberately inspection-only. NEUROVERSE does not emulate old model or engine versions.
- Packages stay in browser storage unless exported. There is no cloud sync, account, or server-side verification.
- Packages are research/teaching artifacts. They are not peer-reviewed evidence and must not be used for clinical decisions.
