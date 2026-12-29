import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { compareExperiments } from '@/experiments/compare';
import { compareSweeps } from '@/experiments/sweepCompare';
import {
  buildResearchReport,
  exportResearchReportJson,
  researchReportFilename,
} from '@/experiments/reportStudio';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { useProtocolStore } from '@/stores/protocolStore';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';
import { ExperimentReportView } from './ExperimentReportView';

interface ReportStudioProps {
  readonly onBackToLibrary: () => void;
  readonly onRecompute: (id: string) => void;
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

export function ReportStudio({ onBackToLibrary, onRecompute }: ReportStudioProps) {
  const experiments = useExperimentLibraryStore((state) => state.experiments);
  const protocols = useProtocolStore((state) => state.protocols);
  const sweeps = useSweepLibraryStore((state) => state.sweeps);
  const [experimentId, setExperimentId] = useState(experiments[0]?.id ?? '');
  const [protocolId, setProtocolId] = useState('');
  const [comparisonId, setComparisonId] = useState('');
  const [selectedSweepIds, setSelectedSweepIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const record = experiments.find((item) => item.id === experimentId) ?? null;
  const protocol = protocols.find((item) => item.id === protocolId) ?? null;
  const comparison = experiments.find((item) => item.id === comparisonId) ?? null;
  const recordSweeps = sweeps.filter((item) => selectedSweepIds.includes(item.id) && item.modelId === record?.modelId && item.modelVersion === record?.modelVersion);
  const matchingProtocols = record ? protocols.filter((item) => item.modelId === record.modelId && item.modelVersion === record.modelVersion) : [];
  const matchingComparisons = record ? experiments.filter((item) => item.id !== record.id) : [];
  const matchingSweeps = record ? sweeps.filter((item) => item.modelId === record.modelId && item.modelVersion === record.modelVersion) : [];

  const report = useMemo(
    () =>
      record
        ? buildResearchReport(record, {
            protocol,
            comparisonExperiment: comparison,
            sweeps: recordSweeps,
            analystNotes: notes,
          })
        : null,
    [record, protocol, comparison, recordSweeps, notes],
  );

  const compatibility = record && comparison ? compareExperiments(record, comparison) : null;
  const sweepCompatibility = recordSweeps.length >= 2 ? compareSweeps(recordSweeps[0]!, recordSweeps[1]!) : null;

  const toggleSweep = (id: string) => {
    setSelectedSweepIds((previous) => {
      if (previous.includes(id)) return previous.filter((item) => item !== id);
      if (previous.length >= 2) return [previous[1]!, id];
      return [...previous, id];
    });
  };

  if (experiments.length === 0) {
    return (
      <div className="rounded-sm border border-line bg-raised px-5 py-8" data-testid="report-studio-empty">
        <p className="label-mono text-orange-text">RESEARCH REPORT STUDIO · M12</p>
        <h2 className="mt-2 font-display text-3xl leading-tight text-ink">No saved experiment to report yet</h2>
        <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
          Save an experiment in DISCOVERY Studio first. The report studio extends the existing A–G report with an
          optional protocol, comparison, sweeps, and analyst notes. It never creates results without stored records.
        </p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={onBackToLibrary}>Open experiment library</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="report-studio">
      <header className="border-b border-line pb-5 print:hidden" data-print-hide>
        <p className="label-mono text-orange-text">RESEARCH REPORT STUDIO · M12 · Structured research documentation</p>
        <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.85rem)] leading-[1.04] tracking-[-0.015em] text-ink">
          Research Report Studio
        </h2>
        <p className="mt-2 max-w-[74ch] text-sm leading-relaxed text-ink-soft">
          Extend an existing M5 A–G report with a research protocol, compatible comparison, related parameter sweeps,
          and analyst notes. The report keeps original computed, imported, recomputed, and derived values distinct.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="info" dot>Stored values only</Badge>
          <Badge tone="neutral">No re-execution</Badge>
          <Badge tone="neutral">Not peer-reviewed</Badge>
        </div>
      </header>

      <section aria-labelledby="report-studio-context-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5 print:hidden" data-print-hide>
        <h3 id="report-studio-context-heading" className="font-display text-2xl leading-tight text-ink">Report context</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="report-studio-experiment" className="label-mono block text-muted">Experiment (required)</label>
            <select id="report-studio-experiment" value={experimentId} onChange={(event) => { setExperimentId(event.target.value); setProtocolId(''); setComparisonId(''); setSelectedSweepIds([]); setFeedback(null); }} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink">
              <option value="">Select a saved experiment</option>
              {experiments.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.modelId} v{item.modelVersion} · {item.origin}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="report-studio-protocol" className="label-mono block text-muted">Research protocol (optional)</label>
            <select id="report-studio-protocol" value={protocolId} onChange={(event) => { setProtocolId(event.target.value); setFeedback(null); }} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink" disabled={!record}>
              <option value="">None attached</option>
              {matchingProtocols.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.id}</option>)}
            </select>
            <p className="mt-1 text-[11px] leading-snug text-muted">Only protocols for the same model and version are offered.</p>
          </div>
          <div>
            <label htmlFor="report-studio-comparison" className="label-mono block text-muted">Comparison experiment (optional)</label>
            <select id="report-studio-comparison" value={comparisonId} onChange={(event) => { setComparisonId(event.target.value); setFeedback(null); }} className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink" disabled={!record}>
              <option value="">None attached</option>
              {matchingComparisons.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.modelId} v{item.modelVersion}</option>)}
            </select>
            <p className="mt-1 text-[11px] leading-snug text-muted">Incompatible pairs are listed as refused with an explanation in Section I, never forced into a table.</p>
          </div>
        </div>

        {compatibility && !compatibility.comparable ? (
          <p role="status" className="mt-3 rounded-sm border border-warning/40 bg-warning-wash px-3 py-2 text-xs leading-relaxed text-warning" data-testid="report-studio-incompatible">
            {compatibility.reason}
          </p>
        ) : null}
        {compatibility?.comparable ? (
          <p role="status" className="mt-3 rounded-sm border border-positive/40 bg-positive-wash px-3 py-2 text-xs leading-relaxed text-positive" data-testid="report-studio-compatible">
            Compatible comparison: {compatibility.badge}. Deltas will be labelled derived statistics.
          </p>
        ) : null}

        <div className="mt-4">
          <p className="label-mono text-muted">Related parameter sweeps (optional, maximum two, same model and version)</p>
          {matchingSweeps.length === 0 ? (
            <p className="mt-1 text-xs text-muted">No saved sweeps match this report model.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {matchingSweeps.map((sweep) => (
                <li key={sweep.id}>
                  <label className="flex items-start gap-2 text-sm text-ink-soft">
                    <input type="checkbox" checked={selectedSweepIds.includes(sweep.id)} onChange={() => toggleSweep(sweep.id)} className="mt-1 h-4 w-4 accent-[var(--jade)]" />
                    <span>{sweep.title} · {sweep.sweepParameter.key} · {sweep.points.length} points · {sweep.origin}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {sweepCompatibility && !sweepCompatibility.comparable ? (
            <p className="mt-2 text-xs leading-relaxed text-warning">Two selected sweeps will not be compared directly: {sweepCompatibility.reason}</p>
          ) : null}
        </div>

        <div className="mt-4">
          <label htmlFor="report-studio-notes" className="label-mono block text-muted">Analyst notes (optional · interpretation, not observation)</label>
          <textarea id="report-studio-notes" rows={2} maxLength={5000} value={notes} onChange={(event) => { setNotes(event.target.value); setFeedback(null); }} className="mt-1.5 w-full rounded-sm border border-line bg-paper px-3 py-2 text-sm text-ink" placeholder="Notes are placed in a separate labelled interpretation section, not mixed with computed results." />
        </div>

        {report && record ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => { downloadText(researchReportFilename(record), report.markdown, 'text/markdown;charset=utf-8'); setFeedback('Extended research Markdown downloaded.'); }} data-testid="research-report-download">
              <Icon name="document" className="h-4 w-4" /> Download Markdown
            </Button>
            <Button variant="secondary" size="sm" onClick={() => { downloadText(`${record.id}.research-report.json`, exportResearchReportJson(report), 'application/json'); setFeedback('Extended research JSON exported. It contains stored records and derived sections, not new model runs.'); }} data-testid="research-report-export-json">
              Export JSON
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) { void navigator.clipboard.writeText(report.markdown).then(() => setFeedback('Extended research Markdown copied.'), () => setFeedback('Clipboard access was blocked. Use Download Markdown instead.')); } else setFeedback('Clipboard access is unavailable. Use Download Markdown instead.'); }}>
              Copy Markdown
            </Button>
            <span className="self-center text-xs text-muted">{report.markdown.length.toLocaleString('en-US')} Markdown characters · base A–G plus optional sections H–K</span>
          </div>
        ) : null}
        {feedback ? <p role="status" aria-live="polite" data-testid="report-studio-feedback" className="mt-3 text-xs leading-relaxed text-muted">{feedback}</p> : null}
      </section>

      {record ? (
        <>
          {report && report.protocol ? (
            <section className="rounded-sm border border-line bg-raised px-4 py-4 print:hidden" data-print-hide>
              <h3 className="font-display text-xl leading-tight text-ink">Section H · Protocol attached</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{report.protocol.title} · {report.protocol.id} · planning document; not evidence that the hypothesis is true.</p>
            </section>
          ) : null}
          {report && report.comparison && report.comparisonResult ? (
            <section className="rounded-sm border border-line bg-raised px-4 py-4 print:hidden" data-print-hide>
              <h3 className="font-display text-xl leading-tight text-ink">Section I · Comparison attached</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{report.comparisonResult.badge}. {report.comparisonResult.comparable ? 'Derived deltas and stored series differences appear in the report.' : report.comparisonResult.reason}</p>
            </section>
          ) : null}
          {report && report.sweeps.length > 0 ? (
            <section className="rounded-sm border border-line bg-raised px-4 py-4 print:hidden" data-print-hide>
              <h3 className="font-display text-xl leading-tight text-ink">Sections J–K · Sweeps and notes attached</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{report.sweeps.length} sweep record(s) attached{report.analystNotes ? ' · analyst notes included as interpretation' : ''}.</p>
            </section>
          ) : null}
          <ExperimentReportView
            experimentId={record.id}
            onBackToLibrary={onBackToLibrary}
            onRecompute={onRecompute}
            protocol={protocol}
            comparisonExperiment={comparison}
            relatedSweeps={recordSweeps}
            analystNotes={notes}
          />
        </>
      ) : null}
    </div>
  );
}
