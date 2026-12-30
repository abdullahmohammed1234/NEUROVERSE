# Synthetic Neural Signals and Spectral Analysis (`waves-synthetic-spectrum`)

**Model ID:** `waves-synthetic-spectrum` · **Version:** `1.0.0` · **Laboratory:** WAVES
**Experiment ID:** `waves-n01-synthetic-spectrum` · **Engine spec:** `0.2.0` · **App version:** `1.0.0`

This document describes the M2 signal-generation and frequency-analysis model in NEUROVERSE. It matches the implementation in `src/engine/signals/waves/` and the WAVES workspace in `src/laboratories/waves/`.

> **Synthetic signal · Educational model · Not clinical EEG.** Every signal, spectrum, band value, and spectrogram in WAVES is generated from a mathematical formula. Nothing is a patient recording, a clinical EEG, or diagnostic evidence, and the lab produces no clinical-style reports or patient identifiers. The label is pinned above the workspace in every state and repeated inside the empty state, the results, and the scientific notes.

## 1. Purpose and scope

WAVES lets a user construct a stationary synthetic signal from a small number of sinusoids plus optional seeded Gaussian noise, inspect it in the time domain, and analyse its frequency content with a windowed FFT: single-sided amplitude and power spectral density (PSD) spectra, detected peaks, conventional band powers, an STFT spectrogram, and an optional frequency filter that actually modifies the analysed signal.

It is an **educational signal-processing model of neural-like rhythms**, not a cortical-column simulation, not volume-conducted EEG, and not a recording from any person. The default demonstration is a controlled mixture with known component frequencies and amplitudes so that the computed spectrum can be checked against an analytical expectation. A biophysical alpha-rhythm model (Jansen–Rit) remains a proposed future direction and is not part of WAVES in NEUROVERSE 1.0.

## 2. Signal generation

Samples are generated deterministically at \(t_n = n / f_s\) for \(n = 0, \ldots, N-1\), with \(N = f_s T\):

\[
x(t_n) = \sum_{k=1}^{K} A_k \sin\!\left(2\pi f_k t_n + \phi_k\right) + \varepsilon(t_n)
\]

| Symbol | Meaning | Unit |
|---|---|---|
| \(x\) | Generated signal amplitude | mV |
| \(A_k\) | Amplitude of component \(k\) | mV |
| \(f_k\) | Frequency of component \(k\) | Hz |
| \(\phi_k\) | Phase of component \(k\) | rad |
| \(t_n\) | Sample time \(n / f_s\) | s |
| \(f_s\) | Sampling rate | Hz |
| \(T\) | Duration | s |
| \(N = f_s T\) | Sample count | samples |
| \(\varepsilon\) | Optional additive Gaussian noise with standard deviation \(\sigma\) | mV |

**Supported sampling.** Sample rates are 256, 512, 1024, and 2048 Hz; durations are 1, 2, 4, and 8 s. Every combination gives \(N \in \{256, \ldots, 16384\}\) as a **power of two**, so the radix-2 FFT is applied directly with **no zero-padding**. The Nyquist frequency is \(f_s/2\) and the frequency resolution is \(\Delta f = f_s / N = 1 / T\): resolution depends on duration, while Nyquist and bin coverage depend on sample rate.

**Noise.** When \(\sigma > 0\), each sample consumes two successive `mulberry32(seed)` draws and adds

\[
\varepsilon = \sigma \sqrt{-2 \ln u_1}\,\cos(2\pi u_2)
\]

(Box–Muller cosine form, using the project PRNG in `src/utils/random.ts`). With \(\sigma = 0\) **no random number is drawn**: the run declares deterministic execution, `seedUsed` is `null`, the record stores `seed: 0` with `randomness: 'deterministic'`, and the UI states that the seed is unused. With \(\sigma > 0\) the run declares seeded execution and records the seed; the same configuration and seed reproduce the identical signal.

**Time-domain statistics** are computed on the *analysed* signal (after any filter):

- mean \(\frac{1}{N}\sum_n x[n]\),
- RMS \(\sqrt{\frac{1}{N}\sum_n x[n]^2}\) (not mean-removed),
- minimum, maximum, peak-to-peak amplitude \(\max x - \min x\).

## 3. Controls, defaults, and validation

