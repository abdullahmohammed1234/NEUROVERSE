import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  createProtocolFromDraft,
  emptyProtocolDraft,
  exportProtocolJson,
  listIndependentVariables,
  listProtocolModels,
  protocolToDraft,
  protocolToMarkdown,
  protocolToMarkdownFilename,
  validateProtocolDraft,
  type ExperimentProtocol,
  type ProtocolDraft,
} from '@/experiments/protocol';
import { getExperimentAdapter } from '@/experiments/catalog';
import { useAlertDialogFocus } from '@/hooks/useAlertDialogFocus';
import { useProtocolStore } from '@/stores/protocolStore';
import type { ExperimentDraft } from '@/experiments/types';
import { formatDateShort } from './DiscoveryBits';

interface ExperimentDesignerProps {
  readonly onUseInStudio: (draft: ExperimentDraft, sourceTitle: string) => void;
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

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-snug text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const INPUT = 'mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink';
const AREA = 'mt-1.5 w-full rounded-sm border border-line bg-paper px-3 py-2 text-sm leading-relaxed text-ink';

const MODELS = listProtocolModels();

export function ExperimentDesigner({ onUseInStudio }: ExperimentDesignerProps) {
  const protocols = useProtocolStore((state) => state.protocols);
  const addProtocol = useProtocolStore((state) => state.addProtocol);
  const removeProtocol = useProtocolStore((state) => state.removeProtocol);
  const [draft, setDraft] = useState<ProtocolDraft>(() => emptyProtocolDraft(MODELS[0]?.modelId ?? ''));
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState('Complete the planning fields. A protocol describes a plan and contains no results.');
  const deleteDialogRef = useAlertDialogFocus(pendingDeleteId !== null, () => setPendingDeleteId(null));

  const adapter = getExperimentAdapter(draft.modelId);
  const validation = validateProtocolDraft(draft);
  const variables = listIndependentVariables(draft.modelId);
  const errorFor = (needle: string) => validation.errors.find((message) => message.toLowerCase().includes(needle));

  const preview = useMemo(() => {
    if (!validation.valid) return null;
    return createProtocolFromDraft(draft, protocols.map((item) => ({ id: `preview-${item.id}` })), 'Preview timestamp');
    // The preview ID is replaced on save; no state is persisted here.
  }, [draft, protocols, validation.valid]);

  const update = (patch: Partial<ProtocolDraft>, message?: string) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setLoadedId(null);
    setStatus(
      message ??
        'Protocol plan changed. This is still a plan only; no model has run and no hypothesis is proven.',
    );
  };

  const selectModel = (modelId: string) => {
    const next = emptyProtocolDraft(modelId);
    setDraft((previous) => ({
      ...next,
      title: previous.title,
      researchQuestion: previous.researchQuestion,
      hypothesis: previous.hypothesis,
      background: previous.background,
    }));
    setLoadedId(null);
    setStatus('Model changed. Numeric parameter, initial condition, seed, and default limitations were reset for the selected model.');
  };

  const selectVariable = (key: string) => {
    const spec = variables.find((item) => item.key === key);
    const base = typeof spec?.defaultValue === 'number' ? spec.defaultValue : 0;
    update({
      independentVariableKey: key,
      independentMin: spec?.min ?? base,
      independentMax: spec?.max ?? base,
      plannedValue: base,
    });
  };

  const handleSave = () => {
    if (!validation.valid) return;
    const protocol = createProtocolFromDraft(draft, protocols);
    const result = addProtocol(protocol);
    if (!result.ok) {
      setStatus(result.message);
      return;
    }
    setLoadedId(protocol.id);
    setStatus(`${result.message} Saved as ${protocol.id}. No model was executed.`);
  };

  const loadProtocol = (protocol: ExperimentProtocol) => {
    const seedDefault = protocol.seedPolicy.baseSeed;
    setDraft({
      title: protocol.title,
      researchQuestion: protocol.researchQuestion,
      hypothesis: protocol.hypothesis,
      background: protocol.background,
      modelId: protocol.modelId,
      independentVariableKey: protocol.independentVariable.key,
      independentMin: protocol.independentVariable.min,
      independentMax: protocol.independentVariable.max,
      plannedValue: protocol.independentVariable.plannedValue,
      dependentVariable: protocol.dependentVariable,
      controlledNotes: protocol.controlledNotes,
      plannedAnalysis: protocol.plannedAnalysis,
      expectedLimitations: protocol.expectedLimitations.join('\n'),
      seedMode: protocol.seedPolicy.mode === 'increment' ? 'increment' : 'fixed',
      baseSeed: seedDefault,
      initialCondition: null,
    });
    setLoadedId(protocol.id);
    setPendingDeleteId(null);
    setStatus(`Loaded saved protocol ${protocol.id}. Nothing has run.`);
  };

