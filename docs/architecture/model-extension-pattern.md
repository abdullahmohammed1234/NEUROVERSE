# Model Extension Pattern

How scientific models are added without changing the architecture. M0 defined the contracts, registry, and reproducibility record. M1 implemented the first model, the leaky integrate-and-fire (LIF) neuron (`neurogenesis-lif` v1.0.0). M2 added three models by following the same pattern: pair-based STDP (`memora-stdp` v1.0.0), a Hopfield-style associative memory (`memora-hopfield` v1.0.0), and synthetic signal generation with spectral analysis (`waves-synthetic-spectrum` v1.0.0). M3 added four more without changing the contract: an artificial feedforward network with backpropagation (`neurosynth-artificial-network` v1.0.0), a current-based spiking network that reuses the LIF engine (`neurosynth-spiking-network` v1.0.0), a rate-versus-timing comparison of constructed spike trains (`neurosynth-rate-vs-timing` v1.0.0), and a drift diffusion model of two-choice decisions (`cognition-ddm` v1.0.0). M4 added two more without changing the contract: a reduced seven-population basal ganglia rate circuit (`neuropath-basal-ganglia` v1.0.0) and a release–clearance–receptor occupancy model (`neurochem-release-occupancy` v1.0.0). M4 also added NEUROSCAPE, an anatomy and connectivity explorer that is deliberately **not** a model: it has no `SimulationModel`, no registry entry, and no history codec. M5 added no model: DISCOVERY and NEUROGUIDE reuse the ten registered models through their metadata and the existing engine calls, with no new registry entry. The ten models live in `src/engine/` and are wired into `src/laboratories/`, the shared history store, DISCOVERY's model catalog, and the per-laboratory lazy workspace chunks.

## 1. The contract

Every model implements `SimulationModel<TParams, TResult, TState>` from `src/engine/core/simulation.ts`:

```ts
interface SimulationModel<TParams, TResult, TState> {
  id: string;                 // stable kebab-case, e.g. "memora-hopfield"
  name: string;
  version: string;            // semantic version, e.g. "1.0.0"
  description: string;
  parameters: SimulationParameterSpec[];  // labels, units, defaults, bounds
  references: string[];       // IDs in the research reference registry
  limitations: string[];      // known limits; must not be empty
  validate(params: TParams): ValidationResult;
  initialize(params: TParams, seed: number): TState;
  step(state: TState, dt: number, params: TParams): TState;
  getResults(state: TState): TResult;
}
```

`SimulationModel` did not change for M1, M2, M3, M4, or M5. A model may export typed helpers next to the contract object:

