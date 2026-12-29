# Rate Coding versus Spike-Timing Coding (`neurosynth-rate-vs-timing`)

**Model ID:** `neurosynth-rate-vs-timing` · **Version:** `1.0.0` · **Laboratory:** NEUROSYNTH
**Experiment ID:** `neurosynth-n03-rate-vs-timing` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes NEUROSYNTH Model C, a deterministic comparison of two constructed spike trains, in NEUROVERSE. It matches `src/engine/networks/rate-coding/` (`parameters.ts`, `model.ts`) and the **Rate vs timing** section of the NEUROSYNTH workspace in `src/laboratories/neurosynth/RateTimingSection.tsx`.

## 1. Purpose and scope

The example shows how a **firing-rate estimate** represents a spike train and how **spike timing** carries information that the rate misses. Two constructed 400 ms trains have the same total spike count (8 spikes, 20 Hz over the whole window) but different temporal patterns. The model computes spike counts and rates in a user-selected half-open observation window, lists spike times and interspike intervals, and shows how moving the window changes the rate estimate.

It is a **constructed illustration**, not recorded or simulated neural activity and not a general population-code model. Rate coding and spike-timing coding are presented as complementary descriptions of real neural activity, **not mutually exclusive alternatives**.

## 2. Mathematical formulation

A spike train is described by its spike-time set

\[
S = \{t_1, t_2, \ldots, t_n\}
\]

and, for a chosen observation window \([t_{\text{start}},\, t_{\text{start}} + T)\) of length \(T > 0\), by its spike count \(N\) inside that window and the firing-rate estimate

\[
r = \frac{N}{T / 1000}\ \text{Hz}
\]

where \(T\) is in milliseconds. The window is **half-open**: a spike at \(t_{\text{start}}\) is included, a spike at the end \(t_{\text{start}} + T\) is excluded.

Two trains are constructed over 0–400 ms:

- **Regular train:** spikes at 25, 75, 125, 175, 225, 275, 325, and 375 ms (one spike every 50 ms).
- **Bursty train:** spikes at 20, 30, 40, 50, 300, 310, 320, and 330 ms (two bursts of four spikes separated by a 250 ms pause).

Whole-window rates are both \(8 / 0.4\ \text{s} = 20\ \text{Hz}\), while the time sets \(S\) differ. Interspike intervals are consecutive differences \(t_{k+1} - t_k\): seven 50 ms intervals for the regular train, and 10, 10, 10, 250, 10, 10, 10 ms for the bursty train.

The result also reports the flag fields `equalCountInWindow` and `equalRateInWindow` (rate equality uses tolerance \(10^{-9}\) Hz).

## 3. Parameter definitions and units

| Parameter | Key | Unit | Range | Meaning |
|---|---|---|---|---|
| Window start | `windowStartMs` | ms | 0–390 | Inclusive start of the observation window |
| Window length | `windowDurationMs` | ms | 10–400 | Duration \(T\); window must end at or before 400 ms |

Fixed quantities (not parameters): simulated duration 400 ms, the two spike-time sets, the five reference windows used for the sweep, and a constant stimulus over 0–400 ms recorded as `stimulus: { onsetMs: 0, offsetMs: 400, amplitude: 1, label: 'Constant stimulus · 0–400 ms' }`.

## 4. Defaults and settings

| Setting | Default |
|---|---|
| Window start | 0 ms |
| Window length | 400 ms (whole window) |
| Settings | `{ dt: 1, duration: 400, unit: 'ms' }` |

At the default window the two trains have the same count (8) and rate (20 Hz), and the timing panels show their different spike sets and intervals.

## 5. Numerical method

- **Counting.** `countSpikesInWindow` includes spikes with `time >= startMs − 1e-9` and `time < endMs − 1e-9`. The small tolerance guards against floating-point boundary error on decimal spike times; spikes are strictly inside or at the half-open boundaries for the constructed sets.
- **Rate.** `firingRateHz(count, durationMs) = count / (durationMs / 1000)`, returning 0 if duration is not positive.
- **Interspike intervals.** `spikeTimesMs[k] − spikeTimesMs[k − 1]` for each consecutive pair.
- **Reference window sweep.** The result includes rates for fixed reference windows computed from the same spike sets: 0–100 ms, 0–200 ms, 0–400 ms (whole), 100–400 ms, and 200–300 ms.
- **Batch model.** `initializeRateTimingSimulation` computes the complete result; `stepRateTimingSimulation` validates `dt` and returns the state unchanged.
- Whole-train rate (`rateTotalHz`) always uses the 400 ms full duration and the total spike count.

