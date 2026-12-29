import { originLabel, statusLabel } from '@/experiments/report';
import type { ResearchReport } from '@/experiments/reportStudio';
import { formatDecimal } from '@/utils/format';

function display(value: unknown): string {
  if (typeof value === 'number') return formatDecimal(value, 6);
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (value === null || value === undefined) return '—';
  return JSON.stringify(value);
}

function Section({ id, letter, title, children }: { readonly id: string; readonly letter: string; readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-line pt-5">
      <h2 id={id} className="font-display text-2xl leading-tight text-ink">
        <span className="mr-2 text-orange-text">{letter}.</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Table({ headers, rows }: { readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }) {
  return (
    <div tabIndex={0} role="region" aria-label="Scrollable table" className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[460px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line-strong">
            {headers.map((header) => <th key={header} scope="col" className="label-mono py-2 pr-4 text-muted">{header}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, index) => (
            <tr key={`${row[0] ?? 'row'}-${index}`}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className={`py-2 pr-4 align-top leading-relaxed ${cellIndex === 0 ? 'text-ink-soft' : 'break-words font-mono text-[12.5px] text-ink'}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** M12 additive report sections H–K. Rendered only when context exists. */
export function ReportExtrasSections({ research }: { readonly research: ResearchReport | null }) {
  if (!research) return null;
  const { protocol, comparison, comparisonResult, sweeps, sweepComparison, analystNotes } = research;
  if (!protocol && !comparison && sweeps.length === 0 && !analystNotes) return null;
  return (
    <>
      {protocol ? (
        <Section id="report-section-h" letter="H" title="Research protocol">
          <p className="mt-2 rounded-sm border border-line bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
            Planning document stored separately from the experiment record. It states the question, hypothesis, plan, and seed policy; it is not evidence that the hypothesis is true.
          </p>
          <Table
            headers={['Field', 'Value']}
            rows={[
              ['Protocol ID', `${protocol.id} · schema ${protocol.schemaVersion}`],
              ['Title', protocol.title],
              ['Research question', protocol.researchQuestion],
              ['Hypothesis', protocol.hypothesis],
              ['Scientific background', protocol.background || 'Not recorded'],
              ['Independent variable', `${protocol.independentVariable.label} (${protocol.independentVariable.key}), ${protocol.independentVariable.min}–${protocol.independentVariable.max} ${protocol.independentVariable.unit}; planned ${protocol.independentVariable.plannedValue}`],
              ['Dependent variable / metric', protocol.dependentVariable],
              ['Seed policy', protocol.seedPolicy.description],
              ['Planned analysis', protocol.plannedAnalysis],
              ['Created', protocol.createdAt],
            ]}
          />
          <h3 className="label-mono mt-4 text-muted">Controlled variables</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
            {protocol.controlledVariables.map((item) => <li key={item}>{item}</li>)}
            {protocol.controlledNotes ? <li>Additional controls: {protocol.controlledNotes}</li> : null}
          </ul>
          <h3 className="label-mono mt-4 text-muted">Expected limitations</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
            {protocol.expectedLimitations.length > 0
              ? protocol.expectedLimitations.map((item) => <li key={item}>{item}</li>)
              : <li>None recorded.</li>}
          </ul>
        </Section>
      ) : null}

      {comparison && comparisonResult ? (
        <Section id="report-section-i" letter="I" title="Comparison and derived statistics">
          <p className="mt-2 rounded-sm border border-line bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">Derived section.</span> Deltas and summaries below are computed from two stored records. They are not new model runs, not significance tests, and not evidence of a biological effect.
          </p>
          <Table
            headers={['Field', 'Value']}
            rows={[
              ['Record A', `${research.base.record.title} (${research.base.record.id})`],
              ['Origin / status A', `${originLabel(research.base.record)} · ${statusLabel(research.base.record)}`],
              ['Record B', `${comparison.title} (${comparison.id})`],
              ['Origin / status B', `${originLabel(comparison)} · ${statusLabel(comparison)}`],
              ['Compatibility', comparisonResult.badge],
              ['Reason', comparisonResult.reason ?? 'Compatible; see derived tables below.'],
            ]}
          />
          {comparisonResult.comparable ? (
            <>
              <h3 className="label-mono mt-4 text-muted">Differing configuration</h3>
              {comparisonResult.differingConfig.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">No configuration differences were found.</p>
              ) : (
                <Table headers={['Field', 'A', 'B']} rows={comparisonResult.differingConfig.map((item) => [item.label, item.a, item.b])} />
              )}
              <h3 className="label-mono mt-4 text-muted">Actual stored metrics (observation)</h3>
              <Table headers={['Metric', 'A', 'B']} rows={comparisonResult.metricRows.map((item) => [item.label, item.a, item.b])} />
              <h3 className="label-mono mt-4 text-muted">Derived numeric deltas (B − A)</h3>
              {comparisonResult.metricDeltas.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">No shared finite numeric summary fields were available.</p>
              ) : (
                <Table headers={['Summary field', 'B − A (derived)']} rows={comparisonResult.metricDeltas.map((item) => [item.label, item.delta])} />
              )}
              <h3 className="label-mono mt-4 text-muted">Stored series differences (derived from compact stored points)</h3>
              {comparisonResult.seriesRows.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">No matching stored chart series were available.</p>
              ) : (
                <Table headers={['Series', 'A', 'B', 'Difference']} rows={comparisonResult.seriesRows.map((item) => [item.label, item.aDescription, item.bDescription, item.difference])} />
              )}
            </>
          ) : null}
        </Section>
      ) : null}

      {sweeps.length > 0 ? (
        <Section id="report-section-j" letter="J" title="Related parameter sweeps">
          <p className="mt-2 rounded-sm border border-line bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
            Stored sweeps from the separate <code>neuroverse.sweeps</code> library (schema 1). Sweep metrics and sensitivity values are stored engine output; sweep comparisons are derived statistics.
          </p>
          {sweeps.map((sweep) => (
            <div key={sweep.id} className="mt-4">
              <h3 className="font-display text-xl leading-tight text-ink">{sweep.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {sweep.id} · {sweep.modelId} v{sweep.modelVersion} · parameter {sweep.sweepParameter.key} · {sweep.range.min}–{sweep.range.max} · {sweep.points.length} points · seed {sweep.seedPolicy.mode} (base {sweep.seedPolicy.baseSeed}) · origin {sweep.origin} · {sweep.execution.appVersion}
              </p>
              <Table
                headers={['#', 'Parameter', 'Seed used', 'Status', 'Metrics']}
                rows={sweep.points.map((point) => [
                  String(point.index + 1),
                  display(point.parameterValue),
                  point.seedUsed === null ? 'not consumed' : String(point.seedUsed),
                  point.status,
                  Object.entries(point.metrics).map(([key, value]) => `${key}=${value === null ? '—' : display(value)}`).join(' · ') || '—',
                ])}
              />
            </div>
          ))}
          {sweepComparison ? (
            <div className="mt-5">
              <h3 className="label-mono text-muted">Sweep comparison (derived)</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                {sweepComparison.badge}{sweepComparison.reason ? ` — ${sweepComparison.reason}` : ''}
              </p>
              {sweepComparison.warnings.length > 0 ? (
                <div className="mt-2 rounded-sm border border-warning/40 bg-warning-wash px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft" data-testid="report-sweep-warnings">
                  <p className="font-medium text-ink">Provenance and comparability warnings</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {sweepComparison.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </div>
              ) : null}
              {sweepComparison.comparable ? (
                <Table
                  headers={['Metric', 'A range', 'B range', 'Max |B−A|', 'Mean |B−A|']}
                  rows={sweepComparison.metricSummaries.map((item) => [item.label, item.aRange, item.bRange, item.maxAbsoluteDelta, item.meanAbsoluteDelta])}
                />
              ) : null}
            </div>
          ) : null}
        </Section>
      ) : null}

      {analystNotes ? (
        <Section id="report-section-k" letter="K" title="Analyst notes (interpretation, not observation)">
          <p className="mt-2 rounded-sm border border-orange/40 bg-orange-wash px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
            User-entered interpretation. These statements are not computed model output and were not validated by NEUROVERSE.
          </p>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{analystNotes}</p>
        </Section>
      ) : null}
    </>
  );
}
