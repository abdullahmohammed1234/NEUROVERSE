# Leaky Integrate-and-Fire Neuron (`neurogenesis-lif`)

**Model ID:** `neurogenesis-lif` · **Version:** `1.0.0` · **Laboratory:** NEUROGENESIS
**Experiment ID:** `neurogenesis-n01-lif` · **Engine spec:** `0.2.0` · **App version:** `1.0.0` (0.2.0 when M1 shipped; 0.3.0 when M2 shipped)

This document describes the first registered scientific model in NEUROVERSE. It matches the implementation in `src/engine/neurons/lif/` and the workspace in `src/laboratories/neurogenesis/`. The LIF model is unchanged at M2; this note was updated only for the shared history store and the current app version.

## 1. Purpose and scope

The LIF neuron is a **simplified phenomenological point-neuron model**. It represents the passive charging and leaking of a neuronal membrane and replaces action-potential generation with a rule: crossing a voltage threshold emits a spike, resets the voltage, and starts a refractory clamp.

It does **not** reproduce the biological mechanisms of action-potential generation. There are no voltage-gated ion channels, no gating variables, no dendrites or axon, no action-potential waveform, no synaptic conductances, no adaptation, and no noise. LIF is used here because its subthreshold dynamics have an exact closed-form solution, so every computed curve and spike time can be checked against an analytical result.

## 2. Equations and units

For a single isopotential compartment with injected current \(I(t)\):

\[
\tau_m \frac{dV}{dt} = -(V - V_{\mathrm{rest}}) + R\,I(t)
\]

| Symbol | Meaning | Unit |
|---|---|---|
| \(V\) | Membrane potential | mV |
| \(V_{\mathrm{rest}}\) | Resting (leak reversal) potential | mV |
| \(V_{\mathrm{th}}\) | Spike threshold | mV |
| \(V_{\mathrm{reset}}\) | Post-spike reset potential | mV |
| \(\tau_m\) | Membrane time constant | ms |
| \(R\) | Membrane resistance | MΩ |
| \(\tau_{\mathrm{ref}}\) | Refractory clamp duration | ms |
| \(I(t)\) | Injected current protocol | nA |
| \(t\) | Simulation time | ms |

Units are consistent because \(\mathrm{M\Omega \times nA = mV}\). No hidden conversion factors are used.

### 2.1 Exact subthreshold solution

For constant current \(I\) over an interval of length \(\Delta t\):

\[
V_\infty = V_{\mathrm{rest}} + R I
\]

\[
V(t + \Delta t) = V_\infty + \bigl(V(t) - V_\infty\bigr)e^{-\Delta t / \tau_m}
\]

The engine uses this closed-form update rather than Euler integration. There is no first-order discretization error in the subthreshold voltage.

### 2.2 Threshold crossing

A spike is emitted when \(V \ge V_{\mathrm{th}}\). Inside a constant-current segment, a crossing is possible only when:

- \(V_\infty > V_{\mathrm{th}}\) (the equilibrium is above threshold), and
- \(V(t) < V_{\mathrm{th}}\) (the membrane starts below threshold).

Only under these conditions is the crossing time evaluated:

\[
t_{\mathrm{cross}} = -\tau_m \ln\!\left(\frac{V_{\mathrm{th}} - V_\infty}{V(t) - V_\infty}\right)
\]

Both numerator and denominator are negative, so their ratio lies strictly in \((0, 1)\), the logarithm is finite, and the offset is positive. The code checks `Number.isFinite(ratio) && ratio > 0 && ratio < 1`. If \(V_\infty = V_{\mathrm{th}}\), the neuron approaches threshold asymptotically and never spikes; this is reported as zero spikes, not as a spike at infinity. A spike is detected for any crossing inside the step, not only at the step end.

If a crossing offset falls within the current piecewise-constant segment:

1. The spike is recorded at the interpolated time \(t + t_{\mathrm{cross}}\).
2. The voltage is set to \(V_{\mathrm{reset}}\).
3. The refractory clamp starts with \(\tau_{\mathrm{ref}}\) remaining.
4. The loop continues over the rest of the timestep.
5. A spike is rejected if its time is not strictly later than the last recorded spike, so duplicate or impossible events cannot be stored.