- **LIF:** `initializeLifSimulation`, `stepLif`, `getLifResults`, `runLifSimulation`, `summarizeLifResult`.
- **STDP:** `stdpDeltaWeight`, `classifyStdpDeltaT`, `applyStdpPair`, `evaluateStdpPair`, `buildStdpPairs`, `runStdpSimulation`, `summarizeStdpResult`.
- **Hopfield:** `encodeHopfieldPatterns`, `decodeHopfieldPatterns`, `defaultHopfieldPatterns`, `buildHebbianWeights`, `hopfieldLocalField`, `hopfieldNextState`, `hopfieldEnergy`, `corruptPattern`, `runHopfieldSimulation`, `summarizeHopfieldResult`.
- **WAVES:** `generateSyntheticSignal`, `computeSignalStats`, `computeSpectrum`, `findDominantPeak`, `findSpectralPeaks`, `computeBandPowers`, `applyFrequencyFilter`, `filterGainAt`, `computeSpectrogram`, `runWavesSimulation`, `summarizeWavesResult`.
- **NEUROSYNTH artificial network:** `sigmoid`, `activate`, `activationDerivative`, `createNetwork`, `forwardNetwork`, `sampleSquaredError`, `computeLoss`, `computeGradients`, `trainNetwork`, `buildDataset`, `predictClass`, `evaluateDecisionBoundary`, `runArtificialSimulation`, `summarizeArtificialResult` (pure math in `network.ts`).
- **NEUROSYNTH spiking network:** `generateInputSpikeTrains`, `computeSynapticCurrentTrace`, `runSpikingNetworkSimulation`, `summarizeSpikingNetworkResult`. Output integration calls the LIF engine (`initializeLifSimulation`, `stepLif`, `getLifResults`); LIF numerics are not copied.
- **NEUROSYNTH rate versus timing:** `countSpikesInWindow`, `firingRateHz`, `runRateTimingSimulation`, `summarizeRateTimingResult`.
- **COGNITION DDM:** `nextStandardNormal`, `eulerMaruyamaStep`, `summarizeDdmTrials`, `runDdmSimulation`, `summarizeDdmResult`.
- **NEUROPATH basal ganglia circuit:** `POPULATIONS`, `CONNECTIONS`, `BASAL_GANGLIA_PRESETS`, `dopamineFactors`, `effectiveWeights`, `externalInputs`, `basalGangliaDerivatives`, `stepBasalGangliaState`, `runBasalGangliaSimulation`, `summarizeBasalGangliaResult`.
- **NEUROCHEM model:** `NEUROCHEM_PRESETS`, `releaseRateAt`, `concentrationAfter`, `occupancyAt`, `runNeurochemSimulation`, `summarizeNeurochemResult`.

**Batch models are allowed.** WAVES, the four M3 models, the exact-step NEUROCHEM model, and the atomic parts of earlier models are batch computations: `initialize` validates and computes the complete result, `step` validates `dt` and returns an equivalent snapshot, and the `run*Simulation` helper returns the result directly. The contract methods exist so each model can be registered and inspected like the others; not every model needs per-step numerical state.

## 2. Rules

1. **Pure functions.** `step` and every helper return new values and never mutate state, parameters, or shared arrays. Use immutable updates or copy-on-write. LIF uses persistent chunked buffers; the other seven models build fresh arrays and objects.
2. **Deterministic randomness.** Use `mulberry32(seed)` from `src/utils/random.ts` only when a model genuinely needs randomness. Never use `Math.random()`, `Date.now()`, or global mutable state inside a model.
   - LIF, STDP, rate-versus-timing, the NEUROPATH basal ganglia circuit, and the NEUROCHEM model are deterministic: result `randomness: 'none'`, record `randomness: 'deterministic'`, `seed: 0` stored only for schema compatibility and never consumed.
   - Hopfield is seeded only when the flip probability `p > 0`: one `mulberry32` draw per neuron in row-major order, record `randomness: 'seeded'` with the matching seed. With `p = 0` no draw occurs, `seedUsed: null`, result `'none'`, record deterministic with seed 0.
   - WAVES is seeded only when noise σ > 0: two `mulberry32` draws per sample for Box–Muller, record `randomness: 'seeded'` with the matching seed. With σ = 0 no draw occurs, `seedUsed: null`, result `'none'`, record deterministic with seed 0.
   - The artificial network is seeded by `initSeed`: `mulberry32(initSeed)` draws Xavier-uniform hidden weights then output weights in row-major order; biases are zero. Record `randomness: 'seeded'` with that seed.
   - The spiking network is deterministic in regular mode (no draws, `seedUsed: null`, result `'none'`, record deterministic with seed 0) and seeded in Poisson mode (`mulberry32(seed)` in input order, one draw per inter-arrival interval, record `'seeded'`).
   - The DDM is seeded only when σ > 0: two `mulberry32(seed)` draws per step and trial for Box–Muller, stream shared across trials in order. With σ = 0 no draw occurs, `seedUsed: null`, result `'none'`, record deterministic with seed 0.
   - History codecs enforce this agreement on read (see step 8).
