import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { compareExperiments } from '@/experiments/compare';
import { compareSweeps, formatSweepDelta } from '@/experiments/sweepCompare';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';
import { formatDecimal } from '@/utils/format';
import { formatDateShort } from './DiscoveryBits';

type CompareMode = 'experiments' | 'sweeps';

function Label({ id, text, children }: { readonly id: string; readonly text: string; readonly children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label-mono block text-muted">{text}</label>
      {children}
    </div>
  );
}

export function ComparisonStudio() {
  const experiments = useExperimentLibraryStore((state) => state.experiments);
  const sweeps = useSweepLibraryStore((state) => state.sweeps);
  const [mode, setMode] = useState<CompareMode>('experiments');
  const [experimentA, setExperimentA] = useState('');
  const [experimentB, setExperimentB] = useState('');
  const [sweepA, setSweepA] = useState('');
  const [sweepB, setSweepB] = useState('');

  const recordA = experiments.find((item) => item.id === experimentA) ?? null;
  const recordB = experiments.find((item) => item.id === experimentB) ?? null;
  const sweepRecordA = sweeps.find((item) => item.id === sweepA) ?? null;
  const sweepRecordB = sweeps.find((item) => item.id === sweepB) ?? null;

  const experimentComparison = useMemo(
    () => (recordA && recordB ? compareExperiments(recordA, recordB) : null),
    [recordA, recordB],
  );
  const sweepComparison = useMemo(
    () => (sweepRecordA && sweepRecordB ? compareSweeps(sweepRecordA, sweepRecordB) : null),
    [sweepRecordA, sweepRecordB],
  );

  const pairComplete =
    mode === 'experiments'
      ? Boolean(recordA && recordB && recordA.id !== recordB.id)
      : Boolean(sweepRecordA && sweepRecordB && sweepRecordA.id !== sweepRecordB.id);

  return (
    <div className="space-y-6" data-testid="comparison-studio">
      <header className="border-b border-line pb-5">
        <p className="label-mono text-orange-text">COMPARISON STUDIO · M11 · Cross-experiment and sweep analysis</p>
        <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.85rem)] leading-[1.04] tracking-[-0.015em] text-ink">
          Comparison Studio
        </h2>
        <p className="mt-2 max-w-[74ch] text-sm leading-relaxed text-ink-soft">
          Compare two saved experiments or two saved parameter sweeps. Only compatible same-model, same-version records
          with matching output definitions are compared; incompatible pairs are refused with an explanation. Differences
          are derived statistics over stored values, not new runs or significance tests.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="info" dot>Stored values only</Badge>
          <Badge tone="neutral">No cross-model metric invented</Badge>
          <Badge tone="neutral">{experiments.length} experiments · {sweeps.length} sweeps</Badge>
        </div>
      </header>

      <div role="group" aria-label="Comparison record type" className="flex flex-wrap gap-1 rounded-sm border border-line bg-raised p-1">
        {(['experiments', 'sweeps'] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={mode === item}
            onClick={() => setMode(item)}
            className={`min-h-9 rounded-xs px-3 text-sm transition-colors ${
              mode === item ? 'bg-ink font-medium text-paper' : 'text-ink-soft hover:bg-deep hover:text-ink'
            }`}
          >
            {item === 'experiments' ? 'Saved experiments' : 'Parameter sweeps'}
          </button>
        ))}
      </div>

      {mode === 'experiments' ? (
        <section aria-labelledby="compare-experiments-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5">
          <h3 id="compare-experiments-heading" className="font-display text-2xl leading-tight text-ink">Choose two saved experiments</h3>
          {experiments.length < 2 ? (
            <p className="mt-2 text-sm leading-relaxed text-muted">Save at least two experiments in DISCOVERY Library to compare them here.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Label id="compare-exp-a" text="Record A">
                <select id="compare-exp-a" value={experimentA} onChange={(event) => setExperimentA(event.target.value)} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink">
                  <option value="">Select experiment A</option>
                  {experiments.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.modelId} v{item.modelVersion}</option>)}
                </select>
              </Label>
              <Label id="compare-exp-b" text="Record B">
                <select id="compare-exp-b" value={experimentB} onChange={(event) => setExperimentB(event.target.value)} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink">
                  <option value="">Select experiment B</option>
                  {experiments.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.modelId} v{item.modelVersion}</option>)}
                </select>
              </Label>
            </div>
          )}
          {recordA && recordB && recordA.id === recordB.id ? (
            <p role="alert" className="mt-3 text-sm text-danger">Select two different experiments. A record cannot be compared with itself.</p>
          ) : null}
          {experimentComparison ? (
            <div className="mt-5 space-y-4" data-testid="comparison-studio-result">
              <div className={`rounded-sm border px-4 py-3 ${experimentComparison.comparable ? 'border-positive/40 bg-positive-wash' : 'border-warning/40 bg-warning-wash'}`}>
                <p className="font-mono text-xs font-medium text-ink">{experimentComparison.badge}</p>
                {experimentComparison.reason ? <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{experimentComparison.reason}</p> : null}
              </div>
              <dl className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-sm border border-line bg-paper px-3 py-2"><dt className="label-mono text-muted">Experiment A</dt><dd className="mt-1 text-ink-soft">{recordA!.title} · {recordA!.id} · {recordA!.origin} · {recordA!.execution.status}</dd></div>
                <div className="rounded-sm border border-line bg-paper px-3 py-2"><dt className="label-mono text-muted">Experiment B</dt><dd className="mt-1 text-ink-soft">{recordB!.title} · {recordB!.id} · {recordB!.origin} · {recordB!.execution.status}</dd></div>
                <div className="rounded-sm border border-line bg-paper px-3 py-2"><dt className="label-mono text-muted">Execution A</dt><dd className="mt-1 text-ink-soft">{formatDateShort(recordA!.execution.executedAt)} · app {recordA!.execution.appVersion ?? '—'} · engine {recordA!.execution.engineVersion ?? '—'} · seed {recordA!.seed} ({recordA!.randomness})</dd></div>
                <div className="rounded-sm border border-line bg-paper px-3 py-2"><dt className="label-mono text-muted">Execution B</dt><dd className="mt-1 text-ink-soft">{formatDateShort(recordB!.execution.executedAt)} · app {recordB!.execution.appVersion ?? '—'} · engine {recordB!.execution.engineVersion ?? '—'} · seed {recordB!.seed} ({recordB!.randomness})</dd></div>
              </dl>
              {experimentComparison.comparable ? (
                <>
                  <div>
                    <h4 className="label-mono text-muted">Parameter, initial-condition, and provenance differences</h4>
                    {experimentComparison.differingConfig.length === 0 ? (
                      <p className="mt-2 text-sm text-ink-soft">No configuration differences were found.</p>
                    ) : (
                      <div tabIndex={0} role="region" aria-label="Scrollable differing configuration table" className="mt-2 overflow-x-auto">
                        <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                          <thead><tr className="border-b border-line-strong"><th scope="col" className="label-mono py-2 pr-3 text-muted">Field</th><th scope="col" className="label-mono py-2 pr-3 text-muted">A</th><th scope="col" className="label-mono py-2 text-muted">B</th></tr></thead>
                          <tbody className="divide-y divide-line">
                            {experimentComparison.differingConfig.map((item) => (
                              <tr key={item.label}><th scope="row" className="py-2 pr-3 align-top font-medium text-ink-soft">{item.label}</th><td className="break-words py-2 pr-3 font-mono text-ink">{item.a}</td><td className="break-words py-2 font-mono text-ink">{item.b}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                  <div>
                    <h4 className="label-mono text-muted">Output metric comparison (actual stored values)</h4>
                    <div tabIndex={0} role="region" aria-label="Scrollable output metric comparison table" className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                        <thead><tr className="border-b border-line-strong"><th scope="col" className="label-mono py-2 pr-3 text-muted">Metric</th><th scope="col" className="label-mono py-2 pr-3 text-muted">A</th><th scope="col" className="label-mono py-2 text-muted">B</th></tr></thead>
                        <tbody className="divide-y divide-line">
                          {experimentComparison.metricRows.map((item) => (
                            <tr key={item.label}><th scope="row" className="py-2 pr-3 align-top font-medium text-ink-soft">{item.label}</th><td className="break-words py-2 pr-3 font-mono text-ink">{item.a}</td><td className="break-words py-2 font-mono text-ink">{item.b}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h4 className="label-mono text-muted">Derived numeric summary deltas (B − A)</h4>
                    {experimentComparison.metricDeltas.length === 0 ? <p className="mt-2 text-sm text-ink-soft">No shared finite numeric summary fields were available.</p> : (
                      <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
                        {experimentComparison.metricDeltas.map((item) => <li key={item.label}><span className="font-medium text-ink">{item.label}:</span> <span className="font-mono text-xs">{item.delta}</span></li>)}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4 className="label-mono text-muted">Stored series differences</h4>
                    {experimentComparison.seriesRows.length === 0 ? <p className="mt-2 text-sm text-ink-soft">No matching stored chart series were available.</p> : (
                      <ul className="mt-2 space-y-2 text-sm text-ink-soft">
                        {experimentComparison.seriesRows.map((item) => (
                          <li key={item.label} className="rounded-sm border border-line bg-paper px-3 py-2">
                            <span className="font-medium text-ink">{item.label}.</span> {item.difference} A: {item.aDescription}. B: {item.bDescription}.
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section aria-labelledby="compare-sweeps-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5">
          <h3 id="compare-sweeps-heading" className="font-display text-2xl leading-tight text-ink">Choose two saved parameter sweeps</h3>
          {sweeps.length < 2 ? (
            <p className="mt-2 text-sm leading-relaxed text-muted">Run and save at least two sweeps in DISCOVERY → Parameter Lab to compare them here.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Label id="compare-sweep-a" text="Sweep A">
                <select id="compare-sweep-a" value={sweepA} onChange={(event) => setSweepA(event.target.value)} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink">
                  <option value="">Select sweep A</option>
                  {sweeps.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.sweepParameter.key} · {item.points.length} pts</option>)}
                </select>
              </Label>
              <Label id="compare-sweep-b" text="Sweep B">
                <select id="compare-sweep-b" value={sweepB} onChange={(event) => setSweepB(event.target.value)} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink">
                  <option value="">Select sweep B</option>
                  {sweeps.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.sweepParameter.key} · {item.points.length} pts</option>)}
                </select>
              </Label>
            </div>
          )}
          {sweepRecordA && sweepRecordB && sweepRecordA.id === sweepRecordB.id ? (
            <p role="alert" className="mt-3 text-sm text-danger">Select two different sweeps. A record cannot be compared with itself.</p>
          ) : null}
          {sweepComparison ? (
            <div className="mt-5 space-y-4" data-testid="comparison-studio-result">
              <div className={`rounded-sm border px-4 py-3 ${sweepComparison.comparable ? 'border-positive/40 bg-positive-wash' : 'border-warning/40 bg-warning-wash'}`}>
                <p className="font-mono text-xs font-medium text-ink">{sweepComparison.badge}</p>
                {sweepComparison.reason ? <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{sweepComparison.reason}</p> : null}
              </div>
              {sweepComparison.warnings.length > 0 ? (
                <ul className="list-disc space-y-1 rounded-sm border border-warning/40 bg-warning-wash py-2.5 pl-8 pr-3 text-xs leading-relaxed text-warning">
                  {sweepComparison.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              ) : null}
              {sweepComparison.comparable ? (
                <>
                  <div>
                    <h4 className="label-mono text-muted">Configuration, seed, and provenance differences</h4>
                    <div tabIndex={0} role="region" aria-label="Scrollable sweep configuration and provenance table" className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                        <thead><tr className="border-b border-line-strong"><th scope="col" className="label-mono py-2 pr-3 text-muted">Field</th><th scope="col" className="label-mono py-2 pr-3 text-muted">A</th><th scope="col" className="label-mono py-2 text-muted">B</th></tr></thead>
                        <tbody className="divide-y divide-line">
                          {[...sweepComparison.configRows, ...sweepComparison.provenanceRows].map((item, index) => (
                            <tr key={`${item.label}-${index}`} className={item.differs ? 'bg-warning-wash/40' : undefined}>
                              <th scope="row" className="py-2 pr-3 align-top font-medium text-ink-soft">{item.label}</th>
                              <td className="break-words py-2 pr-3 font-mono text-ink">{item.a}</td>
                              <td className="break-words py-2 font-mono text-ink">{item.b}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h4 className="label-mono text-muted">Derived metric range and paired differences (B − A)</h4>
                    <div tabIndex={0} role="region" aria-label="Scrollable sweep metric range and paired difference table" className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[680px] border-collapse text-left text-xs" data-testid="sweep-comparison-summary">
                        <thead><tr className="border-b border-line-strong"><th scope="col" className="label-mono py-2 pr-3 text-muted">Metric</th><th scope="col" className="label-mono py-2 pr-3 text-muted">A range</th><th scope="col" className="label-mono py-2 pr-3 text-muted">B range</th><th scope="col" className="label-mono py-2 pr-3 text-muted">Max |B−A|</th><th scope="col" className="label-mono py-2 text-muted">Mean |B−A|</th></tr></thead>
                        <tbody className="divide-y divide-line">
                          {sweepComparison.metricSummaries.map((item) => (
                            <tr key={item.metricId}>
                              <th scope="row" className="py-2 pr-3 font-medium text-ink-soft">{item.label} ({item.unit})</th>
                              <td className="py-2 pr-3 font-mono text-ink">{item.aRange}</td>
                              <td className="py-2 pr-3 font-mono text-ink">{item.bRange}</td>
                              <td className="py-2 pr-3 font-mono text-ink">{item.maxAbsoluteDelta}</td>
                              <td className="py-2 font-mono text-ink">{item.meanAbsoluteDelta}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {sweepComparison.metricSummaries.map((item) => <p key={item.metricId} className="mt-2 text-[11px] leading-relaxed text-muted">{item.label}: {item.note}</p>)}
                  </div>
                  <details className="rounded-sm border border-line bg-paper px-3.5 py-3">
                    <summary className="cursor-pointer text-sm font-medium text-ink">Paired point table ({sweepComparison.metricRows.length} rows)</summary>
                    <div tabIndex={0} role="region" aria-label="Scrollable paired sweep point table" className="mt-2 max-h-96 overflow-auto">
                      <table className="w-full min-w-[600px] border-collapse text-left text-xs" data-testid="sweep-comparison-points">
                        <thead><tr className="border-b border-line-strong"><th scope="col" className="label-mono py-2 pr-3 text-muted">Parameter value</th><th scope="col" className="label-mono py-2 pr-3 text-muted">Metric</th><th scope="col" className="label-mono py-2 pr-3 text-muted">A</th><th scope="col" className="label-mono py-2 pr-3 text-muted">B</th><th scope="col" className="label-mono py-2 text-muted">B − A</th></tr></thead>
                        <tbody className="divide-y divide-line">
                          {sweepComparison.metricRows.map((item, index) => (
                            <tr key={`${item.metricId}-${item.parameterValue}-${index}`}>
                              <td className="py-1.5 pr-3 font-mono text-ink">{formatDecimal(item.parameterValue, 6)}</td>
                              <td className="py-1.5 pr-3 text-ink-soft">{item.label}</td>
                              <td className="py-1.5 pr-3 font-mono text-ink">{item.a === null ? '—' : formatDecimal(item.a, 6)}</td>
                              <td className="py-1.5 pr-3 font-mono text-ink">{item.b === null ? '—' : formatDecimal(item.b, 6)}</td>
                              <td className="py-1.5 font-mono text-ink">{formatSweepDelta(item.delta)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </>
              ) : null}
            </div>
          ) : null}
        </section>
      )}
      {!pairComplete && (mode === 'experiments' ? experiments.length >= 2 : sweeps.length >= 2) ? (
        <p className="text-sm text-muted">Select two different records to view a comparison.</p>
      ) : null}
    </div>
  );
}
