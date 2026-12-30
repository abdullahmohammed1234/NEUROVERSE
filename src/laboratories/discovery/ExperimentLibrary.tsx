import { useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameters } from '@/engine/core';
import { getExperimentAdapter, recomputeExperiment } from '@/experiments/catalog';
import { compareExperiments } from '@/experiments/compare';
import { exportExperimentJson, MAX_IMPORT_CHARS, MAX_SAVED_EXPERIMENTS, parseExperimentImport } from '@/experiments/importExport';
import type { ExperimentRecord } from '@/experiments/types';
import { getLaboratory } from '@/laboratories/registry';
import { useAlertDialogFocus } from '@/hooks/useAlertDialogFocus';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { formatDecimal } from '@/utils/format';
import { formatDateShort } from './DiscoveryBits';

interface ExperimentLibraryProps {
  readonly onOpenReport: (experimentId: string) => void;
  readonly onDuplicateConfig: (record: ExperimentRecord) => void;
  readonly onGoStudio: () => void;
}

type SortMode = 'newest' | 'executed' | 'oldest' | 'title';

function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function currentAdapterFor(record: ExperimentRecord) {
  const adapter = getExperimentAdapter(record.modelId);
  return adapter && adapter.modelVersion === record.modelVersion && record.execution.status !== 'archived'
    ? adapter
    : undefined;
}

function configurationSummary(record: ExperimentRecord): string {
  const adapter = currentAdapterFor(record);
  const parts: string[] = [];
  if (adapter) {
    for (const spec of adapter.parameters.slice(0, 3)) {
      const value = record.parameters[spec.key];
      parts.push(`${spec.label}=${Array.isArray(value) ? `[${value.join(', ')}]` : String(value)}`);
    }
    if (adapter.parameters.length > 3) parts.push(`+${adapter.parameters.length - 3} more`);
  } else {
    const entries = Object.entries(record.parameters);
    for (const [key, value] of entries.slice(0, 3)) parts.push(`${key}=${String(value)}`);
    if (entries.length > 3) parts.push(`+${entries.length - 3} more`);
  }
  const settingUnit = record.settings.unit;
  return `${parts.join(' · ')} | dt ${formatDecimal(record.settings.dt, 4)} ${settingUnit}, T ${formatDecimal(record.settings.duration, 3)} ${settingUnit}, seed ${record.seed} (${record.randomness})`;
}

function resultSummary(record: ExperimentRecord): string {
  const adapter = currentAdapterFor(record);
  if (!adapter) return 'Stored result summary preserved (model version unavailable in this build).';
  return adapter
    .metrics(record.summary, record.parameters as unknown as SimulationParameters, record.settings)
    .slice(0, 2)
    .map((metric) => `${metric.label}: ${metric.value}`)
    .join(' · ');
}

function provenanceBadge(record: ExperimentRecord): { tone: 'positive' | 'info' | 'warning' | 'neutral'; label: string } {
  if (record.execution.status === 'archived') return { tone: 'warning', label: 'Archived' };
  if (record.origin === 'imported') return { tone: 'info', label: 'Imported · not recomputed' };
  if (record.origin === 'recomputed') return { tone: 'info', label: 'Recomputed' };
  return { tone: 'positive', label: 'Completed' };
}

