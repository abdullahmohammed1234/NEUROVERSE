import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  LabNumberField,
  LabSelectField,
  collectValidationErrors,
} from '@/components/scientific/LabNumberField';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import { ExperimentSeriesChart } from '@/components/visualization/ExperimentSeriesChart';
import {
  attemptFromOutcome,
  listChallenges,
  requireChallenge,
  runChallenge,
  startingConfigurationFor,
} from '@/challenges/catalog';
import { getChallengeStatus, useChallengeStore } from '@/challenges/store';
import {
  statusLabel,
  type ChallengeAttempt,
  type ChallengeConfig,
  type ChallengeEvaluation,
  type ChallengeId,
  type ChallengeProgressRecord,
  type ChallengeRunOutcome,
  type ChallengeStatus,
} from '@/challenges/types';
import { cn } from '@/utils/cn';

export interface NeuroChallengesWorkspaceProps {
  /** Use a lower page heading level when mounted inside another workspace tab. */
  readonly embedded?: boolean;
}

const CHALLENGE_LIST = listChallenges();

const STATUS_TONES: Record<ChallengeStatus, BadgeTone> = {
  'not-started': 'neutral',
  'in-progress': 'info',
  attempted: 'warning',
  completed: 'positive',
};

function loadInitialConfig(
  challengeId: ChallengeId,
  progress: Readonly<Record<string, ChallengeProgressRecord>>,
): ChallengeConfig {
  const challenge = requireChallenge(challengeId);
  const base: ChallengeConfig = { ...startingConfigurationFor(challengeId) };
  const last = progress[challengeId]?.lastAttempt;
  if (!last) return base;
  for (const field of challenge.fields) {
    const value = last.config[field.key];
    if (field.kind === 'number' && typeof value === 'number' && Number.isFinite(value)) {
      base[field.key] = value;
    } else if (field.kind === 'select' && typeof value === 'string') {
      base[field.key] = value;
    }
  }
  return base;
}

function configsMatch(challengeId: ChallengeId, a: ChallengeConfig, b: ChallengeConfig): boolean {
  const challenge = requireChallenge(challengeId);
  return challenge.fields.every((field) => a[field.key] === b[field.key]);
}

function evaluationFromAttempt(attempt: ChallengeAttempt): ChallengeEvaluation {
  return {
    passed: attempt.passed,
    headline: attempt.passed ? 'Objective met' : 'Objective not met yet',
    explanation: attempt.explanation,
    guidance: attempt.guidance,
    criteria: attempt.criteria,
  };
}

interface ResultPanelProps {
  readonly challengeId: ChallengeId;
  readonly evaluation: ChallengeEvaluation;
  readonly metrics: readonly { label: string; value: string }[];
  readonly series: ChallengeRunOutcome['series'];
  readonly isPersistedOnly: boolean;
  readonly solutionUnlocked: boolean;
  readonly solutionExplanation: string;
  readonly modelName: string;
  readonly modelVersion: string;
  readonly computedMs?: number;
}

