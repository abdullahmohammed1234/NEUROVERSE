import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_LIF_SETTINGS,
  LIF_PARAMETER_SPECS,
  LIF_PROTOCOL_OPTIONS,
} from '@/engine/neurons/lif';
import type { SimulationSettings, ValidationResult } from '@/engine/core';
import type {
  LifInputProtocol,
  LifParameterKey,
  LifParameters,
} from '@/engine/neurons/lif';
import { clamp } from '@/utils/random';
import { cn } from '@/utils/cn';
import { PROTOCOL_SUMMARIES } from './content';
import { describeProtocol } from './format';

interface LifControlsProps {
  params: LifParameters;
  settings: SimulationSettings;
  validation: ValidationResult;
  onChangeParam: (key: LifParameterKey, value: number | string) => void;
  onChangeSetting: (key: 'duration' | 'dt', value: number) => void;
  onRestoreDefaults: () => void;
}

interface SettingSpec {
  readonly key: 'duration' | 'dt';
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
}

const SETTING_SPECS: readonly SettingSpec[] = [
  {
    key: 'duration',
    label: 'Simulation duration',
    unit: 'ms',
    min: 50,
    max: 2000,
    step: 10,
    defaultValue: DEFAULT_LIF_SETTINGS.duration,
  },
  {
    key: 'dt',
    label: 'Timestep',
    unit: 'ms',
    min: 0.05,
    max: 1,
    step: 0.05,
    defaultValue: DEFAULT_LIF_SETTINGS.dt,
  },
];

const PROTOCOL_LABELS: Record<LifInputProtocol, string> = {
  constant: 'Constant',
  step: 'Step',
  pulse: 'Pulse',
};

const SYMBOLS: Partial<Record<LifParameterKey, string>> = {
  restingPotential: 'V_rest',
  threshold: 'V_th',
  resetPotential: 'V_reset',
  membraneResistance: 'R_m',
  membraneTimeConstant: 'τ_m',
  refractoryPeriod: 'τ_ref',
  currentAmplitude: 'I',
  baselineCurrent: 'I_base',
  stepStart: 't_step',
  stepDuration: 'd_step',
  pulseStart: 't_pulse',
  pulseDuration: 'd_pulse',
};

const PROTOCOL_SPECIFIC_LABELS: Partial<Record<LifParameterKey, string>> = {
  currentAmplitude: 'Current amplitude',
  stepStart: 'Step onset',
  stepDuration: 'Step duration',
  pulseStart: 'Pulse onset',
  pulseDuration: 'Pulse duration',
};

function formatDraft(value: number): string {
  if (!Number.isFinite(value)) return '';
  return String(Math.round(value * 1e6) / 1e6);
}

interface NumberFieldProps {
  id: string;
  label: string;
  symbol?: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  error?: string;
  onChange: (value: number) => void;
}

function NumberField({
  id,
  label,
  symbol,
  unit,
  value,
  min,
  max,
  step,
  error,
  onChange,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(() => formatDraft(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatDraft(value));
  }, [value, editing]);

  const sliderValue = clamp(Number.isFinite(value) ? value : (min + max) / 2, min, max);
  const errorId = `${id}-error`;

  return (
    <div className="pt-2.5 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0 text-sm leading-snug text-ink">
          {label}
          {symbol ? <span className="ml-1.5 font-mono text-[11px] text-jade-text">{symbol}</span> : null}
        </label>
        <span className="flex shrink-0 items-center gap-1.5">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            value={draft}
            min={min}
            max={max}
            step={step}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setEditing(false);
              setDraft(formatDraft(value));
            }}
            onChange={(event) => {
              const raw = event.target.value;
              setDraft(raw);
              if (raw.trim() === '') return;
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) onChange(parsed);
            }}
            className={cn(
              'h-8 w-[5.25rem] rounded-sm border bg-paper px-2 text-right font-mono text-[13px] text-ink transition-colors',
              error ? 'border-danger' : 'border-line hover:border-line-strong',
            )}
          />
          <span className="w-7 font-mono text-[11px] text-muted">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        className="nv-range mt-1.5 w-full"
        min={min}
        max={max}
        step={step}
        value={sliderValue}
        aria-label={`${label} slider`}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function errorsByPath(validation: ValidationResult): Map<string, string> {
  const map = new Map<string, string[]>();
  for (const issue of validation.issues) {
    if (issue.severity !== 'error') continue;
    const existing = map.get(issue.path) ?? [];
    if (!existing.includes(issue.message)) existing.push(issue.message);
    map.set(issue.path, existing);
  }
  return new Map([...map.entries()].map(([path, messages]) => [path, messages.join(' ')]));
}

