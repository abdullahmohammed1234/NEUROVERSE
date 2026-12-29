import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { ExperimentSeriesChart } from '@/components/visualization/ExperimentSeriesChart';
import { APP_VERSION } from '@/config/app';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import { getExperimentAdapter } from '@/experiments/catalog';
import { getLaboratory } from '@/laboratories/registry';
import { exportExperimentJson } from '@/experiments/importExport';
import { reportFilename } from '@/experiments/report';
import { buildResearchReport, researchReportFilename } from '@/experiments/reportStudio';
import type { ExperimentProtocol } from '@/experiments/protocol';
import type { SweepRecord } from '@/experiments/sweep';
import { ReportExtrasSections } from './ReportExtrasSections';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { formatDecimal } from '@/utils/format';
import { formatDateShort } from './DiscoveryBits';

interface ExperimentReportViewProps {
  readonly experimentId: string | null;
  readonly onBackToLibrary: () => void;
  readonly onRecompute: (id: string) => void;
  /** M12 additive context. When omitted, the M5 A–G report is unchanged. */
  readonly protocol?: ExperimentProtocol | null;
  readonly comparisonExperiment?: import('@/experiments/types').ExperimentRecord | null;
  readonly relatedSweeps?: readonly SweepRecord[];
  readonly analystNotes?: string;
}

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

function display(value: unknown): string {
  if (typeof value === 'number') return formatDecimal(value, 6);
  if (Array.isArray(value)) return `[${value.map((item) => display(item)).join(', ')}]`;
  if (typeof value === 'string' || typeof value === 'boolean') return String(value);
  if (value === null || value === undefined) return 'Not available';
  return JSON.stringify(value);
}