3. **No DOM, no React.** The engine must run unchanged in a browser, a Web Worker, or Node.
4. **No hidden units.** Every parameter spec declares its unit, and any internal conversion is documented in the model notes. LIF uses mV, MΩ, nA, ms (MΩ × nA = mV). STDP uses ms and dimensionless weight. Hopfield uses dimensionless ±1 states, weights, and energy, with discrete iteration steps. WAVES uses s, Hz, mV, rad, mV²/Hz (PSD), and mV² (band power). The artificial network uses dimensionless activations, targets, and loss, with epochs as the “time” axis; the spiking network uses ms, Hz, nA, and mV; rate versus timing uses ms and Hz; the DDM uses evidence units (ev), ev/s, ev/√s, ms, and dimensionless fractions for the starting point; the basal ganglia circuit uses ms and normalised arbitrary activity units (a.u.) with dimensionless gain multipliers; NEUROCHEM uses ms, 1/s, and arbitrary model units (a.u.) for concentration, release magnitude (a.u./s), and \(K_d\), with dimensionless occupancy.
5. **Validate before initialize.** `validate` returns a `ValidationResult` with issue `path`s (`threshold`, `dt`, `frequenciesHz.0`, `w32`, `startingPoint`, ...). Errors block a run; warnings do not. Every `run*Simulation` helper throws on invalid configurations; the UI validates first and disables Run.
6. **Results carry provenance.** `getResults` returns a `SimulationResult` with model ID, version, seed, and settings. UI code never invents these fields. Each model also exports a compact, JSON-serializable summary type (`LifRunSummary`, `StdpRunSummary`, `HopfieldRunSummary`, `WavesRunSummary`, `ArtificialNetworkRunSummary`, `SpikingNetworkRunSummary`, `RateTimingRunSummary`, `DdmRunSummary`, `BasalGangliaRunSummary`, `NeurochemRunSummary`) for records and history; full traces, trajectories, and sample arrays are not stored (the basal ganglia and NEUROCHEM summaries keep only 7-element final/mean/peak arrays or scalar peak/recovery values).
7. **Cite checked literature.** Every reference ID must already exist in `src/research/referenceRegistry.ts`. Add new references first, after verifying them against the publisher or DOI record. The registry held 19 references after M0 and M1; M2 added 8 (27 total); M3 added 5 (32 total); M4 added 4 (36 total: `albin-1989`, `delong-1990`, `gerfen-surmeier-2011`, `purves-neuroscience`).
8. **Document limits.** `limitations` is required and is shown next to results. Empty or generic lists fail registration. LIF lists 5 limits, STDP 5, Hopfield 6, WAVES 6, the artificial network 6, the spiking network 6, rate versus timing 5, the DDM 7, the basal ganglia circuit 8, and NEUROCHEM 6, each specific to that model. NEUROSCAPE is not a model and has no registry entry; its scope limits live in its explorer copy and science note.
9. **Version honestly.** Bump the minor version for new parameters and the major version for changed behaviour with identical inputs. Never reuse a version with different math. Changing the reproducibility record shape bumps `ENGINE_SPEC_VERSION` (currently `0.2.0`; all ten models are `1.0.0`; app version `0.5.0` at M5).
10. **One owner per model.** Each model is registered with its laboratory. MEMORA owns two distinct models (STDP, Hopfield), NEUROSYNTH owns three (artificial, spiking, rate versus timing), NEUROPATH owns the basal ganglia circuit, NEUROCHEM owns the release–clearance–occupancy model, and the non-model NEUROSCAPE explorer belongs to the same milestone group; the laboratory registry entry covers all of them. An explorer or reference tool that computes no run stays outside the model registry and the history codec.
11. **Document the numerical method.** Write it in `docs/science/` and test it against analytical limiting cases: `lif-neuron-model.md`, `stdp-model.md`, `associative-memory.md`, `synthetic-neural-signals.md`, `neurosynth-artificial-network.md`, `neurosynth-spiking-network.md`, `rate-vs-spike-coding.md`, `drift-diffusion-model.md`, `basal-ganglia-rate-model.md`, `brain-anatomy-connectivity.md`, `neurotransmission-model.md`.

