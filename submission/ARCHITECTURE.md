# NEUROVERSE — Architecture

![NEUROVERSE architecture diagram](assets/architecture-diagram.png)

NEUROVERSE is a browser-first, client-only application. There is no server, database, account system, cloud function or external AI service. The production build is a static bundle that runs all scientific computation, storage and rendering in the browser.

The architecture separates four concerns:

1. **Application and UI** — React 19, TypeScript 7, React Router 7, Tailwind CSS v4 and Zustand 5.
2. **Scientific engine** — pure TypeScript models with no React and no DOM access.
3. **Visualization** — components that draw given data and never compute scientific results.
4. **Research and curated content** — experiment adapters, reproducibility records, research packages, storage, verified references, NEUROGUIDE content and the NEUROSCAPE atlas.

## 1. Dependency rules

1. `src/engine` imports nothing from `src/app`, `src/components`, `src/research`, `src/laboratories`, `src/experiments` or `src/neuroguide`. It does not touch `window` or `document`.
2. Models are pure functions. `step(state, dt, params)` returns a new state and never mutates its input. Randomness comes only from an explicit seed through `mulberry32` (`src/utils/random.ts`). LIF, STDP, rate-versus-timing, the basal ganglia circuit, the general circuit engine, regular-mode spiking, NEUROCHEM and zero-noise DDM consume no randomness.
3. Visualization components receive data and draw it. They never compute scientific results. Computation stays separate so it could later move to a Web Worker.
4. Research references are cited by stable string ID, never by copied bibliographic objects. Models, notes, guides and experiments hold `referenceIds`.
5. Laboratories are defined once in `src/laboratories/registry.ts`. Navigation, discovery, the mobile dock, workspace pages and status pages all read that registry.
6. DISCOVERY and NEUROGUIDE read the model registry, real parameter schemas, the anatomy registry and the reference registry. They do not hardcode a second copy of equations, parameter ranges or bibliographies.
7. Built-in models register through idempotent per-laboratory `register<Lab>Models()` functions called when each workspace chunk loads. Nothing but the landing page and shared shell loads at startup.

## 2. Directory map

