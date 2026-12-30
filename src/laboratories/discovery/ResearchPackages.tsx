import { useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ENGINE_SPEC_VERSION } from '@/engine/core';
import type { ExperimentRecord } from '@/experiments/types';
import {
  MAX_RESEARCH_PACKAGE_CHARS,
  MAX_SAVED_RESEARCH_PACKAGES,
  ORIGIN_LABELS,
  canRecomputeResearchPackage,
  createExperimentResearchPackage,
  exportResearchPackageJson,
  parseResearchPackageImport,
  recomputeResearchPackage,
  researchPackageFilename,
  type ResearchPackage,
  type ResearchPackageOrigin,
} from '@/experiments/researchPackage';
import { useAlertDialogFocus } from '@/hooks/useAlertDialogFocus';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { useResearchPackageStore } from '@/stores/researchPackageStore';
import { formatDecimal } from '@/utils/format';
import { formatDateShort } from './DiscoveryBits';

function originTone(origin: ResearchPackageOrigin): 'positive' | 'info' | 'warning' | 'neutral' {
  if (origin === 'original') return 'positive';
  if (origin === 'recomputed') return 'positive';
  if (origin === 'imported') return 'info';
  return 'warning';
}

function subjectLabel(pkg: ResearchPackage): string {
  if (pkg.subject.kind === 'experiment') return 'Experiment';
  if (pkg.subject.kind === 'signal-lab') return 'Signal Lab · synthetic multichannel';
  return 'Circuit builder';
}

function subjectModelLine(pkg: ResearchPackage): string {
  if (pkg.subject.kind === 'experiment') {
    const record = pkg.subject.experiment;
    return `${record.modelId} v${record.modelVersion} · ${record.execution.status}`;
  }
  if (pkg.subject.kind === 'signal-lab') {
    const summary = pkg.subject.output.summary;
    return `${summary.channels.length} synthetic channels · ${summary.sampleRateHz} Hz · ${summary.durationS} s`;
  }
  const summary = pkg.subject.output.summary;
  return `${summary.nodeCount} populations · ${summary.edgeCount} connections · ${summary.durationMs} ms`;
}