## 3. Steps to add a model

1. **Define parameters.** Create an interface that extends `SimulationParameters` and a `SimulationParameterSpec` list with labels, units, defaults, and bounds.

   ```ts
   export interface ExampleParams extends SimulationParameters {
     drive: number;
     timeConstant: number;
   }

   export const EXAMPLE_PARAMETERS: readonly SimulationParameterSpec<keyof ExampleParams & string>[] = [
     { key: 'drive', label: 'Input drive', description: 'Strength of the input', unit: 'mV', defaultValue: 12, min: 0, max: 50, step: 0.1 },
     { key: 'timeConstant', label: 'Time constant', description: 'Leak time constant', unit: 'ms', defaultValue: 10, min: 0.5, max: 100, step: 0.5 },
   ];
   ```

2. **Define state and result types.** Keep state immutable and results JSON-serializable. List parameters (including array-valued ones) can be stored in `SimulationParameters`.

3. **Implement the model module** in `src/engine/<domain>/` with `parameters.ts`, numerical files where useful, `model.ts`, and `index.ts`. Implement `validate`, `initialize`, `step`, `getResults` as pure functions; add typed helpers and a compact summary. WAVES shows how to split a larger model: `fft.ts`, `analysis.ts`, `filter.ts`, `spectrogram.ts`, `parameters.ts`, `model.ts`.

4. **Write model tests first** in `tests/unit/`: determinism, purity, validation paths, and hand-checked analytical or published limiting cases. Do not test only against outputs from the same implementation:
   - STDP tests compare against exp values and an independent pair-by-pair calculation.
   - Hopfield tests compare weights and energy against direct sums and include a synchronous energy-increase counterexample.
   - WAVES tests compare the FFT against a naive DFT, tones against closed-form amplitude/phase, and the filter against its analytic gain.

5. **Register the model lazily with its laboratory.** Do not register at application startup and do not register inside the model module. Add an idempotent `register<Lab>Models()` function in `src/laboratories/<lab>/register.ts` and call it at module top level in that laboratory's workspace module:

   ```ts
   export function registerNeurosynthModels(): void {
     registerModel(artificialNetworkModel, 'neurosynth');
     registerModel(spikingNetworkModel, 'neurosynth');
     registerModel(rateTimingModel, 'neurosynth');
   }
   ```

   where `registerModel` checks `modelRegistry.has(model.id)` before `modelRegistry.register({ model, laboratoryId })`. `src/app/bootstrap/registerModels.ts` keeps `registerBuiltInModels()` for tests and tooling; `src/App.tsx` does not call it. Unit tests that need isolation use their own `new ModelRegistry()` instances. Lazy registration keeps simulation modules inside the workspace chunk that owns them.
6. **Build the run and its reproducibility record.** For each experiment, gather the configuration and call `createReproducibilityRecord({ ...configuration, experimentId, appVersion, references, limitations, randomness, results })`. The record is frozen and cloned. Each model uses its own initial conditions and randomness declaration:

   | Model | Experiment ID | `initialConditions` | `seed` / `randomness` in record | Settings |
   |---|---|---|---|---|
   | `neurogenesis-lif` | `neurogenesis-n01-lif` | `{ voltage }` | `0` / `'deterministic'` | `{ dt, duration, unit: 'ms' }` |
   | `memora-stdp` | `memora-stdp-pair-protocol` | `{ initialWeight }` | `0` / `'deterministic'` | `{ dt: 1, duration: 100, unit: 'ms' }` |
   | `memora-hopfield` | `memora-hopfield-recall` | `{ initPattern }` | `seedUsed ?? 0` / `'seeded'` if p > 0, else `'deterministic'` | `{ dt: 1, duration: <limit>, unit: 'steps' }` |
   | `waves-synthetic-spectrum` | `waves-n01-synthetic-spectrum` | `{ startTimeS: 0 }` | `seedUsed ?? 0` / `'seeded'` if σ > 0, else `'deterministic'` | `{ dt: 1/fs, duration: T, unit: 's' }` |
   | `neurosynth-artificial-network` | `neurosynth-n01-artificial-network` | `{ initialization: 'xavier-uniform', initSeed }` | `initSeed` / `'seeded'` | `{ dt: 1, duration: epochs, unit: 'steps' }` |
   | `neurosynth-spiking-network` | `neurosynth-n02-spiking-network` | `{ inputMode }` | `seedUsed ?? 0` / `'seeded'` if Poisson, else `'deterministic'` | `{ dt, duration, unit: 'ms' }` |
   | `neurosynth-rate-vs-timing` | `neurosynth-n03-rate-vs-timing` | `{ spikeSet: 'constructed-regular-bursty-8' }` | `0` / `'deterministic'` | `{ dt: 1, duration: 400, unit: 'ms' }` |
   | `cognition-ddm` | `cognition-c01-drift-diffusion` | `{ startingEvidence, startingPoint }` | `seedUsed ?? 0` / `'seeded'` if σ > 0, else `'deterministic'` | `{ dt: dtMs, duration: maxDurationMs, unit: 'ms' }` |