## 6. Initialization

There is no dynamic state to initialise: the spike-time sets are constants, and every result is derived from the two sets and the selected window. The reproducibility record stores `initialConditions: { spikeSet: 'constructed-regular-bursty-8' }`.

## 7. Randomness and reproducibility

- The model is fully deterministic and consumes no random numbers. Result data declares `randomness: 'none'`; the simulation result stores `seed: 0` only for schema compatibility.
- The reproducibility record stores `seed: 0` and `randomness: 'deterministic'`; the UI states that no random seed is used.
- The same window always gives the same counts, rates, intervals, and sweep rows.
- History entries store the compact summary (`windowStartMs`, `windowDurationMs`, `windowEndMs`, counts and rates for both trains in the window, total counts and whole-window rates, equality flags, randomness). Reopen recomputes it and compares with tolerance `1e-9`.

## 8. Validation rules

- `windowStartMs`: finite and 0–390 ms.
- `windowDurationMs`: finite and 10–400 ms.
- Combined: `windowStartMs + windowDurationMs` must be at most 400 ms (tolerance \(10^{-9}\)).
- Settings: `unit` must be `'ms'`, `dt` must equal 1 ms, and `duration` must equal 400 ms.
- `runRateTimingSimulation` throws on invalid configurations; the workspace reports field errors and blocks Run.

## 9. Expected qualitative behaviour

Reference values from the constructed trains (all verified by unit tests):

| Window | Regular count / rate | Bursty count / rate | Observation |
|---|---|---|---|
| 0–400 ms (default) | 8 / 20 Hz | 8 / 20 Hz | Same count and rate; timing differs |
| 0–100 ms | 2 / 20 Hz | 4 / 40 Hz | Burst puts more spikes in the early window |
| 0–200 ms | 4 / 20 Hz | 4 / 20 Hz | Equal rates again |
| 100–400 ms | 6 / 20 Hz | 4 / 13.33 Hz | The bursty train's pause lowers its windowed rate |
| 200–300 ms | 2 / 20 Hz | 0 / 0 Hz | The bursty train is silent in the pause |

The regular train has a constant rate estimate (20 Hz) in every window because its spikes are evenly spaced. The bursty train's estimate changes with the window, from 40 Hz to 0 Hz. Over the whole duration both have the same rate, but only the spike-time set \(S\) distinguishes them: timing carries information that a single-window rate misses. Rate and timing are complementary; real neurons can carry information in both.

## 10. Verification tests

Unit tests: `tests/unit/rate-timing.test.ts` (7 tests):

- stable identity and documented constructed spike trains;
- half-open window counts and firing-rate calculation;
- equal whole-window rates and different temporal structure at default settings;
- window dependence of the firing-rate estimate;
- reference window sweep values from the same spike trains;
- determinism and repeatability across runs and model steps;
- validation of window placement and settings.

Additional coverage: `tests/unit/history-m3.test.ts`, `tests/unit/model-registry.test.ts`, `tests/integration/neurosynth-workspace.test.tsx` (constructed trains, window dependence, comparing two windows, deterministic reopen), `tests/e2e/smoke.spec.ts` (default, 0–100 ms window, invalid window, mobile), and the responsive loop.

## 11. Scientific references

- `maass-1997` — Maass (1997), spiking neurons and the computational role of timing.
- `gerstner-2014` — Gerstner et al. (2014), neural coding and spike-train statistics.
- `buzsaki-draguhn-2004` — Buzsáki & Draguhn (2004), neuronal oscillations and temporal structure.
- `dayan-abbott-2001` — Dayan & Abbott (2001), textbook coverage of rate and timing codes.

All four are checked entries in `src/research/referenceRegistry.ts`.

## 12. Assumptions and limitations

The model's registered `limitations` list is shown next to the results and stored in every record:

1. Two hand-constructed spike trains over 400 ms, not recorded or simulated neural activity.
2. Only one pair of patterns is compared; the example illustrates the rate-versus-timing distinction, not a general population code.
3. Rate is a single-window estimate \(r = N/T\). The window is chosen by the user; real analyses must justify their window.
4. Rate coding and spike-timing coding are complementary descriptions of real neural activity, not mutually exclusive alternatives.
5. The trains contain no noise, refractory constraints, or correlations between neurons.

Additional scope notes: the stimulus is a fixed constant stimulus label over 0–400 ms; the model does not simulate how the trains were produced, and the reference sweep is fixed (not user-editable beyond the selected window).