If no crossing exists, the exact subthreshold update is applied to the segment and the voltage is checked for finiteness.

### 2.3 Refractory convention

The refractory interval is **half-open**:

\[
[t_{\mathrm{spike}},\; t_{\mathrm{spike}} + \tau_{\mathrm{ref}})
\]

Throughout that interval the voltage is **held at \(V_{\mathrm{reset}}\)**; subthreshold charging is suspended. At the end of the interval, integration resumes from \(V_{\mathrm{reset}}\) with the current \(I(t)\) active at that time. When \(\tau_{\mathrm{ref}} = 0\), the clamp has zero length and charging starts immediately from reset.

## 3. Parameters, defaults, and units

Defaults are illustrative teaching values, not universal biological constants. The workspace exposes them as editable controls with validation.

| Parameter | Key | Default | Unit | UI range |
|---|---|---:|---|---|
| Resting potential | `restingPotential` | −70 | mV | −90 … −45 |
| Spike threshold | `threshold` | −55 | mV | −75 … −20 |
| Reset potential | `resetPotential` | −75 | mV | −90 … −45 |
| Membrane resistance | `membraneResistance` | 10 | MΩ | 1 … 100 |
| Membrane time constant | `membraneTimeConstant` | 20 | ms | 1 … 100 |
| Refractory period | `refractoryPeriod` | 2 | ms | 0 … 20 |
| Input protocol | `inputProtocol` | `step` | — | constant · step · pulse |
| Current amplitude | `currentAmplitude` | 2 | nA | −5 … 10 |
| Baseline current (step) | `baselineCurrent` | 0 | nA | −5 … 10 |
| Step onset | `stepStart` | 50 | ms | 0 … 2000 |
| Step duration | `stepDuration` | 300 | ms | 0.1 … 2000 |
| Pulse onset | `pulseStart` | 50 | ms | 0 … 2000 |
| Pulse duration | `pulseDuration` | 100 | ms | 0.1 … 2000 |

Simulation settings:

| Setting | Key | Default | Unit | Notes |
|---|---|---:|---|---|
| Simulation duration | `duration` | 500 | ms | Supports a final partial timestep |
| Timestep | `dt` | 0.1 | ms | Must be > 0 and ≤ duration |
| Time unit | `unit` | `ms` | — | Only `'ms'` is accepted |
| Initial membrane potential | `initialVoltage` | = `restingPotential` (−70) | mV | Must be finite and strictly below threshold |

Validation rules (`validateLifParameters`, `validateLifSettings`, `validateLifInitialVoltage`, `validateLifConfiguration`):

- All 12 numeric parameters and both time settings must be finite numbers (`NaN` and `±Infinity` are rejected).
- `membraneTimeConstant > 0`; `membraneResistance > 0`; `refractoryPeriod >= 0`.
- `threshold > resetPotential` and `threshold > restingPotential`.
- `inputProtocol` must be `constant`, `step`, or `pulse`.
- `stepStart >= 0`, `pulseStart >= 0`, `stepDuration > 0`, `pulseDuration > 0`.
- `dt > 0`, `duration > 0`, `dt <= duration`, `unit === 'ms'`; `recordInterval`, if supplied, must be finite and > 0.
- Initial voltage must be finite and strictly below threshold. `initializeLifSimulation` throws `RangeError` otherwise; `runLifSimulation` throws when validation fails or the seed is not a non-negative integer.

## 4. Input-current protocols

All protocols produce real current values consumed by `stepLif`; the membrane response is never generated independently. Current is right-continuous and evaluated from half-open intervals:

| Protocol | Definition of \(I(t)\) | Notes |
|---|---|---|
| Constant | \(I(t) = I_{\text{amplitude}}\) for all \(t\) | Fixed drive for the whole window |
| Step | \(I_{\text{amplitude}}\) when \(\text{stepStart} \le t < \text{stepStart} + \text{stepDuration}\), otherwise \(I_{\text{baseline}}\) | Three segments: baseline, plateau, baseline |
| Pulse | \(I_{\text{amplitude}}\) when \(\text{pulseStart} \le t < \text{pulseStart} + \text{pulseDuration}\), otherwise \(0\) | Single rectangular pulse; baseline outside the pulse is always zero |

