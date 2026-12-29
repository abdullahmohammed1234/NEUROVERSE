import { useEffect, useState } from 'react';
import {
  FieldGroup,
  LabNumberField,
  LabSelectField,
  SegmentedControl,
  collectValidationErrors,
  errorCountOf,
  formatDraftNumber,
} from '@/components/scientific/LabNumberField';
import { Button } from '@/components/ui/Button';
import type { ValidationResult } from '@/engine/core';
import type { WavesParameterKey, WavesParameters } from '@/engine/signals/waves';
import {
  WAVES_DURATIONS_S,
  WAVES_MAX_COMPONENTS,
  WAVES_MAX_NOISE_MV,
  WAVES_MIN_COMPONENTS,
  WAVES_SAMPLE_RATES_HZ,
} from '@/engine/signals/waves/parameters';
import { cn } from '@/utils/cn';
import { windowLabel } from './format';

interface WavesControlsProps {
  readonly params: WavesParameters;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: WavesParameterKey, value: number | string | readonly number[]) => void;
  readonly onRestoreDefaults: () => void;
}

interface CompactNumberInputProps {
  readonly id: string;
  readonly label: string;
  readonly ariaLabel: string;
  readonly unit: string;
  readonly value: number;
  readonly step: number;
  readonly invalid?: boolean;
  readonly onChange: (value: number) => void;
}

/** Compact draft-based numeric input for component rows (no slider). */
function CompactNumberInput({
  id,
  label,
  ariaLabel,
  unit,
  value,
  step,
  invalid = false,
  onChange,
}: CompactNumberInputProps) {
  const [draft, setDraft] = useState(() => formatDraftNumber(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatDraftNumber(value));
  }, [value, editing]);

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-[10px] font-medium uppercase tracking-[0.06em] text-muted">
        {label}
        <span className="ml-1 normal-case tracking-normal text-muted">({unit})</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={draft}
        step={step}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          setDraft(formatDraftNumber(value));
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          if (raw.trim() === '') {
            onChange(Number.NaN);
            return;
          }
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className={cn(
          'mt-1 h-8 w-full rounded-sm border bg-paper px-2 text-right font-mono text-[12.5px] text-ink transition-colors',
          invalid ? 'border-danger' : 'border-line hover:border-line-strong',
        )}
      />
    </div>
  );
}