| Parameter | Key | Default | Validation / range |
|---|---|---|---|
| Sample rate | `sampleRateHz` | 512 Hz | 256, 512, 1024, 2048 Hz |
| Duration | `durationS` | 2 s | 1, 2, 4, 8 s |
| Components | `frequenciesHz`, `amplitudesMv`, `phasesRad` | 3 of max 4 | 1–4 parallel finite lists of equal length |
| Component frequency | `frequenciesHz[i]` | 6, 10, 25 Hz | \(0 < f_k < f_s/2\) (strictly below Nyquist) |
| Component amplitude | `amplitudesMv[i]` | 0.7, 1.0, 0.4 mV | \(0 < A_k \le 10\) mV |
| Component phase | `phasesRad[i]` | 0, 0.4, 1.1 rad | finite |
| Noise level | `noiseLevelMv` | 0.15 mV | 0 … 10 mV |
| Noise seed | `seed` | 7 | integer 0 … 4294967295 |
| Analysis window | `windowFunction` | `hann` | `hann`, `hamming`, `rectangular` |
| Filter mode | `filterMode` | `none` | `none`, `bandpass`, `bandstop` |
| Filter cutoffs | `filterLowHz`, `filterHighHz` | 8, 13 Hz | \(0 < f_{\text{low}} < f_{\text{high}} < f_s/2\), width \(\ge 2\) Hz |

Defaults give \(N = 1024\), \(\Delta f = 0.5\) Hz, Nyquist 256 Hz, and a known mixture of 6, 10, and 25 Hz with seeded noise. Phases are in radians; component lists can be edited row by row, added up to four, or removed down to one. Restore defaults returns every control to the values above.

Validation (`validateWavesParameters`, `validateWavesSettings`, `validateWavesConfiguration`) rejects non-finite values, unsupported sample rates or durations, mismatched component list lengths, component counts outside 1–4, frequencies at or above Nyquist (with guidance to lower the frequency or raise the sample rate), non-positive or oversized amplitudes, noise outside 0–10 mV, non-integer or out-of-range seeds, unknown window/filter modes, non-positive cutoffs, upper cutoff at or above Nyquist, upper cutoff not above lower cutoff, and bands narrower than 2 Hz. Errors are shown next to the offending control and block Run; the sampling summary states the current \(N\), \(\Delta f\), and Nyquist frequency.

## 4. FFT and spectrum definitions

### 4.1 Radix-2 FFT and windowing

`fftRadix2` is an iterative radix-2 Cooley–Tukey FFT [3] over a power-of-two length. `ifftRadix2` inverts it; `isPowerOfTwo` and `nextPowerOfTwo` guard the requirement. (`nextPowerOfTwo` is a utility; the WAVES configuration never zero-pads, because all supported rates and durations already give power-of-two \(N\).) The implementation is tested against a naive DFT and closed-form signals.

Before the FFT, the full \(N\)-sample record is multiplied by a **periodic** window (no symmetric half-sample shift):

| Window | \(w[n]\), \(n = 0 \ldots N-1\) | Coherent gain \(\mathrm{CG} = \frac{1}{N}\sum w[n]\) | Main-lobe width |
|---|---|---:|---|
| Hann | \(0.5\,(1 - \cos(2\pi n / N))\) | 0.5 | about 4 bins |
| Hamming | \(0.54 - 0.46\cos(2\pi n / N)\) | 0.54 | about 4 bins |
| Rectangular | \(1\) | 1 | 2 bins |

Windowing trades spectral leakage for a wider main lobe [4, 5]. The rectangular window has the narrowest main lobe but the highest sidelobes; Hann and Hamming suppress leakage at the cost of a wider lobe, so nearby components blur together. The UI states this explicitly.

Let \(X[k] = \sum_{n=0}^{N-1} w[n]\,x[n]\,e^{-i 2\pi k n / N}\) be the windowed DFT, and let \(c_k = 1\) for \(k = 0\) (DC) and \(k = N/2\) (Nyquist), and \(c_k = 2\) otherwise for folding negative frequencies into the single-sided spectrum.

### 4.2 Single-sided amplitude spectrum

\[
A[k] = \frac{c_k\,|X[k]|}{N \cdot \mathrm{CG}}
\]