`inputCurrentAt(timeMs, params)` implements this piecewise-constant definition. `nextProtocolBoundaryAfter(timeMs, params)` returns the earliest protocol boundary strictly after `timeMs` (or `null` for constant current). A timestep is split at any boundary inside it, so each piece receives a constant current and is integrated with the exact solution, including the exact crossing time relative to the boundary. Protocol boundaries do not have to align with the timestep.

## 5. Numerical algorithm

`stepLif(state, dt, params)` is a pure function: it returns a new state and never mutates the input state, its arrays, or `params`.

For each step from `state.time` to `state.time + dt`:

1. **Refractory clamp.** If refractory time remains, set \(V = V_{\mathrm{reset}}\) and consume `min(remaining, segment end)`. When the remainder reaches `TIME_EPSILON = 1e-9` ms, it is treated as complete.
2. **Threshold guard.** If a state is at or above threshold at the current substep time, record a spike there if it is strictly later than the last spike, reset, and start the refractory clamp.
3. **Segment selection.** Read the constant current at the current time and clip the substep at the next protocol boundary before the step end.
4. **Crossing test.** If \(V_\infty > V_{\mathrm{th}}\) and \(V < V_{\mathrm{th}}\), compute the interpolated crossing offset; if it lies inside the segment (within `TIME_EPSILON`), record the spike at that time, reset the voltage, start the refractory clamp, and continue the loop from the crossing time.
5. **Exact update otherwise.** Apply \(V \leftarrow V_\infty + (V - V_\infty)e^{-\Delta t/\tau_m}\), check finiteness, and advance to the segment end.
6. **Loop bound.** A single timestep may contain several spikes when `dt` is large; the loop is capped at `MAX_SUBSTEPS_PER_STEP = 10 000` internal substeps and throws `RangeError` if exceeded (for example, pathological parameters with sub-nanosecond spike cycles).
7. **Landing and sampling.** The state lands exactly on the requested step end. One sample `{ time, voltage, current }` is appended, with the current evaluated at the end time (right-continuous convention).

Sampling and storage details:

- Samples are recorded at `t = 0` and after every completed timestep. With `dt = 0.1` ms and `duration = 500` ms, that is 5 001 samples. A partial final timestep is supported: `runLifSimulation` uses `stepCount = max(1, ceil(duration / dt − 1e-9))` and forces the last target time to `duration`.
- Samples are kept in immutable chunks of 256 inside the state, so a step copies only the newest chunk rather than the whole sample array. The state remains a pure snapshot; flattening happens only in `getLifResults`.
- `runLifSimulation(params, settings, { seed = 0, initialVoltage = restingPotential })` validates the configuration, initializes, steps, and returns `getLifResults(state)`.
- Because the subthreshold update is exact and crossings are interpolated, spike times are independent of `dt` up to floating-point tolerance (tested for `dt` = 1, 0.5, 0.1 vs 0.05 ms, and for 20 ms timesteps containing more than ten spikes). `dt` affects how densely the curve is sampled, not when spikes occur.

## 6. Result format

`runLifSimulation` returns a `SimulationResult<LifResultData>`:

```
{
  modelId: 'neurogenesis-lif',
  modelVersion: '1.0.0',
  seed: 0,                         // recorded for schema compatibility; not used
  settings: { dt, duration, unit: 'ms' },
  completed: boolean,              // reached the configured duration
  data: {
    times: readonly number[],                  // ms, t = 0 and each step end
    voltages: readonly number[],               // mV, same length as times
    currents: readonly number[],               // nA, same length as times
    spikeTimes: readonly number[],             // interpolated crossing times, ms, strictly increasing
    spikeCount: number,
    firingRateHz: number,                      // N / (T / 1000); 0 when N = 0
    interspikeIntervalsMs: readonly number[],  // consecutive spike-time differences, ms
    meanInterspikeIntervalMs: number | null,   // null when fewer than two spikes
    durationMs: number,
    dtMs: number,
    initialVoltageMv: number,
    finalVoltageMv: number,
    randomness: 'none',
    modelParameters: LifParameters             // frozen snapshot of the run parameters
  }
}
```

Conventions:

- **Firing rate:** \(f = N_{\mathrm{spikes}} / T\), with \(T\) converted from milliseconds to seconds, so \(f\) is in Hz. Zero spikes gives 0 Hz. A single spike gives \(1/T\) Hz, with no inter-spike interval invented; `meanInterspikeIntervalMs` is `null` when fewer than two spikes exist.
- **Spike times:** interpolated threshold crossings, not sample times. They are finite, strictly increasing, and unique.
- **Plots:** the membrane-potential and input-current curves join the recorded samples; spike markers sit at the interpolated spike times, which can fall between samples. The chart caption notes this.
- **Randomness:** LIF consumes no randomness. The result declares `randomness: 'none'`; the reproducibility record declares `randomness: 'deterministic'` and `seed: 0`. The seed field exists only for schema compatibility and must not be interpreted as a random seed.
- **Compact history summary:** `summarizeLifResult(result)` produces `LifRunSummary` (`spikeCount`, `firingRateHz`, `meanInterspikeIntervalMs`, `interspikeIntervalsMs`, `spikeTimesMs`, `finalVoltageMv`, `sampleCount`, `randomness: 'none'`), which is stored in reproducibility records and local history instead of the full sample arrays.

### 6.1 Illustrative default outcomes

These follow from the equations and the default parameters (step current 2 nA from 50 to 350 ms, duration 500 ms, dt 0.1 ms):

- First spike: \(50 + 20\ln 4 \approx 77.73\) ms after onset, where \(V_\infty = -70 + 10 \times 2 = -50\) mV.
- While the step is active, each spike-to-spike cycle is \(\tau_{\mathrm{ref}} + \tau_m \ln\frac{V_\infty - V_{\mathrm{reset}}}{V_\infty - V_{\mathrm{th}}} = 2 + 20\ln 5 \approx 34.19\) ms.
- Eight spikes occur during the 300 ms plateau, at about 77.73, 111.91, 146.10, 180.29, 214.48, 248.67, 282.86, and 317.05 ms; after the step ends at 350 ms the membrane relaxes toward −70 mV. The default run therefore produces **8 spikes** and reports **16 Hz** over the 500 ms window.
- The default pulse protocol (50 ms onset, 100 ms duration, 2 nA) produces **3 spikes**; after the pulse ends at 150 ms the membrane relaxes back toward rest with no further spikes.
- With constant 2 nA the same first-spike and cycle values apply for the whole 500 ms window (14 spikes).

## 7. Reproducibility record and local history

Every completed run in the NEUROGENESIS workspace builds a frozen record with `createReproducibilityRecord`:

```
schemaVersion: 1
engineVersion: "0.2.0"
recordedAt: ISO-8601 timestamp
appVersion: "1.0.0"   // earlier runs recorded 0.2.0 (M1) or 0.3.0 (M2)
experimentId: "neurogenesis-n01-lif"
laboratoryId: "neurogenesis"
modelId: "neurogenesis-lif"
modelVersion: "1.0.0"
parameters: LifParameters (all controls, including protocol timing)
initialConditions: { voltage: <initial mV> }
seed: 0
randomness: "deterministic"
settings: { dt, duration, unit: "ms" }
results: { completed: true, output: LifRunSummary }
references: ["gerstner-2014", "abbott-1999", "hodgkin-huxley-1952", "kandel-2021"]
limitations: [five specific LIF limitations]
```

Inputs are cloned and the record is deep-frozen. The workspace shows this record in the Run record side panel: model ID and version, determinism note, parameters, initial conditions, timestep, duration, protocol, execution time, step count, references, and limitations. `appVersion` is informational (1.0.0 for current runs; earlier runs recorded 0.3.0 at M2 or 0.2.0 at M1) and is not restricted to a fixed value by the history codec.

### 7.1 History store

At M2 the history store is shared with MEMORA and WAVES. `src/stores/experimentHistoryStore.ts` and `src/stores/historyCodecs.ts` keep local history in `localStorage['neuroverse.history']` (Zustand persist format), schema version 1, no backend. Entries are discriminated by top-level `modelId` and `laboratoryId` into the union `ExperimentHistoryEntry` (`LifHistoryEntry`, `StdpHistoryEntry`, `HopfieldHistoryEntry`, `WavesHistoryEntry`).