```
src/
  app/
    router/            Route table and browser router (routes are lazy except the landing page)
    providers/         ThemeProvider applies the resolved theme to <html>
    layouts/           PublicLayout, WorkspaceLayout, ScrollToTop
    bootstrap/         registerModels.ts (tests and tooling; not called by the app entry)
    pages/             Landing, laboratory registry, laboratory page, science, about, research,
                       documentation, privacy, terms, 404
  components/
    ui/                Button, Badge, Icon, LabIcon, BrandMark, FigureFrame, Drawer, ErrorBoundary,
                       PageIntro, PageLoading, StorageWarningBanner
    navigation/        SiteHeader, SiteFooter, WorkspaceHeader, ThemeToggle, LaboratorySwitcher,
                       LaboratoryList, MobileDock
    scientific/        ExperimentWorkspace regions, ReferenceList, LabNumberField, CompactNumberField,
                       LabHistoryPanel, RunRecordCard
    visualization/     LifPlots, StdpPlots, HopfieldGrid, WavesPlots, NeurosynthPlots, CognitionPlots,
                       BasalGangliaPlots, NeurochemPlots, SignalLabPlots, NeuronSchematic,
                       MembraneCircuitDiagram, NeuronSpatialView (lazy 3D), NeuralFieldCanvas
  engine/              Pure scientific engine
    core/              SimulationModel contract, validation, experiment and reproducibility types,
                       reference types
    registry/          ModelRegistry and the application-wide modelRegistry
    neurons/lif/       LIF model, protocols, validation
    synapses/stdp/     Pair-based STDP rule, all-to-all protocol, validation, model contract
    networks/hopfield/ Hebbian weights, energy, asynchronous retrieval, seeded corruption, model contract
    learning/artificial/ Network math, Xavier initialisation, backpropagation, loss, boundary grid,
                       inspection helpers for the Network Playground
    networks/spiking/  Current-based synapses driving LIF output neurons through the LIF engine
    networks/rate-coding/ Constructed trains, half-open window counts, firing-rate estimates
    cognition/ddm/     Drift diffusion, Euler–Maruyama, Box–Muller, statistics, timeouts
    networks/basal-ganglia/  7-population basal ganglia rate circuit, presets, validation, model contract
    networks/circuit/  General deterministic rate-network engine and circuit validation (Circuit Builder)
    synapses/neurochem/  Release–clearance–occupancy model, presets, validation, model contract
    signals/waves/     Synthetic generator, radix-2 FFT, amplitude/PSD spectra, peaks, bands, STFT,
                       zero-phase filter, multichannel Signal Lab engine and validation
  experiments/         Experiment types, model adapters (catalog.ts), execute/recompute, two-parameter
                       grids, compatible comparison, versioned JSON import/export with validation,
                       report builder, report studio, research packages, protocol store logic
  neuroguide/          Curated model guides, laboratory guides and reference helpers
  research/            referenceRegistry.ts (36 verified references), brainAnatomy.ts,
                       brainAnatomyAudit.ts, neurotransmitterProfiles.ts, principles, roadmap
  laboratories/        Shared registry + neurogenesis/, memora/, neurosynth/, cognition/, waves/,
                       neuropath/ (workspace + CircuitBuilder), neuroscape/ (workspace +
                       lazy BrainViewer3D), neurochem/, discovery/ (Experiment Studio, Library,
                       Designer, Parameter Lab, Research Packages, Comparison Studio, Report Studio),
                       neuroguide/, challenges/
  stores/              Preferences, shared run history + codecs, experiment library, sweep library,
                       protocol store, circuit store, research package store, challenge store,
                       workspace store, storageStatus.ts (write-failure tracking, retry, recovery)
  services/            Theme resolution and document application
  hooks/               useTheme, useMediaQuery, useReducedMotion, usePageTitle, useAlertDialogFocus
  types/               Shared domain types (laboratory definitions, availability)
  utils/               mulberry32, canonical JSON and 64-bit FNV-1a hash, formatting helpers, markdown tables
docs/                  Architecture, design system, science notes, experiment schema and reproducibility,
                       research packages, research tools, NEUROGUIDE companion notes
tests/                 Vitest unit and integration tests; Playwright browser tests and support helpers
```

## 3. Routing and loading

- React Router 7 with a shared route table used by the browser router and test memory routers.
- `/` (landing) is the only statically imported page. Every other page, laboratory workspace and the NeuroChallenges workspace is loaded through `React.lazy`.
- `/labs/:labId` resolves through the laboratory registry. `/workspace` redirects to `/labs/neurogenesis`. DISCOVERY sections and tabs are URL-driven (`?tab=studio|library|designer|parameter|compare|report-studio|report|packages`), and NEUROGUIDE supports deep links (`?model=`, `?lab=`, `?section=`, `?region=`, `?connection=`).
- Each laboratory workspace registers its own models at module top level. Opening one laboratory does not download another laboratory's workspace or simulation code. Shared chunks contain only the model registry, history codecs and small shared parameter modules.
- Three.js and React Three Fiber live in a separate lazy chunk requested only by the NEUROSCAPE `BrainViewer3D` and the NEUROGENESIS `NeuronSpatialView`; both sit behind `Suspense` and an error boundary, and NEUROSCAPE has a non-WebGL fallback.

## 4. Model registry and engine contract

- `src/engine/registry.ts` implements a small `ModelRegistry`; `modelRegistry` is the application-wide instance.
- Every model exposes: ID, version, laboratory, name, description, parameter and setting validation, run/summary functions, limitations, reference IDs and an interpretation rule set. All ten models are version 1.0.0; the engine specification version is 0.2.0.
- Registered models: `neurogenesis-lif`, `memora-stdp`, `memora-hopfield`, `neurosynth-artificial-network`, `neurosynth-spiking-network`, `neurosynth-rate-vs-timing`, `cognition-ddm`, `neuropath-basal-ganglia`, `neurochem-release-occupancy`, `waves-synthetic-spectrum`.
- NEUROSCAPE is not a registered model; it has no run, summary, record or history.
- The spiking network reuses the LIF engine functions rather than duplicating them. The Circuit Builder's baseline preset reproduces the basal ganglia model at baseline parameters.

## 5. DISCOVERY experiment layer

