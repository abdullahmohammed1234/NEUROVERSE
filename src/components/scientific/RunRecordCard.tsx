import { Badge } from '@/components/ui/Badge';

interface RunRecordCardProps {
  readonly rows: readonly (readonly [string, string])[];
  readonly isStale: boolean;
  readonly reopened: boolean;
  readonly staleNote?: string;
  readonly empty?: boolean;
}

/** Shared side-panel reproducibility record card used by NEUROSYNTH and COGNITION. */
export function RunRecordCard({ rows, isStale, reopened, staleNote, empty = false }: RunRecordCardProps) {
  if (empty) {
    return (
      <div className="rounded-sm border border-line bg-raised px-4 py-4">
        <p className="label-mono text-muted">Reproducibility record</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">No computed results yet</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Select Run to compute a result. Every completed run stores its model ID and version,
          parameters, initial conditions, settings, seed, randomness mode, compact result summary,
          references, and limitations. Reopen recomputes the stored configuration and compares it
          with the stored summary.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="label-mono text-muted">Reproducibility record</p>
        {isStale ? (
          <Badge tone="warning">Outdated</Badge>
        ) : reopened ? (
          <Badge tone="info">Reopened</Badge>
        ) : (
          <Badge tone="positive" dot>
            Current
          </Badge>
        )}
      </div>
      {isStale ? (
        <p className="border-b border-line bg-warning-wash px-4 py-2 text-xs leading-relaxed text-warning">
          {staleNote ?? 'This record belongs to the previous configuration. Run again to record the current one.'}
        </p>
      ) : null}
      <dl className="divide-y divide-line px-4 text-sm">
        {rows.map(([term, detail]) => (
          <div key={term} className="grid grid-cols-[6.75rem_1fr] gap-3 py-2">
            <dt className="label-mono pt-1 text-[10px] text-muted">{term}</dt>
            <dd className="min-w-0 text-xs leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{detail}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
