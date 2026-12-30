import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { APP_VERSION } from '@/config/app';
import { getExperimentAdapter, recomputeExperiment } from '@/experiments/catalog';
import type { SimulationParameterValue } from '@/engine/core';
import type { ExperimentDraft, ExperimentRecord } from '@/experiments/types';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { cn } from '@/utils/cn';
import { ExperimentLibrary } from './ExperimentLibrary';
import { ExperimentReportView } from './ExperimentReportView';
import { ExperimentStudio, type StudioInitial } from './ExperimentStudio';
import { ParameterLab } from './ParameterLab';
import { ExperimentDesigner } from './ExperimentDesigner';
import { ComparisonStudio } from './ComparisonStudio';
import { ReportStudio } from './ReportStudio';
import { NeuroChallengesWorkspace } from '@/laboratories/challenges/NeuroChallengesWorkspace';
import { ResearchPackages } from './ResearchPackages';
import { useResearchPackageStore } from '@/stores/researchPackageStore';

type DiscoveryTab =
  | 'studio'
  | 'designer'
  | 'parameter'
  | 'challenges'
  | 'library'
  | 'compare'
  | 'report-studio'
  | 'packages'
  | 'report';

function draftFromRecord(record: ExperimentRecord): ExperimentDraft | null {
  const adapter = getExperimentAdapter(record.modelId);
  if (!adapter || record.execution.status === 'archived') return null;
  const initialKey = adapter.initialCondition?.key;
  const rawInitial = initialKey ? record.initialConditions[initialKey] : null;
  return {
    title: `${record.title} (copy)`,
    researchQuestion: record.researchQuestion,
    description: record.description,
    modelId: record.modelId,
    parameters: JSON.parse(JSON.stringify(record.parameters)) as Record<string, SimulationParameterValue>,
    settings: { ...record.settings },
    initialCondition: typeof rawInitial === 'number' && Number.isFinite(rawInitial) ? rawInitial : adapter.defaultInitialValue(record.parameters),
  };
}

/**
 * DISCOVERY — Experiment Studio.
 *
 * Organises research experiments around the existing model engines: creation
 * and configuration, actual execution, a local library, compatible
 * comparisons, portable JSON export/import, explicit recomputation, and
 * reproducible reports. NEUROSCAPE is not offered because it is an anatomy
 * explorer, not a registered computational model.
 */