Frequency bins are \(f_k = k f_s / N\) for \(k = 0 \ldots N/2\) (\(N/2 + 1\) bins). A bin-centred sinusoid \(A\sin(2\pi f_k t + \phi)\) produces a coherent-gain-corrected peak of approximately \(A\) mV at \(k\); off-bin components leak into neighbouring bins (Hann spreads a bin-centred tone over three bins: \(A\) at \(k\) and \(A/2\) at \(k \pm 1\)). The amplitude spectrum is **not** a physical power; the PSD below is the density.

### 4.3 Power spectral density (PSD)

\[
P[k] = \frac{c_k\,|X[k]|^2}{f_s \sum_{n=0}^{N-1} w[n]^2} \quad [\mathrm{mV}^2/\mathrm{Hz}]
\]

The PSD is a density in mV²/Hz: dividing by \(f_s\sum w[n]^2\) makes its integral over frequency approximate the window-weighted mean-square amplitude. For a bin-centred sinusoid of amplitude \(A\), the single-sided PSD peak integrates to about \(A^2/2\) (the mean square of a real sinusoid); with a rectangular window at \(T = 2\) s the peak height is \(A^2\), and in general bin heights scale with duration, so heights should be read together with \(\Delta f\). DC and Nyquist are counted once (\(c_k = 1\)); all other bins are doubled. DC is excluded from peak detection.

### 4.4 Peak detection

`findDominantPeak` and `findSpectralPeaks` work on the amplitude spectrum:

- peaks are **local maxima** of the amplitude spectrum, excluding DC: \(A[k] > A[k-1]\) and \(A[k] \ge A[k+1]\) (Nyquist has no right neighbour);
- only peaks of at least **15% of the strongest non-DC bin** are kept;
- the **six strongest** candidates are kept and returned sorted by frequency; the dominant peak is the strongest non-DC bin;
- frequencies are reported at bin centres \(k f_s / N\), so a true component can lie up to half a bin (\(\pm \Delta f / 2\)) away; if several bins tie at the maximum, the first (lowest frequency) is reported.

With the defaults, the detected peaks are 6, 10, and 25 Hz with 10 Hz dominant (amplitude ≈ 1.0 mV, slightly perturbed by noise and leakage). The unit tests use analytical bin-centred tones to check exact peak frequencies and amplitudes.

## 5. Frequency bands

| Band | Range (Hz) | Bin rule |
|---|---|---|
| Delta | 0.5–4 | \(0.5 \le f_k < 4\) |
| Theta | 4–8 | \(4 \le f_k < 8\) |
| Alpha | 8–13 | \(8 \le f_k < 13\) |
| Beta | 13–30 | \(13 \le f_k < 30\) |
| Gamma | 30–100 | \(30 \le f_k < 100\) |

Band power is the PSD summed over the half-open bins \([f_{\text{low}}, f_{\text{high}})\) and multiplied by \(\Delta f\):

\[
\text{band power} = \sum_{f_{\text{low}} \le f_k < f_{\text{high}}} P[k]\,\Delta f \quad [\mathrm{mV}^2]
\]

A bin on a boundary belongs to the upper band. The share divides by total single-sided power over 0–Nyquist; bins between DC and 0.5 Hz and above 100 Hz are shown separately as **Unassigned**, so the shares always sum to 100%. Total power is \(\sum_k P[k]\Delta f\) over all bins.

These boundaries are **conventional approximations** that vary across references and analysis contexts. A frequency band does not correspond to one emotion, mental state, or cognitive function; interpretation of oscillations depends on recording conditions, brain region, task, and analysis method.

## 6. Optional frequency filter

The filter is a **zero-phase raised-cosine frequency mask** applied to the FFT bins of the full signal (edges 1 Hz half-width, \(W = 1\) Hz), then inverted back to the time domain; the real part is the analysed signal. The pass gain is the product of a rising and a falling edge, \(H_{\text{pass}}(f) = R(f; f_{\text{low}}, W)\cdot F(f; f_{\text{high}}, W)\), where for a cutoff \(c\):

