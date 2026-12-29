import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { ExperimentSeriesChart } from '@/components/visualization/ExperimentSeriesChart';
import { APP_VERSION } from '@/config/app';
import type { SimulationParameterValue, SimulationSettings } from '@/engine/core';
import {
  clonedDefaultParameters,
  executeExperiment,
  listRunnableModels,
  settingsForDraft,
  validateDraft,
} from '@/experiments/catalog';
import { createExperimentId } from '@/experiments/importExport';
import type { ExperimentDraft, ExperimentRecord } from '@/experiments/types';
import { useExperimentLibraryStore } from '@/stores/experimentLibraryStore';
import { collectValidationErrors } from '@/components/scientific/LabNumberField';
import { ErrorList, MetaField, ReviewRow } from './DiscoveryBits';
import { SchemaParameterField } from './ParameterFields';

export interface StudioInitial {
  readonly key: number;
  readonly draft: ExperimentDraft;
  readonly sourceTitle: string;
}

interface ExperimentStudioProps {
  readonly initial: StudioInitial | null;
  readonly onOpenReport: (experimentId: string) => void;
  readonly onOpenLibrary: () => void;
}

const MODEL_OPTIONS = listRunnableModels();

function emptyDraft(): ExperimentDraft {
  return {
    title: '',
    researchQuestion: '',
    description: '',
    modelId: '',
    parameters: {},
    settings: { dt: 1, duration: 1000, unit: 'ms' },
    initialCondition: null,
  };
}

