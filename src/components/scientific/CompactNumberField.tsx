import { useEffect, useState } from 'react';
import { cn } from '@/utils/cn';
import { formatDraftNumber } from './LabNumberField';

interface CompactNumberFieldProps {
  readonly id: string;
  readonly label: string;
  readonly symbol?: string;
  readonly unit: string;
  readonly value: number;
  readonly step: number;
  readonly error?: string;
  readonly hint?: string;
  readonly disabled?: boolean;
  readonly onChange: (value: number) => void;
}

/**
 * Compact draft-based numeric input without a slider, used for seeds and
 * integer counts. Blank input emits NaN so the model validator reports the
 * problem and disables Run; finite values are emitted immediately.
 */
export function CompactNumberField({
  id,
  label,
  symbol,
  unit,
  value,
  step,
  error,
  hint,
  disabled = false,
  onChange,
}: CompactNumberFieldProps) {
  const [draft, setDraft] = useState(() => formatDraftNumber(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatDraftNumber(value));
  }, [value, editing]);

  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [error ? errorId : null, hintId ?? null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="pt-2.5 first:pt-0">
      <label htmlFor={id} className="block text-sm leading-snug text-ink">
        {label}
        {symbol ? <span className="ml-1.5 font-mono text-[11px] text-jade-text">{symbol}</span> : null}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={draft}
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
            if (raw.trim() === '') {
              onChange(Number.NaN);
              return;
            }
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
          className={cn(
            'h-9 w-full min-w-0 rounded-sm border bg-paper px-2.5 text-right font-mono text-[13px] text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50',
            error ? 'border-danger' : 'border-line hover:border-line-strong',
          )}
        />
        <span className="w-10 shrink-0 font-mono text-[11px] text-muted">{unit}</span>
      </div>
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