| `neuropath-basal-ganglia` | `neuropath-n01-basal-ganglia` | `{ restingActivity: 0 }` | `0` / `'deterministic'` | `{ dt, duration, unit: 'ms' }` |
| `neurochem-release-occupancy` | `neurochem-n01-release-occupancy` | `{ initialConcentration: 0 }` | `0` / `'deterministic'` | `{ dt, duration, unit: 'ms' }` |

   Store `{ completed, output }` where `output` is the compact summary. Before a run, `results` is `null`.
7. **Make reopen check the recomputation.** Reopen reruns the model from the stored parameters, settings, and initial conditions, then compares the recomputed summary with the stored summary (field-by-field, relative/absolute tolerance `1e-9` via `summariesMatch` in `src/utils/format.ts` (re-exported by `src/laboratories/neurosynth/format.ts`) for the M3 and M4 models; `stdpSummariesMatch`, `hopfieldSummariesMatch`, and `wavesSummariesMatch` for the M2 models; spike count, firing rate, and spike times for LIF). The UI reports a match only when the recomputation agrees. Changing controls marks the displayed result outdated without touching history.
8. **Extend the shared local history in `src/stores/historyCodecs.ts`.** The store is one shared list under `localStorage['neuroverse.history']`, schema version 1, with entries discriminated by top-level `modelId` and `laboratoryId`:
   - Add a typed entry interface (`StdpHistoryEntry`, `HopfieldHistoryEntry`, `WavesHistoryEntry`, `ArtificialHistoryEntry`, `SpikingHistoryEntry`, `RateTimingHistoryEntry`, `DdmHistoryEntry`, ...) to the `ExperimentHistoryEntry` union and a type guard.
   - Add a summary sanitizer that checks every field, range, and internal consistency (accuracy, exact recall, pair counts, band lengths, prediction/error lengths, output rates, equality flags, DDM proportions and sums, seed usage).
   - Parse the reproducibility-record envelope (schema 1, experiment/laboratory/model IDs, timestamps, references, limitations, completed results), validate parameters and settings with the model's own validators, check the specific initial conditions and provenance fields, and enforce randomness agreement between record and summary.
   - Build the display label and standardize the entry. Stored data is untrusted: drop any invalid, inconsistent, duplicate, or foreign entry instead of repairing it. The record is the source of truth; an entry-level summary, if present, must equal the summary derived from the record.
   - Legacy LIF entries without top-level discriminants are rebuilt from `record.modelId`; a record without `randomness` is read as `'deterministic'`.
   - Caps are enforced on add and on sanitize: **12 entries per model and 36 in total**, newest first. Storage errors are caught; history still works in memory and the shared storage warning explains that saving is unavailable until a retry succeeds.
   - Comparison (`toggleCompare`) allows at most two entries of the same model; a selection from another model resets the selection.