export function ExperimentStudio({ initial, onOpenReport, onOpenLibrary }: ExperimentStudioProps) {
  const [draft, setDraft] = useState<ExperimentDraft>(() => initial?.draft ?? emptyDraft());
  const [runCandidate, setRunCandidate] = useState<ExperimentRecord | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Configure a model and run an experiment. Nothing is saved until you select Save experiment.',
  );
  const [duplicatedFrom, setDuplicatedFrom] = useState<string | null>(initial?.sourceTitle ?? null);
  const timerRef = useRef<number | null>(null);

  const addExperiment = useExperimentLibraryStore((state) => state.addExperiment);

  useEffect(() => {
    if (!initial) return;
    setDraft(initial.draft);
    setRunCandidate(null);
    setSavedId(null);
    setRunError(null);
    setSaveError(null);
    setDuplicatedFrom(initial.sourceTitle);
    setStatusMessage(
      `Configuration duplicated from “${initial.sourceTitle}”. Nothing has run yet. Review the configuration, then run and save as a new experiment.`,
    );
  }, [initial]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const adapter = useMemo(
    () => MODEL_OPTIONS.find((item) => item.modelId === draft.modelId),
    [draft.modelId],
  );
  const effectiveSettings: SimulationSettings = adapter
    ? settingsForDraft(adapter, draft.parameters, draft.settings)
    : draft.settings;

  const validation = adapter ? validateDraft(adapter, draft.parameters, effectiveSettings, draft.initialCondition) : null;
  const validationMap = validation ? collectValidationErrors(validation) : new Map<string, string>();
  const validationErrors = validation
    ? validation.issues.filter((issue) => issue.severity === 'error')
    : [];

  const metaErrors: { path: string; message: string }[] = [];
  if (!draft.title.trim()) metaErrors.push({ path: 'title', message: 'Title is required.' });
  else if (draft.title.length > 300) metaErrors.push({ path: 'title', message: 'Title must be at most 300 characters.' });
  if (!draft.researchQuestion.trim()) {
    metaErrors.push({ path: 'researchQuestion', message: 'Research question or hypothesis is required.' });
  } else if (draft.researchQuestion.length > 5000) {
    metaErrors.push({ path: 'researchQuestion', message: 'Research question must be at most 5,000 characters.' });
  }
  if (draft.description.length > 10000) {
    metaErrors.push({ path: 'description', message: 'Description must be at most 10,000 characters.' });
  }
  const metaErrorFor = (path: string) => metaErrors.find((issue) => issue.path === path)?.message;
  const hasErrors = !adapter || metaErrors.length > 0 || validationErrors.length > 0;
  const canRun = Boolean(adapter) && !hasErrors && !isRunning;

  const clearComputed = () => {
    setRunCandidate(null);
    setSavedId(null);
    setRunError(null);
    setSaveError(null);
  };

  const touchConfig = (message?: string) => {
    clearComputed();
    setStatusMessage(
      message ??
        'Configuration changed. Results from the previous configuration are no longer shown; select Run experiment to compute again.',
    );
  };

  const updateDraft = (patch: Partial<ExperimentDraft>, message?: string) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    touchConfig(message);
  };

  const handleSelectModel = (modelId: string) => {
    const next = MODEL_OPTIONS.find((item) => item.modelId === modelId);
    if (!next) return;
    const defaults = clonedDefaultParameters(modelId);
    setDraft((previous) => ({
      ...previous,
      modelId,
      parameters: defaults,
      settings: next.defaultSettings(defaults),
      initialCondition: next.defaultInitialValue(defaults),
    }));
    setDuplicatedFrom(null);
    clearComputed();
    setStatusMessage(`Selected ${next.modelName} v${next.modelVersion}. Defaults loaded; adjust the configuration or run.`);
  };

  const handleParamChange = (key: string, value: SimulationParameterValue) => {
    setDraft((previous) => ({ ...previous, parameters: { ...previous.parameters, [key]: value } }));
    touchConfig();
  };

  const handleSettingChange = (key: 'dt' | 'duration', value: number) => {
    setDraft((previous) => ({ ...previous, settings: { ...previous.settings, [key]: value } }));
    touchConfig();
  };

  const handleResetDefaults = () => {
    if (!adapter) return;
    const defaults = clonedDefaultParameters(adapter.modelId);
    setDraft((previous) => ({
      ...previous,
      parameters: defaults,
      settings: adapter.defaultSettings(defaults),
      initialCondition: adapter.defaultInitialValue(defaults),
    }));
    clearComputed();
    setStatusMessage('Model defaults restored. Select Run experiment to compute.');
  };

  const handleNewExperiment = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setDraft(emptyDraft());
    setDuplicatedFrom(null);
    setIsRunning(false);
    clearComputed();
    setStatusMessage('New blank experiment. Add a title, research question, and model.');
  };

  const handleRun = () => {
    if (!adapter || !canRun) return;
    const snapshot = {
      title: draft.title,
      researchQuestion: draft.researchQuestion,
      description: draft.description,
      modelId: adapter.modelId,
      parameters: JSON.parse(JSON.stringify(draft.parameters)) as Record<string, SimulationParameterValue>,
      settings: { ...effectiveSettings },
      initialCondition: draft.initialCondition,
    };
    setIsRunning(true);
    setRunError(null);
    setSaveError(null);
    setStatusMessage(`Running ${adapter.modelName} v${adapter.modelVersion} through the existing engine…`);
    timerRef.current = window.setTimeout(() => {
      try {
        const existing = useExperimentLibraryStore.getState().experiments;
        const now = new Date().toISOString();
        const completed = executeExperiment(snapshot, {
          id: createExperimentId(existing),
          createdAt: now,
          executedAt: now,
          computeTimeMs: 0,
          appVersion: APP_VERSION,
          origin: 'local',
        });
        setRunCandidate(completed.record);
        setSavedId(null);
        setStatusMessage(
          `Simulation complete: ${adapter.modelName} v${adapter.modelVersion} ran with ${completed.record.execution.stepCount ?? 0} steps. Results are actual engine output and are not saved yet.`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The simulation could not be completed.';
        setRunError(message);
        setRunCandidate(null);
        setStatusMessage('Run failed. Review the configuration and try again.');
      } finally {
        setIsRunning(false);
        timerRef.current = null;
      }
    }, 25);
  };

  const handleSave = () => {
    if (!runCandidate) return;
    const result = addExperiment(runCandidate);
    if (!result.ok) {
      setSaveError(result.message);
      setStatusMessage(result.message);
      return;
    }
    setSavedId(runCandidate.id);
    setSaveError(null);
    setStatusMessage(`Experiment saved to the local library (${result.message.replace(/^Experiment saved to the library\.?$/, 'up to 24 experiments')}).`);
  };

  const initialError = adapter?.initialCondition
    ? validationMap.get(`initialConditions.${adapter.initialCondition.key}`)
    : undefined;

  const charts = runCandidate && adapter
    ? adapter.series(runCandidate.output, runCandidate.parameters)
    : [];
  const metrics = runCandidate && adapter
    ? adapter.metrics(runCandidate.summary, runCandidate.parameters, runCandidate.settings)
    : [];
  const interpretation = runCandidate && adapter
    ? adapter.interpret(
        runCandidate.summary,
        runCandidate.output,
        runCandidate.parameters,
        runCandidate.settings,
        runCandidate.initialConditions,
      )
    : [];

  const seedSummary = adapter
    ? adapter.seed.mode === 'none'
      ? 'Deterministic — no random seed is consumed (stored seed 0).'
      : `${adapter.seed.label} is a model parameter (${adapter.seed.parameterKey}). ${
          adapter.seed.isSeeded(draft.parameters)
            ? `Seeded randomness is active for this configuration; seed ${String(draft.parameters[adapter.seed.parameterKey ?? ''])} is stored.`
            : 'The seed is stored but not consumed for this configuration.'
        }`
    : 'Select a model to see randomness metadata.';

  return (
    <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12" data-testid="discovery-studio">
      <div className="min-w-0 space-y-8 lg:col-span-8">
        <section aria-labelledby="studio-identity-heading" className="rounded-sm border border-line bg-raised">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 id="studio-identity-heading" className="font-display text-2xl leading-tight text-ink">
              1 · Research question
            </h2>
            <Button variant="ghost" size="sm" onClick={handleNewExperiment}>
              New experiment
            </Button>
          </div>
          {duplicatedFrom ? (
            <p className="border-b border-line bg-jade-wash px-4 py-2.5 text-xs leading-relaxed text-jade-text sm:px-5">
              Configuration duplicated from “{duplicatedFrom}”. This is a new unsaved experiment; no results have been copied.
            </p>
          ) : null}
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <MetaField
              id="experiment-title"
              label="Experiment title"
              value={draft.title}
              error={metaErrorFor('title')}
              maxLength={300}
              placeholder="For example: LIF firing rate across current amplitudes"
              onChange={(value) => updateDraft({ title: value })}
            />
            <MetaField
              id="experiment-question"
              label="Research question or hypothesis"
              value={draft.researchQuestion}
              error={metaErrorFor('researchQuestion')}
              multiline
              maxLength={5000}
              placeholder="What are you trying to find out? State a question or a testable hypothesis."
              onChange={(value) => updateDraft({ researchQuestion: value })}
            />
            <MetaField
              id="experiment-description"
              label="Description (optional)"
              value={draft.description}
              error={metaErrorFor('description')}
              multiline
              maxLength={10000}
              placeholder="Notes on the design, comparison plan, or interpretation scope."
              onChange={(value) => updateDraft({ description: value })}
            />
          </div>
        </section>

        <section aria-labelledby="studio-model-heading" className="rounded-sm border border-line bg-raised">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 id="studio-model-heading" className="font-display text-2xl leading-tight text-ink">
              2 · Select a model
            </h2>
            <span className="font-mono text-[11px] text-muted">10 registered models · NEUROSCAPE excluded</span>
          </div>
          <fieldset className="px-4 py-4 sm:px-5">
            <legend className="sr-only">Available registered scientific models</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {MODEL_OPTIONS.map((item) => {
                const selected = draft.modelId === item.modelId;
                return (
                  <label
                    key={item.modelId}
                    htmlFor={`model-${item.modelId}`}
                    className={`block cursor-pointer rounded-sm border p-3.5 transition-colors ${
                      selected
                        ? 'border-jade bg-jade-wash'
                        : 'border-line bg-paper hover:border-line-strong'
                    }`}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        id={`model-${item.modelId}`}
                        type="radio"
                        name="discovery-model"
                        value={item.modelId}
                        checked={selected}
                        onChange={() => handleSelectModel(item.modelId)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--jade)]"
                      />
                      <span className="min-w-0">
                        <span className="label-mono block text-muted">
                          {item.laboratoryName} · v{item.modelVersion}
                        </span>
                        <span className="mt-1 block font-display text-xl leading-tight text-ink">
                          {item.modelName}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-ink-soft">{item.description}</span>
                        <span className="mt-2 block font-mono text-[10.5px] leading-relaxed text-muted">
                          {item.parameters.length} schema parameters ·{' '}
                          {item.settingsMode === 'editable' ? 'timestep & duration editable' : 'settings derived from parameters'} ·{' '}
                          {item.seed.mode === 'none' ? 'deterministic' : `seeded via ${item.seed.parameterKey}`}
                        </span>
                        <span className="mt-1.5 block text-[11px] leading-snug text-muted">
                          <span className="font-medium text-ink-soft">Key limitation:</span> {item.limitations[0]}
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {adapter ? (
            <div className="border-t border-line px-4 py-3.5 text-xs leading-relaxed text-ink-soft sm:px-5">
              <p>
                <span className="font-medium text-ink">Selected:</span> {adapter.modelName} v{adapter.modelVersion} ·{' '}
                {adapter.modelId} · {adapter.laboratoryName}. {adapter.description}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-ink">
                  Model limitations ({adapter.limitations.length})
                </summary>
                <ul className="mt-2 list-disc space-y-1.5 pl-5">
                  {adapter.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </details>
              <p className="mt-2">
                <Link to={`/labs/neuroguide?model=${adapter.modelId}`} className="link-editorial text-jade-text">
                  Read the NEUROGUIDE explanation for this model
                </Link>
              </p>
            </div>
          ) : null}
        </section>

        {adapter ? (
          <section aria-labelledby="studio-config-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 id="studio-config-heading" className="font-display text-2xl leading-tight text-ink">
                3 · Configure {adapter.modelName}
              </h2>
              <Button variant="secondary" size="sm" onClick={handleResetDefaults}>
                Restore model defaults
              </Button>
            </div>

            <div>
              <h3 className="label-mono border-b border-line bg-paper px-4 py-2.5 text-muted sm:px-5">
                Model parameters · from the actual {adapter.modelId} schema
              </h3>
              <div data-testid="parameter-fields">
                {adapter.parameters.map((spec) => (
                  <SchemaParameterField
                    key={spec.key}
                    spec={spec}
                    value={draft.parameters[spec.key] ?? spec.defaultValue}
                    error={validationMap.get(spec.key)}
                    onChange={(value) => handleParamChange(spec.key, value)}
                  />
                ))}
              </div>
            </div>

            <div className="border-t border-line">
              <h3 className="label-mono border-b border-line bg-paper px-4 py-2.5 text-muted sm:px-5">
                Initial conditions &amp; simulation settings
              </h3>
              <div className="px-4 py-3 sm:px-5">
                {adapter.initialCondition ? (
                  <div className="mb-4 rounded-sm border border-line bg-paper px-3 pb-3 pt-2">
                    <p className="label-mono mb-2 text-muted">Initial condition</p>
                    <label htmlFor="initial-condition-value" className="mb-1 block text-sm text-ink">
                      {adapter.initialCondition.label}{' '}
                      <span className="font-mono text-[11px] text-muted">({adapter.initialCondition.unit})</span>
                    </label>
                    <input
                      id="initial-condition-value"
                      type="number"
                      value={Number.isFinite(draft.initialCondition) ? String(draft.initialCondition) : ''}
                      step={adapter.initialCondition.step ?? 0.5}
                      aria-invalid={initialError ? true : undefined}
                      aria-describedby="initial-condition-hint"
                      onChange={(event) => {
                        const raw = event.target.value;
                        updateDraft({ initialCondition: raw.trim() === '' ? Number.NaN : Number(raw) });
                      }}
                      className={`h-9 w-40 rounded-sm border bg-raised px-2 text-right font-mono text-[13px] text-ink ${
                        initialError ? 'border-danger' : 'border-line'
                      }`}
                    />
                    <p id="initial-condition-hint" className="mt-1.5 text-[11px] leading-snug text-muted">
                      {adapter.initialCondition.hint}
                    </p>
                    {initialError ? <p className="mt-1 text-xs text-danger">{initialError}</p> : null}
                  </div>
                ) : (
                  <p className="mb-4 text-xs leading-relaxed text-muted">
                    This model has no additional numeric initial condition beyond its parameters. Recorded initial conditions are derived from the configuration.
                  </p>
                )}

                {adapter.settingsMode === 'editable' ? (
                  <div className="space-y-3">
                    {adapter.settingsFields.map((field) => (
                      <div key={field.key}>
                        <label htmlFor={`setting-${field.key}`} className="block text-sm text-ink">
                          {field.label} <span className="font-mono text-[11px] text-jade-text">{field.symbol}</span>{' '}
                          <span className="font-mono text-[11px] text-muted">({field.unit})</span>
                        </label>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <input
                            id={`setting-${field.key}`}
                            type="number"
                            value={Number.isFinite(draft.settings[field.key]) ? String(draft.settings[field.key]) : ''}
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            aria-invalid={validationMap.get(field.key) ? true : undefined}
                            onChange={(event) => {
                              const raw = event.target.value;
                              handleSettingChange(field.key, raw.trim() === '' ? Number.NaN : Number(raw));
                            }}
                            className={`h-9 w-36 rounded-sm border bg-paper px-2 text-right font-mono text-[13px] text-ink ${
                              validationMap.get(field.key) ? 'border-danger' : 'border-line'
                            }`}
                          />
                          <span className="text-xs text-muted">{field.hint}</span>
                        </div>
                        {validationMap.get(field.key) ? (
                          <p className="mt-1 text-xs text-danger">{validationMap.get(field.key)}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-sm border border-line bg-paper px-3 py-2.5 text-xs leading-relaxed text-muted">
                    Settings for this model are derived from its parameters, not edited directly: timestep{' '}
                    <span className="font-mono text-ink">{String(effectiveSettings.dt)}</span>{' '}
                    {effectiveSettings.unit}, duration{' '}
                    <span className="font-mono text-ink">{String(effectiveSettings.duration)}</span>{' '}
                    {effectiveSettings.unit}.
                  </div>
                )}
                <p className="mt-3 text-xs leading-relaxed text-muted" data-testid="seed-summary">
                  <span className="font-medium text-ink-soft">Seed and randomness.</span> {seedSummary}
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {runError ? (
          <div role="alert" className="rounded-sm border border-danger/50 bg-danger-wash px-4 py-3 text-sm text-danger">
            <span className="font-medium">Run failed.</span> {runError}
          </div>
        ) : null}

        {runCandidate && adapter ? (
          <section aria-labelledby="studio-results-heading" data-testid="studio-results" className="space-y-4">
            <div className="rounded-sm border border-line bg-raised">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                <h2 id="studio-results-heading" className="font-display text-2xl leading-tight text-ink">
                  4 · Actual results
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info" dot>
                    Engine output
                  </Badge>
                  <Badge tone={savedId ? 'positive' : 'neutral'}>
                    {savedId ? 'Saved to library' : 'Unsaved run'}
                  </Badge>
                </div>
              </div>
              <dl className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
                {metrics.map((metric) => (
                  <div key={metric.label} className="bg-raised px-4 py-3">
                    <dt className="label-mono text-muted">{metric.label}</dt>
                    <dd className="mt-1.5 break-words font-mono text-lg leading-tight text-ink">{metric.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted sm:px-5">
                Computed by {adapter.modelId} v{adapter.modelVersion} in this browser in{' '}
                {runCandidate.execution.computeTimeMs ?? 0} ms · {runCandidate.execution.stepCount ?? 0} steps ·{' '}
                {runCandidate.randomness} · seed {runCandidate.seed}. These are simulated model outputs, not recordings.
              </p>
            </div>

            {charts.length > 0 ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {charts.map((series, index) => (
                  <FigureFrame
                    key={`${series.label}-${index}`}
                    figureId={`Fig. D-${String(index + 1).padStart(2, '0')}`}
                    title={series.label}
                    aside={<Badge tone="info">Stored points · {series.points.length}</Badge>}
                    caption={`${series.yLabel} against ${series.xLabel}. ${series.note ?? 'Actual stored engine output, downsampled for display where needed; not resimulated for this plot.'}`}
                  >
                    <ExperimentSeriesChart series={series} compact />
                  </FigureFrame>
                ))}
              </div>
            ) : (
              <p className="rounded-sm border border-line bg-raised px-4 py-3 text-sm text-muted">
                This model provides no chart series in the compact experiment record; metrics above are actual output.
              </p>
            )}

            <div className="rounded-sm border border-line bg-raised px-4 py-4 sm:px-5">
              <h3 className="font-display text-xl leading-tight text-ink">Grounded interpretation</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Interpretations explain the actual values above using the implemented model. They are not biological or clinical conclusions.
              </p>
              <ul className="mt-3 space-y-2">
                {interpretation.map((statement) => (
                  <li key={statement} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                    {statement}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}
      </div>

      {/* --------------------------------------------------------- side rail */}
      <aside className="min-w-0 space-y-5 lg:col-span-4">
        <section aria-labelledby="studio-review-heading" className="rounded-sm border border-line bg-raised">
          <h2 id="studio-review-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink">
            5 · Review &amp; execute
          </h2>
          <div className="px-4 py-4">
            <dl className="space-y-3 text-sm">
              <ReviewRow label="Model" value={adapter ? `${adapter.modelName} v${adapter.modelVersion}` : 'No model selected'} />
              <ReviewRow label="Registry ID" value={adapter ? adapter.modelId : '—'} />
              <ReviewRow label="Laboratory" value={adapter ? adapter.laboratoryName : '—'} />
              <ReviewRow
                label="Parameters"
                value={adapter ? `${adapter.parameters.length} from the model schema · defaults restored on model change` : '—'}
              />
              <ReviewRow
                label="Timestep / duration"
                value={
                  adapter
                    ? `${String(effectiveSettings.dt)} ${effectiveSettings.unit} / ${String(effectiveSettings.duration)} ${effectiveSettings.unit}${adapter.settingsMode === 'derived' ? ' (derived)' : ''}`
                    : '—'
                }
              />
              <ReviewRow label="Initial condition" value={adapter?.initialCondition && draft.initialCondition !== null ? `${adapter.initialCondition.key} = ${String(draft.initialCondition)} ${adapter.initialCondition.unit}` : 'None beyond parameters'} />
              <ReviewRow label="Randomness" value={seedSummary} />
            </dl>

            <div className="mt-4 border-t border-line pt-4">
              {!adapter ? (
                <p className="text-sm leading-relaxed text-muted">Select a registered model to configure and run an experiment.</p>
              ) : hasErrors ? (
                <ErrorList
                  title="Fix these validation issues before running:"
                  errors={[
                    ...metaErrors.map((issue) => issue.message),
                    ...validationErrors.map((issue) => issue.message),
                  ]}
                />
              ) : (
                <p className="flex items-start gap-2 text-sm leading-relaxed text-positive">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
                  Configuration is valid. Execution calls the existing {adapter.modelName} engine and captures its actual output.
                </p>
              )}
            </div>

            <p role="status" aria-live="polite" data-testid="studio-status" className="mt-3 min-h-5 text-xs leading-relaxed text-muted">
              {statusMessage}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={handleRun} disabled={!canRun} data-testid="run-experiment">
                <Icon name="play" className="h-4 w-4" />
                {isRunning ? 'Running…' : 'Run experiment'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSave}
                disabled={!runCandidate || savedId !== null || isRunning}
                data-testid="save-experiment"
              >
                <Icon name="document" className="h-4 w-4" />
                {savedId ? 'Saved' : 'Save experiment'}
              </Button>
              {savedId ? (
                <>
                  <Button variant="accent" size="sm" onClick={() => onOpenReport(savedId)} data-testid="open-report">
                    <Icon name="document" className="h-4 w-4" />
                    Open report
                  </Button>
                  <Button variant="ghost" size="sm" onClick={onOpenLibrary}>
                    View in library
                  </Button>
                </>
              ) : null}
            </div>

            {saveError ? (
              <p role="alert" className="mt-3 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2 text-xs leading-relaxed text-danger">
                {saveError}
              </p>
            ) : null}

            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              DISCOVERY saves up to 24 experiments in <code>neuroverse.experiments</code>. This is separate from each lab’s run history (<code>neuroverse.history</code>), which keeps 12 per model and 36 total and is unchanged. Saved experiments let you reopen, recompute, export, compare, and generate reports.
            </p>
          </div>
        </section>
      </aside>
    </div>
  );
}