function downloadText(filename: string, text: string, mime: string): boolean {
  try {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

function experimentMetricRows(record: ExperimentRecord): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  for (const [key, value] of Object.entries(record.summary)) {
    if (rows.length >= 8) break;
    if (typeof value === 'number' && Number.isFinite(value)) {
      rows.push({ label: key, value: formatDecimal(value, 5) });
    } else if (typeof value === 'boolean' || typeof value === 'string') {
      rows.push({ label: key, value: String(value) });
    }
  }
  return rows;
}

function isArchivedExperiment(record: ExperimentRecord): boolean {
  return record.execution.status === 'archived';
}

export function ResearchPackages() {
  const packages = useResearchPackageStore((state) => state.packages);
  const addPackage = useResearchPackageStore((state) => state.addPackage);
  const replacePackage = useResearchPackageStore((state) => state.replacePackage);
  const removePackage = useResearchPackageStore((state) => state.removePackage);
  const experiments = useExperimentLibraryStore((state) => state.experiments);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedExperimentId, setSelectedExperimentId] = useState<string>('');
  const [packageTitle, setPackageTitle] = useState('');
  const [packageQuestion, setPackageQuestion] = useState('');
  const [packageHypothesis, setPackageHypothesis] = useState('');
  const [feedback, setFeedback] = useState(
    'Create a package from a saved experiment, import a portable package file, or select a package to inspect it. Nothing is executed automatically.',
  );
  const [actionErrors, setActionErrors] = useState<string[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importNotesByPackage, setImportNotesByPackage] = useState<Record<string, string[]>>({});
  const [recomputeErrors, setRecomputeErrors] = useState<string[]>([]);
  const [isRecomputing, setIsRecomputing] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deleteDialogRef = useAlertDialogFocus(pendingDeleteId !== null, () => setPendingDeleteId(null));

  const selectedPackage = useMemo(
    () => packages.find((pkg) => pkg.packageId === selectedId) ?? null,
    [packages, selectedId],
  );
  const selectedExperiment = useMemo(
    () => experiments.find((record) => record.id === selectedExperimentId) ?? null,
    [experiments, selectedExperimentId],
  );
  const selectedSupport = selectedPackage ? canRecomputeResearchPackage(selectedPackage) : null;

  const resolveUniqueImportId = (pkg: ResearchPackage): ResearchPackage | null => {
    if (!packages.some((item) => item.packageId === pkg.packageId)) return pkg;
    setImportErrors([
      `A research package with ID "${pkg.packageId}" already exists in this library. Delete the existing package before importing it again, or rename the package file.`,
    ]);
    return null;
  };

  const handleCreateFromExperiment = () => {
    setActionErrors([]);
    setRecomputeErrors([]);
    if (!selectedExperiment) {
      setActionErrors(['Select a saved experiment first. Saved experiments live in Library.']);
      return;
    }
    if (isArchivedExperiment(selectedExperiment)) {
      setActionErrors([
        'This experiment is archived because its model version is unavailable. It cannot be packaged for recomputation in this build.',
      ]);
      return;
    }
    try {
      const pkg = createExperimentResearchPackage(selectedExperiment, {
        title: packageTitle.trim() === '' ? undefined : packageTitle.trim(),
        researchQuestion: packageQuestion.trim() === '' ? undefined : packageQuestion.trim(),
        hypothesis: packageHypothesis.trim() === '' ? undefined : packageHypothesis.trim(),
        existing: packages,
      });
      const added = addPackage(pkg);
      if (!added.ok) {
        setActionErrors([added.message]);
        setFeedback(added.message);
        return;
      }
      setSelectedId(pkg.packageId);
      setFeedback(
        `Created research package “${pkg.title}” (${pkg.packageId}) from the stored experiment. The package captures the configuration, configuration hash, stored outputs, provenance, limitations, references, and Markdown report. No model was executed by packaging.`,
      );
      setPackageTitle('');
      setPackageQuestion('');
      setPackageHypothesis('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The research package could not be created.';
      setActionErrors([message]);
      setFeedback(message);
    }
  };

  const handleImportFile = async (file: File | null | undefined) => {
    setImportErrors([]);
    setImportWarnings([]);
    setActionErrors([]);
    setRecomputeErrors([]);
    if (!file) return;
    try {
      if (file.size > MAX_RESEARCH_PACKAGE_CHARS * 4) {
        setImportErrors([
          `The file is larger than the ${MAX_RESEARCH_PACKAGE_CHARS.toLocaleString('en-US')} character package limit.`,
        ]);
        setFeedback('Import rejected: the file exceeds the package size limit.');
        return;
      }
      const text = await file.text();
      const parsed = parseResearchPackageImport(text, new Date().toISOString());
      if (!parsed.ok || !parsed.pkg) {
        setImportErrors(parsed.errors.length > 0 ? [...parsed.errors] : ['The file could not be imported.']);
        setImportWarnings([...parsed.warnings]);
        setFeedback('Import rejected. Nothing was executed and the library is unchanged.');
        return;
      }
      const unique = resolveUniqueImportId(parsed.pkg);
      if (!unique) {
        setImportWarnings([...parsed.warnings]);
        setFeedback('Import rejected: a package with this ID is already in the library.');
        return;
      }
      const added = addPackage(unique);
      if (!added.ok) {
        setImportErrors([added.message]);
        setFeedback(added.message);
        return;
      }
      setSelectedId(unique.packageId);
      setImportWarnings([...parsed.warnings]);
      setImportNotesByPackage((previous) => ({ ...previous, [unique.packageId]: [...parsed.warnings] }));
      setFeedback(
        unique.provenance.origin === 'archived'
          ? `Imported “${unique.title}” as archived data (${unique.packageId}). Nothing was executed. Its engine or model version is unsupported in this build, so it is kept for inspection only and cannot be recomputed.`
          : `Imported “${unique.title}” as stored data (${unique.packageId}). Nothing was executed automatically. Stored results are not presented as independently reproduced until you select Recompute.`,
      );
    } catch {
      setImportErrors(['The selected file could not be read.']);
      setFeedback('Import failed: the selected file could not be read.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadJson = (pkg: ResearchPackage) => {
    const filename = researchPackageFilename(pkg, 'json');
    if (downloadText(filename, exportResearchPackageJson(pkg), 'application/json')) {
      setFeedback(`Downloaded package JSON ${filename}. Exporting does not execute the package or change its provenance.`);
    } else {
      setActionErrors(['The package JSON export was prepared, but this browser blocked the file download.']);
    }
  };

  const handleDownloadReport = (pkg: ResearchPackage) => {
    const filename = researchPackageFilename(pkg, 'md');
    const report = pkg.reportMarkdown;
    if (!report) {
      setActionErrors(['This package does not contain a stored Markdown report. Re-save or import a complete package.']);
      return;
    }
    if (downloadText(filename, report, 'text/markdown;charset=utf-8')) {
      setFeedback(`Downloaded Markdown report ${filename}.`);
    } else {
      setActionErrors(['The Markdown report download was prepared, but this browser blocked the file download.']);
    }
  };

  const handleRecompute = async (pkg: ResearchPackage) => {
    setActionErrors([]);
    setRecomputeErrors([]);
    setIsRecomputing(true);
    setFeedback(`Recomputing package ${pkg.packageId} on this build…`);
    try {
      const result = recomputeResearchPackage(pkg);
      if (!result.ok) {
        setRecomputeErrors(result.errors.length > 0 ? [...result.errors] : ['Recomputation failed.']);
        setFeedback('Recomputation was not completed. Stored results and provenance were not changed.');
        return;
      }
      const replaced = replacePackage(result.package);
      if (!replaced) addPackage(result.package);
      const details = [
        result.matchesStored
          ? 'Recomputed in this build: the recomputed outputs agree with the stored outputs within tolerance on this runtime.'
          : 'Recomputed in this build: the recomputed outputs differ from the stored outputs. The configuration was reproduced, but the numbers do not match.',
        ...result.warnings,
      ];
      setFeedback(
        `${details.join(' ')} Provenance is now “${ORIGIN_LABELS[result.package.provenance.origin]}”. The stored outputs were replaced with the recomputed outputs.`,
      );
    } catch (error) {
      setRecomputeErrors([error instanceof Error ? error.message : 'Recomputation failed.']);
      setFeedback('Recomputation failed. Stored results and provenance were not changed.');
    } finally {
      setIsRecomputing(false);
    }
  };

  const handleDelete = (packageId: string) => {
    const target = packages.find((pkg) => pkg.packageId === packageId);
    removePackage(packageId);
    setPendingDeleteId(null);
    if (selectedId === packageId) setSelectedId(null);
    setImportNotesByPackage((previous) => {
      const next = { ...previous };
      delete next[packageId];
      return next;
    });
    setFeedback(
      target
        ? `Deleted “${target.title}” (${packageId}) from the local package library. Experiments, sweeps, and run history were not changed.`
        : 'Package deleted from the local package library.',
    );
  };

  const selectedNotes = selectedPackage ? importNotesByPackage[selectedPackage.packageId] ?? [] : [];

  return (
    <div className="space-y-6" data-testid="research-packages">
      <div className="rounded-sm border border-orange/40 bg-orange-wash px-4 py-3 text-xs leading-relaxed text-ink-soft">
        <p className="label-mono text-orange-text">REPRODUCIBLE RESEARCH PACKAGES · Portable, inspectable, explicit recomputation</p>
        <p className="mt-1.5 max-w-[88ch]">
          A research package bundles the identity, question and hypothesis, model configuration, seed and randomness
          policy, configuration hash, stored outputs, compact series, provenance, methods, limitations, references, and
          an optional Markdown report. Files are validated as data only and are never executed on import. Imported
          results stay labelled imported and are not presented as reproduced until an explicit recompute succeeds.
        </p>
      </div>

      {actionErrors.length > 0 ? (
        <div role="alert" data-testid="package-action-errors" className="rounded-sm border border-danger/50 bg-danger-wash px-4 py-3 text-xs leading-relaxed text-danger">
          <ul className="list-disc space-y-1 pl-5">
            {actionErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <section aria-labelledby="package-create-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h3 id="package-create-heading" className="font-display text-2xl leading-tight text-ink">
                1 · Create a package from a saved experiment
              </h3>
              <Badge tone="neutral">{experiments.length} saved experiments</Badge>
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-5">
              <div>
                <label htmlFor="package-experiment-select" className="text-sm font-medium text-ink">
                  Saved experiment
                </label>
                <select
                  id="package-experiment-select"
                  data-testid="package-experiment-select"
                  value={selectedExperimentId}
                  onChange={(event) => setSelectedExperimentId(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                >
                  <option value="">Select a saved experiment…</option>
                  {experiments.map((record) => (
                    <option key={record.id} value={record.id} disabled={isArchivedExperiment(record)}>
                      {record.title} · {record.modelId} v{record.modelVersion}
                      {isArchivedExperiment(record) ? ' (archived — cannot package)' : ''}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  Packaging uses the stored experiment outputs without re-running the model. Create experiments in
                  Studio; archived experiments are listed but cannot be packaged. {MAX_SAVED_RESEARCH_PACKAGES - packages.length}{' '}
                  package slot{MAX_SAVED_RESEARCH_PACKAGES - packages.length === 1 ? '' : 's'} remain.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="package-title" className="text-sm font-medium text-ink">
                    Package title <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input
                    id="package-title"
                    type="text"
                    value={packageTitle}
                    maxLength={300}
                    placeholder={selectedExperiment ? selectedExperiment.title : 'Defaults to the experiment title'}
                    onChange={(event) => setPackageTitle(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="package-hypothesis" className="text-sm font-medium text-ink">
                    Hypothesis <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input
                    id="package-hypothesis"
                    type="text"
                    value={packageHypothesis}
                    maxLength={5000}
                    placeholder="What did you expect before running?"
                    onChange={(event) => setPackageHypothesis(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="package-question" className="text-sm font-medium text-ink">
                  Research question override <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="package-question"
                  type="text"
                  value={packageQuestion}
                  maxLength={5000}
                  placeholder={selectedExperiment?.researchQuestion || 'Defaults to the experiment research question'}
                  onChange={(event) => setPackageQuestion(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleCreateFromExperiment}
                  disabled={!selectedExperiment || isArchivedExperiment(selectedExperiment) || packages.length >= MAX_SAVED_RESEARCH_PACKAGES}
                  data-testid="create-package-from-experiment"
                >
                  <Icon name="document" className="h-4 w-4" />
                  Create research package
                </Button>
                <p className="text-[11px] leading-relaxed text-muted">
                  Deterministic models are packaged with explicit no-randomness metadata. Seeded experiments keep their
                  seed policy, replicate count, and randomness mode in the package configuration hash.
                </p>
              </div>
              {packages.length >= MAX_SAVED_RESEARCH_PACKAGES ? (
                <p className="text-xs leading-relaxed text-warning">
                  The package library is full ({MAX_SAVED_RESEARCH_PACKAGES} of {MAX_SAVED_RESEARCH_PACKAGES}). Delete a
                  package before creating or importing another.
                </p>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="package-import-heading" className="rounded-sm border border-line bg-raised">
            <h3 id="package-import-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink sm:px-5">
              2 · Import a portable research package
            </h3>
            <div className="px-4 py-4 sm:px-5">
              <label htmlFor="import-package-file" className="text-sm font-medium text-ink">
                Research package JSON file
              </label>
              <input
                ref={fileInputRef}
                id="import-package-file"
                data-testid="import-package-file"
                type="file"
                accept=".json,application/json"
                onChange={(event) => void handleImportFile(event.target.files?.[0])}
                className="mt-1.5 block w-full max-w-full text-xs text-ink-soft file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-sm file:border file:border-line-strong file:bg-paper file:px-3.5 file:text-xs file:font-medium file:text-ink"
              />
              <p className="mt-1.5 max-w-[78ch] text-[11px] leading-relaxed text-muted">
                Import validates schema version, package identity, model availability and version, parameters, seeds and
                randomness metadata, configuration hash (64-bit FNV-1a over canonical JSON; an integrity check, not a
                cryptographic signature), stored outputs, provenance, and the {MAX_RESEARCH_PACKAGE_CHARS.toLocaleString('en-US')}{' '}
                character limit. Unsupported model or engine versions are archived for inspection only; mismatched
                configuration hashes reject the file. Nothing is executed automatically.
              </p>
              {importErrors.length > 0 ? (
                <div role="alert" data-testid="package-import-errors" className="mt-3 rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3">
                  <p className="text-sm font-medium text-danger">Import rejected</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-danger">
                    {importErrors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {importWarnings.length > 0 ? (
                <ul data-testid="package-import-warnings" className="mt-3 list-disc space-y-1 rounded-sm border border-warning/40 bg-warning-wash py-2.5 pl-8 pr-3 text-xs leading-relaxed text-warning">
                  {importWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
              <p role="status" aria-live="polite" data-testid="package-feedback" className="mt-3 min-h-5 text-xs leading-relaxed text-ink-soft">
                {feedback}
              </p>
            </div>
          </section>

          {selectedPackage ? (
            <section aria-labelledby="package-inspector-heading" data-testid="package-inspector" className="rounded-sm border border-line bg-raised">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h3 id="package-inspector-heading" className="break-words font-display text-2xl leading-tight text-ink">
                    Inspect package · {selectedPackage.title}
                  </h3>
                  <p className="mt-1 break-all font-mono text-[11px] text-muted">{selectedPackage.packageId}</p>
                </div>
                <Badge tone={originTone(selectedPackage.provenance.origin)}>
                  <span data-testid="package-origin">{ORIGIN_LABELS[selectedPackage.provenance.origin]}</span>
                </Badge>
              </div>
              <div className="space-y-4 px-4 py-4 sm:px-5">
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {[
                    ['Subject', subjectLabel(selectedPackage)],
                    ['Model / content', subjectModelLine(selectedPackage)],
                    ['Package schema', `v${selectedPackage.schemaVersion}`],
                    ['Application version', selectedPackage.application.version],
                    ['Engine spec', selectedPackage.engineSpecVersion],
                    ['Created', `${formatDateShort(selectedPackage.createdAt)} · ${selectedPackage.createdAt}`],
                    ['Configuration hash', selectedPackage.configurationHash],
                    ['Provenance origin', ORIGIN_LABELS[selectedPackage.provenance.origin]],
                    ['Exported at', selectedPackage.provenance.exportedAt ?? 'Not recorded'],
                    ['Imported at', selectedPackage.provenance.importedAt ?? 'Not imported'],
                    ['Recomputed at', selectedPackage.provenance.recomputedAt ?? 'Not recomputed in this build'],
                    [
                      'Recompute comparison',
                      selectedPackage.provenance.recomputeMatchesStored === undefined
                        ? 'Not recomputed'
                        : selectedPackage.provenance.recomputeMatchesStored
                          ? 'Recomputed outputs match stored outputs'
                          : 'Recomputed outputs differ from stored outputs',
                    ],
                  ].map(([term, value]) => (
                    <div key={term} className="border-b border-line/70 pb-1.5">
                      <dt className="label-mono text-[10px] text-muted">{term}</dt>
                      <dd className="mt-0.5 break-words text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div>
                  <p className="label-mono text-muted">Research framing</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">{selectedPackage.researchQuestion}</p>
                  {selectedPackage.hypothesis ? (
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">Hypothesis: {selectedPackage.hypothesis}</p>
                  ) : (
                    <p className="mt-1 text-xs leading-relaxed text-muted">No hypothesis was recorded.</p>
                  )}
                </div>

                {selectedSupport && !selectedSupport.supported ? (
                  <div role="alert" data-testid="package-archived-note" className="rounded-sm border border-warning/40 bg-warning-wash px-3.5 py-3 text-xs leading-relaxed text-warning">
                    <p className="font-medium">Inspection only · recomputation unavailable</p>
                    <p className="mt-1">{selectedSupport.reason}</p>
                    <p className="mt-1">
                      Stored outputs are kept as archived data. They were not executed or reproduced in this build.
                    </p>
                  </div>
                ) : null}

                {(selectedNotes.length > 0 || selectedPackage.provenance.recomputeMatchesStored === false) ? (
                  <div data-testid="package-warnings" className="rounded-sm border border-warning/40 bg-warning-wash px-3.5 py-3">
                    <p className="label-mono text-warning">Warnings and provenance notes</p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-warning">
                      {selectedNotes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                      {selectedPackage.provenance.origin === 'imported' ? (
                        <li>
                          Imported stored data: nothing was executed on import. Stored results are not presented as
                          independently reproduced until Recompute succeeds.
                        </li>
                      ) : null}
                      {selectedPackage.provenance.recomputeMatchesStored === false ? (
                        <li>
                          The last recomputation did not match the stored outputs. Treat the stored results as not
                          reproduced on this build.
                        </li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}

                <div>
                  <p className="label-mono text-muted">Stored subject details</p>
                  {selectedPackage.subject.kind === 'experiment' ? (
                    <div className="mt-2 space-y-3">
                      <p className="text-xs leading-relaxed text-ink-soft">
                        {selectedPackage.subject.experiment.modelId} v{selectedPackage.subject.experiment.modelVersion} ·{' '}
                        {selectedPackage.subject.experiment.parameters
                          ? Object.keys(selectedPackage.subject.experiment.parameters).length
                          : 0}{' '}
                        parameters · initial conditions and settings included in the configuration hash · randomness:{' '}
                        {selectedPackage.subject.experiment.randomness} · seed{' '}
                        {selectedPackage.subject.experiment.seed}
                      </p>
                      <div className="overflow-x-auto rounded-sm border border-line">
                        <table className="w-full min-w-[360px] border-collapse text-left text-xs">
                          <caption className="sr-only">Stored experiment summary values in this package</caption>
                          <thead>
                            <tr className="border-b border-line bg-paper">
                              <th scope="col" className="label-mono px-2.5 py-1.5 text-muted">Stored summary value</th>
                              <th scope="col" className="label-mono px-2.5 py-1.5 text-right text-muted">Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {experimentMetricRows(selectedPackage.subject.experiment).map((row) => (
                              <tr key={row.label}>
                                <th scope="row" className="px-2.5 py-1.5 font-mono font-normal text-ink-soft">{row.label}</th>
                                <td className="px-2.5 py-1.5 text-right font-mono text-ink">{row.value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                  {selectedPackage.subject.kind === 'signal-lab' ? (
                    <div className="mt-2 space-y-2">
                      <p className="text-xs leading-relaxed text-ink-soft">
                        {selectedPackage.subject.output.summary.label} · {selectedPackage.subject.output.summary.channels.length}{' '}
                        synthetic channels · {selectedPackage.subject.output.summary.sampleRateHz} Hz ·{' '}
                        {selectedPackage.subject.output.summary.durationS} s ·{' '}
                        {selectedPackage.subject.output.summary.filtered ? 'zero-phase filter active' : 'no filter'} ·
                        compact series {selectedPackage.subject.output.compact.timesS.length} time points
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink-soft">
                        {selectedPackage.subject.output.summary.channels.map((channel) => (
                          <li key={channel.id}>
                            <span className="font-medium text-ink">{channel.name}</span>
                            {channel.metadata ? ` — ${channel.metadata}` : ''} · RMS {formatDecimal(channel.rmsMv, 4)} mV ·
                            peak {formatDecimal(channel.dominantFrequencyHz, 3)} Hz ·{' '}
                            {channel.randomness === 'seeded' ? `seed ${channel.seedUsed}` : 'deterministic, seed unused'}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] leading-relaxed text-muted">
                        {selectedPackage.subject.output.summary.comparisons.length} pairwise comparisons ·{' '}
                        {selectedPackage.subject.output.summary.crossCorrelations.length} cross-correlation pair
                        {selectedPackage.subject.output.summary.crossCorrelations.length === 1 ? '' : 's'} · synthetic
                        teaching data, not clinical EEG.
                      </p>
                    </div>
                  ) : null}
                  {selectedPackage.subject.kind === 'circuit' ? (
                    <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-soft">
                      <p>
                        {selectedPackage.subject.output.summary.nodeCount} populations ·{' '}
                        {selectedPackage.subject.output.summary.edgeCount} signed connections · dt{' '}
                        {formatDecimal(selectedPackage.subject.output.summary.dtMs, 4)} ms · duration{' '}
                        {formatDecimal(selectedPackage.subject.output.summary.durationMs, 2)} ms ·{' '}
                        {selectedPackage.subject.output.summary.stepCount} Euler steps · deterministic rate model with
                        no random numbers.
                      </p>
                      <p>
                        Populations: {selectedPackage.subject.output.summary.nodeIds.join(', ')}. Compact activity
                        series: {selectedPackage.subject.output.compact.timesMs.length} time points per population.
                      </p>
                    </div>
                  ) : null}
                </div>

                {selectedPackage.provenance.notes.length > 0 ? (
                  <details>
                    <summary className="cursor-pointer text-sm text-ink">
                      Provenance notes ({selectedPackage.provenance.notes.length})
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink-soft">
                      {selectedPackage.provenance.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}

                <details>
                  <summary className="cursor-pointer text-sm text-ink">
                    Methods, limitations, and references ({selectedPackage.methods.length} methods ·{' '}
                    {selectedPackage.limitations.length} limitations · {selectedPackage.references.length} references)
                  </summary>
                  <div className="mt-2 space-y-3 text-xs leading-relaxed text-ink-soft">
                    <div>
                      <p className="label-mono text-muted">Methods and assumptions</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {selectedPackage.methods.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="label-mono text-muted">Limitations</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {selectedPackage.limitations.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="label-mono text-muted">References</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {selectedPackage.references.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </details>

                {recomputeErrors.length > 0 ? (
                  <div role="alert" data-testid="package-recompute-errors" className="rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3 text-xs leading-relaxed text-danger">
                    <p className="font-medium">Recomputation errors</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {recomputeErrors.map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleRecompute(selectedPackage)}
                    disabled={!selectedSupport?.supported || isRecomputing}
                    data-testid="recompute-package"
                  >
                    <Icon name="play" className="h-4 w-4" />
                    {isRecomputing ? 'Recomputing…' : 'Recompute package'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadJson(selectedPackage)}
                    data-testid="download-package-json"
                  >
                    Download package JSON
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadReport(selectedPackage)}
                    data-testid="download-package-report"
                  >
                    Download Markdown report
                  </Button>
                </div>
                <p className="text-[11px] leading-relaxed text-muted">
                  Recompute explicitly re-runs the installed engine on the packaged configuration, replaces the stored
                  outputs with fresh results, keeps the package ID, records the comparison against the previous stored
                  outputs, and marks the origin as recomputed. It does not overwrite other library records. Minimum
                  engine spec: {ENGINE_SPEC_VERSION}.
                </p>

                {selectedPackage.reportMarkdown ? (
                  <details data-testid="package-report" className="rounded-sm border border-line bg-paper">
                    <summary className="cursor-pointer px-3.5 py-2.5 text-sm text-ink">
                      Markdown report ({selectedPackage.reportMarkdown.length.toLocaleString('en-US')} characters)
                    </summary>
                    <pre className="max-h-[26rem] overflow-auto whitespace-pre-wrap border-t border-line px-3.5 py-3 font-mono text-[11px] leading-relaxed text-ink-soft">
                      {selectedPackage.reportMarkdown}
                    </pre>
                  </details>
                ) : (
                  <p className="text-xs leading-relaxed text-muted">No optional Markdown report is stored in this package.</p>
                )}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-5 lg:col-span-5">
          <section aria-labelledby="package-library-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
              <h3 id="package-library-heading" className="font-display text-2xl leading-tight text-ink">
                3 · Local package library
              </h3>
              <Badge tone={packages.length >= MAX_SAVED_RESEARCH_PACKAGES ? 'warning' : 'neutral'}>
                {packages.length} / {MAX_SAVED_RESEARCH_PACKAGES}
              </Badge>
            </div>
            <div className="px-4 py-4">
              {packages.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted" data-testid="package-library-empty">
                  No research packages saved yet. Create one from a saved experiment, or import a package JSON file.
                  Signal Lab and the Circuit Builder can also save packages directly.
                </p>
              ) : (
                <ul className="space-y-3" data-testid="package-list">
                  {packages.map((pkg) => (
                    <li
                      key={pkg.packageId}
                      data-testid="package-entry"
                      data-package-id={pkg.packageId}
                      className={`rounded-sm border px-3 py-3 ${
                        pkg.packageId === selectedId ? 'border-ink bg-paper' : 'border-line bg-paper'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium text-ink">{pkg.title}</p>
                          <p className="mt-1 break-all font-mono text-[10px] leading-relaxed text-muted">{pkg.packageId}</p>
                        </div>
                        <Badge tone={originTone(pkg.provenance.origin)}>{ORIGIN_LABELS[pkg.provenance.origin]}</Badge>
                      </div>
                      <p className="mt-1.5 break-words text-[11px] leading-relaxed text-ink-soft">
                        {subjectLabel(pkg)} · {subjectModelLine(pkg)}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-muted">
                        hash {pkg.configurationHash} · created {formatDateShort(pkg.createdAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedId(pkg.packageId);
                            setRecomputeErrors([]);
                            setActionErrors([]);
                            setFeedback(`Inspecting ${pkg.packageId}. Stored data is shown; nothing was executed.`);
                          }}
                          data-testid="inspect-package"
                        >
                          Inspect
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => handleDownloadJson(pkg)} data-testid="download-package-json">
                          JSON
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => handleDownloadReport(pkg)} data-testid="download-package-report">
                          Report
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPendingDeleteId(pkg.packageId)}
                          aria-label={`Delete research package ${pkg.title}`}
                          className="text-muted hover:text-ink"
                          data-testid="delete-package"
                        >
                          Delete
                        </Button>
                      </div>
                      {pendingDeleteId === pkg.packageId ? (
                        <div
                          ref={deleteDialogRef}
                          role="alertdialog"
                          aria-label={`Confirm delete ${pkg.title}`}
                          tabIndex={-1}
                          className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2.5 outline-none"
                          data-testid="package-delete-confirmation"
                        >
                          <p className="text-xs leading-relaxed text-danger">
                            Delete “{pkg.title}” from the local package library? Experiments, sweeps, and run history
                            are not affected.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Button variant="primary" size="sm" onClick={() => handleDelete(pkg.packageId)} data-testid="confirm-delete-package">
                              Confirm delete
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => setPendingDeleteId(null)} data-autofocus data-testid="cancel-delete-package">
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Packages are stored in <code>neuroverse.research-packages</code> (schema 1, up to{' '}
                {MAX_SAVED_RESEARCH_PACKAGES}), separate from the experiment library (24), sweep library (24), and
                per-lab run history (12 per model, 36 total). Storage is local to this browser; nothing is uploaded.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