export function DiscoveryWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: DiscoveryTab =
    tabParam === 'library' ||
    tabParam === 'report' ||
    tabParam === 'parameter' ||
    tabParam === 'challenges' ||
    tabParam === 'designer' ||
    tabParam === 'compare' ||
    tabParam === 'report-studio' ||
    tabParam === 'packages'
      ? tabParam
      : 'studio';
  const experimentId = searchParams.get('experiment');
  const libraryCount = useExperimentLibraryStore((state) => state.experiments.length);
  const packageCount = useResearchPackageStore((state) => state.packages.length);
  const replaceExperiment = useExperimentLibraryStore((state) => state.replaceExperiment);

  const [studioInitial, setStudioInitial] = useState<StudioInitial | null>(null);
  const [duplicateCounter, setDuplicateCounter] = useState(0);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const goTo = (next: DiscoveryTab, id: string | null = null) => {
    const params = new URLSearchParams();
    if (next !== 'studio') params.set('tab', next);
    if (next === 'report' && id) params.set('experiment', id);
    setSearchParams(params);
  };

  const openReport = (id: string) => {
    setReportNotice(null);
    goTo('report', id);
  };

  const handleDuplicate = (record: ExperimentRecord) => {
    const draft = draftFromRecord(record);
    if (!draft) return;
    setDuplicateCounter((count) => count + 1);
    setStudioInitial({ key: duplicateCounter + 1, draft, sourceTitle: record.title });
    setReportNotice(null);
    goTo('studio');
  };

  const handleProtocolUse = (draft: ExperimentDraft, sourceTitle: string) => {
    setDuplicateCounter((count) => count + 1);
    setStudioInitial({ key: duplicateCounter + 1, draft, sourceTitle });
    setReportNotice(null);
    goTo('studio');
  };

  const handleReportRecompute = (id: string) => {
    const record = useExperimentLibraryStore.getState().experiments.find((item) => item.id === id);
    if (!record) return;
    if (!getExperimentAdapter(record.modelId) || record.execution.status === 'archived') {
      setReportNotice('This record is archived; its model version is unavailable, so it cannot be recomputed in this build.');
      return;
    }
    try {
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const computedAt = new Date().toISOString();
      const result = recomputeExperiment(record, computedAt, 0, APP_VERSION);
      const computeTimeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started) * 100) / 100;
      replaceExperiment({
        ...result.record,
        id: record.id,
        execution: { ...result.record.execution, computeTimeMs },
      });
      setReportNotice(
        [
          result.matchesStoredSummary
            ? 'Recomputed in this build: the new summary agrees with the stored summary within tolerance on this runtime.'
            : 'Recomputed in this build: the new summary differs from the stored summary. The configuration was reproduced, but the recomputed output does not match the stored numbers.',
          ...result.warnings,
        ].join(' '),
      );
    } catch (error) {
      setReportNotice(error instanceof Error ? error.message : 'Recomputation failed.');
    }
  };

  const tabButton = (id: DiscoveryTab, label: string, extra?: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={tab === id}
      onClick={() => goTo(id, id === 'report' ? experimentId : null)}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-sm border px-4 text-sm font-medium transition-colors',
        tab === id
          ? 'border-ink bg-ink text-paper'
          : 'border-line bg-raised text-ink-soft hover:border-line-strong hover:text-ink',
      )}
    >
      {label}
      {extra ? (
        <span aria-hidden="true" className={cn('font-mono text-[10px]', tab === id ? 'text-paper/80' : 'text-muted')}>{extra}</span>
      ) : null}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10" data-testid="discovery-workspace">
      <header className="border-b border-line pb-6 print:hidden" data-print-hide>
        <p className="label-mono text-orange-text">NEUROVERSE · DISCOVERY · M5–M12 · Research methods &amp; reproducibility</p>
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[52rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
              Experiment Studio
            </h1>
            <p className="mt-3 max-w-[70ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Move from a research question to a reproducible simulation. DISCOVERY configures the ten registered models through their actual parameter schemas, executes the existing engines, and saves actual results with provenance. Studio, Library, and Report keep the M5 workflow; the Research tools row adds M6 Parameter Lab sweeps and two-parameter grids, M9 NeuroChallenges, M10 Experiment Designer protocols, M11 Comparison Studio for experiments and sweeps, M12 Research Report Studio, and reproducible research packages for experiments, Signal Lab configurations, and circuit configurations. NEUROSCAPE is an anatomy explorer, not a runnable model, so it is not listed here.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>Available · M5</Badge>
              <Badge tone="neutral">M6–M12 research tools</Badge>
              <Badge tone="neutral">10 registered models</Badge>
              <Badge tone="neutral">Local to this browser</Badge>
            </div>
            <p className="max-w-[40ch] text-xs leading-relaxed text-muted lg:text-right">
              Experiment library: up to 24 saved records in <code>neuroverse.experiments</code>; sweeps use a separate <code>neuroverse.sweeps</code> library (schema 1, up to 24), protocols use <code>neuroverse.protocols</code> (schema 1, up to 24), and research packages use <code>neuroverse.research-packages</code> (schema 1, up to 16). Per-lab run history (12 per model, 36 total) is unchanged.{' '}
              <Link to="/labs/neuroguide?lab=discovery" className="link-editorial text-jade-text">
                Read the DISCOVERY guide in NEUROGUIDE
              </Link>
              .
            </p>
          </div>
        </div>

        <nav aria-label="DISCOVERY sections" className="mt-6 flex flex-wrap items-center gap-2">
          {tabButton('studio', 'Studio')}
          {tabButton('library', 'Library', String(libraryCount))}
          {tabButton('report', 'Report', experimentId ? '1' : undefined)}
          <span className="ml-auto hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted sm:inline-flex">
            <Icon name="flask" className="h-3.5 w-3.5" />
            Simulated, reproducible, not peer-reviewed
          </span>
        </nav>
        <nav aria-label="DISCOVERY research tools" className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="label-mono mr-1 text-muted">Research tools</span>
          {tabButton('designer', 'Designer')}
          {tabButton('parameter', 'Parameter Lab')}
          {tabButton('compare', 'Compare')}
          {tabButton('challenges', 'Challenges')}
          {tabButton('report-studio', 'Report Studio')}
          {tabButton('packages', 'Packages', packageCount > 0 ? String(packageCount) : undefined)}
        </nav>
      </header>

      <div className="mt-6">
        {tab === 'studio' ? (
          <ExperimentStudio
            initial={studioInitial}
            onOpenReport={openReport}
            onOpenLibrary={() => goTo('library')}
          />
        ) : null}

        {tab === 'designer' ? <ExperimentDesigner onUseInStudio={handleProtocolUse} /> : null}

        {tab === 'parameter' ? <ParameterLab /> : null}

        {tab === 'challenges' ? <NeuroChallengesWorkspace embedded /> : null}

        {tab === 'compare' ? <ComparisonStudio /> : null}

        {tab === 'report-studio' ? (
          <ReportStudio onBackToLibrary={() => goTo('library')} onRecompute={handleReportRecompute} />
        ) : null}

        {tab === 'packages' ? <ResearchPackages /> : null}

        {tab === 'library' ? (
          <ExperimentLibrary
            onOpenReport={openReport}
            onDuplicateConfig={handleDuplicate}
            onGoStudio={() => goTo('studio')}
          />
        ) : null}

        {tab === 'report' ? (
          <div className="space-y-4">
            {reportNotice ? (
              <p role="status" aria-live="polite" data-testid="report-recompute-notice" className="rounded-sm border border-line bg-raised px-4 py-3 text-xs leading-relaxed text-ink-soft print:hidden" data-print-hide>
                {reportNotice}
              </p>
            ) : null}
            <ExperimentReportView
              experimentId={experimentId}
              onBackToLibrary={() => goTo('library')}
              onRecompute={handleReportRecompute}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