function ChallengeResultPanel({
  challengeId,
  evaluation,
  metrics,
  series,
  isPersistedOnly,
  solutionUnlocked,
  solutionExplanation,
  modelName,
  modelVersion,
  computedMs,
}: ResultPanelProps) {
  return (
    <div className="space-y-4" data-testid="challenge-result">
      <div className="rounded-sm border border-line bg-raised">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={evaluation.passed ? 'positive' : 'warning'} dot>
              {evaluation.passed ? 'Objective met' : 'Not met yet'}
            </Badge>
            {isPersistedOnly ? <Badge tone="neutral">Last recorded attempt</Badge> : <Badge tone="info">Actual engine output</Badge>}
          </div>
          <span className="font-mono text-[10.5px] text-muted">
            {modelName} · v{modelVersion}
            {!isPersistedOnly && computedMs !== undefined ? ` · ${computedMs} ms` : ''}
          </span>
        </div>

        <div className="px-4 py-4 sm:px-5">
          <h4 className="font-display text-2xl leading-tight text-ink">{evaluation.headline}</h4>
          <p className="mt-2 max-w-[76ch] text-sm leading-relaxed text-ink-soft">{evaluation.explanation}</p>

          <h5 className="label-mono mt-5 text-muted">Objective checks</h5>
          <ul className="mt-2 space-y-2" aria-label="Objective checks">
            {evaluation.criteria.map((item) => (
              <li
                key={item.label}
                className="grid grid-cols-[1rem_1fr] gap-x-2.5 border-b border-line/70 pb-2 last:border-b-0 last:pb-0"
              >
                <span
                  className={cn('mt-0.5 inline-flex', item.met ? 'text-positive' : 'text-warning')}
                  aria-hidden="true"
                >
                  <Icon name={item.met ? 'check' : 'close'} className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm leading-snug text-ink">
                    {item.label}{' '}
                    <span className={cn('font-mono text-[10px] uppercase tracking-[0.08em]', item.met ? 'text-positive' : 'text-warning')}>
                      {item.met ? 'Met' : 'Not met'}
                    </span>
                  </span>
                  <span className="mt-0.5 block break-words font-mono text-[11px] leading-relaxed text-muted">
                    Actual: {item.actual}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <h5 className="label-mono mt-5 text-muted">Actual metrics</h5>
          <dl className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {metrics.map((metric) => (
              <div key={metric.label} className="min-w-0 bg-raised px-3 py-2.5">
                <dt className="label-mono text-[10px] text-muted">{metric.label}</dt>
                <dd className="mt-1 break-words font-mono text-sm leading-snug text-ink">{metric.value}</dd>
              </div>
            ))}
          </dl>
          {isPersistedOnly ? (
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Stored compact metrics and objective checks from the last attempt. Run the challenge to generate
              fresh plots and values for the current configuration.
            </p>
          ) : null}
        </div>

        <div className="border-t border-line px-4 py-4 sm:px-5">
          <h5 className="label-mono text-muted">{evaluation.passed ? 'Keep exploring' : 'What to try next'}</h5>
          <ul className="mt-2 space-y-2">
            {evaluation.guidance.map((line) => (
              <li key={line} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                {line}
              </li>
            ))}
          </ul>
          {solutionUnlocked ? (
            <details className="mt-4 rounded-sm border border-line bg-paper px-3.5 py-3" data-testid="challenge-solution">
              <summary className="cursor-pointer text-sm font-medium text-ink">
                Worked solution approach
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{solutionExplanation}</p>
            </details>
          ) : (
            <p className="mt-4 border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-muted">
              Run the challenge at least once to unlock the worked solution approach.
            </p>
          )}
        </div>
      </div>

      {series.length > 0 ? (
        <div className="grid gap-4">
          {series.map((chart, index) => (
            <FigureFrame
              key={`${challengeId}-${chart.label}-${index}`}
              figureId={`Fig. C-${String(index + 1).padStart(2, '0')}`}
              title={chart.label}
              aside={<Badge tone="info">Actual points · {chart.points.length}</Badge>}
              caption={`${chart.yLabel} against ${chart.xLabel}. ${chart.note ?? 'Actual engine output, evenly downsampled for display where needed.'}`}
            >
              <ExperimentSeriesChart series={chart} compact />
            </FigureFrame>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * NEUROCHALLENGES — guided scientific challenges over the existing models.
 *
 * Each challenge validates actual outputs returned by an existing engine and
 * stores only compact local progress. There is no leaderboard, account, or
 * synthetic score. The component can be mounted as a workspace or embedded in
 * another workspace tab through the `embedded` prop.
 */
export function NeuroChallengesWorkspace({ embedded = false }: NeuroChallengesWorkspaceProps) {
  const progressMap = useChallengeStore((state) => state.progress);
  const markStarted = useChallengeStore((state) => state.markStarted);
  const recordAttempt = useChallengeStore((state) => state.recordAttempt);
  const resetChallenge = useChallengeStore((state) => state.resetChallenge);

  const [selectedId, setSelectedId] = useState<ChallengeId>(CHALLENGE_LIST[0]!.id);
  const challenge = requireChallenge(selectedId);
  const [config, setConfig] = useState<ChallengeConfig>(() => loadInitialConfig(selectedId, progressMap));
  const [outcome, setOutcome] = useState<ChallengeRunOutcome | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Select a challenge, adjust its supported controls, and run the real model engine. Progress stays in this browser.',
  );
  const timerRef = useRef<number | null>(null);

  const PageHeading = embedded ? 'h2' : 'h1';
  const DetailHeading = embedded ? 'h3' : 'h2';
  const SectionHeading = embedded ? 'h4' : 'h3';

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const selectedIndex = CHALLENGE_LIST.findIndex((item) => item.id === selectedId);
  const completedCount = CHALLENGE_LIST.filter((item) => progressMap[item.id]?.passed).length;
  const attemptedCount = CHALLENGE_LIST.filter((item) => progressMap[item.id]?.lastAttempt).length;
  const status: ChallengeStatus = getChallengeStatus(progressMap, selectedId);
  const selectedProgress = progressMap[selectedId];
  const lastAttempt = selectedProgress?.lastAttempt ?? null;

  const validation = useMemo(() => challenge.validateConfig(config), [challenge, config]);
  const validationMap = useMemo(() => collectValidationErrors(validation), [validation]);
  const validationErrorCount = validation.issues.filter((issue) => issue.severity === 'error').length;
  const canRun = validation.valid && !isRunning;

  const currentOutcome =
    outcome !== null && outcome.challengeId === selectedId && configsMatch(selectedId, outcome.config, config)
      ? outcome
      : null;
  const persistedAttempt =
    currentOutcome === null && lastAttempt !== null && configsMatch(selectedId, lastAttempt.config, config)
      ? lastAttempt
      : null;
  const displayedEvaluation =
    currentOutcome?.evaluation ?? (persistedAttempt ? evaluationFromAttempt(persistedAttempt) : null);
  const displayedMetrics = currentOutcome?.metrics ?? persistedAttempt?.metrics ?? [];
  const displayedSeries = currentOutcome?.series ?? [];
  const solutionUnlocked = (selectedProgress?.attempts ?? 0) > 0 || (selectedProgress?.passed ?? false);
  const showRevisitNote =
    status === 'completed' && lastAttempt !== null && persistedAttempt !== null && currentOutcome === null;

  const selectChallenge = (id: ChallengeId) => {
    if (id === selectedId) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const nextChallenge = requireChallenge(id);
    const nextStatus = getChallengeStatus(useChallengeStore.getState().progress, id);
    setSelectedId(id);
    setConfig(loadInitialConfig(id, useChallengeStore.getState().progress));
    setOutcome(null);
    setRunError(null);
    setIsRunning(false);
    setStatusMessage(
      nextStatus === 'not-started'
        ? `Opened “${nextChallenge.title}”. Starting configuration loaded; nothing has run yet.`
        : `Opened “${nextChallenge.title}” · ${statusLabel(nextStatus).toLowerCase()}. The last submitted configuration is loaded so you can revisit it.`,
    );
  };

  const handleFieldChange = (key: string, value: number | string) => {
    setConfig((previous) => ({ ...previous, [key]: value }));
    markStarted(selectedId);
    setOutcome(null);
    setRunError(null);
    setStatusMessage(
      'Configuration changed. Results from the previous configuration are hidden; select Run challenge to test this configuration with the real engine.',
    );
  };

  const handleRun = () => {
    if (!canRun) return;
    const snapshot: ChallengeConfig = { ...config };
    setIsRunning(true);
    setRunError(null);
    setOutcome(null);
    setStatusMessage(`Running ${challenge.modelName} v${challenge.modelVersion} through its existing engine…`);
    timerRef.current = window.setTimeout(() => {
      try {
        const completed = runChallenge(selectedId, snapshot);
        const attempt = attemptFromOutcome(completed);
        recordAttempt(attempt);
        setOutcome(completed);
        setStatusMessage(
          completed.evaluation.passed
            ? `Objective met for “${challenge.title}”. The actual engine result satisfied every criterion; your progress is saved locally.`
            : `Attempt recorded for “${challenge.title}”. The objective is not met yet; read the actual metrics and guidance, adjust one control, and run again.`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The challenge could not be completed.';
        setRunError(message);
        setOutcome(null);
        setStatusMessage('Run failed. Review the configuration and try again.');
      } finally {
        setIsRunning(false);
        timerRef.current = null;
      }
    }, 25);
  };

  const handleReset = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    resetChallenge(selectedId);
    setConfig({ ...startingConfigurationFor(selectedId) });
    setOutcome(null);
    setRunError(null);
    setIsRunning(false);
    setStatusMessage(`“${challenge.title}” reset to not started. Starting values restored; no attempt is recorded.`);
  };

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10',
        embedded && 'px-0 py-0 sm:px-0 sm:py-0 lg:py-0',
      )}
      data-testid="neurochallenges-workspace"
    >
      <header className="border-b border-line pb-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[56rem]">
            <p className="label-mono text-orange-text">
              NEUROVERSE · NEUROCHALLENGES · M9 · Guided scientific challenges
            </p>
            <PageHeading
              id="neurochallenges-heading"
              className="mt-3 font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink"
            >
              NeuroChallenges
            </PageHeading>
            <p className="mt-3 max-w-[74ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Turn exploration into active scientific learning. Each challenge poses a research question,
              asks you to configure an existing computational model, runs its real engine, and validates the
              actual returned metrics against an explicit objective. A challenge is never marked complete
              merely because a button was pressed.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>
                Available · M9
              </Badge>
              <Badge tone="neutral">{CHALLENGE_LIST.length} challenges</Badge>
              <Badge tone="neutral">8 registered models</Badge>
              <Badge tone="neutral">Local progress only</Badge>
            </div>
            <p className="max-w-[42ch] text-xs leading-relaxed text-muted lg:text-right">
              {completedCount} of {CHALLENGE_LIST.length} completed · {attemptedCount} attempted. Progress is stored
              in <code>neuroverse.challenges</code> (schema 1), separate from per-lab history and DISCOVERY
              experiments. No leaderboard, account, or cloud sync.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <Link to="/labs/discovery" className="link-editorial inline-flex items-center gap-1.5 text-jade-text">
            Open DISCOVERY for free-form experiments
            <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
          </Link>
          <Link
            to={`/labs/neuroguide?model=${challenge.modelId}`}
            className="link-editorial text-jade-text"
          >
            Read the NEUROGUIDE explanation for {challenge.modelName}
          </Link>
        </div>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <aside className="min-w-0 lg:col-span-4 xl:col-span-3" aria-label="Challenge index">
          <div className="rounded-sm border border-line bg-raised">
            <div className="border-b border-line px-4 py-3">
              <h2 className="font-display text-2xl leading-tight text-ink">Challenge index</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {completedCount} completed · {attemptedCount} with at least one recorded attempt
              </p>
            </div>
            <ol className="divide-y divide-line">
              {CHALLENGE_LIST.map((item, index) => {
                const selected = item.id === selectedId;
                const itemStatus = getChallengeStatus(progressMap, item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => selectChallenge(item.id)}
                      data-testid="challenge-item"
                      data-challenge-id={item.id}
                      className={cn(
                        'block w-full px-4 py-3 text-left transition-colors',
                        selected ? 'bg-jade-wash' : 'bg-raised hover:bg-deep',
                      )}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-orange-text">
                          {String(index + 1).padStart(2, '0')} · {item.difficulty}
                        </span>
                        <Badge tone={STATUS_TONES[itemStatus]}>{statusLabel(itemStatus)}</Badge>
                      </span>
                      <span className="mt-1 block font-display text-xl leading-tight text-ink">{item.title}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                        {item.laboratoryName} · {item.modelName}
                      </span>
                      {itemStatus === 'completed' ? (
                        <span className="mt-1 block text-[10.5px] leading-snug text-positive">
                          Revisit available — open to rerun and compare
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
            Completed means at least one actual engine run met every objective criterion. Reset removes only
            that challenge’s local progress. Later failed attempts never erase a completed status.
          </p>
        </aside>

        <div className="min-w-0 lg:col-span-8 xl:col-span-9">
          <article data-testid="challenge-detail" data-challenge-id={selectedId} className="space-y-6">
            <header className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="orange">{challenge.difficulty}</Badge>
                <Badge tone="neutral">{challenge.laboratoryName}</Badge>
                <Badge tone="neutral">
                  Model v{challenge.modelVersion}
                </Badge>
                <Badge tone={STATUS_TONES[status]} dot={status === 'completed'}>
                  {statusLabel(status)}
                </Badge>
              </div>
              <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">
                {challenge.topic}
              </p>
              <DetailHeading className="mt-1 font-display text-[clamp(2rem,4vw,2.75rem)] leading-[1.03] text-ink">
                {challenge.title}
              </DetailHeading>
              <p className="mt-3 max-w-[80ch] font-display text-xl leading-snug text-ink-soft">
                {challenge.researchQuestion}
              </p>
              <p className="mt-3 max-w-[84ch] text-sm leading-relaxed text-ink-soft">{challenge.background}</p>

              {showRevisitNote ? (
                <p className="mt-4 rounded-sm border border-jade/40 bg-jade-wash px-3.5 py-2.5 text-xs leading-relaxed text-jade-text">
                  <span className="font-medium">Revisit mode.</span> This challenge is already completed. Your last
                  submitted configuration is loaded; run it again to compare, or change controls and test a new
                  configuration. A failed revisit will not remove the completed status.
                </p>
              ) : null}

              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="rounded-sm border border-orange/40 bg-orange-wash px-3.5 py-3">
                  <h3 className="label-mono text-orange-text">Objective · explicit pass criteria</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft">{challenge.objective}</p>
                </div>
                <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
                  <h3 className="label-mono text-muted">Constraints</h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-ink-soft">
                    {challenge.constraints.map((constraint) => (
                      <li key={constraint}>{constraint}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="label-mono text-muted">Instructions</h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
                  {challenge.instructions.map((instruction) => (
                    <li key={instruction}>{instruction}</li>
                  ))}
                </ol>
              </div>

              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <Link to={`/labs/${challenge.laboratoryId}`} className="link-editorial inline-flex items-center gap-1.5 text-jade-text">
                  Open {challenge.laboratoryName} workspace
                  <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
                </Link>
                <Link to={`/labs/neuroguide?model=${challenge.modelId}`} className="link-editorial text-jade-text">
                  Model guide · {challenge.modelId}
                </Link>
              </p>
            </header>

            <div className="grid gap-6 xl:grid-cols-12">
              <section
                aria-labelledby="challenge-controls-heading"
                className="min-w-0 rounded-sm border border-line bg-raised xl:col-span-5"
              >
                <div className="border-b border-line px-4 py-3 sm:px-5">
                  <SectionHeading id="challenge-controls-heading" className="font-display text-2xl leading-tight text-ink">
                    Configure &amp; run
                  </SectionHeading>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Controls are validated by the real {challenge.modelId} model validator before execution.
                  </p>
                </div>
                <div className="space-y-2 px-4 py-4 sm:px-5" data-testid="challenge-controls">
                  {challenge.fields.map((field) => {
                    const current = config[field.key];
                    const error = validationMap.get(field.key);
                    if (field.kind === 'number') {
                      const value = typeof current === 'number' ? current : Number.NaN;
                      return (
                        <LabNumberField
                          key={field.key}
                          id={`challenge-${selectedId}-${field.key}`}
                          label={field.label}
                          unit={field.unit ?? ''}
                          value={value}
                          min={field.min ?? 0}
                          max={field.max ?? 1}
                          step={field.step ?? 0.1}
                          error={error}
                          hint={field.description}
                          disabled={isRunning}
                          onChange={(next) => handleFieldChange(field.key, next)}
                        />
                      );
                    }
                    return (
                      <LabSelectField
                        key={field.key}
                        id={`challenge-${selectedId}-${field.key}`}
                        label={field.label}
                        value={typeof current === 'string' ? current : String(field.defaultValue)}
                        options={field.options ?? []}
                        error={error}
                        hint={field.description}
                        disabled={isRunning}
                        onChange={(next) => handleFieldChange(field.key, next)}
                      />
                    );
                  })}
                </div>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  {validationErrorCount > 0 ? (
                    <p role="status" className="mb-3 rounded-sm border border-danger/40 bg-danger-wash px-3 py-2 text-xs leading-relaxed text-danger">
                      Fix {validationErrorCount === 1 ? 'the highlighted configuration issue' : `${validationErrorCount} configuration issues`} to
                      enable the run.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleRun}
                      disabled={!canRun}
                      data-testid="run-challenge"
                    >
                      <Icon name="play" className="h-4 w-4" />
                      {isRunning ? 'Running…' : 'Run challenge'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleReset}
                      disabled={isRunning}
                      data-testid="reset-challenge"
                    >
                      <Icon name="reset" className="h-4 w-4" />
                      Reset challenge
                    </Button>
                  </div>
                  <p
                    role="status"
                    aria-live="polite"
                    data-testid="challenge-status"
                    className="mt-3 min-h-5 text-xs leading-relaxed text-muted"
                  >
                    {statusMessage}
                  </p>
                  {runError ? (
                    <p role="alert" data-testid="challenge-error" className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2 text-xs leading-relaxed text-danger">
                      <span className="font-medium">Run failed.</span> {runError}
                    </p>
                  ) : null}
                </div>
              </section>

              <section aria-labelledby="challenge-result-heading" className="min-w-0 xl:col-span-7">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <SectionHeading id="challenge-result-heading" className="font-display text-2xl leading-tight text-ink">
                    Result &amp; feedback
                  </SectionHeading>
                  <span className="font-mono text-[10.5px] text-muted">
                    {challenge.modelId} · validated on actual output
                  </span>
                </div>

                {displayedEvaluation ? (
                  <ChallengeResultPanel
                    challengeId={selectedId}
                    evaluation={displayedEvaluation}
                    metrics={displayedMetrics}
                    series={displayedSeries}
                    isPersistedOnly={currentOutcome === null}
                    solutionUnlocked={solutionUnlocked}
                    solutionExplanation={challenge.solutionExplanation}
                    modelName={challenge.modelName}
                    modelVersion={challenge.modelVersion}
                    computedMs={currentOutcome?.computationMs}
                  />
                ) : (
                  <div className="rounded-sm border border-dashed border-line-strong bg-raised px-4 py-6 sm:px-5">
                    <p className="label-mono text-orange-text">Awaiting a run</p>
                    <h4 className="mt-2 font-display text-2xl leading-tight text-ink">No result for this configuration yet</h4>
                    <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
                      Adjust the supported controls and select <span className="font-medium text-ink">Run challenge</span>.
                      The actual {challenge.modelName} outputs will be checked against the criteria above, with no
                      placeholder values or pre-filled success.
                    </p>
                    {status === 'completed' ? (
                      <p className="mt-3 text-xs leading-relaxed text-muted">
                        This challenge is already completed. The edited configuration has not been run yet; the
                        completed status remains until you reset the challenge.
                      </p>
                    ) : null}
                    <p className="mt-4 border-l-2 border-orange pl-3 text-xs leading-relaxed text-ink-soft">
                      Actual model output only · explicit objective function · no leaderboard or synthetic score
                    </p>
                  </div>
                )}
              </section>
            </div>

            <section aria-labelledby="challenge-science-heading" className="rounded-sm border border-line bg-raised px-4 py-5 sm:px-6">
              <SectionHeading id="challenge-science-heading" className="label-mono text-orange-text">
                Model scope, limitations &amp; verified sources
              </SectionHeading>
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div className="min-w-0">
                  <h4 className="font-display text-xl leading-tight text-ink">What this model does not represent</h4>
                  <ul className="mt-2 space-y-2">
                    {challenge.limitations.map((limitation) => (
                      <li key={limitation} className="border-l-2 border-orange/60 pl-3 text-sm leading-relaxed text-ink-soft">
                        {limitation}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs leading-relaxed text-muted">
                    Passing a challenge shows that one actual model run met an explicit learning objective. It is
                    not scientific validation, clinical evidence, a measure of ability, or a finding about a person.
                  </p>
                </div>
                <div className="min-w-0">
                  <h4 className="font-display text-xl leading-tight text-ink">References from the verified registry</h4>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Only reference IDs already present in the repository registry are attached. Missing bibliographic
                    fields are never invented.
                  </p>
                  <ReferenceList referenceIds={challenge.references} className="mt-3" />
                </div>
              </div>
              <div className="mt-5 rounded-sm border border-line bg-paper px-3.5 py-3">
                <p className="text-xs leading-relaxed text-ink-soft">
                  <span className="font-medium text-ink">Scientific integrity.</span> NEUROCHALLENGES adds no model
                  equations, no new scientific models, no clinical or diagnostic function, and no fabricated results.
                  Every objective is evaluated on values returned by the existing engine. Progress is local and can be
                  reset per challenge; no user activity is shared or ranked.
                </p>
              </div>
            </section>

            <nav aria-label="Challenge sequence" className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedIndex <= 0 || isRunning}
                onClick={() => selectChallenge(CHALLENGE_LIST[selectedIndex - 1]!.id)}
              >
                <Icon name="arrow-left" className="h-4 w-4" />
                Previous challenge
              </Button>
              <span className="font-mono text-[11px] text-muted">
                Challenge {selectedIndex + 1} of {CHALLENGE_LIST.length}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={selectedIndex >= CHALLENGE_LIST.length - 1 || isRunning}
                onClick={() => selectChallenge(CHALLENGE_LIST[selectedIndex + 1]!.id)}
              >
                Next challenge
                <Icon name="arrow-right" className="h-4 w-4" />
              </Button>
            </nav>
          </article>
        </div>
      </div>
    </div>
  );
}

export default NeuroChallengesWorkspace;