9. **Connect the experiment to the workspace shell.** Compose `ExperimentWorkspace` with live regions. Reusable pieces: `LabNumberField` (numeric field with unit, range, validation message), `RunRecordCard` (shared run-record facts list), and `LabHistoryPanel` (generic run list with Reopen, Compare, Remove, Clear, comparison tables and configuration differences, driven by a `LabHistoryAdapter`). LIF keeps its dedicated `HistoryPanel.tsx`. MEMORA (`MemoraWorkspace.tsx`) wraps its two labs and notes in a section switcher; WAVES (`WavesWorkspace.tsx`) pins the synthetic-signal label above every state; NEUROSYNTH (`NeurosynthWorkspace.tsx`) wraps three sections in a switcher; COGNITION (`CognitionWorkspace.tsx`) offers Run single trial and Run N trials on one workspace; NEUROPATH (`NeuropathWorkspace.tsx`) and NEUROCHEM (`NeurochemWorkspace.tsx`) follow the shell with presets, and NEUROCHEM adds two non-computational teaching tabs (profiles, receptors) that add no history. NEUROSCAPE (`NeuroscapeWorkspace.tsx`) is the worked example of a lab that is not a model: no `ExperimentWorkspace`, no Run control, no record, and a complete non-3D navigator next to its lazy 3D viewer. Shared requirements:
   - `visualization`: figures drawn only from computed output, D3 scales, accessible names and text summaries, honest empty states.
   - `parameters`: real controls with units, inline validation, Restore defaults. Any edit marks the current result outdated.
   - `results`: computed metrics, status and outdated banners, and the “Simulated results” header. `sidePanel` holds the run record and history. Keep the reproducibility record visible next to results.
   - `explanation`: equations, assumptions, parameter effects, limitations, `ReferenceList` from checked references, and clearly labeled static plates where they exist.
   - `controls`: Run and Reset (and Pause/Resume for LIF playback), enabled only when the model is registered and the configuration is valid. Never add inert controls: every filter, window, or noise control must change the computed result or be disabled.
   - `mobile`: wide tables need a compact list layout below `md` or must scroll inside their container; the STDP pair table shows a compact list (`stdp-pair-list`) below `md` with the same fields as the desktop table.

10. **Update the registry entry** in `src/laboratories/registry.ts`: change `availability` only after the engine, numerical tests, documentation, references, and workspace tests pass; keep `milestone` accurate; replace `statusSummary` and `integrityNote` with what now exists. Update `ExperimentMetadata.status` from `planned` to `available`. Move anything not yet built to a later milestone instead of advertising it (for example, the M3 planned experiments for NEUROSYNTH and COGNITION moved to M6).

11. **Write the model note** in `docs/science/<model>.md`: purpose, mathematical formulation, parameter definitions and units, defaults, numerical method, initialization, randomness and reproducibility, validation rules, expected qualitative behaviour, verification tests, scientific references, assumptions and limitations. Update README, architecture overview, integrity policy, and design notes where behaviour or status changed.

