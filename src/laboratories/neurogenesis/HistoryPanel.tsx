import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { LIF_PARAMETER_SPECS } from '@/engine/neurons/lif';
import type { LifParameters } from '@/engine';
import {
  isLifHistoryEntry,
  useExperimentHistoryStore,
  type LifHistoryEntry,
} from '@/stores/experimentHistoryStore';
import { cn } from '@/utils/cn';
import {
  describeNeuronParameters,
  describeProtocol,
  formatDecimal,
  formatMetric,
  formatProtocolName,
  formatRecordDate,
  formatRecordTime,
} from './format';

interface HistoryPanelProps {
  onReopen: (entry: LifHistoryEntry) => void;
}

const PARAMETER_UNITS: Partial<Record<keyof LifParameters, string>> = Object.fromEntries(
  LIF_PARAMETER_SPECS.map((spec) => [spec.key, spec.unit ?? '']),
) as Partial<Record<keyof LifParameters, string>>;

const PARAMETER_LABELS: Partial<Record<keyof LifParameters, string>> = {
  ...(Object.fromEntries(LIF_PARAMETER_SPECS.map((spec) => [spec.key, spec.label])) as Partial<
    Record<keyof LifParameters, string>
  >),
  currentAmplitude: 'Current amplitude',
};

const PARAMETER_ORDER: readonly (keyof LifParameters)[] = [
  'inputProtocol',
  'currentAmplitude',
  'baselineCurrent',
  'stepStart',
  'stepDuration',
  'pulseStart',
  'pulseDuration',
  'restingPotential',
  'threshold',
  'resetPotential',
  'membraneResistance',
  'membraneTimeConstant',
  'refractoryPeriod',
];

function formatParameterValue(key: keyof LifParameters, value: LifParameters[keyof LifParameters]): string {
  if (key === 'inputProtocol') return formatProtocolName(value as LifParameters['inputProtocol']);
  const unit = PARAMETER_UNITS[key];
  return `${formatDecimal(value as number, 2)}${unit ? ` ${unit}` : ''}`;
}

function meanIsiLabel(entry: LifHistoryEntry): string {
  const mean = entry.summary.meanInterspikeIntervalMs;
  return mean === null ? '—' : `${formatMetric(mean, 2)} ms`;
}