- Each LIF entry stores `{ modelId: 'neurogenesis-lif', laboratoryId: 'neurogenesis', id, label, recordedAt, record, summary, execution: { computeTimeMs, stepCount } }`. Compact summaries keep storage small; full traces are never stored.
- Newest entries come first. The caps are **12 entries per model and 36 in total**; adding a 13th LIF run drops the oldest LIF entry, and entries from the other laboratories share only the 36-entry ceiling. Labels are human-readable (`Step · 2 nA · 500 ms`), and each row also shows its protocol description plus a compact neuron-parameter fingerprint (`V_rest`, `V_th`, `V_reset`, `R`, `τ_m`, `τ_ref`, `Δt`) so runs that differ only in neuron parameters remain identifiable.
- Persisted data is treated as untrusted. For LIF, the codec drops non-objects, duplicate or empty IDs, entries for another experiment/model/lab, records failing LIF validation, records whose `results.completed` is not `true`, non-finite summaries, summaries inconsistent with the record output, records whose randomness does not match the summary, and entries beyond the caps. Legacy LIF entries that lack the top-level `modelId` / `laboratoryId` discriminants are rebuilt from `record.modelId`; a record without an explicit `randomness` field is read as `deterministic` (legacy compatibility). `migratePersistedHistory` maps unknown shapes to an empty list; storage read/write errors are caught so in-memory history still works when storage is blocked or full. M1 LIF history entries therefore remain readable after the M2 upgrade.
- **Reopen** reruns the engine synchronously from the stored record's parameters, settings, and initial voltage, then checks the recomputed summary against the stored summary (spike count, firing rate within 1e-6 Hz, spike times within 1e-6 ms). The UI reports that the deterministic recomputation matches the stored record and marks the run as reopened.
- **Compare** selects up to two runs of the same model; selecting a third replaces the older selection. The comparison table lists parameter, protocol, initial-condition, and result differences and metrics side by side.
- **Persistence scope:** local to this browser profile, up to 12 runs per model and 36 in total; no export/import yet and no sync across browsers.

### 7.2 Computation versus playback

The simulation runs synchronously: a default 5 001-step run takes a few milliseconds. After computation finishes, the workspace reveals the already-computed trace with a 2.5 s playback animation (requestAnimationFrame driving an SVG clip width); this is presentation only and never changes computed values. **Pause/Resume** freezes or continues the reveal. **Reset** returns to the idle state and clears the displayed result, while keeping parameters and history. Under `prefers-reduced-motion: reduce`, the full trace appears immediately. Any control change stops playback and marks the existing result as **outdated** (derived from a configuration key); the previous numbers and dimmed plots remain visible, labeled as the previous run, until **Run** recomputes.

## 8. Scientific assumptions and limitations

Registered `limitations` shown in the workspace and stored with each record:

1. A point neuron: no dendrites, axon, or spatial extent, and no traveling action potential.
2. A spike is a rule-based event when \(V\) reaches threshold. The action-potential waveform and ion-channel gating are not modeled.
3. The passive membrane is linear. Voltage-gated currents, adaptation, bursting, and synaptic conductances are absent.
4. Deterministic: no channel or synaptic noise is simulated. It shows single-neuron integration, not network computation.
5. Injected current is piecewise constant. Inputs change only at protocol boundaries; arbitrary conductance waveforms are not supported.

Explanation of how each control affects the model is shown in the workspace's Scientific notes and repeated in `src/laboratories/neurogenesis/content.ts` (resting potential, threshold, reset, resistance, time constant, refractory period, current/protocol, duration, timestep).

## 9. References

All four references were verified during M0 against DOI/publisher records (see `docs/science/scientific-integrity.md`) and are cited by registry ID:

- `gerstner-2014` — Gerstner, Kistler, Naud & Paninski, *Neuronal Dynamics* (Cambridge University Press, 2014). Leaky integrate-and-fire dynamics, threshold-reset model.
- `abbott-1999` — Abbott, "Lapicque's introduction of the integrate-and-fire model neuron (1907)", *Brain Research Bulletin*. Historical source for the integrate-and-fire model.
- `hodgkin-huxley-1952` — Hodgkin & Huxley, "A quantitative description of membrane current and its application to conduction and excitation in nerve", *Journal of Physiology*. Biophysical reference for the membrane model that LIF simplifies.
- `kandel-2021` — Kandel et al., *Principles of Neural Science*, 6th edition. Neuronal membrane potential, resistance, capacitance, and refractory period background.