- `src/experiments/catalog.ts` holds one typed adapter per registered model. An adapter reads a model's actual parameters, settings, seed policy, output summary, compact chart series, interpretation rules and references. `executeExperiment` calls the existing engine through the adapter; DISCOVERY adds no equations.
- Experiment records (schema 1) are immutable snapshots: configuration, parameter values, initial condition, seed, randomness policy, stored outputs, compact series (bounded points), summary, limitations, references and provenance.
- Recompute re-runs the engine and compares summaries; imported records are never presented as reproduced until recomputed. Comparison requires the same model ID and version and displays numeric deltas and configuration differences only for compatible pairs.
- Reports are generated from stored values (A–G, optionally H–K) and clearly mark derived sections and analyst notes. Markdown copy/download, JSON export and print CSS are supported.
- Parameter Lab uses the same adapters through an allowlist of sweepable parameters, with explicit seed derivation for replicates and two-parameter grids. Grids never enter the sweep library.

## 6. Reproducibility metadata and research packages

- Reproducibility records carry model ID/version, engine spec version, app version, parameters, settings, seed, randomness policy, status and timestamps.
- `src/utils/canonicalHash.ts` implements canonical JSON (sorted keys, omitted `undefined`, ordered arrays, domain tags) and 64-bit FNV-1a encoded as 16 hex characters. It is an integrity checksum, not a signature.
- `src/experiments/researchPackage.ts` builds, validates, recomputes and imports `neuroverse.research-package` schema-1 bundles for experiment, Signal Lab and circuit subjects. Stored outputs and compact series are bounded, reports are bounded, and the total serialised size is capped at 1,500,000 characters.
- Import validation uses the real experiment/signal/circuit validators, checks the configuration hash, handles engine/model compatibility and archives unsupported versions. A prior recomputation claim is cleared on import and the carried report is regenerated from normalised origin data.

## 7. State management and storage

Zustand stores keep state small and explicit. Persisted stores use `localStorage` with a version and sanitising hydration; ephemeral view state never enters persistent storage.

| Store | Key | Schema | Cap |
|---|---|---|---|
| Per-model run history | `neuroverse.history` | 1 | 12 per model, 36 total |
| Experiment library | `neuroverse.experiments` | 1 | 24 |
| Sweep library | `neuroverse.sweeps` | 1 | 24 sweeps, 25 points each |
| Protocols | `neuroverse.protocols` | 1 | 24 |
| Circuit library | `neuroverse.circuits` | 1 | 24 |
| Research packages | `neuroverse.research-packages` | 1 | 16 |
| Challenge progress | `neuroverse.challenges` | 1 | Per-challenge entries, no leaderboard |
| Preferences | `neuroverse.preferences` | — | Theme preference |

- Every stored entry is validated on hydration; invalid entries are dropped without deleting valid neighbours. History codecs are discriminated by model and laboratory and validate entries with each model's own validators.
- Writes go through `src/stores/storageStatus.ts`, which classifies blocked, unavailable, over-quota and unknown failures, keeps the newest pending write per key in memory and retries on focus, visibility, storage and `pageshow` events or through a manual retry. The global `StorageWarningBanner` announces the failure and later recovery, names affected keys and points to export options.
- Library tools never write to history or to each other's stores. NEUROSCAPE writes nothing. Creating a package from a saved experiment does not run a model; Signal Lab and Circuit Builder package creation runs the generator/integrator once and says so.

## 8. Visualization layer

- **SVG plots** (`LifPlots`, `StdpPlots`, `WavesPlots`, `NeurosynthPlots`, `CognitionPlots`, `BasalGangliaPlots`, `NeurochemPlots`, `SignalLabPlots`, `HopfieldGrid`, `ExperimentSeriesChart`) draw from computed arrays with `d3-scale` for axes. Figures use a shared frame with figure IDs and captions; primary figures carry `role="img"` and descriptive labels, and wide figures sit in labelled, focusable scroll groups.
- **2D canvas:** the WAVES spectrogram and the landing-page neural field; the spectrogram has an honest text fallback if no 2D context is available.
- **Schematics:** neuron, membrane circuit, receptor and brain diagrams are labelled static/illustrative, never computed results.
- **3D:** NEUROSCAPE's procedural brain geometry (`brainGeometry.ts`) is rendered with React Three Fiber in a lazy chunk; the DOM hover label, legend, navigator and audit panel remain ordinary accessible DOM. NEUROGENESIS's spatial reference view is also lazy and optional.
- Visualization never computes model outputs; all plotted values come from engine results or stored compact series.