function ComparisonPanel({ entries }: { entries: readonly [LifHistoryEntry, LifHistoryEntry] }) {
  const [a, b] = entries;
  const labelA = `${formatRecordTime(a.recordedAt)} · ${a.label}`;
  const labelB = `${formatRecordTime(b.recordedAt)} · ${b.label}`;

  const parameterDiffs = PARAMETER_ORDER.filter((key) => {
    const valueA = a.record.parameters[key];
    const valueB = b.record.parameters[key];
    return valueA !== valueB;
  });

  const settingsDiffs: { label: string; valueA: string; valueB: string }[] = [];
  if (a.record.settings.duration !== b.record.settings.duration) {
    settingsDiffs.push({
      label: 'Simulation duration',
      valueA: `${formatDecimal(a.record.settings.duration, 2)} ms`,
      valueB: `${formatDecimal(b.record.settings.duration, 2)} ms`,
    });
  }
  if (a.record.settings.dt !== b.record.settings.dt) {
    settingsDiffs.push({
      label: 'Timestep',
      valueA: `${formatDecimal(a.record.settings.dt, 3)} ms`,
      valueB: `${formatDecimal(b.record.settings.dt, 3)} ms`,
    });
  }

  return (
    <div data-testid="history-comparison" className="mt-5 border-t border-line pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-xl leading-tight text-ink">Compare two runs</h4>
        <Badge tone="neutral">Same model version · deterministic</Badge>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <caption className="sr-only">Comparison of two recorded NEUROGENESIS runs</caption>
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
            <tr>
              <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">Spike count</th>
              <td className="py-2 pr-3 font-mono text-ink">{a.summary.spikeCount}</td>
              <td className="py-2 font-mono text-ink">{b.summary.spikeCount}</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">Mean firing rate</th>
              <td className="py-2 pr-3 font-mono text-ink">{formatMetric(a.summary.firingRateHz, 2)} Hz</td>
              <td className="py-2 font-mono text-ink">{formatMetric(b.summary.firingRateHz, 2)} Hz</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">Mean ISI</th>
              <td className="py-2 pr-3 font-mono text-ink">{meanIsiLabel(a)}</td>
              <td className="py-2 font-mono text-ink">{meanIsiLabel(b)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">Simulated window</th>
              <td className="py-2 pr-3 font-mono text-ink">{formatDecimal(a.record.settings.duration, 2)} ms</td>
              <td className="py-2 font-mono text-ink">{formatDecimal(b.record.settings.duration, 2)} ms</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">Input protocol</th>
              <td className="py-2 pr-3 text-ink-soft">{describeProtocol(a.record.parameters)}</td>
              <td className="py-2 text-ink-soft">{describeProtocol(b.record.parameters)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-5">
        <p className="label-mono text-muted">Configuration differences</p>
        {parameterDiffs.length === 0 && settingsDiffs.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Both runs use identical parameters and simulation settings. Because the model is
            deterministic, identical configurations produce identical results.
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <caption className="sr-only">Parameters and settings that differ between the two runs</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="label-mono py-2 pr-3 text-muted">Parameter</th>
                  <th scope="col" className="label-mono py-2 pr-3 text-muted">Run A</th>
                  <th scope="col" className="label-mono py-2 text-muted">Run B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {parameterDiffs.map((key) => (
                  <tr key={key}>
                    <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">
                      {PARAMETER_LABELS[key] ?? key}
                    </th>
                    <td className="py-2 pr-3 font-mono text-ink">
                      {formatParameterValue(key, a.record.parameters[key])}
                    </td>
                    <td className="py-2 font-mono text-ink">
                      {formatParameterValue(key, b.record.parameters[key])}
                    </td>
                  </tr>
                ))}
                {settingsDiffs.map((diff) => (
                  <tr key={diff.label}>
                    <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">{diff.label}</th>
                    <td className="py-2 pr-3 font-mono text-ink">{diff.valueA}</td>
                    <td className="py-2 font-mono text-ink">{diff.valueB}</td>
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

/**
 * Local experiment history: list of saved runs, reopen, compare two, remove.
 * Persisted in localStorage; entries are validated on load.
 */
export function HistoryPanel({ onReopen }: HistoryPanelProps) {
  const allEntries = useExperimentHistoryStore((state) => state.entries);
  const comparedIds = useExperimentHistoryStore((state) => state.comparedIds);
  const toggleCompare = useExperimentHistoryStore((state) => state.toggleCompare);
  const clearCompare = useExperimentHistoryStore((state) => state.clearCompare);
  const removeEntry = useExperimentHistoryStore((state) => state.removeEntry);
  const clearHistory = useExperimentHistoryStore((state) => state.clearHistory);

  // The shared store also holds MEMORA and WAVES runs; this panel shows LIF runs only.
  const entries = allEntries.filter(isLifHistoryEntry);
  const comparedEntries = comparedIds
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is LifHistoryEntry => entry !== undefined);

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
        <p className="pt-4 text-sm leading-relaxed text-ink-soft">
          No saved runs yet. Select <span className="font-medium text-ink">Run</span> to compute a
          simulation. Each completed run appears here with its configuration and summary. You can
          reopen a run, or select two runs to compare them. History stays in this browser and is
          never sent anywhere.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((entry) => {
            const compared = comparedIds.includes(entry.id);
            const time = formatRecordTime(entry.recordedAt);
            const date = formatRecordDate(entry.recordedAt);
            return (
              <li key={entry.id} data-testid="history-entry" className="py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-[11px] text-muted">
                      {date} · {time}
                    </span>
                    <span className="text-sm font-medium text-ink">{entry.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {entry.summary.spikeCount} spikes · {formatMetric(entry.summary.firingRateHz, 2)} Hz · ISI{' '}
                    {meanIsiLabel(entry)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {describeProtocol(entry.record.parameters)}
                </p>
                <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-muted">
                  {describeNeuronParameters(entry.record.parameters)} · Δt{' '}
                  {formatDecimal(entry.record.settings.dt, 3)} ms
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
          Select one more run to compare. Selected: {formatRecordTime(comparedEntries[0].recordedAt)} ·{' '}
          {comparedEntries[0].label}.
        </p>
      ) : null}

      {comparedEntries.length === 2 ? (
        <ComparisonPanel entries={[comparedEntries[0], comparedEntries[1]]} />
      ) : null}
    </div>
  );
}