No new references were added in M1.

## 10. Test coverage

Numerical and validation tests live in `tests/unit/`:

- `lif-validation.test.ts` (12 tests): non-positive time constant and resistance, threshold ≤ reset, threshold ≤ resting, negative refractory period, non-finite values in every numeric parameter, unknown protocol and invalid protocol timing, invalid durations, invalid timesteps and `dt > duration`, millisecond-unit requirement and `recordInterval`, initial conditions at/above threshold, and run blocking with explanatory errors.
- `lif-numerics.test.ts` (24 tests): exact subthreshold solution against the closed form; zero-current rest and displaced-voltage relaxation without spontaneous spikes; approach to \(V_\infty = V_{\mathrm{rest}} + RI\); no spike when \(V_\infty = V_{\mathrm{th}}\); first spike at the analytic crossing time; finite, strictly ordered, duplicate-free defaults; reset value and refractory clamp checked sample by sample; refractory minimum interval and zero-refractory cycle; single-spike ISI null and Hz conversion; constant/step/pulse currents as piecewise-constant segments; mid-step protocol boundary splitting with exact boundary crossing time; multi-spike pulse truncated at pulse end; purity (no mutation of state, arrays, or params across steps and spikes); invariance of spike times under timestep refinement; several spikes inside one large timestep; final partial timestep landing; zero and negative current; high current finite and bounded; complete JSON-serializable result with model metadata; default-run spike count/rate; and error paths for invalid runs/seeds/initial voltage.
- `experiment-history.test.ts` (11 tests at M2; 7 at M1): reproducibility metadata, labels, newest-first ordering and the 12-per-model / 36-total caps, compare selection and same-model restriction, localStorage persistence and rehydration, dropping corrupted/foreign/inconsistent entries, legacy records without `randomness` or discriminants, and the added STDP, Hopfield, and WAVES history codecs.
- `tests/integration/neurogenesis-workspace.test.tsx` (8 tests): initial honest state and registered model, real run with computed plots/metrics/record/history, outdated marking and recomputation, invalid-parameter blocking, three protocols and protocol-specific controls, reset behaviour, compare and deterministic reopen, and playback pause/resume without changing results.

See also `docs/architecture/overview.md` for how the model plugs into the engine and `docs/science/scientific-integrity.md` for the integrity rules that apply to its results. M2 integration and browser tests for MEMORA and WAVES are listed there.

## 11. Known limitations and extension notes

- **Not a biophysical model.** No action-potential waveform, channel kinetics, capacitance as a separate control (it is implicit in \(\tau_m = R C\)), or temperature dependence.
- **Linear passive membrane only.** No adaptation, bursting, rebound spikes, or synaptic input; the three current protocols are the only input shapes.
- **Deterministic by design.** Noise-driven firing and trial variability are outside the model; the seed field is not a noise parameter.
- **Single neuron only.** Network and excitatory–inhibitory balance experiments are deferred to M6.
- **Floating-point boundaries.** Protocol boundaries are handled with a strict `boundary > time` comparison and a `1e-9` ms tolerance; a boundary that falls inside floating-point noise of a sample time is treated as already crossed.
- **Compute guard.** A step that would need more than 10 000 internal substeps throws instead of hanging; valid UI-bounded parameters stay far below this.
- **Main-thread computation.** The pure engine is Web-Worker-ready (no DOM or React imports), but runs on the main thread because default runs take a few milliseconds; a worker was not needed for M1.
- **No export/import.** History is local to one browser profile; the shared store keeps at most 12 runs per model and 36 in total.
- **Engine contract.** `SimulationModel` was left unchanged; LIF adds typed helpers (`initializeLifSimulation`, `stepLif`, `getLifResults`, `runLifSimulation`, `summarizeLifResult`) and an optional `randomness` field on the reproducibility record. `ENGINE_SPEC_VERSION` is `0.2.0`.
