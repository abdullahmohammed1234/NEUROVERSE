import { cn } from '@/utils/cn';

export function ErrorList({
  title,
  errors,
  className,
}: {
  readonly title: string;
  readonly errors: readonly string[];
  readonly className?: string;
}) {
  if (errors.length === 0) return null;
  const unique = [...new Set(errors)];
  return (
    <div
      role="alert"
      data-testid="validation-errors"
      className={cn('rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3', className)}
    >
      <p className="text-sm font-medium text-danger">{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-danger">
        {unique.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  );
}

export function MetaField({
  id,
  label,
  value,
  error,
  maxLength,
  placeholder,
  multiline = false,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly error?: string;
  readonly maxLength: number;
  readonly placeholder?: string;
  readonly multiline?: boolean;
  readonly onChange: (value: string) => void;
}) {
  const errorId = `${id}-error`;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        <span className="font-mono text-[10px] text-muted">
          {value.length}/{maxLength}
        </span>
      </div>
      {multiline ? (
        <textarea
          id={id}
          rows={3}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'mt-1.5 w-full rounded-sm border bg-paper px-3 py-2 text-sm leading-relaxed text-ink transition-colors',
            error ? 'border-danger' : 'border-line hover:border-line-strong',
          )}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'mt-1.5 h-10 w-full rounded-sm border bg-paper px-3 text-sm text-ink transition-colors',
            error ? 'border-danger' : 'border-line hover:border-line-strong',
          )}
        />
      )}
      {error ? (
        <p id={errorId} className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ReviewRow({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt className="label-mono text-[10px] text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-[13px] leading-relaxed text-ink-soft">{value}</dd>
    </div>
  );
}

export function formatDateShort(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