\[
R(f; c, W) =
\begin{cases}
0, & f \le c - W\\
1, & f \ge c + W\\
\tfrac{1}{2}\left[1 + \sin\!\left(\tfrac{\pi (f - c)}{2W}\right)\right], & |f - c| < W
\end{cases}
\qquad
F(f; c, W) =
\begin{cases}
0, & f \ge c + W\\
1, & f \le c - W\\
\tfrac{1}{2}\left[1 + \sin\!\left(\tfrac{\pi (c - f)}{2W}\right)\right], & |f - c| < W
\end{cases}
\]

Each edge is a half-cosine ramp of total width \(2W = 2\) Hz centred on its cutoff. The cutoffs are the half-amplitude (−6 dB) points: the band-pass gain is 0.5 at each cutoff, 1 or 0 at least 1 Hz beyond it, and the band-stop response is \(H_{\text{stop}}(f) = 1 - H_{\text{pass}}(f)\). `filterGainAt(frequencyHz, mode, lowHz, highHz, halfWidthHz)` implements this response directly and is tested at the stopband, cutoff (0.5), passband, and transition points (for 8–13 Hz: 0.853553 at 8.5 Hz and 0.146447 at 13.5 Hz). Because cutoffs are compared at FFT bin frequencies, the response is exact at the bins being masked. A band must be at least 2 Hz wide so that the passband reaches gain 1.

Properties and limits:

- **Zero phase:** no delay is introduced.
- **Circular:** the mask is applied over the finite record as if it repeated periodically, so edge samples can show wrap-around.
- **Applied to the analysed signal:** time statistics, spectra, peaks, bands, and the spectrogram all use the filtered signal. The raw generated signal is retained and drawn as a faint comparison trace in the time-domain figure; the figure caption names the filter.
- **Not perfect separation:** components inside a 2 Hz transition band are attenuated according to the raised-cosine edge, not removed cleanly; overlapping bands are not separated perfectly. A filter cannot create information.
- Only 0, 0.5, or 1 gain in the pass/stop regions; for example a band-pass 8–13 Hz removes bin-centred 6 Hz and 25 Hz components and leaves 10 Hz at full amplitude, so the default mixture reports one peak at 10 Hz and nearly all power in Alpha.

## 7. STFT spectrogram

The spectrogram is computed from the analysed signal by `computeSpectrogram` using a short-time Fourier transform:

- **Window:** periodic Hann, length \(L = f_s / 2\) samples (0.5 s for every supported sample rate).
- **Hop:** \(L / 4 = f_s / 8\) samples (0.125 s).
- **Frames:** full frames only, starting at sample 0 and stepping by the hop while `start + L <= N`. The frame centre time is \((start + L/2)/f_s\). Frame centres span 0.25 s to \(T - 0.25\) s, so no frame centre lies in the first or last 0.25 s; the first and last frames still overlap those edge intervals. If the signal is shorter than one window, zero frames are computed and the UI states that honestly.
- **Frequency spacing:** \(\Delta f_{\text{STFT}} = f_s / L = 2\) Hz (65 bins from 0 to Nyquist at 256 Hz, 129 at 512 Hz, 257 at 1024 Hz, 513 at 2048 Hz).
- **Cell values:** single-sided, coherent-gain-corrected frame amplitudes in mV, matching the full-record amplitude convention. The canvas colour maps amplitude relative to the maximum cell amplitude in dB, from −60 dB (surface colour) to 0 dB (orange); the legend shows the dB scale and the axis labels state Hz and seconds.
- With the default 2 s record at 512 Hz: \(L = 256\), hop 64, 13 frames with centres 0.25–1.75 s.
- The spectrogram therefore has a fixed time–frequency trade-off (0.5 s window, 0.125 s hop, 2 Hz bin spacing); it is a real STFT of the analysed signal, never a decorative heatmap. In browsers without a usable 2D canvas the figure shows a fallback text that reports the computed frame count and bin count instead of drawing.

## 8. Results and reproducibility

`runWavesSimulation(params, settings?)` is a batch model: it validates the configuration (settings derived by `wavesSettingsFor(params)` as `{ dt: 1/fs, duration: T, unit: 's' }`), generates the signal and noise, applies time statistics and any filter, computes the windowed FFT amplitude and PSD spectra, peaks, bands, and the spectrogram, and returns `SimulationResult<WavesResultData>` with `completed: true`, the derived settings, and the full computed arrays (times, generated signal, analysed signal, frequencies, amplitude spectrum, PSD, peaks, bands, unassigned/total power, STFT frames, and a parameter snapshot). The `wavesModel` contract object also implements the shared `SimulationModel` interface (`initialize`/`step`/`getResults`) by computing the batch result atomically; `seed` is not used by the model contract because the signal seed lives in the parameters (`params.seed`).