export function ExperimentLibrary({ onOpenReport, onDuplicateConfig, onGoStudio }: ExperimentLibraryProps) {
  const experiments = useExperimentLibraryStore((state) => state.experiments);
  const addExperiment = useExperimentLibraryStore((state) => state.addExperiment);
  const replaceExperiment = useExperimentLibraryStore((state) => state.replaceExperiment);
  const removeExperiment = useExperimentLibraryStore((state) => state.removeExperiment);

  const [query, setQuery] = useState('');
  const [labFilter, setLabFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deleteDialogRef = useAlertDialogFocus(pendingDeleteId !== null, () => setPendingDeleteId(null));

  const labs = useMemo(() => {
    const map = new Map<string, string>();
    for (const record of experiments) {
      const adapter = getExperimentAdapter(record.modelId);
      map.set(record.laboratoryId, adapter?.laboratoryName ?? record.laboratoryId.toUpperCase());
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [experiments]);

  const models = useMemo(() => {
    const map = new Map<string, string>();
    for (const record of experiments) {
      if (labFilter !== 'all' && record.laboratoryId !== labFilter) continue;
      const adapter = getExperimentAdapter(record.modelId);
      map.set(record.modelId, `${adapter?.modelName ?? record.modelId} · v${record.modelVersion}`);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [experiments, labFilter]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const list = experiments.filter((record) => {
      if (labFilter !== 'all' && record.laboratoryId !== labFilter) return false;
      if (modelFilter !== 'all' && record.modelId !== modelFilter) return false;
      if (!normalized) return true;
      const adapter = getExperimentAdapter(record.modelId);
      const haystack = [
        record.title,
        record.researchQuestion,
        record.description,
        record.id,
        record.modelId,
        adapter?.modelName ?? '',
        adapter?.laboratoryName ?? record.laboratoryId,
        record.origin,
        record.execution.status,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortMode === 'title') return a.title.localeCompare(b.title);
      if (sortMode === 'oldest') return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      if (sortMode === 'executed') {
        const aTime = Date.parse(a.execution.executedAt ?? a.createdAt);
        const bTime = Date.parse(b.execution.executedAt ?? b.createdAt);
        return bTime - aTime;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    return sorted;
  }, [experiments, query, labFilter, modelFilter, sortMode]);

  const comparedRecords = compareIds
    .map((id) => experiments.find((record) => record.id === id))
    .filter((record): record is ExperimentRecord => record !== undefined);
  const comparison = comparedRecords.length === 2 ? compareExperiments(comparedRecords[0]!, comparedRecords[1]!) : null;

  const toggleCompare = (id: string) => {
    setCompareIds((previous) => {
      if (previous.includes(id)) return previous.filter((item) => item !== id);
      if (previous.length >= 2) return [previous[1]!, id];
      return [...previous, id];
    });
  };

  const handleDelete = (id: string) => {
    const target = experiments.find((record) => record.id === id);
    removeExperiment(id);
    setPendingDeleteId(null);
    setCompareIds((previous) => previous.filter((item) => item !== id));
    setFeedback(target ? `Deleted “${target.title}” from the local library.` : 'Experiment deleted.');
  };

  const handleExport = (record: ExperimentRecord) => {
    downloadText(`${record.id}.json`, exportExperimentJson(record), 'application/json');
    setFeedback(`Exported ${record.id} as a versioned JSON experiment file.`);
  };

  const handleRecompute = (record: ExperimentRecord) => {
    setFeedback(null);
    try {
      if (!getExperimentAdapter(record.modelId) || record.execution.status === 'archived') {
        setFeedback('This record is archived; its model version is unavailable, so it cannot be recomputed in this build.');
        return;
      }
      const newId = record.id;
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const computedAt = new Date().toISOString();
      const result = recomputeExperiment(record, computedAt, 0, APP_VERSION);
      const computeTimeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started) * 100) / 100;
      const updated: ExperimentRecord = {
        ...result.record,
        id: newId,
        execution: { ...result.record.execution, computeTimeMs },
      };
      replaceExperiment(updated);
      const messages = [
        result.matchesStoredSummary
          ? `Recomputed ${record.id}: the new summary agrees with the stored summary within tolerance on this runtime.`
          : `Recomputed ${record.id}: the new summary DIFFERS from the stored summary. The configuration was reproduced, but the recomputed result does not match the stored numbers.`,
        ...result.warnings,
      ];
      setFeedback(messages.join(' '));
      setCompareIds((previous) => previous.filter((id) => id !== record.id));
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Recomputation failed.');
    }
  };

  const handleImportFile = async (file: File | null | undefined) => {
    setImportErrors([]);
    setImportWarnings([]);
    setFeedback(null);
    if (!file) return;
    try {
      // Reject clearly oversized files before reading them into memory. The
      // parser still enforces the exact character limit after decoding.
      if (file.size > MAX_IMPORT_CHARS * 4) {
        setImportErrors([`The file is larger than the ${MAX_IMPORT_CHARS.toLocaleString('en-US')} character import limit.`]);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      const text = await file.text();
      const result = parseExperimentImport(text);
      if (!result.ok || !result.record) {
        setImportErrors(result.errors.length > 0 ? [...result.errors] : ['The file could not be imported.']);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      let record = result.record;
      if (experiments.some((item) => item.id === record.id)) {
        let suffix = 1;
        let nextId = `${record.id}-import-${suffix}`;
        while (experiments.some((item) => item.id === nextId)) {
          suffix += 1;
          nextId = `${record.id}-import-${suffix}`;
        }
        record = { ...record, id: nextId };
      }
      const addResult = addExperiment(record);
      if (!addResult.ok) {
        setImportErrors([addResult.message]);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      setImportWarnings([...result.warnings]);
      setFeedback(
        record.execution.status === 'archived'
          ? `Imported “${record.title}” as archived data. Nothing was executed. Its model version is unavailable, so it cannot be recomputed in this build.`
          : `Imported “${record.title}” as stored results. Nothing was executed automatically; use Recompute to re-run the current model and compare.`,
      );
      setCompareIds([]);
    } catch {
      setImportErrors(['The selected file could not be read.']);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6" data-testid="discovery-library">
      <div className="rounded-sm border border-line bg-raised">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-2xl leading-tight text-ink">Experiment library</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {experiments.length} of {MAX_SAVED_EXPERIMENTS} local experiments saved in this browser · separate from per-lab run history (12 per model, 36 total) · newest first
            </p>
          </div>
          <Badge tone={experiments.length >= MAX_SAVED_EXPERIMENTS ? 'warning' : 'neutral'}>
            {experiments.length} / {MAX_SAVED_EXPERIMENTS} saved
          </Badge>
        </div>

        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label htmlFor="library-search" className="label-mono block text-muted">
              Search
            </label>
            <input
              id="library-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title, question, model, ID…"
              className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="library-lab-filter" className="label-mono block text-muted">
              Filter by laboratory
            </label>
            <select
              id="library-lab-filter"
              value={labFilter}
              onChange={(event) => {
                setLabFilter(event.target.value);
                setModelFilter('all');
              }}
              className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
            >
              <option value="all">All laboratories</option>
              {labs.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="library-model-filter" className="label-mono block text-muted">
              Filter by model
            </label>
            <select
              id="library-model-filter"
              value={modelFilter}
              onChange={(event) => setModelFilter(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
            >
              <option value="all">All models</option>
              {models.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="library-sort" className="label-mono block text-muted">
              Sort
            </label>
            <select
              id="library-sort"
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as SortMode)}
              className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
            >
              <option value="newest">Newest created</option>
              <option value="executed">Last executed</option>
              <option value="oldest">Oldest created</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>
        </div>

        <div className="border-t border-line px-4 py-4 sm:px-5">
          <p className="label-mono text-muted">Import portable experiment JSON</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label htmlFor="import-experiment-file" className="sr-only">
              Import experiment JSON file
            </label>
            <input
              ref={fileInputRef}
              id="import-experiment-file"
              type="file"
              accept=".json,application/json"
              aria-label="Import experiment JSON file"
              onChange={(event) => void handleImportFile(event.target.files?.[0])}
              className="max-w-full text-sm text-ink-soft file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-sm file:border file:border-line-strong file:bg-paper file:px-3.5 file:text-sm file:font-medium file:text-ink"
            />
            <p className="max-w-[58ch] text-xs leading-relaxed text-muted">
              Files are validated as data only and never executed on import. Unsupported model versions are preserved as archived records; valid results stay labelled imported until you explicitly recompute.
            </p>
          </div>
          {importErrors.length > 0 ? (
            <div role="alert" data-testid="import-errors" className="mt-3 rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3">
              <p className="text-sm font-medium text-danger">Import rejected</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-danger">
                {importErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {importWarnings.length > 0 ? (
            <ul data-testid="import-warnings" className="mt-3 list-disc space-y-1 rounded-sm border border-warning/40 bg-warning-wash py-2.5 pl-8 pr-3 text-xs leading-relaxed text-warning">
              {importWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>

        {feedback ? (
          <p role="status" aria-live="polite" data-testid="library-feedback" className="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-soft sm:px-5">
            {feedback}
          </p>
        ) : null}
      </div>

      {compareIds.length > 0 ? (
        <div className="rounded-sm border border-line bg-raised px-4 py-3 text-xs leading-relaxed text-ink-soft sm:px-5" data-testid="compare-selection">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              Comparison selection ({comparedRecords.length}/2):{' '}
              {comparedRecords.length > 0
                ? comparedRecords.map((record) => `“${record.title}”`).join(' and ')
                : 'none'}
              . {comparedRecords.length < 2 ? 'Select one more experiment. Selecting a third replaces the oldest selection.' : 'See the comparison below.'}
            </p>
            <Button variant="ghost" size="sm" onClick={() => setCompareIds([])}>
              Clear selection
            </Button>
          </div>
        </div>
      ) : null}

      {comparison && comparedRecords.length === 2 ? (
        <section aria-labelledby="comparison-heading" data-testid="library-comparison" className="rounded-sm border border-line bg-raised">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 id="comparison-heading" className="font-display text-2xl leading-tight text-ink">
              Compare experiments
            </h2>
            <Badge tone={comparison.comparable ? 'positive' : 'warning'}>{comparison.badge}</Badge>
          </div>
          {!comparison.comparable ? (
            <div role="alert" data-testid="comparison-incompatible" className="px-4 py-4 sm:px-5">
              <p className="text-sm leading-relaxed text-ink-soft">{comparison.reason}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Cross-model comparisons are not implemented because models have different parameters, units, and output definitions.
              </p>
            </div>
          ) : (
            <div className="space-y-6 px-4 py-4 sm:px-5">
              <div tabIndex={0} role="region" aria-label="Scrollable comparison metric table" className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <caption className="sr-only">Actual result metrics for the two compared experiments</caption>
                  <thead>
                    <tr className="border-b border-line-strong">
                      <th scope="col" className="label-mono py-2 pr-3 text-muted">Actual metric</th>
                      <th scope="col" className="py-2 pr-3">
                        <span className="label-mono block text-orange-text">Experiment A</span>
                        <span className="font-mono text-xs text-ink">{comparedRecords[0]!.title}</span>
                      </th>
                      <th scope="col" className="py-2">
                        <span className="label-mono block text-jade-text">Experiment B</span>
                        <span className="font-mono text-xs text-ink">{comparedRecords[1]!.title}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {comparison.metricRows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">{row.label}</th>
                        <td className="py-2 pr-3 font-mono text-ink">{row.a}</td>
                        <td className="py-2 font-mono text-ink">{row.b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {comparison.metricDeltas.length > 0 ? (
                <div>
                  <h3 className="label-mono text-muted">Numeric summary differences (B − A)</h3>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    {comparison.metricDeltas.map((delta) => (
                      <div key={delta.label} className="flex flex-wrap justify-between gap-2 border-b border-line py-1.5 text-sm">
                        <dt className="text-ink-soft">{delta.label}</dt>
                        <dd className="font-mono text-xs text-ink">{delta.delta}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-ink-soft">
                  No common top-level numeric summary values are available for a difference; compare the formatted metrics above.
                </p>
              )}

              <div>
                <h3 className="label-mono text-muted">Differing configuration</h3>
                {comparison.differingConfig.length === 0 ? (
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                    All compared parameters, initial conditions, timestep, duration, and seed are identical. Any difference in results comes from execution context, not configuration.
                  </p>
                ) : (
                  <div tabIndex={0} role="region" aria-label="Scrollable differing configuration table" className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                      <caption className="sr-only">Configuration values that differ between the two experiments</caption>
                      <thead>
                        <tr className="border-b border-line-strong">
                          <th scope="col" className="label-mono py-2 pr-3 text-muted">Setting</th>
                          <th scope="col" className="label-mono py-2 pr-3 text-muted">Experiment A</th>
                          <th scope="col" className="label-mono py-2 text-muted">Experiment B</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {comparison.differingConfig.map((row) => (
                          <tr key={row.label}>
                            <th scope="row" className="py-2 pr-3 font-normal text-ink-soft">{row.label}</th>
                            <td className="py-2 pr-3 break-words font-mono text-xs text-ink">{row.a}</td>
                            <td className="py-2 break-words font-mono text-xs text-ink">{row.b}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-ink-soft">Show all compared configuration values</summary>
                  <div tabIndex={0} role="region" aria-label="Scrollable full compared configuration table" className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-line">
                          <th scope="col" className="label-mono py-2 pr-3 text-muted">Setting</th>
                          <th scope="col" className="label-mono py-2 pr-3 text-muted">Experiment A</th>
                          <th scope="col" className="label-mono py-2 text-muted">Experiment B</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {comparison.configRows.map((row) => (
                          <tr key={`all-${row.label}`} className={row.differs ? 'text-ink' : 'text-muted'}>
                            <th scope="row" className="py-2 pr-3 font-normal">{row.label}</th>
                            <td className="py-2 pr-3 break-words font-mono text-xs">{row.a}</td>
                            <td className="py-2 break-words font-mono text-xs">{row.b}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>

              <div>
                <h3 className="label-mono text-muted">Actual time-series differences (stored data)</h3>
                {comparison.seriesRows.length === 0 ? (
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                    No matching stored output series are available for a numeric series comparison. Compare the actual metrics above.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2.5">
                    {comparison.seriesRows.map((row) => (
                      <li key={row.label} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                        <span className="font-medium text-ink">{row.label}:</span> {row.difference}
                        <span className="mt-1 block font-mono text-[11px] text-muted">
                          A: {row.aDescription} · B: {row.bDescription}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Stored series are the compact, display-downsampled outputs saved with each experiment. Time-series differences describe those stored points, not full-resolution reruns.
                </p>
              </div>
            </div>
          )}
        </section>
      ) : null}

      <section aria-labelledby="library-list-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
          <h2 id="library-list-heading" className="label-mono text-muted">
            Saved experiments · {filtered.length} shown of {experiments.length}
          </h2>
          {experiments.length > 0 && filtered.length !== experiments.length ? (
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setLabFilter('all'); setModelFilter('all'); }}>
              Clear filters
            </Button>
          ) : null}
        </div>

        {experiments.length === 0 ? (
          <div className="mt-4 rounded-sm border border-line bg-raised px-5 py-8" data-testid="library-empty">
            <h3 className="font-display text-2xl leading-tight text-ink">No saved experiments yet</h3>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
              Create an experiment in the studio, run an existing model, and save the actual result. Saved experiments can be reopened, recomputed, compared (same model and version only), exported as versioned JSON, imported, and turned into reports.
            </p>
            <Button variant="primary" size="sm" className="mt-4" onClick={onGoStudio}>
              Open experiment studio
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-4 rounded-sm border border-line bg-raised px-5 py-6" data-testid="library-no-matches">
            <p className="text-sm leading-relaxed text-ink-soft">
              No saved experiments match the current search and filters. Adjust the search, laboratory filter, or model filter.
            </p>
          </div>
        ) : (
          <ul className="mt-1 divide-y divide-line" data-testid="library-list">
            {filtered.map((record) => {
              const adapter = currentAdapterFor(record);
              const laboratoryName = getLaboratory(record.laboratoryId)?.name ?? record.laboratoryId;
              const badge = provenanceBadge(record);
              const selected = compareIds.includes(record.id);
              const pendingDelete = pendingDeleteId === record.id;
              return (
                <li key={record.id} data-testid="library-entry" data-experiment-id={record.id} className="py-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-2xl leading-tight text-ink">{record.title}</h3>
                        <Badge tone={badge.tone} dot>{badge.label}</Badge>
                      </div>
                      <p className="mt-1 max-w-[76ch] text-sm leading-relaxed text-ink-soft">
                        <span className="font-medium text-ink">Question:</span> {record.researchQuestion}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[11px] leading-relaxed text-muted">
                      <p>ID {record.id}</p>
                      <p>Created {formatDateShort(record.createdAt)}</p>
                      <p>Last executed {formatDateShort(record.execution.executedAt)}</p>
                    </div>
                  </div>

                  <dl className="mt-3 grid gap-x-6 gap-y-2 border-y border-line py-3 text-xs leading-relaxed sm:grid-cols-2">
                    <div>
                      <dt className="label-mono text-muted">Model · laboratory</dt>
                      <dd className="mt-0.5 text-ink-soft">
                        {adapter?.modelName ?? record.modelId} · {record.modelId} v{record.modelVersion} · {adapter?.laboratoryName ?? laboratoryName}
                      </dd>
                    </div>
                    <div>
                      <dt className="label-mono text-muted">Result summary</dt>
                      <dd className="mt-0.5 text-ink-soft">{resultSummary(record)}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="label-mono text-muted">Configuration summary</dt>
                      <dd className="mt-0.5 break-words font-mono text-[11px] text-ink-soft">{configurationSummary(record)}</dd>
                    </div>
                  </dl>

                  {record.execution.status === 'archived' ? (
                    <p className="mt-3 rounded-sm border border-warning/40 bg-warning-wash px-3 py-2 text-xs leading-relaxed text-warning">
                      {record.archivedReason ?? 'Archived record: model version unavailable; stored results cannot be recomputed.'}
                    </p>
                  ) : null}
                  {record.origin === 'imported' && record.execution.status !== 'archived' ? (
                    <p className="mt-3 text-xs leading-relaxed text-jade-text">
                      Imported stored results — these values have not been recomputed in this build. Recompute to verify against the current engine.
                    </p>
                  ) : null}

                  {pendingDelete ? (
                    <div ref={deleteDialogRef} role="alertdialog" aria-label={`Confirm delete ${record.title}`} tabIndex={-1} className="mt-3 rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3 outline-none" data-testid="delete-confirmation">
                      <p className="text-sm leading-relaxed text-danger">
                        Delete “{record.title}” from the local experiment library? This removes the saved experiment record and its report from this browser. Per-lab run history is not affected.
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Button variant="primary" size="sm" onClick={() => handleDelete(record.id)} data-testid="confirm-delete">
                          Confirm delete
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setPendingDeleteId(null)} data-autofocus data-testid="cancel-delete">
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button variant="primary" size="sm" onClick={() => onOpenReport(record.id)} aria-label={`Open report: ${record.title}`} data-testid="open-experiment">
                      <Icon name="document" className="h-4 w-4" />
                      Open report
                    </Button>
                    <Button
                      variant={selected ? 'primary' : 'secondary'}
                      size="sm"
                      aria-pressed={selected}
                      onClick={() => toggleCompare(record.id)}
                      data-testid="compare-toggle"
                    >
                      {selected ? 'Selected for compare' : 'Compare'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleRecompute(record)}
                      disabled={record.execution.status === 'archived' || !adapter}
                      title={
                        record.execution.status === 'archived'
                          ? 'Archived imports with unavailable model versions cannot be recomputed.'
                          : 'Re-run the stored configuration through the current engine and compare summaries.'
                      }
                      data-testid="recompute-experiment"
                    >
                      <Icon name="reset" className="h-4 w-4" />
                      Recompute
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onDuplicateConfig(record)}
                      disabled={record.execution.status === 'archived'}
                      title={
                        record.execution.status === 'archived'
                          ? 'Model version unavailable; configuration cannot be loaded into the current studio.'
                          : 'Copy this configuration into the studio as a new unsaved experiment (without copying results).'
                      }
                      data-testid="duplicate-experiment"
                    >
                      Duplicate config
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => handleExport(record)} data-testid="export-experiment">
                      Export JSON
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingDeleteId(record.id)}
                      aria-label={`Delete experiment ${record.title}`}
                      className="text-muted hover:text-ink"
                      data-testid="delete-experiment"
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