12. **Run the checks:** `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, or `npm run verify` for the first three. Do not mark a laboratory available if numerical or browser checks fail.

## 4. Worker readiness

Pure functions make moving a model into a Web Worker mechanical:

- The worker receives `{ modelId, params, seed, settings }`, calls `initialize`, loops `step` (or one batch call for WAVES), and posts serializable snapshots back.
- Rendering stays on the main thread. It draws snapshots; it does not call model code.
- Nothing in `src/engine` relies on the DOM, so the same modules run inside a worker without changes.

M5 keeps all models on the main thread because current runs are small: a default LIF run is a few thousand steps; STDP applies at most 64 pairs; Hopfield has at most 144 neurons and 100 iterations; WAVES transforms at most 16 384 samples with at most 61 spectrogram frames; an artificial network has at most 76 parameters and 2000 epochs on four samples; a spiking network has at most 4000 steps; a DDM run has at most 2 000 000 steps; the basal ganglia circuit runs at most 20,000 Euler steps over 7 populations and 11 connections; NEUROCHEM runs at most 25,000 scalar exact steps. No worker abstraction is introduced speculatively.

## 5. Reproducibility checklist

Every experiment records:

- [x] Model ID and model version (`neurogenesis-lif`, `memora-stdp`, `memora-hopfield`, `waves-synthetic-spectrum`, `neurosynth-artificial-network`, `neurosynth-spiking-network`, `neurosynth-rate-vs-timing`, `cognition-ddm`, `neuropath-basal-ganglia`, `neurochem-release-occupancy`, all v1.0.0; NEUROSCAPE is an explorer with no model and no record)
- [x] Parameters with units (including spike trains, encoded patterns, component lists, window and filter, network dimensions, synaptic weights, observation window, drift/noise/boundaries/starting point/non-decision time/trial count, basal ganglia drives/gains/effective modulation, release magnitude/start/duration, clearance rate, and receptor \(K_d\))
- [x] Initial conditions (`{ voltage }`, `{ initialWeight }`, `{ initPattern }`, `{ startTimeS: 0 }`, `{ initialization: 'xavier-uniform', initSeed }`, `{ inputMode }`, `{ spikeSet: 'constructed-regular-bursty-8' }`, `{ startingEvidence, startingPoint }`, `{ restingActivity: 0 }`, `{ initialConcentration: 0 }`)
- [x] Randomness declaration and seed: deterministic models store `randomness: 'deterministic'` with `seed: 0` only for schema compatibility; seeded models store `randomness: 'seeded'` and the seed actually used; `seedUsed` is `null` when randomness is off
- [x] Simulation settings (`dt`, `duration`, `unit`, and the iteration limit for Hopfield)
- [x] Results (`{ completed, output }` compact summary, or `null` before a run)
- [x] Execution metadata in history (`computeTimeMs`, `stepCount`)
- [x] Scientific references (registry IDs)
- [x] Known limitations
- [x] Reopen verification against the stored summary

`createReproducibilityRecord` enforces this shape, clones inputs, and freezes the result. `historyCodecs.ts` re-checks it on every read from storage.

## 6. Review checklist for a new model

- [ ] Equations in the model notes match the code line by line.
- [ ] Parameters and units match the cited source, or the deviation is stated.
- [ ] At least one test checks a known limiting case or published qualitative behaviour against an independent expectation (not just a snapshot).
- [ ] Determinism and purity tests pass.
- [ ] Seeded randomness reproduces exactly, and turning randomness off draws nothing and declares deterministic execution.
- [ ] Timestep refinement, boundary handling, and event timing are tested if the model has events; tie rules and clipping are tested if it has them.
- [ ] Energy or conservation claims are stated only under the conditions where they hold (for example, Hopfield asynchronous updates only).
- [ ] Exclusions and timeouts are handled explicitly and never coerced into a result (for example, DDM timeouts are not forced to a boundary and are excluded from decision- and reaction-time statistics).
- [ ] No biological equivalence is claimed for artificial networks; constructed inputs are labelled as constructed.
- [ ] Educational neurological models are not presented as disease models or clinical tools (NEUROPATH states that its basal ganglia circuit is not a model of Parkinson's disease); arbitrary units are labelled as such (NEUROCHEM); anatomy explorers that are not models stay out of the model registry and history and label functional associations as not anatomical (NEUROSCAPE).
- [ ] `limitations` lists what the model cannot show, and the UI repeats the important ones next to results.
- [ ] Every reference ID resolves; new references were verified and added to the integrity table.
- [ ] The UI labels computed output as model output, never as measured data; synthetic signals carry their required label in every state; stale results are visibly outdated.
- [ ] History sanitization, legacy-record recovery, caps, and randomness consistency have tests.
- [ ] The laboratory registry and status pages show the new real status; unfinished scope is moved to a later milestone, not left advertised.
