import { useEffect, useState } from 'react';
import {
  FieldGroup,
  LabNumberField,
  collectValidationErrors,
  errorCountOf,
  formatDraftNumber,
} from '@/components/scientific/LabNumberField';
import { Button } from '@/components/ui/Button';
import type { StdpParameterKey, StdpParameters, ValidationResult } from '@/engine';

interface StdpControlsProps {
  readonly params: StdpParameters;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: StdpParameterKey, value: number | readonly number[]) => void;
  readonly onRestoreDefaults: () => void;
}

function formatTrain(values: readonly number[]): string {
  return values
    .map((value) => (Number.isFinite(value) ? formatDraftNumber(value) : ''))
    .join(', ');
}

interface SpikeTrainInputProps {
  readonly id: string;
  readonly label: string;
  readonly value: readonly number[];
  readonly error?: string;
  readonly onChange: (value: number[]) => void;
}

/**
 * Comma- or space-separated spike times. Every edit is parsed and emitted
 * immediately (invalid tokens become NaN so model validation blocks Run);
 * the local text draft keeps typing natural.
 */
function SpikeTrainInput({ id, label, value, error, onChange }: SpikeTrainInputProps) {
  const [draft, setDraft] = useState(() => formatTrain(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatTrain(value));
  }, [value, editing]);

  const errorId = `${id}-error`;
  return (
    <div className="pt-3 first:pt-0">
      <label htmlFor={id} className="block text-sm leading-snug text-ink">
        {label}
        <span className="ml-1.5 font-mono text-[11px] text-jade-text">ms</span>
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={draft}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          setDraft(formatTrain(value));
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const tokens = raw.split(/[\s,]+/).filter((token) => token.length > 0);
          onChange(tokens.map((token) => Number(token)));
        }}
        className={`mt-1.5 h-9 w-full rounded-sm border bg-paper px-2.5 font-mono text-[13px] text-ink transition-colors ${
          error ? 'border-danger' : 'border-line hover:border-line-strong'
        }`}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Live STDP parameter controls. Changes update the configuration immediately. */
export function StdpControls({
  params,
  validation,
  onChangeParam,
  onRestoreDefaults,
}: StdpControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);

  const scalar = (key: StdpParameterKey, min: number, max: number, step: number, symbol: string, unit: string, label?: string) => (
    <LabNumberField
      key={key}
      id={`stdp-param-${key}`}
      label={label ?? ''}
      symbol={symbol}
      unit={unit}
      value={typeof params[key] === 'number' ? (params[key] as number) : 0}
      min={min}
      max={max}
      step={step}
      error={errors.get(key)}
      onChange={(value) => onChangeParam(key, value)}
    />
  );

  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="max-w-[26ch] text-xs leading-relaxed text-muted">
          Units: ms and dimensionless weight. Changes mark an existing protocol result as outdated.
        </p>
        <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
          Restore defaults
        </Button>
      </div>

      <FieldGroup title="Single-pair timing · live">
        <LabNumberField
          id="stdp-param-preSpikeMs"
          label="Presynaptic spike time"
          symbol="t_pre"
          unit="ms"
          value={params.preSpikeMs}
          min={0}
          max={100}
          step={0.5}
          error={errors.get('preSpikeMs')}
          onChange={(value) => onChangeParam('preSpikeMs', value)}
        />
        <LabNumberField
          id="stdp-param-postSpikeMs"
          label="Postsynaptic spike time"
          symbol="t_post"
          unit="ms"
          value={params.postSpikeMs}
          min={0}
          max={100}
          step={0.5}
          error={errors.get('postSpikeMs')}
          onChange={(value) => onChangeParam('postSpikeMs', value)}
        />
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Δt = t_post − t_pre. Pre before post (Δt &gt; 0) potentiates; post before pre (Δt &lt; 0)
          depresses; equal times give zero change.
        </p>
      </FieldGroup>

      <FieldGroup title="Learning rule">
        {scalar('aPlus', 0.001, 0.5, 0.005, 'A+', 'wt', 'Potentiation amplitude A+')}
        {scalar('aMinus', 0.001, 0.5, 0.005, 'A−', 'wt', 'Depression amplitude A−')}
        {scalar('tauPlusMs', 1, 100, 1, 'τ+', 'ms', 'Potentiation time constant τ+')}
        {scalar('tauMinusMs', 1, 100, 1, 'τ−', 'ms', 'Depression time constant τ−')}
      </FieldGroup>

      <FieldGroup title="Weight bounds">
        {scalar('initialWeight', 0, 2, 0.01, 'w', 'wt', 'Initial weight w')}
        {scalar('minWeight', 0, 2, 0.01, 'w_min', 'wt', 'Minimum weight w_min')}
        {scalar('maxWeight', 0.01, 2, 0.01, 'w_max', 'wt', 'Maximum weight w_max')}
      </FieldGroup>

      <FieldGroup title="Multi-pair protocol · all-to-all">
        <SpikeTrainInput
          id="stdp-param-preTrainMs"
          label="Presynaptic spike train"
          value={params.preTrainMs}
          error={errors.get('preTrainMs')}
          onChange={(value) => onChangeParam('preTrainMs', value)}
        />
        <SpikeTrainInput
          id="stdp-param-postTrainMs"
          label="Postsynaptic spike train"
          value={params.postTrainMs}
          error={errors.get('postTrainMs')}
          onChange={(value) => onChangeParam('postTrainMs', value)}
        />
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          1–8 strictly increasing times in 0–100 ms, separated by commas. Pairing is{' '}
          <span className="font-medium text-ink-soft">all-to-all</span>: every pre spike is paired
          with every post spike once, applied at the later spike&rsquo;s time, with clipping after
          each pair. No nearest-neighbor pairing is used.
        </p>
        <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
          Protocol window 0–100 ms · dt 1 ms fixed · results independent of dt
        </p>
      </FieldGroup>

      <div className="px-4 py-3">
        <p className="text-xs leading-relaxed text-muted">
          {typeof params.preSpikeMs === 'number' && typeof params.postSpikeMs === 'number'
            ? `Current live timing difference: Δt = ${formatDraftNumber(params.postSpikeMs - params.preSpikeMs)} ms.`
            : 'Set both spike times to evaluate the pair rule.'}
        </p>
        {errorCount > 0 ? (
          <p className="mt-2 border-t border-line pt-3 text-xs leading-relaxed text-danger" role="status">
            {errorCount === 1
              ? '1 configuration issue must be fixed before a run.'
              : `${errorCount} configuration issues must be fixed before a run.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
