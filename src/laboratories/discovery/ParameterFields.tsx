import { useEffect, useState } from 'react';
import type { SimulationParameterSpec, SimulationParameterValue } from '@/engine/core';
import { LabNumberField, LabSelectField } from '@/components/scientific/LabNumberField';
import { cn } from '@/utils/cn';

interface SchemaParameterFieldProps {
  readonly spec: SimulationParameterSpec;
  readonly value: SimulationParameterValue;
  readonly error?: string;
  readonly onChange: (value: SimulationParameterValue) => void;
}

function formatArray(values: readonly number[]): string {
  return values.map((item) => (Number.isFinite(item) ? String(Math.round(item * 1e6) / 1e6) : '')).join(', ');
}

function ArrayNumberField({
  id,
  spec,
  value,
  error,
  onChange,
}: {
  id: string;
  spec: SimulationParameterSpec;
  value: readonly number[];
  error?: string;
  onChange: (value: readonly number[]) => void;
}) {
  const [draft, setDraft] = useState(() => formatArray(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatArray(value));
  }, [value, editing]);

  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className="border-b border-line px-4 py-3.5 last:border-b-0">
      <label htmlFor={id} className="block text-sm leading-snug text-ink">
        {spec.label}
        {spec.unit ? <span className="ml-1.5 font-mono text-[11px] text-muted">({spec.unit})</span> : null}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hintId}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          setDraft(formatArray(value));
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const tokens = raw
            .split(',')
            .map((token) => token.trim())
            .filter((token) => token.length > 0);
          if (tokens.length === 0) {
            onChange([]);
            return;
          }
          const parsed = tokens.map((token) => Number(token));
          onChange(parsed.map((item) => (Number.isFinite(item) ? item : Number.NaN)));
        }}
        className={cn(
          'mt-1.5 h-9 w-full rounded-sm border bg-paper px-2.5 font-mono text-[13px] text-ink transition-colors',
          error ? 'border-danger' : 'border-line hover:border-line-strong',
        )}
      />
      <p id={hintId} className="mt-1 text-[11px] leading-snug text-muted">
        {spec.description} Enter comma-separated numbers.
      </p>
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function TextParameterField({
  id,
  spec,
  value,
  error,
  onChange,
}: {
  id: string;
  spec: SimulationParameterSpec;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const multiline = spec.key === 'patternsEncoded' || String(spec.defaultValue).length > 36;
  const sharedClass = cn(
    'mt-1.5 w-full rounded-sm border bg-paper px-2.5 py-2 text-sm text-ink transition-colors',
    error ? 'border-danger' : 'border-line hover:border-line-strong',
  );
  return (
    <div className="border-b border-line px-4 py-3.5 last:border-b-0">
      <label htmlFor={id} className="block text-sm leading-snug text-ink">
        {spec.label}
        {spec.unit ? <span className="ml-1.5 font-mono text-[11px] text-muted">({spec.unit})</span> : null}
      </label>
      {multiline ? (
        <textarea
          id={id}
          rows={3}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hintId}
          onChange={(event) => onChange(event.target.value)}
          className={cn(sharedClass, 'font-mono text-[12px] leading-relaxed')}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hintId}
          onChange={(event) => onChange(event.target.value)}
          className={sharedClass}
        />
      )}
      <p id={hintId} className="mt-1 text-[11px] leading-snug text-muted">
        {spec.description}
      </p>
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Renders one control for an actual model parameter schema entry. Supports
 * option-backed select fields, numeric sliders, text fields, array-of-number
 * fields, and booleans. DISCOVERY never assumes all models share settings.
 */
export function SchemaParameterField({ spec, value, error, onChange }: SchemaParameterFieldProps) {
  const id = `param-${spec.key}`;
  if (spec.options && spec.options.length > 0) {
    const stringOptions = spec.options.map((option) => ({
      value: option,
      label: option,
    }));
    return (
      <div className="border-b border-line px-4 py-3.5 last:border-b-0">
        <LabSelectField
          id={id}
          label={`${spec.label}${spec.unit ? ` (${spec.unit})` : ''}`}
          value={String(value)}
          options={stringOptions}
          error={error}
          hint={spec.description}
          onChange={(next) => {
            const numericOption = spec.options!.find((option) => option === next);
            const asNumber = numericOption !== undefined ? Number(numericOption) : Number.NaN;
            const numericType = typeof spec.defaultValue === 'number';
            onChange(numericType && Number.isFinite(asNumber) ? asNumber : next);
          }}
        />
      </div>
    );
  }
  if (typeof spec.defaultValue === 'boolean') {
    return (
      <div className="border-b border-line px-4 py-3.5 last:border-b-0">
        <label className="flex items-start gap-2.5 text-sm leading-snug text-ink">
          <input
            id={id}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(event.target.checked)}
            className="mt-1 h-4 w-4 accent-[var(--jade)]"
          />
          <span>
            {spec.label}
            <span className="mt-1 block text-[11px] leading-snug text-muted">{spec.description}</span>
          </span>
        </label>
      </div>
    );
  }
  if (Array.isArray(value) || Array.isArray(spec.defaultValue)) {
    return (
      <ArrayNumberField
        id={id}
        spec={spec}
        value={Array.isArray(value) ? value : []}
        error={error}
        onChange={onChange}
      />
    );
  }
  if (typeof spec.defaultValue === 'number') {
    const min = spec.min ?? 0;
    const max = spec.max ?? Math.max(min + 1, Math.abs(spec.defaultValue) * 10);
    const step = spec.step ?? 1;
    return (
      <div className="border-b border-line px-4 py-3.5 last:border-b-0">
        <LabNumberField
          id={id}
          label={spec.label}
          unit={spec.unit ?? ''}
          value={typeof value === 'number' ? value : Number.NaN}
          min={min}
          max={max}
          step={step}
          error={error}
          hint={spec.description}
          onChange={onChange}
        />
      </div>
    );
  }
  return (
    <TextParameterField
      id={id}
      spec={spec}
      value={typeof value === 'string' ? value : String(value ?? '')}
      error={error}
      onChange={onChange}
    />
  );
}