/** Live parameter controls. Every change updates the configuration immediately. */
export function LifControls({
  params,
  settings,
  validation,
  onChangeParam,
  onChangeSetting,
  onRestoreDefaults,
}: LifControlsProps) {
  const errors = errorsByPath(validation);
  const specByKey = new Map(LIF_PARAMETER_SPECS.map((spec) => [spec.key, spec]));

  const renderParam = (key: LifParameterKey) => {
    const spec = specByKey.get(key);
    if (!spec) return null;
    const rawValue = params[key];
    const value = typeof rawValue === 'number' ? rawValue : 0;
    return (
      <NumberField
        key={key}
        id={`lif-param-${key}`}
        label={PROTOCOL_SPECIFIC_LABELS[key] ?? spec.label}
        symbol={SYMBOLS[key]}
        unit={spec.unit ?? ''}
        value={value}
        min={spec.min ?? 0}
        max={spec.max ?? 100}
        step={spec.step ?? 1}
        error={errors.get(key)}
        onChange={(next) => onChangeParam(key, next)}
      />
    );
  };

  const neuronKeys: LifParameterKey[] = [
    'restingPotential',
    'threshold',
    'resetPotential',
    'membraneResistance',
    'membraneTimeConstant',
    'refractoryPeriod',
  ];

  const currentKeys: LifParameterKey[] =
    params.inputProtocol === 'constant'
      ? ['currentAmplitude']
      : params.inputProtocol === 'step'
        ? ['currentAmplitude', 'baselineCurrent', 'stepStart', 'stepDuration']
        : ['currentAmplitude', 'pulseStart', 'pulseDuration'];

  const errorCount = validation.issues.filter((issue) => issue.severity === 'error').length;

  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="max-w-[24ch] text-xs leading-relaxed text-muted">
          Units: mV · MΩ · nA · ms. Changes mark existing results as outdated.
        </p>
        <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
          Restore defaults
        </Button>
      </div>

      <div className="border-b border-line px-4 py-3">
        <div id="lif-protocol-heading" className="label-mono text-muted">
          Input protocol
        </div>
        <div
          role="group"
          aria-labelledby="lif-protocol-heading"
          className="mt-2.5 grid grid-cols-3 gap-1 rounded-sm border border-line bg-paper p-1"
        >
          {LIF_PROTOCOL_OPTIONS.map((protocol) => {
            const selected = params.inputProtocol === protocol;
            return (
              <button
                key={protocol}
                type="button"
                aria-pressed={selected}
                onClick={() => onChangeParam('inputProtocol', protocol)}
                className={cn(
                  'min-h-9 rounded-xs px-2 text-sm transition-colors',
                  selected
                    ? 'bg-ink font-medium text-paper'
                    : 'text-ink-soft hover:bg-deep hover:text-ink',
                )}
              >
                {PROTOCOL_LABELS[protocol]}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-soft">
          {PROTOCOL_SUMMARIES[params.inputProtocol]} {describeProtocol(params)}.
        </p>
      </div>

      <div className="border-b border-line px-4 py-3">
        <h3 className="label-mono text-muted">Current injection</h3>
        <div className="mt-1.5">{currentKeys.map(renderParam)}</div>
        {errors.has('inputProtocol') ? (
          <p className="mt-1 text-xs leading-snug text-danger">{errors.get('inputProtocol')}</p>
        ) : null}
      </div>

      <div className="border-b border-line px-4 py-3">
        <h3 className="label-mono text-muted">Neuron parameters</h3>
        <div className="mt-1.5">{neuronKeys.map(renderParam)}</div>
      </div>

      <div className="px-4 py-3">
        <h3 className="label-mono text-muted">Simulation window</h3>
        <div className="mt-1.5">
          {SETTING_SPECS.map((spec) => (
            <NumberField
              key={spec.key}
              id={`lif-setting-${spec.key}`}
              label={spec.label}
              symbol={spec.key === 'dt' ? 'Δt' : 'T'}
              unit={spec.unit}
              value={settings[spec.key]}
              min={spec.min}
              max={spec.max}
              step={spec.step}
              error={errors.get(spec.key)}
              onChange={(next) => onChangeSetting(spec.key, next)}
            />
          ))}
        </div>
        {errorCount > 0 ? (
          <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-danger" role="status">
            {errorCount === 1
              ? '1 configuration issue must be fixed before a run.'
              : `${errorCount} configuration issues must be fixed before a run.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
