import { useEffect, useState, type ReactNode } from 'react';
import type { ValidationResult } from '@/engine';
import { clamp } from '@/utils/random';
import { cn } from '@/utils/cn';

/** Shared compact scientific form fields for MEMORA and WAVES. Pure UI; no model logic. */

export function formatDraftNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  return String(Math.round(value * 1e6) / 1e6);
}

/** Collect error messages by validation path, joined per path. */
export function collectValidationErrors(validation: ValidationResult): Map<string, string> {
  const map = new Map<string, string[]>();
  for (const issue of validation.issues) {
    if (issue.severity !== 'error') continue;
    const existing = map.get(issue.path) ?? [];
    if (!existing.includes(issue.message)) existing.push(issue.message);
    map.set(issue.path, existing);
  }
  return new Map([...map.entries()].map(([path, messages]) => [path, messages.join(' ')]));
}

export function errorCountOf(validation: ValidationResult): number {
  return validation.issues.filter((issue) => issue.severity === 'error').length;
}

interface LabNumberFieldProps {
  id: string;
  label: string;
  symbol?: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  error?: string;
  hint?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/**
 * Number input with a paired slider. The text draft is local so partial input
 * such as "0." can be typed; finite parsed values are emitted immediately and
 * invalid values are reported by the model validator, which disables Run.
 */
export function LabNumberField({
  id,
  label,
  symbol,
  unit,
  value,
  min,
  max,
  step,
  error,
  hint,
  disabled = false,
  onChange,
}: LabNumberFieldProps) {
  const [draft, setDraft] = useState(() => formatDraftNumber(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatDraftNumber(value));
  }, [value, editing]);

  const sliderValue = clamp(Number.isFinite(value) ? value : (min + max) / 2, min, max);
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [error ? errorId : null, hintId ?? null].filter(Boolean).join(' ') || undefined;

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
            disabled={disabled}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setEditing(false);
              setDraft(formatDraftNumber(value));
            }}
            onChange={(event) => {
              const raw = event.target.value;
              setDraft(raw);
              if (raw.trim() === '') return;
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) onChange(parsed);
            }}
            className={cn(
              'h-8 w-[5.25rem] rounded-sm border bg-paper px-2 text-right font-mono text-[13px] text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              error ? 'border-danger' : 'border-line hover:border-line-strong',
            )}
          />
          <span className="w-10 font-mono text-[11px] text-muted">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        className="nv-range mt-1.5 w-full"
        min={min}
        max={max}
        step={step}
        value={sliderValue}
        disabled={disabled}
        aria-label={`${label} slider`}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint ? (
        <p id={hintId} className="mt-1 text-[11px] leading-snug text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface LabSelectFieldProps {
  id: string;
  label: string;
  value: string;
  options: readonly { readonly value: string; readonly label: string }[];
  error?: string;
  hint?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Labeled select with the same editorial field styling as LabNumberField. */
export function LabSelectField({
  id,
  label,
  value,
  options,
  error,
  hint,
  disabled = false,
  onChange,
}: LabSelectFieldProps) {
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [error ? errorId : null, hintId ?? null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="pt-2.5 first:pt-0">
      <label htmlFor={id} className="block text-sm leading-snug text-ink">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'mt-1.5 h-9 w-full rounded-sm border bg-paper px-2.5 text-sm text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50',
          error ? 'border-danger' : 'border-line hover:border-line-strong',
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={hintId} className="mt-1 text-[11px] leading-snug text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-xs leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface SegmentedControlProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
  readonly className?: string;
  readonly ariaLabelledBy?: string;
}

/** Segmented button group (toggle buttons with aria-pressed) used for modes and analysis views. */
export function SegmentedControl({
  label,
  value,
  options,
  onChange,
  className,
  ariaLabelledBy,
}: SegmentedControlProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabelledBy ? undefined : label}
      aria-labelledby={ariaLabelledBy}
      className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-sm border border-line bg-paper p-1', className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-8 rounded-xs px-2 text-sm transition-colors',
              selected
                ? 'bg-ink font-medium text-paper'
                : 'text-ink-soft hover:bg-deep hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface FieldGroupProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/** Titled control section inside a parameter card. */
export function FieldGroup({ title, children, className }: FieldGroupProps) {
  return (
    <div className={cn('border-b border-line px-4 py-3 last:border-b-0', className)}>
      <h3 className="label-mono text-muted">{title}</h3>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