function ReportSection({
  id,
  letter,
  title,
  children,
}: {
  readonly id: string;
  readonly letter: string;
  readonly title: string;
  readonly children: React.ReactNode;
}) {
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

function DataTable({ headers, rows }: { readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }) {
  return (
    <div tabIndex={0} role="region" aria-label="Scrollable data table" className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line-strong">
            {headers.map((header) => (
              <th key={header} scope="col" className="label-mono py-2 pr-4 text-muted">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row, rowIndex) => (
            <tr key={`${row[0] ?? 'row'}-${rowIndex}`}>
              {row.map((cell, cellIndex) => (
                <td
                  key={`${cellIndex}-${cell}`}
                  className={`py-2 pr-4 align-top leading-relaxed ${
                    cellIndex === 0 ? 'text-ink-soft' : 'break-words font-mono text-[12.5px] text-ink'
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Report and detailed record view for one saved experiment. */
export function ExperimentReportView({ experimentId, onBackToLibrary, onRecompute, protocol = null, comparisonExperiment = null, relatedSweeps = [], analystNotes = '' }: ExperimentReportViewProps) {
  const record = useExperimentLibraryStore((state) =>
    state.experiments.find((item) => item.id === experimentId),
  );
  const [generatedAt] = useState(() => new Date().toISOString());
  const [feedback, setFeedback] = useState<string | null>(null);
  const research = useMemo(
    () => (record ? buildResearchReport(record, { protocol, comparisonExperiment, sweeps: relatedSweeps, analystNotes }, generatedAt) : null),
    [record, protocol, comparisonExperiment, relatedSweeps, analystNotes, generatedAt],
  );
  const report = research?.base ?? null;

  if (!record || !report) {
    return (
      <div className="rounded-sm border border-line bg-raised px-5 py-8" data-testid="report-empty">
        <h2 className="font-display text-2xl leading-tight text-ink">No experiment selected</h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-soft">
          Reports are built only from saved experiments. Open an experiment from the library to generate its report.
        </p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={onBackToLibrary}>
          Open experiment library
        </Button>
      </div>
    );
  }

  // Only the installed adapter for this exact model version may format a
  // report. Archived records keep their stored parameters and summary verbatim.
  const adapter = report.modelAvailable ? getExperimentAdapter(record.modelId) : undefined;
  const warnings: string[] = [];
  if (record.execution.status === 'archived') {
    warnings.push(
      record.archivedReason ??
        'This imported record is archived because its model or model version is unavailable in this build. Stored results are preserved but cannot be recomputed.',
    );
  } else if (record.origin === 'imported') {
    warnings.push(
      'These are imported stored results, not results recomputed in this build. Recompute explicitly to compare the current engine output with the stored summary.',
    );
  } else if (record.origin === 'recomputed') {
    warnings.push(
      `This record was recomputed in this build at ${formatDateShort(record.execution.executedAt)}. Recomputed results are labelled separately from imported stored values.`,
    );
  }
  if (record.execution.appVersion && record.execution.appVersion !== APP_VERSION) {
    warnings.push(
      `Stored under application version ${record.execution.appVersion}; this build is ${APP_VERSION}. Reproducing a configuration does not guarantee bit-identical output across versions.`,
    );
  }
  if (record.execution.engineVersion && record.execution.engineVersion !== ENGINE_SPEC_VERSION) {
    warnings.push(
      `Stored under engine spec ${record.execution.engineVersion}; this build uses ${ENGINE_SPEC_VERSION}. The stored results were not regenerated.`,
    );
  }
  if (record.randomness === 'seeded') {
    warnings.push(
      'Seeded runs are designed to repeat on the same runtime. Bit-identical output across platforms, browsers, or engine versions is not guaranteed.',
    );
  }

  const handleExportJson = () => {
    const text = exportExperimentJson(record);
    downloadText(`${record.id}.json`, text, 'application/json');
    setFeedback(`Exported portable JSON for ${record.id}.`);
  };

  const markdown = research?.markdown ?? report.markdown;
  const handleDownloadMarkdown = () => {
    downloadText(research ? researchReportFilename(record) : reportFilename(record), markdown, 'text/markdown;charset=utf-8');
    setFeedback('Markdown report downloaded.');
  };

  const handleCopyMarkdown = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdown);
        setFeedback('Markdown report copied to the clipboard.');
      } else {
        setFeedback('Clipboard access is unavailable in this browser. Use Download Markdown instead.');
      }
    } catch {
      setFeedback('Clipboard access was blocked by the browser. Use Download Markdown instead.');
    }
  };

  const handlePrint = () => {
    setFeedback('Opening the browser print dialog. Choose “Save as PDF” to create a PDF copy of this print-friendly report.');
    if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
  };

  return (
    <div className="space-y-5" data-testid="experiment-report">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-raised px-4 py-3 print:hidden" data-print-hide>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onBackToLibrary}>
            <Icon name="arrow-left" className="h-4 w-4" />
            Library
          </Button>
          <Badge tone={record.execution.status === 'archived' ? 'warning' : record.origin === 'imported' ? 'info' : 'positive'} dot>
            {record.execution.status === 'archived'
              ? 'Archived record'
              : record.origin === 'imported'
                ? 'Imported stored results'
                : record.origin === 'recomputed'
                  ? 'Recomputed in this build'
                  : 'Executed in this build'}
          </Badge>
          {report.modelAvailable ? (
            <Button variant="ghost" size="sm" onClick={() => onRecompute(record.id)}>
              <Icon name="reset" className="h-4 w-4" />
              Recompute &amp; check summary
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportJson} data-testid="report-export-json">
            Export JSON
          </Button>
          <Button variant="secondary" size="sm" onClick={handleCopyMarkdown} data-testid="report-copy-markdown">
            Copy Markdown
          </Button>
          <Button variant="primary" size="sm" onClick={handleDownloadMarkdown} data-testid="report-download-markdown">
            Download Markdown
          </Button>
          <Button variant="accent" size="sm" onClick={handlePrint} data-testid="report-print">
            Print / Save PDF
          </Button>
        </div>
      </div>

      {feedback ? (
        <p role="status" aria-live="polite" className="text-xs leading-relaxed text-muted print:hidden" data-print-hide>
          {feedback}
        </p>
      ) : null}

      {warnings.length > 0 ? (
        <div className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-3" data-testid="report-warnings">
          <p className="label-mono text-warning">Reproducibility &amp; provenance notes</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-warning">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <article id="experiment-report-print" className="rounded-sm border border-line bg-raised px-5 py-6 sm:px-8 sm:py-8">
        <header className="border-b border-line pb-5">
          <p className="label-mono text-orange-text">NEUROVERSE · Reproducible experiment report</p>
          <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3rem)] leading-[1.03] tracking-[-0.01em] text-ink">
            {record.title}
          </h1>
          <p className="mt-3 max-w-[76ch] text-sm leading-relaxed text-ink-soft">
            Generated from a saved experiment record. This is a computational learning and exploration report, not a
            peer-reviewed research paper, and it makes no claim of scientific validation.
          </p>
          <p className="mt-2 font-mono text-[11px] text-muted">
            {report.modelName} · {record.modelId} v{record.modelVersion} · generated {formatDateShort(generatedAt)}
          </p>
        </header>

        <div className="mt-6 space-y-7">
          <ReportSection id="report-section-a" letter="A" title="Experiment identity">
            <DataTable
              headers={['Field', 'Value']}
              rows={[
                ['Title', record.title],
                ['Experiment ID', record.id],
                ['Created', record.createdAt],
                ['Last executed', record.execution.executedAt ?? 'Not available'],
                ['Last updated', record.updatedAt],
                ['Origin', record.origin],
                ['Imported at', record.importedAt ?? 'Not applicable'],
                ['Exported at', record.exportedAt ?? 'Not applicable'],
              ]}
            />
            <div className="mt-4 space-y-2 text-sm leading-relaxed text-ink-soft">
              <p>
                <span className="font-medium text-ink">Research question / hypothesis.</span>{' '}
                {record.researchQuestion}
              </p>
              <p>
                <span className="font-medium text-ink">Description.</span>{' '}
                {record.description.trim() ? record.description : 'No description was provided.'}
              </p>
            </div>
          </ReportSection>

          <ReportSection id="report-section-b" letter="B" title="Model information">
            <DataTable
              headers={['Field', 'Value']}
              rows={[
                ['Laboratory', getLaboratory(record.laboratoryId)?.name ?? record.laboratoryId],
                ['Model name', report.modelName],
                ['Model ID', record.modelId],
                ['Model version', record.modelVersion],
                ['Record schema version', String(record.schemaVersion)],
                ['Availability in this build', report.modelAvailable ? 'Available for recomputation' : 'Archived / unavailable for recomputation'],
              ]}
            />
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              <span className="font-medium text-ink">Scientific purpose.</span>{' '}
              {adapter?.description ?? 'The registered model description is unavailable in this build. The stored record remains self-describing.'}
            </p>
          </ReportSection>

          <ReportSection id="report-section-c" letter="C" title="Methods">
            <h3 className="label-mono mt-3 text-muted">Model parameters</h3>
            {adapter ? (
              <DataTable
                headers={['Parameter', 'Key', 'Value', 'Unit']}
                rows={adapter.parameters.map((spec) => [
                  spec.label,
                  spec.key,
                  display(record.parameters[spec.key]),
                  spec.unit || '—',
                ])}
              />
            ) : (
              <DataTable
                headers={['Parameter key', 'Value']}
                rows={Object.entries(record.parameters).map(([key, value]) => [key, display(value)])}
              />
            )}

            <h3 className="label-mono mt-5 text-muted">Initial conditions</h3>
            {Object.keys(record.initialConditions).length > 0 ? (
              <DataTable
                headers={['Condition', 'Value']}
                rows={Object.entries(record.initialConditions).map(([key, value]) => [key, display(value)])}
              />
            ) : (
              <p className="mt-2 text-sm text-ink-soft">No initial conditions were recorded for this model.</p>
            )}

            <h3 className="label-mono mt-5 text-muted">Numerical settings and randomness</h3>
            <DataTable
              headers={['Setting', 'Value']}
              rows={[
                ['Timestep (dt)', `${display(record.settings.dt)} ${record.settings.unit}`],
                ['Duration', `${display(record.settings.duration)} ${record.settings.unit}`],
                ['Record interval', record.settings.recordInterval === undefined ? 'Default' : display(record.settings.recordInterval)],
                ['Randomness', record.randomness],
                ['Seed stored', String(record.seed)],
                ['Seed control', adapter?.seed.parameterKey ?? 'None (deterministic or seed not a parameter)'],
                ['Step count', record.execution.stepCount === null ? 'Not available' : String(record.execution.stepCount)],
                ['Compute time', record.execution.computeTimeMs === null ? 'Not available' : `${display(record.execution.computeTimeMs)} ms`],
                ['Application version at execution', record.execution.appVersion ?? 'Not available'],
                ['Engine spec version at execution', record.execution.engineVersion ?? 'Not available'],
              ]}
            />
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              <span className="font-medium text-ink">Numerical method.</span>{' '}
              {adapter
                ? `This experiment called the existing ${adapter.modelName} engine (${adapter.modelId} v${adapter.modelVersion}). Settings are expressed in ${record.settings.unit}.`
                : 'The numerical method description is unavailable because this model version is not installed in this build.'}
            </p>
          </ReportSection>

          <ReportSection id="report-section-d" letter="D" title="Results">
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Observation section: every value and chart below comes from the stored experiment record. Nothing here is re-simulated or estimated for the report.
            </p>
            {report.metrics.length > 0 ? (
              <>
                <h3 className="label-mono mt-4 text-muted">Actual output metrics</h3>
                <dl className="mt-2 grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
                  {report.metrics.map((metric) => (
                    <div key={metric.label} className="bg-raised px-3.5 py-3">
                      <dt className="label-mono text-muted">{metric.label}</dt>
                      <dd className="mt-1.5 break-words font-mono text-base leading-snug text-ink">{metric.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                No summary metric formatter is available for this record in this build. The stored summary JSON is preserved in the JSON export.
              </p>
            )}

            <h3 className="label-mono mt-5 text-muted">Actual charts and stored output data</h3>
            {record.output === null ? (
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">No compact output series were stored for this experiment.</p>
            ) : report.charts.length > 0 ? (
              <div className="mt-3 grid gap-4 xl:grid-cols-2">
                {report.charts.map((series, index) => (
                  <FigureFrame
                    key={`${series.label}-${index}`}
                    figureId={`Fig. R-${String(index + 1).padStart(2, '0')}`}
                    title={series.label}
                    aside={<Badge tone="info">{series.points.length} stored points</Badge>}
                    caption={`${series.yLabel} against ${series.xLabel}. ${series.note ?? 'Actual stored output, downsampled for display where needed; not resimulated for this report.'}`}
                  >
                    <ExperimentSeriesChart series={series} compact />
                  </FigureFrame>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                Stored output is present, but no chart formatter is available for this model in this build.
              </p>
            )}

            <details className="mt-5 rounded-sm border border-line bg-paper px-3.5 py-3">
              <summary className="cursor-pointer text-sm font-medium text-ink">Stored result summary (JSON)</summary>
              <pre
                tabIndex={0}
                role="region"
                aria-label="Scrollable stored result summary JSON"
                className="mt-2 max-h-72 overflow-auto font-mono text-[11px] leading-relaxed text-ink-soft"
              >
                {JSON.stringify(record.summary, null, 2)}
              </pre>
            </details>
          </ReportSection>

          <ReportSection id="report-section-e" letter="E" title="Interpretation">
            <p className="mt-2 rounded-sm border border-line bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
              <span className="font-medium text-ink">Observation vs interpretation.</span> Section D reports stored numerical
              outputs. The statements below interpret those values through the implemented model. They do not establish
              facts about the biological system, any person, or any clinical condition.
            </p>
            <ul className="mt-3 space-y-2.5">
              {report.interpretation.map((statement) => (
                <li key={statement} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {statement}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              <a
                href={`/labs/neuroguide?model=${record.modelId}`}
                className="link-editorial text-jade-text"
              >
                Read the NEUROGUIDE model note for {report.modelName}
              </a>{' '}
              (in-app route).
            </p>
          </ReportSection>

          <ReportSection id="report-section-f" letter="F" title="Limitations">
            <ul className="mt-3 space-y-2">
              {record.limitations.map((limitation) => (
                <li key={limitation} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {limitation}
                </li>
              ))}
              <li className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                This report is a computational learning artifact, not a peer-reviewed paper, and makes no claim of scientific validation. It must not be used for medical, diagnostic, or treatment decisions.
              </li>
              {record.execution.status === 'archived' ? (
                <li className="border-l-2 border-warning pl-3 text-sm leading-relaxed text-warning">
                  Archived record: the model version is unavailable in this build, so stored results cannot be reproduced here.
                </li>
              ) : null}
              <li className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                Seeded configurations are designed to repeat on the same runtime; bit-identical output across platforms, browsers, or engine versions is not guaranteed.
              </li>
            </ul>
          </ReportSection>

          <ReportSection id="report-section-g" letter="G" title="References">
            {report.references.length > 0 ? (
              <ol className="mt-3 space-y-3">
                {report.references.map((reference, index) => (
                  <li key={reference.id} className="grid grid-cols-[1.75rem_1fr] gap-x-1 text-sm leading-relaxed text-ink-soft">
                    <span className="label-mono pt-1 text-muted" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {reference.authors} ({reference.year}). {reference.title}. {reference.source}.{' '}
                      <span className="text-xs text-muted">[{reference.kind}]</span>
                      {reference.doi ? (
                        <>
                          {' '}
                          <a
                            href={`https://doi.org/${reference.doi}`}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="link-editorial font-mono text-xs text-jade-text"
                          >
                            doi:{reference.doi}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        </>
                      ) : null}
                      {reference.url ? (
                        <>
                          {' '}
                          <a href={reference.url} target="_blank" rel="noreferrer noopener" className="link-editorial font-mono text-xs text-jade-text">
                            {reference.url}
                          </a>
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">No verified references are attached to this experiment record.</p>
            )}
            {report.missingReferences.length > 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-warning">
                Unresolved reference IDs (not shown as verified sources): {report.missingReferences.join(', ')}.
              </p>
            ) : null}
          </ReportSection>
          <ReportExtrasSections research={research} />
        </div>

        <footer className="mt-8 border-t border-line pt-4 text-xs leading-relaxed text-muted">
          Generated {formatDateShort(generatedAt)} by NEUROVERSE. Model documentation is available in NEUROGUIDE and the repository
          <code className="ml-1">docs/science/</code> directory. Verify reproducibility with the exported JSON file.
        </footer>
      </article>
    </div>
  );
}