  const useInStudio = () => {
    if (!preview) return;
    try {
      const studioDraft = protocolToDraft(preview);
      onUseInStudio(studioDraft, preview.title || 'Experiment protocol');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The protocol could not be prepared for the studio.');
    }
  };

  const seedKey = adapter?.seed.mode === 'parameter' ? adapter.seed.parameterKey : null;

  return (
    <div className="grid gap-8 lg:grid-cols-12" data-testid="experiment-designer">
      <div className="min-w-0 space-y-8 lg:col-span-8">
        <header className="border-b border-line pb-5">
          <p className="label-mono text-orange-text">EXPERIMENT DESIGNER · M10 · Hypothesis &amp; protocol builder</p>
          <h2 className="mt-2 font-display text-[clamp(2rem,4vw,2.85rem)] leading-[1.04] tracking-[-0.015em] text-ink">
            Experiment Designer
          </h2>
          <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-soft">
            Structure a question, hypothesis, variables, range, controls, seed policy, analysis plan, and expected limits
            before running anything. A valid protocol can prepopulate the existing Experiment Studio configuration; it
            does not execute a model or prove a hypothesis.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="info" dot>Plan only · no execution</Badge>
            <Badge tone="neutral">Protocol schema 1</Badge>
            <Badge tone="neutral">{protocols.length} saved locally</Badge>
          </div>
        </header>

        <section aria-labelledby="designer-question-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5">
          <h3 id="designer-question-heading" className="font-display text-2xl leading-tight text-ink">1 · Question and hypothesis</h3>
          <div className="mt-4 space-y-4">
            <Field id="protocol-title" label="Protocol title" error={errorFor('title')}>
              <input id="protocol-title" type="text" maxLength={300} value={draft.title} onChange={(event) => update({ title: event.target.value })} className={INPUT} placeholder="For example: LIF firing rate across injected current" />
            </Field>
            <Field id="protocol-question" label="Research question" error={errorFor('research question')}>
              <textarea id="protocol-question" rows={2} maxLength={5000} value={draft.researchQuestion} onChange={(event) => update({ researchQuestion: event.target.value })} className={AREA} placeholder="What are you trying to find out?" />
            </Field>
            <Field id="protocol-hypothesis" label="Hypothesis or prediction" error={errorFor('hypothesis')} hint="State a testable expectation. Matching simulated output would support the model prediction, not prove the hypothesis about biology.">
              <textarea id="protocol-hypothesis" rows={2} maxLength={5000} value={draft.hypothesis} onChange={(event) => update({ hypothesis: event.target.value })} className={AREA} placeholder="Predict the direction or size of the effect, with its scope." />
            </Field>
            <Field id="protocol-background" label="Scientific background (optional)" error={errorFor('background')}>
              <textarea id="protocol-background" rows={3} maxLength={10000} value={draft.background} onChange={(event) => update({ background: event.target.value })} className={AREA} placeholder="Context, relevant theory, and why this model is appropriate." />
            </Field>
          </div>
        </section>

        <section aria-labelledby="designer-model-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5">
          <h3 id="designer-model-heading" className="font-display text-2xl leading-tight text-ink">2 · Model and variables</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field id="protocol-model" label="Registered model" error={errorFor('model')}>
              <select id="protocol-model" value={draft.modelId} onChange={(event) => selectModel(event.target.value)} className={INPUT}>
                {MODELS.map((item) => (
                  <option key={item.modelId} value={item.modelId}>{item.laboratoryName} · {item.modelName} v{item.modelVersion}</option>
                ))}
              </select>
            </Field>
            <Field id="protocol-independent" label="Independent variable" hint="Approved numeric model parameters only; seeds and non-numeric fields are excluded." error={errorFor('independent')}>
              <select id="protocol-independent" value={draft.independentVariableKey} onChange={(event) => selectVariable(event.target.value)} className={INPUT}>
                {variables.map((spec) => <option key={spec.key} value={spec.key}>{spec.label}{spec.unit ? ` (${spec.unit})` : ''}</option>)}
              </select>
            </Field>
            <Field id="protocol-min" label={`Minimum independent value${adapter?.parameters.find((item) => item.key === draft.independentVariableKey)?.unit ? ` (${adapter?.parameters.find((item) => item.key === draft.independentVariableKey)?.unit})` : ''}`} error={errorFor('minimum')}>
              <input id="protocol-min" type="number" step="any" value={Number.isFinite(draft.independentMin) ? draft.independentMin : ''} onChange={(event) => update({ independentMin: event.target.value === '' ? Number.NaN : Number(event.target.value) })} className={INPUT} />
            </Field>
            <Field id="protocol-max" label="Maximum independent value" error={errorFor('maximum')}>
              <input id="protocol-max" type="number" step="any" value={Number.isFinite(draft.independentMax) ? draft.independentMax : ''} onChange={(event) => update({ independentMax: event.target.value === '' ? Number.NaN : Number(event.target.value) })} className={INPUT} />
            </Field>
            <Field id="protocol-planned" label="Planned value for the studio preview" error={errorFor('planned value')} hint="Prepopulates one studio configuration inside the planned range; it is not a full sweep definition.">
              <input id="protocol-planned" type="number" step="any" value={Number.isFinite(draft.plannedValue) ? draft.plannedValue : ''} onChange={(event) => update({ plannedValue: event.target.value === '' ? Number.NaN : Number(event.target.value) })} className={INPUT} />
            </Field>
            <Field id="protocol-dependent" label="Dependent variable / output metric" error={errorFor('dependent')} hint="Name the actual engine output to measure, for example firing rate, final loss, or peak occupancy.">
              <input id="protocol-dependent" type="text" maxLength={1000} value={draft.dependentVariable} onChange={(event) => update({ dependentVariable: event.target.value })} className={INPUT} placeholder="For example: firingRateHz" />
            </Field>
          </div>
          {adapter && adapter.initialCondition ? (
            <div className="mt-4">
              <Field id="protocol-initial" label={`Planned initial condition: ${adapter.initialCondition.label} (${adapter.initialCondition.unit})`} error={errorFor('initial condition')}>
                <input id="protocol-initial" type="number" step={adapter.initialCondition.step ?? 0.5} value={draft.initialCondition ?? ''} onChange={(event) => update({ initialCondition: event.target.value === '' ? null : Number(event.target.value) })} className={INPUT} />
              </Field>
            </div>
          ) : null}
          {seedKey ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="protocol-seed-mode" label="Seed policy" hint="Fixed repeats the base seed. Increment describes planned repeated runs; the studio preview keeps only the base seed and never runs a series.">
                <select id="protocol-seed-mode" value={draft.seedMode} onChange={(event) => update({ seedMode: event.target.value === 'increment' ? 'increment' : 'fixed' })} className={INPUT}>
                  <option value="fixed">Fixed base seed</option>
                  <option value="increment">Increment seed across planned repeats</option>
                </select>
              </Field>
              <Field id="protocol-base-seed" label="Base seed" error={errorFor('base seed')}>
                <input id="protocol-base-seed" type="number" step="1" value={Number.isFinite(draft.baseSeed) ? draft.baseSeed : ''} onChange={(event) => update({ baseSeed: event.target.value === '' ? Number.NaN : Number(event.target.value) })} className={INPUT} />
              </Field>
            </div>
          ) : (
            <p className="mt-4 rounded-sm border border-line bg-paper px-3 py-2 text-xs leading-relaxed text-muted">
              This model configuration is deterministic: no random seed is consumed. The protocol records that explicitly.
            </p>
          )}
        </section>