`summarizeWavesResult(result)` produces the compact `WavesRunSummary` stored in records and history: sample rate, duration, sample count, frequency resolution, Nyquist, window function, filtered flag and filter mode, noise level, seed used, randomness, peak frequency and amplitude, peak count, RMS, mean, peak-to-peak, band powers and relative band shares (Delta to Gamma), and spectrogram frame count. The coherent gain, filter cutoffs, total/unassigned power, and all sample arrays stay out of storage; the filter cutoffs are still kept in the record parameters.

Every Run creates a frozen record:

```
schemaVersion: 1
engineVersion: "0.2.0"
recordedAt: ISO-8601 timestamp
appVersion: "1.0.0"
experimentId: "waves-n01-synthetic-spectrum"
laboratoryId: "waves"
modelId: "waves-synthetic-spectrum"
modelVersion: "1.0.0"
parameters: WavesParameters (components, sampling, window, filter, noise, seed)
initialConditions: { startTimeS: 0 }
seed: <seedUsed> or 0 when σ = 0
randomness: "seeded" | "deterministic"
settings: { dt: 1/fs, duration: T, unit: "s" }
results: { completed: true, output: WavesRunSummary }
references: ["nunez-srinivasan-2006", "buzsaki-draguhn-2004", "cooley-tukey-1965", "harris-1978", "oppenheim-schafer-2010"]
limitations: six model-specific limits
```

Local history stores `WavesHistoryEntry` objects in the shared `neuroverse.history` store (schema version 1): at most 12 per model and 36 overall, sanitized on read, newest first, filtered to WAVES in the WAVES workspace. **Reopen** restores every control (components, sampling, window, filter, noise, seed), regenerates the signal, recomputes the analysis, and compares each summary field within relative tolerance `1e-9` (`wavesSummariesMatch`); the status reports a match with the seed (for seeded runs) only when all fields agree. Changing any control marks the plots and numbers outdated (`Outdated plots` banner, dimmed figures, "Previous signal analysis") without altering history. Runs can be compared side by side (same model only), listing the parameters that differ.

### 8.1 Neural Signal Lab (M8, extended in Phase 2)

`src/engine/signals/waves/signalLab.ts` is a separate multi-channel synthetic model inside the WAVES laboratory. It is not a registered simulation model and does not write per-lab history.

- **Configuration:** two to four channels, each with a name, optional metadata note (max 160 characters; for example a synthetic-proxy label, never clinical meaning), one to three sinusoidal components (`A·sin(2π f t + φ)`, frequency below Nyquist), optional seeded Gaussian noise (`σ` mV, seed), and a weighted mixing vector. All channels share sample rate, duration, window, and optional zero-phase filter settings. Output validation mirrors the WAVES constraints (Nyquist limit, non-negative amplitudes/σ, seeds, mix weights, frequency bounds, duration/rate options).
- **Determinism:** noise uses the existing mulberry32 + Box–Muller generator; `σ = 0` draws no random numbers. Seeded runs repeat on the same runtime; bit-identical output across platforms is not promised. The result records randomness (`none` or `seeded`) and the seed used per channel.
- **Computation:** each channel is generated, optionally filtered, and analysed with the existing FFT/PSD, band, peak, RMS and spectrogram utilities. The weighted mix is filtered after mixing. The per-channel summary table shows the channel's metadata note when present.
- **Cross-correlation (Phase 2):** for each unordered channel pair (A, B) the analysed signals are mean-centred and normalised. The coefficient is evaluated at integer lags from `−floor(N/2)` to `+floor(N/2)` (at least 50% overlap), using the overlapping samples for each lag. The best lag maximises `|coefficient|`; ties choose the smaller `|lag|`, then the negative lag. A positive best lag means the pattern of A appears later in B (B follows A). Zero-variance signals report an undefined coefficient and a zero best lag. The zero-lag coefficient is listed separately. Cross-correlation is a descriptive similarity measure for these synthetic signals only; it is not evidence of anatomical or functional connectivity or of a real directional influence.
- **Export, import, CSV, packages:** JSON export (`neuroverse.signal-lab`, export schema 1) contains configuration, application and engine compatibility fields, provenance, frequency assumptions, and the current actual analysis summary when up to date. Import validates as data only, replaces the form, clears displayed results, and requires an explicit Run; invalid or incompatible files are rejected with explicit errors and keep the current form. CSV download contains the displayed result's analysed samples (time in s, amplitudes in mV, one row per sample). Saving a research package explicitly runs the generator once and stores the configuration hash, compact samples (at most 240 points per series), cross-correlation summary, provenance, methods, limitations, and report; see `docs/experiments/research-packages.md`.
- **Not clinical:** all channels, metadata notes, spectra, band values, correlations, and event averages are synthetic. They are not patient recordings, not clinical EEG, and not real event-related potentials.