## 9. Build and technology stack

| Concern | Choice |
|---|---|
| UI runtime | React 19.3, React DOM 19.3 |
| Language | TypeScript 7.1, strict mode, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` |
| Build and dev server | Vite 8.4 with `@vitejs/plugin-react` |
| Styling | Tailwind CSS 4.3 through `@tailwindcss/vite`, CSS-first design tokens in `src/index.css` |
| Routing | React Router 7.18 (data router, lazy routes) |
| State | Zustand 5.1 |
| 3D | Three.js 0.188, React Three Fiber 9.8 (lazy chunks only) |
| Scales | d3-scale 4 |
| Fonts | Fontsource: Instrument Serif, DM Sans, IBM Plex Mono (self-hosted) |
| Unit and integration tests | Vitest 5.1, Testing Library, jsdom 29 |
| Browser tests and accessibility | Playwright 1.66, `@axe-core/playwright` 4.14 (development-only) |

No runtime service, analytics library, CSS framework runtime or AI SDK is used. The production build transforms 269 modules into a static bundle; Three.js is isolated in a lazy shared chunk, and each laboratory workspace is its own chunk.

## 10. Testing architecture

- **Unit tests** (`tests/unit/`): model numerics and closed-form checks, validation, registries, history codecs, experiment import/export, report generation, research packages, two-parameter sweeps and statistics, circuit engine and validation, multichannel Signal Lab, anatomy audit, NEUROGUIDE content and references, theme, storage status.
- **Integration tests** (`tests/integration/`): routing, navigation, accessibility wiring, mobile navigation, all ten workspaces, DISCOVERY tools (library, Parameter Lab, research packages, experiment designer, comparison, report studio), research packages, Circuit Builder, Signal Lab, storage warning. Integration tests load real lazy workspace chunks in jsdom.
- **End-to-end tests** (`tests/e2e/`): Playwright Chromium flows against the dev server and the production preview server (`playwright.preview.config.ts`). Suites cover smoke and responsive checks, DISCOVERY and NEUROGUIDE, M6–M13 research tools, Phase 2 flows, axe-core WCAG 2.2 A/AA state scans (`axe.spec.ts`, `axe-phase2.spec.ts`, `axe-dark.spec.ts`) and browser-level WebGL NEUROSCAPE hover/click/fallback checks (`neuroscape-hover.spec.ts`). Lazy-loading helpers inspect requested URLs in both dev and production forms; the WebGL hover test performs real pointer hit-testing over the rendered cortex and skips explicitly only if WebGL is unavailable in the browser.
- **Accessibility approach:** axe scans use `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22a` and `wcag22aa` tags with no excludes and no rule suppressions. Each executed scan is recorded as an `axe-scan` annotation so the total count can be verified from a JSON reporter output. Final audit: **145 scans** (102 in `axe.spec.ts`, 37 in `axe-phase2.spec.ts`, 6 in the new `axe-dark.spec.ts`), zero violations.
- **Quality gates:** `npm run verify` runs the TypeScript typecheck, the complete Vitest suite and the production build. Browser gates are `npm run test:e2e` (dev) and `npm run test:e2e:preview` (production preview after a build).

## 11. Browser-first execution and its boundaries

- All computation runs synchronously on the main thread; no Web Workers are used. Sweep and grid sizes are capped so interactive use stays responsive, and cancellation stops scheduling further cells.
- Storage is browser-local; there is no backend, cloud sync or account model. The application still works in memory when storage writes fail and warns the user.
- The 3D viewer is optional; NEUROSCAPE retains full navigation and content without WebGL.
- The design keeps the engine pure and the visualization layer passive so that moving computation to Web Workers, adding new models or replacing the storage layer would not require rewriting the UI. See [LIMITATIONS.md](LIMITATIONS.md) for the explicit boundaries of the current release.