/** WAVES parameter controls. Every change updates the synthetic-signal configuration immediately. */
export function WavesControls({
  params,
  validation,
  onChangeParam,
  onRestoreDefaults,
}: WavesControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);
  const componentCount = params.frequenciesHz.length;
  const sampleCount = Math.round(params.sampleRateHz * params.durationS);
  const samplingValid =
    Number.isFinite(sampleCount) &&
    sampleCount > 0 &&
    (WAVES_SAMPLE_RATES_HZ as readonly number[]).includes(params.sampleRateHz) &&
    (WAVES_DURATIONS_S as readonly number[]).includes(params.durationS);

  const updateComponent = (field: 'frequenciesHz' | 'amplitudesMv' | 'phasesRad', index: number, value: number) => {
    const next = [...params[field]];
    next[index] = value;
    onChangeParam(field, next);
  };

  const addComponent = () => {
    if (componentCount >= WAVES_MAX_COMPONENTS) return;
    onChangeParam('frequenciesHz', [...params.frequenciesHz, 15]);
    onChangeParam('amplitudesMv', [...params.amplitudesMv, 0.3]);
    onChangeParam('phasesRad', [...params.phasesRad, 0]);
  };

  const removeComponent = (index: number) => {
    if (componentCount <= WAVES_MIN_COMPONENTS) return;
    onChangeParam('frequenciesHz', params.frequenciesHz.filter((_, position) => position !== index));
    onChangeParam('amplitudesMv', params.amplitudesMv.filter((_, position) => position !== index));
    onChangeParam('phasesRad', params.phasesRad.filter((_, position) => position !== index));
  };

  const filterActive = params.filterMode !== 'none';

  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="max-w-[26ch] text-xs leading-relaxed text-muted">
          Units: Hz · mV · rad · s. All signals are synthetic. Changes mark an existing result as
          outdated.
        </p>
        <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
          Restore defaults
        </Button>
      </div>

      <FieldGroup title="Sampling">
        <LabSelectField
          id="waves-sample-rate"
          label="Sample rate"
          value={String(params.sampleRateHz)}
          options={WAVES_SAMPLE_RATES_HZ.map((rate) => ({
            value: String(rate),
            label: `${rate} Hz · Nyquist ${rate / 2} Hz`,
          }))}
          error={errors.get('sampleRateHz')}
          onChange={(value) => onChangeParam('sampleRateHz', Number(value))}
        />
        <LabSelectField
          id="waves-duration"
          label="Duration"
          value={String(params.durationS)}
          options={WAVES_DURATIONS_S.map((duration) => ({
            value: String(duration),
            label: `${duration} s`,
          }))}
          error={errors.get('durationS')}
          onChange={(value) => onChangeParam('durationS', Number(value))}
        />
        <p className="mt-2 font-mono text-[10.5px] leading-relaxed text-muted" data-testid="waves-sampling-summary">
          {samplingValid
            ? `N = ${sampleCount} samples · Δf = fs / N = ${formatDraftNumber(params.sampleRateHz / sampleCount)} Hz · Nyquist = ${formatDraftNumber(params.sampleRateHz / 2)} Hz`
            : 'Choose a supported sample rate and duration: N = fs · T must be a power of two.'}
        </p>
      </FieldGroup>

      <FieldGroup title={`Sinusoidal components · ${componentCount} of ${WAVES_MAX_COMPONENTS}`}>
        <ul className="space-y-3" aria-label="Signal components">
          {params.frequenciesHz.map((frequency, index) => (
            <li key={index} className="rounded-sm border border-line bg-paper px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="label-mono text-[10px] text-muted">Component {index + 1}</p>
                <button
                  type="button"
                  onClick={() => removeComponent(index)}
                  disabled={componentCount <= WAVES_MIN_COMPONENTS}
                  aria-label={`Remove component ${index + 1}`}
                  className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-sm px-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-2">
                <CompactNumberInput
                  id={`waves-component-${index}-frequency`}
                  label="Freq"
                  ariaLabel={`Component ${index + 1} frequency`}
                  unit="Hz"
                  value={frequency}
                  step={0.5}
                  invalid={Boolean(errors.get(`frequenciesHz.${index}`) || errors.get('frequenciesHz'))}
                  onChange={(value) => updateComponent('frequenciesHz', index, value)}
                />
                <CompactNumberInput
                  id={`waves-component-${index}-amplitude`}
                  label="Amp"
                  ariaLabel={`Component ${index + 1} amplitude`}
                  unit="mV"
                  value={params.amplitudesMv[index] ?? Number.NaN}
                  step={0.05}
                  invalid={Boolean(errors.get(`amplitudesMv.${index}`) || errors.get('amplitudesMv'))}
                  onChange={(value) => updateComponent('amplitudesMv', index, value)}
                />
                <CompactNumberInput
                  id={`waves-component-${index}-phase`}
                  label="Phase"
                  ariaLabel={`Component ${index + 1} phase`}
                  unit="rad"
                  value={params.phasesRad[index] ?? Number.NaN}
                  step={0.1}
                  invalid={Boolean(errors.get('phasesRad'))}
                  onChange={(value) => updateComponent('phasesRad', index, value)}
                />
              </div>
              {errors.get(`frequenciesHz.${index}`) ? (
                <p className="mt-1.5 text-xs leading-snug text-danger">{errors.get(`frequenciesHz.${index}`)}</p>
              ) : null}
              {errors.get(`amplitudesMv.${index}`) ? (
                <p className="mt-1.5 text-xs leading-snug text-danger">{errors.get(`amplitudesMv.${index}`)}</p>
              ) : null}
            </li>
          ))}
        </ul>
        {errors.get('frequenciesHz') ? (
          <p className="mt-2 text-xs leading-snug text-danger">{errors.get('frequenciesHz')}</p>
        ) : null}
        {errors.get('amplitudesMv') ? (
          <p className="mt-2 text-xs leading-snug text-danger">{errors.get('amplitudesMv')}</p>
        ) : null}
        {errors.get('phasesRad') ? (
          <p className="mt-2 text-xs leading-snug text-danger">{errors.get('phasesRad')}</p>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={addComponent}
            disabled={componentCount >= WAVES_MAX_COMPONENTS}
            aria-label="Add sinusoidal component"
          >
            Add sinusoidal component
          </Button>
          <span className="text-[11px] leading-relaxed text-muted">
            Each component adds A · sin(2π f t + φ) with 0 &lt; f &lt; Nyquist.
          </span>
        </div>
      </FieldGroup>

      <FieldGroup title="Noise">
        <LabNumberField
          id="waves-noise"
          label="Noise level σ"
          symbol="σ"
          unit="mV"
          value={params.noiseLevelMv}
          min={0}
          max={WAVES_MAX_NOISE_MV}
          step={0.05}
          error={errors.get('noiseLevelMv')}
          onChange={(value) => onChangeParam('noiseLevelMv', value)}
        />
        <LabNumberField
          id="waves-seed"
          label="Noise seed"
          symbol="seed"
          unit=""
          value={params.seed}
          min={0}
          max={1000000}
          step={1}
          error={errors.get('seed')}
          hint="Additive Gaussian noise from Box–Muller transform of mulberry32(seed), two draws per sample. σ = 0 draws no random numbers and the run is deterministic; the seed is then recorded but unused."
          onChange={(value) => onChangeParam('seed', value)}
        />
      </FieldGroup>

      <FieldGroup title="Analysis window">
        <div id="waves-window-heading" className="sr-only">
          Analysis window
        </div>
        <SegmentedControl
          ariaLabelledBy="waves-window-heading"
          label="Analysis window"
          value={params.windowFunction}
          options={[
            { value: 'hann', label: 'Hann' },
            { value: 'hamming', label: 'Hamming' },
            { value: 'rectangular', label: 'Rect' },
          ]}
          onChange={(value) => onChangeParam('windowFunction', value)}
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          {windowLabel(params.windowFunction)} window (periodic), applied to all {samplingValid ? sampleCount : 'N'} samples
          before the FFT. Hann and Hamming reduce spectral leakage at the cost of a wider main lobe;
          the rectangular window has the narrowest lobe but the highest sidelobes. Peak amplitudes
          are corrected by the window coherent gain.
        </p>
        {errors.get('windowFunction') ? (
          <p className="mt-1 text-xs leading-snug text-danger">{errors.get('windowFunction')}</p>
        ) : null}
      </FieldGroup>

      <FieldGroup title="Optional frequency filter">
        <div id="waves-filter-heading" className="sr-only">
          Filter mode
        </div>
        <SegmentedControl
          ariaLabelledBy="waves-filter-heading"
          label="Filter mode"
          value={params.filterMode}
          options={[
            { value: 'none', label: 'None' },
            { value: 'bandpass', label: 'Band-pass' },
            { value: 'bandstop', label: 'Band-stop' },
          ]}
          onChange={(value) => onChangeParam('filterMode', value)}
        />
        {filterActive ? (
          <div className="mt-1">
            <LabNumberField
              id="waves-filter-low"
              label="Lower cutoff"
              symbol="f_low"
              unit="Hz"
              value={params.filterLowHz}
              min={1}
              max={1024}
              step={0.5}
              error={errors.get('filterLowHz')}
              onChange={(value) => onChangeParam('filterLowHz', value)}
            />
            <LabNumberField
              id="waves-filter-high"
              label="Upper cutoff"
              symbol="f_high"
              unit="Hz"
              value={params.filterHighHz}
              min={1}
              max={1024}
              step={0.5}
              error={errors.get('filterHighHz')}
              onChange={(value) => onChangeParam('filterHighHz', value)}
            />
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Zero-phase raised-cosine edges (1 Hz half-width): gain 0.5 at each cutoff, 1 or 0 at
              least 1 Hz beyond it. Applied to the analysed signal before statistics, spectrum, and
              spectrogram; the raw generated signal is kept for comparison. Circular over the finite
              window; overlapping bands are attenuated, not separated perfectly.
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            No filter: statistics, spectrum, and spectrogram are computed from the generated signal
            as-is.
          </p>
        )}
        {errors.get('filterMode') ? (
          <p className="mt-1 text-xs leading-snug text-danger">{errors.get('filterMode')}</p>
        ) : null}
      </FieldGroup>

      <div className="px-4 py-3">
        {errorCount > 0 ? (
          <p className="border-b border-line pb-2.5 text-xs leading-relaxed text-danger" role="status">
            {errorCount === 1
              ? '1 configuration issue must be fixed before a run.'
              : `${errorCount} configuration issues must be fixed before a run.`}
          </p>
        ) : null}
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Analysis uses a radix-2 FFT with no zero-padding: supported rates and durations always give
          N = fs · T as a power of two (256 to 16384 samples). Batch model: Run generates the signal
          and computes the full analysis atomically.
        </p>
      </div>
    </div>
  );
}