## 9. Assumptions and limitations

1. **Stationary synthetic model.** Signals are sums of at most four stationary sinusoids plus optional white Gaussian noise. Real neural signals are non-stationary, broadband, and shaped by anatomy, volume conduction, and physiology; they are not generated by this formula.
2. **Not clinical EEG.** There is no electrode montage, head model, artefact, patient, or diagnostic interpretation. The label and synthetic-data statement are always shown.
3. **Windowing and leakage.** Bin-centred estimates are accurate to about half a bin; non-bin-centred components leak, Hann/Hamming widen the main lobe, and components closer than roughly four bins blur together. DC offsets leak into neighbouring bins under Hann/Hamming.
4. **PSD convention.** The PSD is a single-sided density in mV²/Hz normalised by \(f_s\sum w[n]^2\); different conventions (e.g. one-sided versus two-sided, detrending, Welch averaging) give different numbers. The lab uses one documented convention and never labels raw FFT magnitudes as power.
5. **Peak detection is heuristic.** Local maxima above 15% of the strongest non-DC bin, up to six, at bin centres; weak components below that threshold or close to a stronger one are not reported.
6. **Filter and spectrogram limits.** The zero-phase raised-cosine filter is circular over the finite record, has 1 Hz half-width edges (2 Hz transition on each cutoff), and cannot separate overlapping components perfectly. The STFT uses a fixed 0.5 s Hann window and 0.125 s hop: frequency resolution is 2 Hz and no frame centre lies in the first or last 0.25 s (edge frames still overlap those intervals); time and frequency resolution cannot both be improved at once.
7. **Band names are conventions.** Delta/Theta/Alpha/Beta/Gamma boundaries are approximate and context-dependent; no band is mapped to an emotion, mental state, or cognitive function.
8. **Jansen–Rit alpha model not included.** A biophysical population model remains a proposed future direction; it is clearly labelled as not implemented, not simulated.
9. **Signal Lab channels are independent synthetic sources.** Channels share sampling, window, and filter settings but no volume conduction, head model, or physical mixing; weighted mixing is a sample-by-sample linear sum. Channel metadata notes are free-text labels chosen by the user and carry no clinical meaning.
10. **Cross-correlation is descriptive and finite-sample.** It measures similarity of two synthetic analysed signals at integer lags over at least half the record. It is affected by shared components, noise, filtering, and mean removal; it does not establish direction, causality, or connectivity, and undefined values are reported explicitly for zero-variance inputs.

## 10. Verification tests