        <section aria-labelledby="designer-plan-heading" className="rounded-sm border border-line bg-raised p-4 sm:p-5">
          <h3 id="designer-plan-heading" className="font-display text-2xl leading-tight text-ink">3 · Controls, analysis, and expected limits</h3>
          <div className="mt-4 space-y-4">
            <Field id="protocol-controls" label="Additional controlled variables or notes (optional)">
              <textarea id="protocol-controls" rows={2} maxLength={4000} value={draft.controlledNotes} onChange={(event) => update({ controlledNotes: event.target.value })} className={AREA} placeholder="Fixed parameters and settings are listed automatically from the selected model." />
            </Field>
            <Field id="protocol-analysis" label="Planned analysis" error={errorFor('planned analysis')} hint="State the metric, summary, table, or chart to inspect and how you will judge the prediction.">
              <textarea id="protocol-analysis" rows={3} maxLength={5000} value={draft.plannedAnalysis} onChange={(event) => update({ plannedAnalysis: event.target.value })} className={AREA} />
            </Field>
            <Field id="protocol-limits" label="Expected limitations" error={errorFor('limitations')} hint="One limitation per line. Defaults come from the registered model metadata.">
              <textarea id="protocol-limits" rows={4} maxLength={6000} value={draft.expectedLimitations} onChange={(event) => update({ expectedLimitations: event.target.value })} className={AREA} />
            </Field>
          </div>
          {!validation.valid ? (
            <div role="alert" data-testid="protocol-validation-errors" className="mt-4 rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-3">
              <p className="text-sm font-medium text-danger">Fix these protocol issues:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-danger">
                {[...new Set(validation.errors)].map((message) => <li key={message}>{message}</li>)}
              </ul>
            </div>
          ) : (
            <p className="mt-4 text-sm text-positive">Protocol plan is valid. Saving stores a plan only; using it in the studio loads configuration without results.</p>
          )}
          <p role="status" aria-live="polite" data-testid="protocol-status" className="mt-3 text-xs leading-relaxed text-muted">{status}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={handleSave} disabled={!validation.valid} data-testid="save-protocol">
              <Icon name="document" className="h-4 w-4" /> Save protocol
            </Button>
            <Button variant="accent" size="sm" onClick={useInStudio} disabled={!preview} data-testid="protocol-use-in-studio">
              <Icon name="flask" className="h-4 w-4" /> Open configuration in Studio
            </Button>
            {loadedId && preview ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => downloadText(protocolToMarkdownFilename(preview), protocolToMarkdown(preview), 'text/markdown;charset=utf-8')}>
                  Download Markdown
                </Button>
                <Button variant="ghost" size="sm" onClick={() => downloadText(`${loadedId}.protocol.json`, exportProtocolJson({ ...preview, id: loadedId }), 'application/json')}>
                  Export JSON
                </Button>
              </>
            ) : null}
          </div>
        </section>
      </div>

      <aside className="min-w-0 space-y-5 lg:col-span-4">
        <section className="rounded-sm border border-line bg-raised">
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-display text-2xl leading-tight text-ink">Protocol preview</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">A structured plan, separate from results. Model outputs must be interpreted later against this plan, not confused with proof.</p>
          </div>
          {preview ? (
            <div className="space-y-2 px-4 py-3 text-xs leading-relaxed text-ink-soft" data-testid="protocol-preview">
              <p><span className="font-medium text-ink">Model:</span> {preview.modelId} v{preview.modelVersion}</p>
              <p><span className="font-medium text-ink">Independent:</span> {preview.independentVariable.label} ({preview.independentVariable.key}), {preview.independentVariable.min}–{preview.independentVariable.max} {preview.independentVariable.unit}; planned {preview.independentVariable.plannedValue}</p>
              <p><span className="font-medium text-ink">Dependent:</span> {preview.dependentVariable}</p>
              <p><span className="font-medium text-ink">Seed:</span> {preview.seedPolicy.description}</p>
              <p><span className="font-medium text-ink">Controls:</span> {preview.controlledVariables.length} fixed fields listed automatically{preview.controlledNotes ? ' plus notes' : ''}</p>
              <p><span className="font-medium text-ink">Expected limitations:</span> {preview.expectedLimitations.length}</p>
            </div>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">Complete the required fields to preview the protocol.</p>
          )}
        </section>

        <section className="rounded-sm border border-line bg-raised">
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-display text-2xl leading-tight text-ink">Saved protocols</h2>
            <p className="mt-1 text-xs text-muted">{protocols.length} local protocols · separate from run history, experiments, and sweeps</p>
          </div>
          {protocols.length === 0 ? (
            <p className="px-4 py-4 text-xs leading-relaxed text-muted" data-testid="protocol-library-empty">No saved protocols yet. Saving a valid plan keeps it only in this browser.</p>
          ) : (
            <ul className="divide-y divide-line">
              {protocols.map((protocol) => (
                <li key={protocol.id} className="px-4 py-3" data-testid="protocol-entry">
                  <p className="text-sm font-medium text-ink">{protocol.title}</p>
                  <p className="mt-0.5 break-words font-mono text-[10.5px] text-muted">{protocol.id} · {protocol.modelId} v{protocol.modelVersion} · {formatDateShort(protocol.createdAt)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => loadProtocol(protocol)} data-testid="load-protocol">Load</Button>
                    <Button variant="ghost" size="sm" onClick={() => setPendingDeleteId(protocol.id)} data-testid="delete-protocol">Delete</Button>
                  </div>
                  {pendingDeleteId === protocol.id ? (
                    <div ref={deleteDialogRef} role="alertdialog" aria-label={`Confirm delete ${protocol.title}`} tabIndex={-1} className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2.5 outline-none" data-testid="protocol-delete-confirmation">
                      <p className="text-xs leading-relaxed text-danger">
                        Delete “{protocol.title}” from the local protocol library? Saved experiments, sweeps, and run history are not affected.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button variant="ghost" size="sm" className="text-danger" onClick={() => { removeProtocol(protocol.id); if (loadedId === protocol.id) setLoadedId(null); setPendingDeleteId(null); setStatus(`Deleted protocol ${protocol.id}.`); }}>Confirm delete</Button>
                        <Button variant="secondary" size="sm" onClick={() => setPendingDeleteId(null)} data-autofocus data-testid="cancel-delete-protocol">Cancel</Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
