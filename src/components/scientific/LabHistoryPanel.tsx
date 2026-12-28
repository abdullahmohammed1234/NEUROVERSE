import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  useExperimentHistoryStore,
  type ExperimentHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { cn } from '@/utils/cn';

/**
 * Generic local experiment-history panel for MEMORA and WAVES.
 *
 * The shared store holds runs from every laboratory; each panel receives a
 * type-guard adapter so it lists only its own model's runs. Each entry shows
 * the newest runs first, with Reopen, Compare (two runs of the same model),
 * and Remove. Comparison tables and configuration differences come from the
 * adapter. LIF keeps its own dedicated HistoryPanel.
 */

export interface HistoryMetricRow<TEntry> {
  readonly label: string;
  readonly value: (entry: TEntry) => string;
}

export interface HistoryDifferenceRow {
  readonly label: string;
  readonly valueA: string;
  readonly valueB: string;
}

export interface LabHistoryAdapter<TEntry extends ExperimentHistoryEntry> {
  /** Type guard that selects this laboratory's entries from the shared store. */
  readonly filter: (entry: ExperimentHistoryEntry) => entry is TEntry;
  /** Short one-line summary shown at the right of each row. */
  readonly summaryLine: (entry: TEntry) => string;
  readonly detailPrimary: (entry: TEntry) => string;
  readonly detailSecondary: (entry: TEntry) => string;
  /** Text shown when this laboratory has no saved runs. */
  readonly emptyMessage: ReactNode;
  /** Badge text for the comparison panel, for example "Same model version · deterministic". */
  readonly comparisonBadge: string;
  readonly comparisonCaption: string;
  readonly differencesCaption: string;
  readonly metrics: readonly HistoryMetricRow<TEntry>[];
  readonly differences: (a: TEntry, b: TEntry) => readonly HistoryDifferenceRow[];
  readonly noDifferencesMessage: string;
}

export function formatHistoryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatHistoryDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface ComparisonPanelProps<TEntry extends ExperimentHistoryEntry> {
  readonly adapter: LabHistoryAdapter<TEntry>;
  readonly entries: readonly [TEntry, TEntry];
}

function ComparisonPanel<TEntry extends ExperimentHistoryEntry>({ adapter, entries }: ComparisonPanelProps<TEntry>) {
  const [a, b] = entries;
  const labelA = `${formatHistoryTime(a.recordedAt)} · ${a.label}`;
  const labelB = `${formatHistoryTime(b.recordedAt)} · ${b.label}`;
  const differences = adapter.differences(a, b);

  return (
    <div data-testid="history-comparison" className="mt-5 border-t border-line pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-xl leading-tight text-ink">Compare two runs</h4>
        <Badge tone="neutral">{adapter.comparisonBadge}</Badge>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <caption className="sr-only">{adapter.comparisonCaption}</caption>
          <thead>
            <tr className="border-b border-line-strong">
              <th scope="col" className="label-mono py-2 pr-3 align-bottom text-muted">
                Measure
              </th>
              <th scope="col" className="py-2 pr-3 align-bottom">
                <span className="label-mono block text-orange-text">Run A</span>
                <span className="mt-0.5 block font-mono text-xs text-ink">{labelA}</span>
              </th>
              <th scope="col" className="py-2 align-bottom">
                <span className="label-mono block text-jade-text">Run B</span>
                <span className="mt-0.5 block font-mono text-xs text-ink">{labelB}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {adapter.metrics.map((metric) => (
              <tr key={metric.label}>
                <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">
                  {metric.label}
                </th>
                <td className="py-2 pr-3 font-mono text-ink">{metric.value(a)}</td>
                <td className="py-2 font-mono text-ink">{metric.value(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5">
        <p className="label-mono text-muted">Configuration differences</p>
        {differences.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{adapter.noDifferencesMessage}</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <caption className="sr-only">{adapter.differencesCaption}</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="label-mono py-2 pr-3 text-muted">
                    Parameter
                  </th>
                  <th scope="col" className="label-mono py-2 pr-3 text-muted">
                    Run A
                  </th>
                  <th scope="col" className="label-mono py-2 text-muted">
                    Run B
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {differences.map((difference) => (
                  <tr key={difference.label}>
                    <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">
                      {difference.label}
                    </th>
                    <td className="py-2 pr-3 font-mono text-ink">{difference.valueA}</td>
                    <td className="py-2 font-mono text-ink">{difference.valueB}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

interface LabHistoryPanelProps<TEntry extends ExperimentHistoryEntry> {
  readonly adapter: LabHistoryAdapter<TEntry>;
  readonly onReopen: (entry: TEntry) => void;
}

export function LabHistoryPanel<TEntry extends ExperimentHistoryEntry>({
  adapter,
  onReopen,
}: LabHistoryPanelProps<TEntry>) {
  const allEntries = useExperimentHistoryStore((state) => state.entries);
  const comparedIds = useExperimentHistoryStore((state) => state.comparedIds);
  const toggleCompare = useExperimentHistoryStore((state) => state.toggleCompare);
  const clearCompare = useExperimentHistoryStore((state) => state.clearCompare);
  const removeEntry = useExperimentHistoryStore((state) => state.removeEntry);
  const clearHistory = useExperimentHistoryStore((state) => state.clearHistory);

  const entries = allEntries.filter(adapter.filter);
  const comparedEntries = comparedIds
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is TEntry => entry !== undefined);

  return (
    <div className="mt-6 rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <div>
          <h3 className="font-display text-2xl leading-tight text-ink">Experiment history</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {entries.length === 0
              ? 'Local to this browser · each run stores a compact reproducibility record'
              : `${entries.length} ${entries.length === 1 ? 'run' : 'runs'} stored locally · newest first · up to 12 kept per model · 36 total`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {comparedEntries.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearCompare}>
              Clear comparison
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={clearHistory} disabled={entries.length === 0}>
            Clear history
          </Button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="pt-4 text-sm leading-relaxed text-ink-soft">{adapter.emptyMessage}</div>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((entry) => {
            const compared = comparedIds.includes(entry.id);
            const time = formatHistoryTime(entry.recordedAt);
            const date = formatHistoryDate(entry.recordedAt);
            return (
              <li key={entry.id} data-testid="history-entry" className="py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-[11px] text-muted">
                      {date} · {time}
                    </span>
                    <span className="text-sm font-medium text-ink">{entry.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-soft">{adapter.summaryLine(entry)}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{adapter.detailPrimary(entry)}</p>
                <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-muted">
                  {adapter.detailSecondary(entry)}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onReopen(entry)}
                    aria-label={`Reopen run ${time} ${entry.label}`}
                  >
                    <Icon name="reset" className="h-3.5 w-3.5" />
                    Reopen
                  </Button>
                  <Button
                    variant={compared ? 'primary' : 'secondary'}
                    size="sm"
                    aria-pressed={compared}
                    onClick={() => toggleCompare(entry.id)}
                  >
                    {compared ? 'Selected' : 'Compare'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeEntry(entry.id)}
                    aria-label={`Remove run ${time} ${entry.label}`}
                    className={cn('text-muted hover:text-ink')}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {comparedEntries.length === 1 ? (
        <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">
          Select one more run of the same model to compare. Selected: {formatHistoryTime(comparedEntries[0].recordedAt)} ·{' '}
          {comparedEntries[0].label}.
        </p>
      ) : null}

      {comparedEntries.length === 2 ? (
        <ComparisonPanel adapter={adapter} entries={[comparedEntries[0], comparedEntries[1]]} />
      ) : null}
    </div>
  );
}