- **Numerical and unit tests** (`tests/unit/waves.test.ts`): FFT against a naive DFT for random power-of-two sizes; IFFT round trip; power-of-two helpers; impulse and DC handling; single-tone analytical amplitude/phase at bin centres including Nyquist; window values and gains (Hann 0.5, Hamming 0.54, rectangular 1); periodic window statistics; spectral lemma/PSD normalisation via Parseval-type checks and integrated sinusoid power \(A^2/2\); DC excluded from peaks; multi-tone mixtures and leakage behaviour; seeded Gaussian noise reproducibility, statistics, and Box–Muller determinism; σ = 0 consumes no randomness; mean, RMS, min/max, peak-to-peak; time-domain formulas; band definitions and half-open boundaries with fabricated PSD arrays; band sums and unassigned power; `filterGainAt` at stopband, cutoff (0.5), passband, and transition points (0.853553 / 0.146447); `applyFrequencyFilter` band-pass removes out-of-band tones and preserves in-band amplitude, band-stop complement; non-power-of-two input rejected; circular edge behaviour; STFT window length, hop, frame count, centres, Δf = 2 Hz, bin-centred Hann support (A at the bin and A/2 at neighbours), short-signal zero frames; configuration validation (invalid frequencies at/above Nyquist, amplitudes, noise, seeds, filter bands, component counts); determinism; `SimulationModel` contract; summarizer fields.
- **Integration** (`tests/integration/waves-workspace.test.tsx`): persistent synthetic label in every state; honest empty state with no plots or metrics; default controls and sampling summary; Run with computed metrics, time/spectrum plots, peaks, band table, spectrogram fallback, record, and history checked against an independent engine run; zoom presets; amplitude ↔ PSD toggle; sample-rate change (Δf unchanged at fixed duration, Nyquist/bins/frames change, spectrum updates after Run); component change updates peaks; reopen restores sampling, component, seed, and results; invalid inputs blocked (frequency above Nyquist resolved by raising sample rate, zero amplitude, empty input, noise, seed, filter cutoffs, band width); component add/remove; band-pass and band-stop actually change peaks, band shares, and raw-vs-analysed traces; rectangular window with σ = 0 gives deterministic exact amplitudes (1 mV at 10 Hz, mean 0) and a deterministic record with unused seed; reopening deterministic and seeded runs.
- **Browser** (`tests/e2e/smoke.spec.ts`): label always visible, empty state, invalid frequency blocked and resolved by changing sample rate, default run with peaks 6/10/25 Hz, dominant 10 Hz, bands, zoom, PSD toggle, real canvas spectrogram, sample-rate change (outdated → Run → 128 Hz Nyquist), component change (20 Hz peak), reload persistence and reopen, band-pass filter modifying the analysis, theme control on the workspace, no console errors, and mobile horizontal-overflow checks on both the empty and computed states.

### Signal Lab verification

- **Unit tests** (`tests/unit/signal-lab.test.ts`, `tests/unit/signal-lab-multichannel.test.ts`): channel validation and metadata limits; weighted mixing; FFT/PSD and band consistency; seeded noise and σ = 0 determinism; noise trials and synthetic event-related averages; 2–4 channel configuration validation; cross-correlation definitions (mean-centred normalisation, lag range and 50% overlap, best-|coefficient| tie-breaking, sign convention that positive lag means B follows A, zero-variance undefined cases, channel-pair ordering); JSON export round trip and strict import validation (wrong format, version, malformed config, oversized text, warnings); CSV sample headers and row counts.
- **Integration** (`tests/integration/signal-lab.test.tsx`): empty state, two-channel default analysis, plots and tables, channel add/remove and limits, metadata shown in results, three-channel cross-correlation table, JSON import replacing the form and clearing results, malformed import rejection, and research-package creation.

## 11. References

1. Nunez, P. L., & Srinivasan, R. (2006). *Electric Fields of the Brain: The Neurophysics of EEG* (2nd ed.). Oxford University Press. doi:10.1093/acprof:oso/9780195050387.001.0001
2. Buzsáki, G., & Draguhn, A. (2004). Neuronal oscillations in cortical networks. *Science*, 304(5679), 1926–1929. doi:10.1126/science.1099745
3. Cooley, J. W., & Tukey, J. W. (1965). An algorithm for the machine calculation of complex Fourier series. *Mathematics of Computation*, 19(90), 297–301. doi:10.1090/S0025-5718-1965-0178586-1
4. Harris, F. J. (1978). On the use of windows for harmonic analysis with the discrete Fourier transform. *Proceedings of the IEEE*, 66(1), 51–83. doi:10.1109/PROC.1978.10837
5. Oppenheim, A. V., & Schafer, R. W. (2010). *Discrete-Time Signal Processing* (3rd ed.). Pearson. (Verified record; no DOI; cited without DOI.)

All five are verified entries in `src/research/referenceRegistry.ts` and appear, with links where available, in the WAVES Scientific notes. The Jansen–Rit reference (`jansen-rit-1995`) is listed separately as a proposed future direction and is not used by this model.
