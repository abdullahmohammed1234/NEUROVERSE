import { useMemo, useState, type KeyboardEvent } from 'react';
import { CompactNumberField } from '@/components/scientific/CompactNumberField';
import {
  FieldGroup,
  LabNumberField,
  SegmentedControl,
  collectValidationErrors,
  errorCountOf,
} from '@/components/scientific/LabNumberField';
import { ReferenceList } from '@/components/scientific/ReferenceList';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  ARTIFICIAL_MAX_EPOCHS,
  ARTIFICIAL_MAX_HIDDEN_DIM,
  ARTIFICIAL_MAX_INPUT_DIM,
  ARTIFICIAL_MAX_OUTPUT_DIM,
  ARTIFICIAL_MAX_SEED,
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialNetworkModel,
  artificialSettingsFor,
  buildDataset,
  computeLoss,
  createNetwork,
  predictClass,
  targetClass,
  validateArtificialConfiguration,
  type ArtificialNetwork,
  type ArtificialNetworkParameterKey,
  type ArtificialNetworkParameters,
  type DatasetSample,
} from '@/engine/learning/artificial';
import {
  cloneArtificialNetwork,
  inspectForwardPass,
  inspectTrainingRun,
  inspectTrainingStep,
  type ForwardInspection,
  type TrainingStepInspection,
  type UnitInspection,
  type WeightSnapshot,
} from '@/engine/learning/artificial/inspection';
import { spikingNetworkModel } from '@/engine/networks/spiking';
import { rateTimingModel } from '@/engine/networks/rate-coding';
import { cn } from '@/utils/cn';
import { formatDecimal, formatSigned } from '@/utils/format';

/**
 * M7 NEURAL NETWORK PLAYGROUND.
 *
 * An interactive, read-only inspection layer over the existing NEUROSYNTH
 * artificial feedforward network. It uses the actual model parameters,
 * teaching sets, forward pass, gradients, and training update; it adds no
 * model, equation, history schema, or background computation. Nothing here
 * writes run history or experiment records.
 */

type LayerStage = 'input' | 'hidden' | 'output' | 'all';
type NodeSelection = { readonly layer: 'hidden' | 'output'; readonly index: number };

interface Session {
  readonly network: ArtificialNetwork;
  readonly samples: readonly DatasetSample[];
  readonly initialLoss: number;
}

const RESET_KEYS: ReadonlySet<ArtificialNetworkParameterKey> = new Set([
  'inputDim',
  'hiddenDim',
  'outputDim',
  'activation',
  'dataset',
  'initSeed',
]);

const AXIS_LABEL = 'fill-[var(--viz-label)] font-mono text-[10.5px] tracking-[0.08em] uppercase';
const NODE_LABEL = 'fill-[var(--ink)] font-mono text-[11px] font-medium';
const NODE_VALUE = 'fill-[var(--viz-label)] font-mono text-[10px]';

type NodeLayer = 'input' | 'hidden' | 'output';

/** Stable unit identifier: I1 for inputs, H1 for hidden units, O1 for outputs. */
function unitCode(layer: NodeLayer, index: number): string {
  const prefix = layer === 'input' ? 'I' : layer === 'hidden' ? 'H' : 'O';
  return `${prefix}${index + 1}`;
}

function unitName(layer: NodeLayer, index: number): string {
  const role = layer === 'input' ? 'Input neuron' : layer === 'hidden' ? 'Hidden neuron' : 'Output neuron';
  return `${role} ${unitCode(layer, index)}`;
}

function unitRange(layer: NodeLayer, count: number): string {
  if (count <= 0) return '—';
  const first = unitCode(layer, 0);
  return count === 1 ? first : `${first}–${unitCode(layer, count - 1)}`;
}

function unitWord(count: number): string {
  return count === 1 ? 'unit' : 'units';
}

function fmt(value: number, digits = 3): string {
  return Number.isFinite(value) ? formatDecimal(value, digits) : '—';
}

function fmtSigned(value: number, digits = 4): string {
  return Number.isFinite(value) ? formatSigned(value, digits) : '—';
}

function formatVector(values: readonly number[], digits = 3): string {
  return `[${values.map((value) => fmt(value, digits)).join(', ')}]`;
}

function createSession(params: ArtificialNetworkParameters): Session | null {
  if (!validateArtificialConfiguration(params, artificialSettingsFor(params)).valid) return null;
  try {
    const samples = buildDataset(params.dataset, params.inputDim, params.outputDim);
    const network = createNetwork(
      params.inputDim,
      params.hiddenDim,
      params.outputDim,
      params.activation,
      params.initSeed,
    );
    return { network, samples, initialLoss: computeLoss(network, samples) };
  } catch {
    return null;
  }
}

function snapshotOf(epoch: number, loss: number, network: ArtificialNetwork): WeightSnapshot {
  return { epoch, loss, network: cloneArtificialNetwork(network) };
}

function initialSessionState() {
  const params: ArtificialNetworkParameters = { ...DEFAULT_ARTIFICIAL_PARAMETERS };
  const session = createSession(params) as Session;
  return { params, session };
}

/* --------------------------------------------------------------- diagrams */

interface EdgeView {
  readonly id: string;
  readonly kind: 'hidden' | 'output';
  readonly from: number;
  readonly to: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly weight: number;
}

function NetworkDiagram({
  network,
  inspection,
  inputs,
  showHidden,
  showOutput,
  selectedNode,
  selectedConnectionId,
  onSelectNode,
  onHoverConnection,
  epoch,
  stage,
}: {
  readonly network: ArtificialNetwork;
  readonly inspection: ForwardInspection | null;
  readonly inputs: readonly number[];
  readonly showHidden: boolean;
  readonly showOutput: boolean;
  readonly selectedNode: NodeSelection | null;
  readonly selectedConnectionId: string;
  readonly onSelectNode: (selection: NodeSelection) => void;
  readonly onHoverConnection: (id: string) => void;
  readonly epoch: number;
  readonly stage: LayerStage;
}) {
  const width = 780;
  const maxUnits = Math.max(network.inputDim, network.hiddenDim, network.outputDim);
  const height = Math.max(300, maxUnits * 64 + 88);
  const top = 58;
  const bottom = height - 46;
  const xs = { input: 108, hidden: 390, output: 672 } as const;
  const yFor = (index: number, count: number): number => top + ((index + 0.5) * (bottom - top)) / count;
  const radius = 20;

  const inputPositions = Array.from({ length: network.inputDim }, (_, i) => ({
    x: xs.input,
    y: yFor(i, network.inputDim),
  }));
  const hiddenPositions = Array.from({ length: network.hiddenDim }, (_, i) => ({
    x: xs.hidden,
    y: yFor(i, network.hiddenDim),
  }));
  const outputPositions = Array.from({ length: network.outputDim }, (_, i) => ({
    x: xs.output,
    y: yFor(i, network.outputDim),
  }));

  const edges: EdgeView[] = [];
  network.hidden.weights.forEach((row, j) => {
    row.forEach((weight, i) => {
      const from = inputPositions[i] as { x: number; y: number };
      const to = hiddenPositions[j] as { x: number; y: number };
      edges.push({
        id: `h-${j}-${i}`,
        kind: 'hidden',
        from: i,
        to: j,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        weight,
      });
    });
  });
  network.output.weights.forEach((row, j) => {
    row.forEach((weight, i) => {
      const from = hiddenPositions[i] as { x: number; y: number };
      const to = outputPositions[j] as { x: number; y: number };
      edges.push({
        id: `o-${j}-${i}`,
        kind: 'output',
        from: i,
        to: j,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        weight,
      });
    });
  });

  const maxAbsWeight = Math.max(1e-9, ...edges.map((edge) => Math.abs(edge.weight)));
  const activationColor = (value: number): string =>
    value >= 0 ? 'var(--viz-node-jade)' : 'var(--viz-signal)';
  const activationOpacity = (value: number): number =>
    Math.min(1, Math.max(0, Math.abs(value))) * 0.34;

  const inputRange = unitRange('input', network.inputDim);
  const hiddenRange = unitRange('hidden', network.hiddenDim);
  const outputRange = unitRange('output', network.outputDim);
  const label = `Network architecture diagram: ${network.inputDim} input ${unitWord(network.inputDim)} (${inputRange}), ${network.hiddenDim} hidden ${unitWord(network.hiddenDim)} (${hiddenRange}) with ${network.activation} activation, and ${network.outputDim} output ${unitWord(network.outputDim)} (${outputRange}), fully connected between adjacent layers. Node IDs: I = input, H = hidden, O = output. Current epoch ${epoch}; layer view ${stage}. Edge thickness shows weight magnitude; jade edges are positive and orange edges are negative. Hidden and output neurons are focusable buttons; every weight is listed in the tables below.`;

  const activateNodeFromKey = (event: KeyboardEvent<SVGGElement>, activate: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate();
    }
  };

  const renderNode = (
    key: string,
    unitId: string,
    cx: number,
    cy: number,
    valueText: string,
    fill: string,
    fillOpacity: number,
    isSelected: boolean,
    interactive: boolean,
    ariaLabel: string,
    onSelect?: () => void,
  ) => (
    <g
      key={key}
      data-testid={`np-node-${unitId.toLowerCase()}`}
      data-unit-id={unitId}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? ariaLabel : undefined}
      aria-pressed={interactive ? isSelected : undefined}
      className={interactive ? 'cursor-pointer outline-none focus-visible:opacity-100' : undefined}
      onClick={interactive ? onSelect : undefined}
      onFocus={interactive ? onSelect : undefined}
      onKeyDown={interactive && onSelect ? (event) => activateNodeFromKey(event, onSelect) : undefined}
    >
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill={fill}
        fillOpacity={fillOpacity}
        stroke={isSelected ? 'var(--focus)' : 'var(--viz-line-strong)'}
        strokeWidth={isSelected ? 2.8 : 1.3}
      />
      <text x={cx} y={cy + 4} textAnchor="middle" className={NODE_LABEL}>
        {unitId}
      </text>
      {' '}
      <text x={cx} y={cy + radius + 15} textAnchor="middle" className={NODE_VALUE}>
        {valueText}
      </text>
    </g>
  );

  return (
    <div>
      <div tabIndex={0} role="group" aria-label="Scrollable network architecture diagram" className="overflow-x-auto rounded-sm border border-line bg-paper">
        <svg
          data-testid="np-network-svg"
          role="group"
          aria-label={label}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full min-w-[580px]"
        >
          <text x={xs.input} y={24} textAnchor="middle" className={AXIS_LABEL}>
            Input layer ({network.inputDim}) · {inputRange}
          </text>
          <text x={xs.hidden} y={24} textAnchor="middle" className={AXIS_LABEL}>
            Hidden layer ({network.hiddenDim}) · {network.activation} · {hiddenRange}
          </text>
          <text x={xs.output} y={24} textAnchor="middle" className={AXIS_LABEL}>
            Output layer ({network.outputDim}) · {outputRange}
          </text>

          {edges.map((edge) => {
            const selected = selectedConnectionId === edge.id;
            const normalized = Math.abs(edge.weight) / maxAbsWeight;
            const touchesSelectedNode =
              selectedNode !== null &&
              (edge.kind === 'hidden'
                ? selectedNode.layer === 'hidden' && selectedNode.index === edge.to
                : (selectedNode.layer === 'hidden' && selectedNode.index === edge.from) ||
                  (selectedNode.layer === 'output' && selectedNode.index === edge.to));
            return (
              <g
                key={edge.id}
                data-testid={`np-edge-${edge.id}`}
                data-selected={selected ? 'true' : 'false'}
                aria-hidden="true"
                onPointerEnter={() => onHoverConnection(edge.id)}
              >
                <line
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke={
                    edge.weight === 0
                      ? 'var(--viz-line-strong)'
                      : edge.weight > 0
                        ? 'var(--viz-node-jade)'
                        : 'var(--viz-signal)'
                  }
                  strokeWidth={selected ? 4.2 : 0.8 + normalized * 3.1}
                  strokeOpacity={selected ? 1 : Math.min(1, (touchesSelectedNode ? 0.4 : 0.24) + normalized * 0.58)}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}

          {inputPositions.map((position, index) => {
            const value = inputs[index];
            return renderNode(
              `input-${index}`,
              unitCode('input', index),
              position.x,
              position.y,
              Number.isFinite(value) ? `x ${fmt(value as number, 2)}` : 'x —',
              'var(--jade-wash)',
              0.85,
              false,
              false,
              '',
            );
          })}

          {hiddenPositions.map((position, index) => {
            const value = showHidden && inspection ? (inspection.hiddenActivation[index] as number) : null;
            const selected = selectedNode?.layer === 'hidden' && selectedNode.index === index;
            const code = unitCode('hidden', index);
            const valueText = value !== null ? `a ${fmt(value, 2)}` : 'a —';
            const activationNote = value !== null ? `activation ${fmt(value, 4)}` : 'activation not yet revealed';
            return renderNode(
              `h-${index}`,
              code,
              position.x,
              position.y,
              valueText,
              value !== null ? activationColor(value) : 'var(--paper-raised)',
              value !== null ? activationOpacity(value) : 0.9,
              selected,
              true,
              `${code} ${valueText}; ${unitName('hidden', index)}, ${activationNote}`,
              () => onSelectNode({ layer: 'hidden', index }),
            );
          })}

          {outputPositions.map((position, index) => {
            const value = showOutput && inspection ? (inspection.outputActivation[index] as number) : null;
            const selected = selectedNode?.layer === 'output' && selectedNode.index === index;
            const code = unitCode('output', index);
            const valueText = value !== null ? `a ${fmt(value, 2)}` : 'a —';
            const activationNote = value !== null ? `activation ${fmt(value, 4)}` : 'activation not yet revealed';
            return renderNode(
              `o-${index}`,
              code,
              position.x,
              position.y,
              valueText,
              value !== null ? activationColor(value) : 'var(--paper-raised)',
              value !== null ? activationOpacity(value) : 0.9,
              selected,
              true,
              `${code} ${valueText}; ${unitName('output', index)}, ${activationNote}`,
              () => onSelectNode({ layer: 'output', index }),
            );
          })}

          <text x={width / 2} y={height - 12} textAnchor="middle" className={AXIS_LABEL}>
            Information flows left to right · weights update during training
          </text>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] leading-snug text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-[var(--viz-node-jade)]" />
          Positive weight
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-[var(--viz-signal)]" />
          Negative weight
        </span>
        <span>Thicker line = larger |w|</span>
        <span>Node fill = sign of revealed activation, opacity = |a|</span>
        <span>Node IDs: I input · H hidden · O output</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- small parts */

function LayerResultTable({
  title,
  caption,
  units,
  sourcePrefix,
  testId,
  activation,
}: {
  readonly title: string;
  readonly caption: string;
  readonly units: readonly UnitInspection[];
  readonly sourcePrefix: string;
  readonly testId: string;
  readonly activation: ArtificialNetworkParameters['activation'];
}) {
  return (
    <div className="mt-4 first:mt-0">
      <h3 className="font-display text-xl leading-tight text-ink">{title}</h3>
      <div tabIndex={0} role="region" aria-label={`Scrollable ${title} table`} className="mt-2 overflow-x-auto rounded-sm border border-line">
        <table data-testid={testId} className="w-full min-w-[680px] border-collapse text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-raised">
            <tr className="border-b border-line-strong">
              <th scope="col" className="label-mono px-3 py-2 text-muted">Unit</th>
              <th scope="col" className="label-mono px-3 py-2 text-muted">Weighted inputs (w·x) + bias</th>
              <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Pre-activation z</th>
              <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Activation a = {activation === 'sigmoid' ? 'σ(z)' : 'tanh(z)'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {units.map((unit) => (
              <tr key={unit.index}>
                <th scope="row" className="whitespace-nowrap px-3 py-2 font-medium text-ink">
                  {title.replace(/ layer.*/i, '')} {unit.index + 1}
                </th>
                <td className="px-3 py-2 font-mono text-[11.5px] leading-relaxed text-ink-soft">
                  {unit.weightedInputs
                    .map((term) => `${fmt(term.weight, 3)}·${sourcePrefix}${term.sourceIndex + 1}(${fmt(term.input, 3)})`)
                    .join(' + ')}{' '}
                  + b({fmtSigned(unit.bias, 4)})
                </td>
                <td className="px-3 py-2 text-right font-mono text-ink">{fmt(unit.preActivation, 5)}</td>
                <td className="px-3 py-2 text-right font-mono font-medium text-jade-text">{fmt(unit.activation, 5)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LossTrace({
  initialLoss,
  lossHistory,
  epoch,
}: {
  readonly initialLoss: number;
  readonly lossHistory: readonly number[];
  readonly epoch: number;
}) {
  const values = [initialLoss, ...lossHistory];
  if (epoch === 0 || values.length < 2) {
    return (
      <div data-testid="np-loss-trace" className="rounded-sm border border-line bg-paper px-3 py-2.5 text-xs leading-relaxed text-ink-soft">
        Loss at epoch 0: <span className="font-mono text-ink">{fmt(initialLoss, 6)}</span>. No training epochs have been applied yet.
      </div>
    );
  }
  const width = 660;
  const height = 178;
  const margin = { top: 16, right: 18, bottom: 34, left: 58 };
  const plotRight = width - margin.right;
  const plotBottom = height - margin.bottom;
  const maxLoss = Math.max(1e-12, ...values);
  const x = (index: number) => margin.left + (index / Math.max(1, values.length - 1)) * (plotRight - margin.left);
  const y = (value: number) => plotBottom - (value / maxLoss) * (plotBottom - margin.top);
  const points = values.map((value, index) => `${x(index).toFixed(2)},${y(value).toFixed(2)}`).join(' ');
  const label = `Training loss from epoch 0 to epoch ${epoch}. Loss starts at ${fmt(initialLoss, 5)} and ends at ${fmt(values[values.length - 1] as number, 6)}. All ${values.length} points are computed full-batch losses.`;

  return (
    <div data-testid="np-loss-trace" className="rounded-sm border border-line bg-paper">
      <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full">
        <rect x={margin.left} y={margin.top} width={plotRight - margin.left} height={plotBottom - margin.top} fill="var(--viz-surface)" />
        <line x1={margin.left} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <line x1={margin.left} x2={margin.left} y1={margin.top} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <line x1={margin.left} x2={plotRight} y1={y(maxLoss)} y2={y(maxLoss)} className="stroke-[var(--viz-line)]" strokeDasharray="3 3" />
        <line x1={margin.left} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-[var(--viz-line-strong)]" />
        <polyline points={points} fill="none" stroke="var(--viz-signal)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(values.length - 1)} cy={y(values[values.length - 1] as number)} r={3.5} fill="var(--viz-signal)" />
        <text x={margin.left - 8} y={margin.top + 4} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[10px]">
          {maxLoss.toExponential(1)}
        </text>
        <text x={margin.left - 8} y={plotBottom + 4} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[10px]">
          0
        </text>
        <text x={margin.left} y={height - 10} textAnchor="start" className="fill-[var(--viz-label)] font-mono text-[10px]">
          Epoch 0
        </text>
        <text x={plotRight} y={height - 10} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[10px]">
          Epoch {epoch}
        </text>
        <text x={(margin.left + plotRight) / 2} y={height - 10} textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[10px] tracking-[0.08em] uppercase">
          Full-batch loss L over epochs
        </text>
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------- main */

export function NetworkPlayground() {
  const initial = useMemo(initialSessionState, []);
  const [params, setParams] = useState<ArtificialNetworkParameters>(initial.params);
  const [session, setSession] = useState<Session | null>(initial.session);
  const [baselineNetwork, setBaselineNetwork] = useState<ArtificialNetwork | null>(
    cloneArtificialNetwork(initial.session.network),
  );
  const [epoch, setEpoch] = useState(0);
  const [initialLoss, setInitialLoss] = useState(initial.session.initialLoss);
  const [lossHistory, setLossHistory] = useState<number[]>([]);
  const [currentLoss, setCurrentLoss] = useState(initial.session.initialLoss);
  const [snapshots, setSnapshots] = useState<WeightSnapshot[]>([
    snapshotOf(0, initial.session.initialLoss, initial.session.network),
  ]);
  const [selectedSnapshotEpoch, setSelectedSnapshotEpoch] = useState(0);
  const [lastStep, setLastStep] = useState<TrainingStepInspection | null>(null);
  const [lastRunInfo, setLastRunInfo] = useState<{
    readonly fromEpoch: number;
    readonly epochs: number;
    readonly lossBefore: number;
    readonly lossAfter: number;
  } | null>(null);
  const [selectedSampleIndex, setSelectedSampleIndex] = useState(0);
  const [inputValues, setInputValues] = useState<number[]>([...initial.session.samples[0].input]);
  const [layerStage, setLayerStage] = useState<LayerStage>('input');
  const [selectedNode, setSelectedNode] = useState<NodeSelection | null>({ layer: 'hidden', index: 0 });
  const [selectedConnectionId, setSelectedConnectionId] = useState('');
  const [statusMessage, setStatusMessage] = useState(
    `Initialised ${DEFAULT_ARTIFICIAL_PARAMETERS.inputDim}→${DEFAULT_ARTIFICIAL_PARAMETERS.hiddenDim}→${DEFAULT_ARTIFICIAL_PARAMETERS.outputDim} ${DEFAULT_ARTIFICIAL_PARAMETERS.activation} network with Xavier-uniform weights from mulberry32(seed ${DEFAULT_ARTIFICIAL_PARAMETERS.initSeed}). No training has been applied yet; run a forward pass or step through the layers.`,
  );

  const validation = useMemo(
    () => validateArtificialConfiguration(params, artificialSettingsFor(params)),
    [params],
  );
  const validationErrors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);

  const samples = session?.samples ?? [];
  const currentSample = session ? (session.samples[selectedSampleIndex] ?? session.samples[0] ?? null) : null;
  const inputsValid =
    session !== null &&
    inputValues.length === session.network.inputDim &&
    inputValues.every((value) => Number.isFinite(value));

  const forwardInspection = useMemo(() => {
    if (!session || !inputsValid) return null;
    try {
      return inspectForwardPass(session.network, inputValues);
    } catch {
      return null;
    }
  }, [session, inputsValid, inputValues]);

  const showHidden = layerStage !== 'input';
  const showOutput = layerStage === 'output' || layerStage === 'all';

  const sampleInputMatches =
    currentSample !== null &&
    inputValues.length === currentSample.input.length &&
    inputValues.every((value, index) => Number.isFinite(value) && Math.abs(value - (currentSample.input[index] as number)) <= 1e-12);

  const sampleSquaredError =
    forwardInspection && currentSample && forwardInspection.outputActivation.length === currentSample.target.length
      ? forwardInspection.outputActivation.reduce((sum, value, index) => {
          const target = currentSample.target[index] as number;
          return sum + (value - target) ** 2;
        }, 0)
      : null;

  const predictedClass = forwardInspection ? predictClass(forwardInspection.outputActivation) : null;
  const targetClassValue = currentSample ? targetClass(currentSample.target) : null;

  const connections = useMemo(() => {
    if (!session) return [];
    const list: {
      readonly id: string;
      readonly label: string;
      readonly weight: number;
      readonly gradient: number | null;
      readonly update: number | null;
    }[] = [];
    session.network.hidden.weights.forEach((row, j) => {
      row.forEach((weight, i) => {
        list.push({
          id: `h-${j}-${i}`,
          label: `Input neuron ${unitCode('input', i)} → Hidden neuron ${unitCode('hidden', j)}`,
          weight,
          gradient: lastStep ? (lastStep.gradients.hidden.weights[j]?.[i] ?? null) : null,
          update: lastStep ? (lastStep.weightUpdates.hidden.weights[j]?.[i] ?? null) : null,
        });
      });
    });
    session.network.output.weights.forEach((row, j) => {
      row.forEach((weight, i) => {
        list.push({
          id: `o-${j}-${i}`,
          label: `Hidden neuron ${unitCode('hidden', i)} → Output neuron ${unitCode('output', j)}`,
          weight,
          gradient: lastStep ? (lastStep.gradients.output.weights[j]?.[i] ?? null) : null,
          update: lastStep ? (lastStep.weightUpdates.output.weights[j]?.[i] ?? null) : null,
        });
      });
    });
    return list;
  }, [session, lastStep]);

  const selectedConnection =
    connections.find((connection) => connection.id === selectedConnectionId) ?? connections[0] ?? null;

  const selectedSnapshot =
    snapshots.find((snapshot) => snapshot.epoch === selectedSnapshotEpoch) ?? snapshots[snapshots.length - 1] ?? null;

  const forwardSummary = useMemo(() => {
    if (!session) return 'The network is not initialised because the configuration has validation errors.';
    if (!inputsValid) return 'Input values must be finite numbers before the forward pass can run.';
    const inputText = formatVector(inputValues, 2);
    if (!forwardInspection) return `Input layer: x = ${inputText}. The forward pass could not be computed for these inputs.`;
    if (layerStage === 'input') {
      return `Input layer: x = ${inputText}. Hidden and output layers have not been revealed yet. Use Run forward pass or Step forward.`;
    }
    const hiddenText = formatVector(forwardInspection.hiddenActivation, 4);
    if (layerStage === 'hidden') {
      return `Input layer: x = ${inputText}. Hidden activations (${params.activation}): ${hiddenText}. The output layer has not been revealed yet.`;
    }
    const outputText = formatVector(forwardInspection.outputActivation, 4);
    const predictionText = predictedClass !== null ? ` Predicted class ${predictedClass}.` : '';
    const targetText = currentSample
      ? ` Selected sample target ${formatVector(currentSample.target, 2)}.`
      : '';
    const errorText = sampleSquaredError !== null ? ` Squared error to selected sample target: ${fmt(sampleSquaredError, 5)}.` : '';
    return `Input layer: x = ${inputText}. Hidden activations (${params.activation}): ${hiddenText}. Output activations: ${outputText}.${predictionText}${targetText}${errorText}`;
  }, [session, inputsValid, inputValues, forwardInspection, layerStage, params.activation, predictedClass, currentSample, sampleSquaredError]);

  const lastStepPrediction = useMemo(() => {
    if (!session || !currentSample || !lastStep) return null;
    try {
      const inspection = inspectForwardPass(session.network, currentSample.input);
      const error = inspection.outputActivation.reduce((sum, value, index) => {
        const target = currentSample.target[index];
        return sum + (target === undefined ? 0 : (value - target) ** 2);
      }, 0);
      return {
        inspection,
        prediction: predictClass(inspection.outputActivation),
        error,
      };
    } catch {
      return null;
    }
  }, [session, currentSample, lastStep]);

  const gradientRows = useMemo(() => {
    if (!session || !lastStep) return [];
    const rows: {
      readonly label: string;
      readonly before: number;
      readonly gradient: number;
      readonly update: number;
      readonly after: number;
    }[] = [];
    session.network.hidden.weights.forEach((row, j) => {
      row.forEach((after, i) => {
        const update = lastStep.weightUpdates.hidden.weights[j]?.[i] ?? 0;
        rows.push({
          label: `Input ${i + 1} → Hidden ${j + 1} (w)`,
          before: after - update,
          gradient: lastStep.gradients.hidden.weights[j]?.[i] ?? 0,
          update,
          after,
        });
      });
      const biasAfter = session.network.hidden.biases[j] as number;
      const biasUpdate = lastStep.weightUpdates.hidden.biases[j] ?? 0;
      rows.push({
        label: `Hidden ${j + 1} bias`,
        before: biasAfter - biasUpdate,
        gradient: lastStep.gradients.hidden.biases[j] ?? 0,
        update: biasUpdate,
        after: biasAfter,
      });
    });
    session.network.output.weights.forEach((row, j) => {
      row.forEach((after, i) => {
        const update = lastStep.weightUpdates.output.weights[j]?.[i] ?? 0;
        rows.push({
          label: `Hidden ${i + 1} → Output ${j + 1} (w)`,
          before: after - update,
          gradient: lastStep.gradients.output.weights[j]?.[i] ?? 0,
          update,
          after,
        });
      });
      const biasAfter = session.network.output.biases[j] as number;
      const biasUpdate = lastStep.weightUpdates.output.biases[j] ?? 0;
      rows.push({
        label: `Output ${j + 1} bias`,
        before: biasAfter - biasUpdate,
        gradient: lastStep.gradients.output.biases[j] ?? 0,
        update: biasUpdate,
        after: biasAfter,
      });
    });
    return rows;
  }, [session, lastStep]);

  const snapshotRows = useMemo(() => {
    if (!session || !selectedSnapshot || !baselineNetwork) return [];
    const rows: {
      readonly label: string;
      readonly initial: number;
      readonly selected: number;
    }[] = [];
    session.network.hidden.weights.forEach((row, j) => {
      row.forEach((_, i) => {
        rows.push({
          label: `Input ${i + 1} → Hidden ${j + 1} (w)`,
          initial: baselineNetwork.hidden.weights[j]?.[i] ?? 0,
          selected: selectedSnapshot.network.hidden.weights[j]?.[i] ?? 0,
        });
      });
      rows.push({
        label: `Hidden ${j + 1} bias`,
        initial: baselineNetwork.hidden.biases[j] ?? 0,
        selected: selectedSnapshot.network.hidden.biases[j] ?? 0,
      });
    });
    session.network.output.weights.forEach((row, j) => {
      row.forEach((_, i) => {
        rows.push({
          label: `Hidden ${i + 1} → Output ${j + 1} (w)`,
          initial: baselineNetwork.output.weights[j]?.[i] ?? 0,
          selected: selectedSnapshot.network.output.weights[j]?.[i] ?? 0,
        });
      });
      rows.push({
        label: `Output ${j + 1} bias`,
        initial: baselineNetwork.output.biases[j] ?? 0,
        selected: selectedSnapshot.network.output.biases[j] ?? 0,
      });
    });
    return rows;
  }, [session, selectedSnapshot, baselineNetwork]);

  /* ------------------------------------------------------------- actions */

  const applyFreshSession = (nextSession: Session, message: string) => {
    const snapshot = snapshotOf(0, nextSession.initialLoss, nextSession.network);
    setSession(nextSession);
    setBaselineNetwork(cloneArtificialNetwork(nextSession.network));
    setEpoch(0);
    setInitialLoss(nextSession.initialLoss);
    setLossHistory([]);
    setCurrentLoss(nextSession.initialLoss);
    setSnapshots([snapshot]);
    setSelectedSnapshotEpoch(0);
    setLastStep(null);
    setLastRunInfo(null);
    setSelectedSampleIndex(0);
    setInputValues([...nextSession.samples[0].input]);
    setLayerStage('input');
    setSelectedNode({ layer: 'hidden', index: 0 });
    setSelectedConnectionId('');
    setStatusMessage(message);
  };

  const handleParamChange = (key: ArtificialNetworkParameterKey, value: number | string) => {
    const next: ArtificialNetworkParameters = { ...params, [key]: value } as ArtificialNetworkParameters;
    setParams(next);
    const check = validateArtificialConfiguration(next, artificialSettingsFor(next));
    if (!check.valid) {
      setSession(null);
      setBaselineNetwork(null);
      setSnapshots([]);
      setSelectedSnapshotEpoch(0);
      setLastStep(null);
      setLastRunInfo(null);
      setEpoch(0);
      setInitialLoss(Number.NaN);
      setLossHistory([]);
      setCurrentLoss(Number.NaN);
      setInputValues([]);
      setLayerStage('input');
      setSelectedNode(null);
      setSelectedConnectionId('');
      setStatusMessage('Configuration is invalid. Fix the highlighted fields to initialise a network.');
      return;
    }
    if (RESET_KEYS.has(key) || !session) {
      const nextSession = createSession(next);
      if (!nextSession) {
        setSession(null);
        setStatusMessage('The configuration could not be initialised.');
        return;
      }
      applyFreshSession(
        nextSession,
        `Configuration changed (${key}). Network re-initialised with Xavier-uniform weights from mulberry32(seed ${next.initSeed}); training progress reset.`,
      );
      return;
    }
    setLastStep(null);
    setLastRunInfo(null);
    setStatusMessage(
      key === 'learningRate'
        ? `Learning rate changed to ${fmt(next.learningRate, 3)}. Current weights and training history are kept; the last-step gradient display is cleared because it used the previous learning rate.`
        : `Epoch target changed to ${next.epochs}. Current weights and training history are kept; train or re-initialise when ready.`,
    );
  };

  const handleRestoreDefaults = () => {
    const defaults: ArtificialNetworkParameters = { ...DEFAULT_ARTIFICIAL_PARAMETERS };
    setParams(defaults);
    const nextSession = createSession(defaults);
    if (nextSession) {
      applyFreshSession(
        nextSession,
        `Defaults restored: ${defaults.inputDim}→${defaults.hiddenDim}→${defaults.outputDim} ${defaults.activation} network on ${defaults.dataset === 'xor' ? 'XOR' : 'two clusters'}, η ${defaults.learningRate}, ${defaults.epochs} epochs, seed ${defaults.initSeed}. Weights re-initialised; training progress reset.`,
      );
    }
  };

  const handleReinitialise = () => {
    if (!session) return;
    const nextSession = createSession(params);
    if (!nextSession) return;
    applyFreshSession(
      nextSession,
      `Network re-initialised with Xavier-uniform weights from mulberry32(seed ${params.initSeed}). Training progress reset; selected teaching sample and inputs restored.`,
    );
  };

  const handleSampleChange = (index: number) => {
    if (!session) return;
    const sample = session.samples[index];
    if (!sample) return;
    setSelectedSampleIndex(index);
    setInputValues([...sample.input]);
    setLayerStage('input');
    setStatusMessage(
      `Loaded teaching sample ${index + 1} (${sample.label}): x = ${formatVector(sample.input, 2)}, target = ${formatVector(sample.target, 2)}. Run or step the forward pass to inspect this input. No weights were changed.`,
    );
  };

  const handleInputChange = (index: number, raw: string) => {
    const parsed = raw.trim() === '' ? Number.NaN : Number(raw);
    setInputValues((previous) => previous.map((value, itemIndex) => (itemIndex === index ? parsed : value)));
    setLayerStage('input');
    setStatusMessage(
      Number.isFinite(parsed)
        ? `Input ${index + 1} changed to ${fmt(parsed, 4)}. Hidden and output activations are hidden so they cannot show values from the previous input; run or step the forward pass.`
        : `Input ${index + 1} is not a finite number. Enter a finite value to run the forward pass.`,
    );
  };

  const handleRunForward = () => {
    if (!session || !inputsValid || !forwardInspection) {
      setStatusMessage('Enter finite input values before running the forward pass.');
      return;
    }
    setLayerStage('all');
    const outputText = formatVector(forwardInspection.outputActivation, 4);
    const prediction = predictClass(forwardInspection.outputActivation);
    setStatusMessage(
      `Forward pass complete: hidden activations ${formatVector(forwardInspection.hiddenActivation, 4)}; output activations ${outputText}; predicted class ${prediction}. No weights were changed and no training step was applied.`,
    );
  };

  const handleStepForward = () => {
    if (!session || !inputsValid || !forwardInspection) {
      setStatusMessage('Enter finite input values before stepping through the forward pass.');
      return;
    }
    if (layerStage === 'input') {
      setLayerStage('hidden');
      setStatusMessage(
        `Step 1 of 2: hidden layer revealed for x = ${formatVector(inputValues, 3)}. Hidden activations (${params.activation}): ${formatVector(forwardInspection.hiddenActivation, 4)}. The output layer is still hidden.`,
      );
      return;
    }
    if (layerStage === 'hidden') {
      setLayerStage('output');
      setStatusMessage(
        `Step 2 of 2: output layer revealed. Output activations: ${formatVector(forwardInspection.outputActivation, 4)}; predicted class ${predictClass(forwardInspection.outputActivation)}.`,
      );
      return;
    }
    setStatusMessage('The output layer is already revealed. Select Replay layer steps to step through again, or edit the inputs.');
  };

  const handleReplayLayers = () => {
    setLayerStage('input');
    setStatusMessage('Layer view reset to the input layer. Hidden and output activations are hidden until you step or run the forward pass.');
  };

  const appendSnapshot = (snapshot: WeightSnapshot) => {
    setSnapshots((previous) => {
      const next = [...previous.filter((item) => item.epoch !== snapshot.epoch), snapshot].sort(
        (a, b) => a.epoch - b.epoch,
      );
      return next.length <= 141 ? next : [...next.slice(0, 70), ...next.slice(next.length - 70)];
    });
  };

  const handleTrainStep = () => {
    if (!session) return;
    try {
      const step = inspectTrainingStep(session.network, session.samples, params.learningRate);
      const nextEpoch = epoch + 1;
      const nextSnapshot = snapshotOf(nextEpoch, step.lossAfter, step.nextNetwork);
      setSession({ ...session, network: step.nextNetwork });
      setEpoch(nextEpoch);
      setLossHistory((previous) => [...previous, step.lossAfter]);
      setCurrentLoss(step.lossAfter);
      setLastStep(step);
      setLastRunInfo(null);
      appendSnapshot(nextSnapshot);
      setSelectedSnapshotEpoch(nextEpoch);
      const parameterCount =
        params.inputDim * params.hiddenDim +
        params.hiddenDim +
        params.hiddenDim * params.outputDim +
        params.outputDim;
      setStatusMessage(
        `Epoch ${nextEpoch} complete: full-batch loss ${fmt(step.lossBefore, 6)} → ${fmt(step.lossAfter, 6)} with learning rate ${fmt(params.learningRate, 3)}. All ${parameterCount} weights and biases were updated by the actual gradient-descent step; forward values, if revealed, now use the updated weights.`,
      );
    } catch (error) {
      setStatusMessage(`Training step failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  const handleTrainToEpochs = () => {
    if (!session) return;
    const targetEpochs = Math.trunc(params.epochs);
    const remaining = Math.max(0, targetEpochs - epoch);
    if (remaining === 0) {
      setStatusMessage(`The network is already at epoch ${epoch}; the configured target is ${targetEpochs} epochs. Re-initialise to train from the start.`);
      return;
    }
    try {
      const startEpoch = epoch;
      const run = inspectTrainingRun(session.network, session.samples, params.learningRate, remaining, 6);
      const finalEpoch = startEpoch + remaining;
      setSession({ ...session, network: run.finalNetwork });
      setEpoch(finalEpoch);
      setLossHistory((previous) => [...previous, ...run.lossHistory]);
      setCurrentLoss(run.finalLoss);
      setLastStep(null);
      setLastRunInfo({
        fromEpoch: startEpoch,
        epochs: remaining,
        lossBefore: run.initialLoss,
        lossAfter: run.finalLoss,
      });
      setSnapshots((previous) => {
        const map = new Map<number, WeightSnapshot>();
        for (const item of previous) map.set(item.epoch, item);
        for (const item of run.snapshots) {
          map.set(startEpoch + item.epoch, snapshotOf(startEpoch + item.epoch, item.loss, item.network));
        }
        return [...map.values()].sort((a, b) => a.epoch - b.epoch);
      });
      setSelectedSnapshotEpoch(finalEpoch);
      setStatusMessage(
        `Trained ${remaining} full-batch epoch${remaining === 1 ? '' : 's'} to epoch ${finalEpoch}: loss ${fmt(run.initialLoss, 6)} → ${fmt(run.finalLoss, 6)} with learning rate ${fmt(params.learningRate, 3)}. Loss history and weight snapshots come from the actual training run.`,
      );
    } catch (error) {
      setStatusMessage(`Training failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  };

  /* ------------------------------------------------------------- derived */

  const selectedUnit =
    session && forwardInspection && selectedNode
      ? selectedNode.layer === 'hidden'
        ? forwardInspection.hiddenUnits[selectedNode.index] ?? null
        : forwardInspection.outputUnits[selectedNode.index] ?? null
      : null;
  const selectedUnitRevealed =
    selectedNode !== null && (selectedNode.layer === 'hidden' ? showHidden : showOutput);
  const selectedWeights =
    session && selectedNode
      ? selectedNode.layer === 'hidden'
        ? session.network.hidden.weights[selectedNode.index] ?? []
        : session.network.output.weights[selectedNode.index] ?? []
      : [];
  const selectedBias =
    session && selectedNode
      ? selectedNode.layer === 'hidden'
        ? session.network.hidden.biases[selectedNode.index] ?? 0
        : session.network.output.biases[selectedNode.index] ?? 0
      : 0;
  const selectedSourceLabel = selectedNode?.layer === 'hidden' ? 'I' : 'H';

  const handleSelectNode = (selection: NodeSelection) => {
    setSelectedNode(selection);
    setStatusMessage(
      `Inspecting ${unitName(selection.layer, selection.index).replace(/^Hidden/, 'hidden').replace(/^Output/, 'output')}. Its bias and connection weights are shown from the current network; weighted inputs and activation are shown when that layer is revealed.`,
    );
  };

  return (
    <div data-testid="network-playground" className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
      <header className="border-b border-line pb-6">
        <p className="label-mono text-orange-text">
          NEUROSYNTH · M7 · Neural Network Playground · Model {artificialNetworkModel.id} v{artificialNetworkModel.version}
        </p>
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[54rem]">
            <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
              Neural Network Playground
            </h1>
            <p className="mt-3 max-w-[74ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Inspect the existing NEUROSYNTH feedforward network as it actually computes. Choose a
              teaching sample or enter inputs, step through the real forward pass, inspect every
              weighted input, gradient, and weight update, and watch the real weights change across
              training epochs. The architecture, equations, teaching sets, Xavier initialisation,
              loss, and backpropagation are those of {artificialNetworkModel.id} v
              {artificialNetworkModel.version}; this view adds no new model.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive" dot>M7 · Interactive</Badge>
              <Badge tone="neutral">
                {params.inputDim} → {params.hiddenDim} → {params.outputDim}
              </Badge>
              <Badge tone="neutral">{params.activation}</Badge>
              <Badge tone={epoch > 0 ? 'info' : 'neutral'}>
                Epoch {epoch} / {params.epochs}
              </Badge>
            </div>
            <p className="max-w-[44ch] text-xs leading-relaxed text-muted lg:text-right">
              Weights are actual Xavier-uniform values from <code>mulberry32(initSeed)</code>. Playground
              state stays local to this view and does not write run history or experiment records.
            </p>
          </div>
        </div>
      </header>

      <p
        role="status"
        aria-live="polite"
        data-testid="np-status"
        className="mt-4 rounded-sm border border-line bg-raised px-4 py-2.5 text-xs leading-relaxed text-ink-soft"
      >
        {statusMessage}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <aside className="min-w-0 lg:order-2 lg:col-span-4">
          <section aria-labelledby="np-controls-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 id="np-controls-heading" className="font-display text-2xl leading-tight text-ink">
                Controls
              </h2>
              <Badge tone={errorCount > 0 ? 'warning' : 'neutral'}>
                {errorCount > 0 ? `${errorCount} error${errorCount === 1 ? '' : 's'}` : 'Valid configuration'}
              </Badge>
            </div>

            {errorCount > 0 ? (
              <div role="alert" data-testid="np-validation-errors" className="border-b border-danger/40 bg-danger-wash px-4 py-3 text-xs text-danger">
                <p className="font-medium">Fix these validation issues to initialise or train the network:</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {validation.issues
                    .filter((issue) => issue.severity === 'error')
                    .map((issue) => (
                      <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>
                    ))}
                </ul>
              </div>
            ) : null}

            <FieldGroup title="Task & activation">
              <p className="mb-2 text-xs leading-relaxed text-muted">
                Same deterministic four-sample teaching sets and activation choices as the existing
                artificial-network model.
              </p>
              <div className="space-y-2.5">
                <div>
                  <p className="mb-1 text-xs text-ink-soft">Activation f(z)</p>
                  <SegmentedControl
                    label="Activation function"
                    value={params.activation}
                    options={[
                      { value: 'sigmoid', label: 'Sigmoid' },
                      { value: 'tanh', label: 'Tanh' },
                    ]}
                    onChange={(value) => handleParamChange('activation', value)}
                  />
                </div>
                <div>
                  <p className="mb-1 text-xs text-ink-soft">Dataset</p>
                  <SegmentedControl
                    label="Teaching dataset"
                    value={params.dataset}
                    options={[
                      { value: 'xor', label: 'XOR' },
                      { value: 'two-cluster', label: 'Two clusters' },
                    ]}
                    onChange={(value) => handleParamChange('dataset', value)}
                  />
                  <p className="mt-1 text-[11px] leading-snug text-muted">
                    XOR requires 2 inputs and 1 output (four samples). Two clusters works with any
                    supported dimensions (four samples, two per class).
                  </p>
                </div>
              </div>
            </FieldGroup>

            <FieldGroup title="Architecture">
              <LabNumberField
                id="np-input-dim"
                label="Input units"
                symbol="d_in"
                unit="units"
                value={params.inputDim}
                min={1}
                max={ARTIFICIAL_MAX_INPUT_DIM}
                step={1}
                error={validationErrors.get('inputDim')}
                onChange={(value) => handleParamChange('inputDim', value)}
              />
              <LabNumberField
                id="np-hidden-dim"
                label="Hidden units"
                symbol="d_h"
                unit="units"
                value={params.hiddenDim}
                min={1}
                max={ARTIFICIAL_MAX_HIDDEN_DIM}
                step={1}
                error={validationErrors.get('hiddenDim')}
                onChange={(value) => handleParamChange('hiddenDim', value)}
              />
              <LabNumberField
                id="np-output-dim"
                label="Output units"
                symbol="d_out"
                unit="units"
                value={params.outputDim}
                min={1}
                max={ARTIFICIAL_MAX_OUTPUT_DIM}
                step={1}
                error={validationErrors.get('outputDim')}
                onChange={(value) => handleParamChange('outputDim', value)}
              />
              <p className="mt-1 text-[11px] leading-snug text-muted">
                Same 1–4 inputs, 1–8 hidden units, and 1–4 outputs as the existing model. Changing
                architecture, activation, dataset, or seed re-initialises the network.
              </p>
            </FieldGroup>

            <FieldGroup title="Training">
              <LabNumberField
                id="np-learning-rate"
                label="Learning rate"
                symbol="η"
                unit="/step"
                value={params.learningRate}
                min={0.001}
                max={1}
                step={0.01}
                error={validationErrors.get('learningRate')}
                hint="Full-batch gradient descent: one update per epoch, gradient averaged over all four teaching samples."
                onChange={(value) => handleParamChange('learningRate', value)}
              />
              <LabNumberField
                id="np-epochs"
                label="Epochs"
                symbol="E"
                unit="steps"
                value={params.epochs}
                min={1}
                max={ARTIFICIAL_MAX_EPOCHS}
                step={10}
                error={validationErrors.get('epochs')}
                hint="Target epoch count for Train to epochs. One-epoch steps can be taken individually."
                onChange={(value) => handleParamChange('epochs', value)}
              />
              <CompactNumberField
                id="np-init-seed"
                label="Initialisation seed"
                symbol="s"
                unit="—"
                value={params.initSeed}
                step={1}
                error={validationErrors.get('initSeed')}
                hint={`Xavier-uniform weights from mulberry32(initSeed), 0–${ARTIFICIAL_MAX_SEED}; biases start at 0.`}
                onChange={(value) => handleParamChange('initSeed', value)}
              />
            </FieldGroup>

            <FieldGroup title="Forward pass">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleRunForward}
                  disabled={!session || !inputsValid}
                  data-testid="np-run-forward"
                >
                  <Icon name="play" className="h-4 w-4" />
                  Run forward pass
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleStepForward}
                  disabled={!session || !inputsValid || layerStage === 'output' || layerStage === 'all'}
                  data-testid="np-step-forward"
                >
                  <Icon name="arrow-right" className="h-4 w-4" />
                  Step forward
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReplayLayers}
                  disabled={!session || layerStage === 'input'}
                  data-testid="np-replay-layers"
                >
                  Replay layer steps
                </Button>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-muted">
                Step forward reveals the hidden layer first and the output layer second. Run forward
                pass reveals both at once. Values are computed from the current network and selected
                input, never from a lookup table.
              </p>
            </FieldGroup>

            <FieldGroup title="Training actions">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleTrainStep}
                  disabled={!session}
                  data-testid="np-train-one"
                >
                  Train 1 epoch
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleTrainToEpochs}
                  disabled={!session || epoch >= params.epochs}
                  data-testid="np-train-all"
                >
                  Train to {params.epochs} epochs
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" onClick={handleReinitialise} disabled={!session} data-testid="np-reinitialise">
                  <Icon name="reset" className="h-4 w-4" />
                  Re-initialise network
                </Button>
                <Button variant="ghost" size="sm" onClick={handleRestoreDefaults}>
                  Restore defaults
                </Button>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-muted">
                Train 1 epoch shows the full-batch gradients and the actual parameter updates for one
                iteration. Train to epochs continues from the current weights to the configured target.
              </p>
            </FieldGroup>

            <div className="border-t border-line px-4 py-3 text-[11px] leading-relaxed text-muted">
              {session
                ? `Current weights: epoch ${epoch} · ${currentLoss !== null && Number.isFinite(currentLoss) ? `loss ${fmt(currentLoss, 6)}` : 'loss unavailable'} · ${params.inputDim}×${params.hiddenDim} + ${params.hiddenDim} + ${params.hiddenDim}×${params.outputDim} + ${params.outputDim} = ${params.inputDim * params.hiddenDim + params.hiddenDim + params.hiddenDim * params.outputDim + params.outputDim} parameters.`
                : 'No network is initialised while the configuration is invalid.'}
            </div>
          </section>
        </aside>

        <div className="min-w-0 space-y-6 lg:order-1 lg:col-span-8">
          <section aria-labelledby="np-arch-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 id="np-arch-heading" className="font-display text-2xl leading-tight text-ink">
                Architecture &amp; forward pass
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{artificialNetworkModel.id}</Badge>
                <Badge tone={layerStage === 'input' ? 'neutral' : 'info'}>
                  {layerStage === 'input'
                    ? 'Inputs only'
                    : layerStage === 'hidden'
                      ? 'Hidden revealed'
                      : layerStage === 'output'
                        ? 'Output revealed'
                        : 'Full pass revealed'}
                </Badge>
              </div>
            </div>

            {!session || !currentSample ? (
              <div data-testid="np-unavailable" className="px-5 py-10 sm:px-8">
                <h3 className="font-display text-2xl leading-tight text-ink">No network initialised</h3>
                <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-soft">
                  The configuration is invalid, so no weights or activations are shown. Fix the
                  highlighted problems in the controls; the network will re-initialise with actual
                  Xavier-uniform weights for the corrected configuration.
                </p>
              </div>
            ) : (
              <>
                <div className="grid gap-5 border-b border-line p-4 sm:p-5 lg:grid-cols-12">
                  <div className="min-w-0 lg:col-span-8">
                    <h3 className="label-mono text-muted">Network diagram · actual architecture and weights</h3>
                    <div className="mt-2.5">
                      <NetworkDiagram
                        network={session.network}
                        inspection={forwardInspection}
                        inputs={inputValues}
                        showHidden={showHidden}
                        showOutput={showOutput}
                        selectedNode={selectedNode}
                        selectedConnectionId={selectedConnection?.id ?? ''}
                        onSelectNode={handleSelectNode}
                        onHoverConnection={setSelectedConnectionId}
                        epoch={epoch}
                        stage={layerStage}
                      />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-4 lg:col-span-4">
                    <div className="rounded-sm border border-line bg-paper p-3">
                      <label htmlFor="np-sample" className="label-mono block text-muted">
                        Teaching sample
                      </label>
                      <select
                        id="np-sample"
                        value={selectedSampleIndex}
                        onChange={(event) => handleSampleChange(Number(event.target.value))}
                        className="mt-1.5 h-9 w-full rounded-sm border border-line bg-raised px-2 text-sm text-ink"
                      >
                        {samples.map((sample, index) => (
                          <option key={`${index}-${sample.label}`} value={index}>
                            Sample {index + 1} · {sample.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-[11px] leading-snug text-muted">
                        Target: <span className="font-mono text-ink-soft">{formatVector(currentSample.target, 2)}</span>
                        {' · '}
                        {sampleInputMatches ? 'inputs match this sample' : 'custom inputs'}
                      </p>
                    </div>

                    <div className="rounded-sm border border-line bg-paper p-3" data-testid="np-inputs">
                      <p className="label-mono text-muted">Input values x</p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {inputValues.map((value, index) => (
                          <div key={index}>
                            <label htmlFor={`np-input-${index}`} className="block text-[11px] text-ink-soft">
                              Input {index + 1}
                            </label>
                            <input
                              id={`np-input-${index}`}
                              type="number"
                              inputMode="decimal"
                              step={0.05}
                              value={Number.isFinite(value) ? String(value) : ''}
                              aria-label={`Input ${index + 1} value`}
                              aria-invalid={Number.isFinite(value) ? undefined : true}
                              onChange={(event) => handleInputChange(index, event.target.value)}
                              className={cn(
                                'mt-1 h-8 w-full rounded-sm border bg-raised px-2 text-right font-mono text-xs text-ink',
                                Number.isFinite(value) ? 'border-line' : 'border-danger',
                              )}
                            />
                          </div>
                        ))}
                      </div>
                      {!inputsValid ? (
                        <p role="alert" data-testid="np-input-error" className="mt-2 text-xs leading-snug text-danger">
                          Every input value must be a finite number.
                        </p>
                      ) : null}
                      <p className="mt-2 text-[11px] leading-snug text-muted">
                        Teaching samples lie in [0, 1]; the forward pass accepts any finite real
                        inputs, as the existing decision-boundary grid does. Editing inputs hides old
                        activations until you run or step again.
                      </p>
                    </div>

                    <div className="rounded-sm border border-line bg-paper p-3" data-testid="np-node-detail">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="np-node-select" className="label-mono text-muted">
                          Inspect neuron
                        </label>
                        <select
                          id="np-node-select"
                          value={selectedNode ? `${selectedNode.layer}:${selectedNode.index}` : ''}
                          onChange={(event) => {
                            const [layer, indexText] = event.target.value.split(':');
                            if ((layer === 'hidden' || layer === 'output') && indexText !== undefined) {
                              handleSelectNode({ layer, index: Number(indexText) });
                            }
                          }}
                          className="h-8 max-w-full rounded-sm border border-line bg-raised px-2 text-xs text-ink"
                        >
                          {Array.from({ length: session.network.hiddenDim }, (_, index) => (
                            <option key={`h-${index}`} value={`hidden:${index}`}>
                              Hidden neuron {unitCode('hidden', index)}
                            </option>
                          ))}
                          {Array.from({ length: session.network.outputDim }, (_, index) => (
                            <option key={`o-${index}`} value={`output:${index}`}>
                              Output neuron {unitCode('output', index)}
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectedNode ? (
                        <>
                          <h3 data-testid="np-node-title" className="mt-2 font-display text-lg leading-tight text-ink">
                            {unitName(selectedNode.layer, selectedNode.index)}
                          </h3>
                          <div tabIndex={0} role="region" aria-label="Scrollable selected neuron connection table" className="mt-2 overflow-x-auto rounded-sm border border-line">
                            <table data-testid="np-node-detail-table" className="w-full min-w-[380px] border-collapse text-left text-[11px]">
                              <caption className="sr-only">
                                Incoming connections, weights, source values, and contributions for the selected neuron
                              </caption>
                              <thead className="bg-raised">
                                <tr className="border-b border-line">
                                  <th scope="col" className="label-mono px-2 py-1.5 text-muted">Source</th>
                                  <th scope="col" className="label-mono px-2 py-1.5 text-right text-muted">Weight w</th>
                                  <th scope="col" className="label-mono px-2 py-1.5 text-right text-muted">Input s</th>
                                  <th scope="col" className="label-mono px-2 py-1.5 text-right text-muted">w·s</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {selectedWeights.map((weight, sourceIndex) => {
                                  const term =
                                    selectedUnit && selectedUnitRevealed
                                      ? selectedUnit.weightedInputs[sourceIndex] ?? null
                                      : null;
                                  return (
                                    <tr key={sourceIndex}>
                                      <th scope="row" className="px-2 py-1.5 font-mono font-normal text-ink-soft">
                                        {selectedSourceLabel}
                                        {sourceIndex + 1}
                                      </th>
                                      <td className="px-2 py-1.5 text-right font-mono text-ink">{fmtSigned(weight, 4)}</td>
                                      <td className="px-2 py-1.5 text-right font-mono text-ink-soft">
                                        {term ? fmt(term.input, 4) : '—'}
                                      </td>
                                      <td className="px-2 py-1.5 text-right font-mono text-ink-soft">
                                        {term ? fmtSigned(term.contribution, 4) : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                                <tr className="bg-raised">
                                  <th scope="row" className="px-2 py-1.5 font-medium text-ink">Bias</th>
                                  <td className="px-2 py-1.5 text-right font-mono text-ink">{fmtSigned(selectedBias, 4)}</td>
                                  <td className="px-2 py-1.5 text-right font-mono text-muted">1</td>
                                  <td className="px-2 py-1.5 text-right font-mono text-ink-soft">{fmtSigned(selectedBias, 4)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          {selectedUnitRevealed && selectedUnit ? (
                            <dl className="mt-2 space-y-1 text-[11px] text-ink-soft">
                              <div className="flex flex-wrap justify-between gap-2">
                                <dt>Weighted sum + bias z</dt>
                                <dd className="font-mono text-ink">{fmt(selectedUnit.preActivation, 5)}</dd>
                              </div>
                              <div className="flex flex-wrap justify-between gap-2">
                                <dt>
                                  Activation a = {params.activation === 'sigmoid' ? 'σ(z)' : 'tanh(z)'}
                                </dt>
                                <dd className="font-mono font-medium text-jade-text">{fmt(selectedUnit.activation, 5)}</dd>
                              </div>
                            </dl>
                          ) : (
                            <p className="mt-2 text-[11px] leading-snug text-muted">
                              Run forward pass or step to this layer to reveal the source values,
                              weighted contributions, pre-activation, and activation. Weights and bias
                              above are current.
                            </p>
                          )}
                        </>
                      ) : null}
                    </div>

                    <div className="rounded-sm border border-line bg-paper p-3" data-testid="np-connection-detail">
                      <label htmlFor="np-connection-select" className="label-mono block text-muted">
                        Inspect connection
                      </label>
                      <select
                        id="np-connection-select"
                        value={selectedConnection?.id ?? ''}
                        onChange={(event) => setSelectedConnectionId(event.target.value)}
                        className="mt-1.5 h-8 w-full rounded-sm border border-line bg-raised px-2 text-xs text-ink"
                      >
                        {connections.map((connection) => (
                          <option key={connection.id} value={connection.id}>
                            {connection.label}
                          </option>
                        ))}
                      </select>
                      {selectedConnection ? (
                        <dl className="mt-2 space-y-1 text-[11px] text-ink-soft">
                          <div className="flex flex-wrap justify-between gap-2">
                            <dt>Current weight</dt>
                            <dd className="font-mono text-ink">{fmtSigned(selectedConnection.weight, 5)}</dd>
                          </div>
                          <div className="flex flex-wrap justify-between gap-2">
                            <dt>Last-step gradient ∂L/∂w</dt>
                            <dd className="font-mono text-ink">{selectedConnection.gradient !== null ? fmtSigned(selectedConnection.gradient, 5) : '—'}</dd>
                          </div>
                          <div className="flex flex-wrap justify-between gap-2">
                            <dt>Last-step update Δw = −η·g</dt>
                            <dd className="font-mono text-ink">{selectedConnection.update !== null ? fmtSigned(selectedConnection.update, 5) : '—'}</dd>
                          </div>
                        </dl>
                      ) : null}
                      <p className="mt-2 text-[11px] leading-snug text-muted">
                        Hover an edge in the diagram to select it, or choose here with the keyboard.
                        The weight evolution table below lists every connection.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-xl leading-tight text-ink">Layer-by-layer computation</h3>
                    <span className="font-mono text-[10.5px] text-muted">
                      {layerStage === 'input'
                        ? 'Use Run forward pass or Step forward'
                        : layerStage === 'hidden'
                          ? 'Hidden layer computed; output still hidden'
                          : 'Output layer computed'}
                    </span>
                  </div>
                  <p
                    aria-live="polite"
                    data-testid="np-forward-summary"
                    className="mt-2 rounded-sm border border-line bg-paper px-3 py-2.5 text-xs leading-relaxed text-ink-soft"
                  >
                    {forwardSummary}
                  </p>

                  {showHidden && forwardInspection ? (
                    <LayerResultTable
                      title="Hidden layer results"
                      caption="Hidden unit weighted inputs, pre-activations, and activations from the actual forward pass"
                      units={forwardInspection.hiddenUnits}
                      sourcePrefix="x"
                      testId="np-hidden-table"
                      activation={params.activation}
                    />
                  ) : (
                    <p data-testid="np-hidden-pending" className="mt-4 border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                      Hidden layer not revealed yet. Select <span className="font-medium text-ink">Step forward</span> or{' '}
                      <span className="font-medium text-ink">Run forward pass</span>. No hidden activations are shown before computation.
                    </p>
                  )}

                  {showOutput && forwardInspection ? (
                    <>
                      <LayerResultTable
                        title="Output layer results"
                        caption="Output unit weighted inputs, pre-activations, and activations from the actual forward pass"
                        units={forwardInspection.outputUnits}
                        sourcePrefix="h"
                        testId="np-output-table"
                        activation={params.activation}
                      />
                      <div data-testid="np-forward-prediction" className="mt-3 rounded-sm border border-jade/40 bg-jade-wash px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
                        <p className="label-mono text-jade-text">Forward pass output</p>
                        <p className="mt-1.5">
                          Output activation a ={' '}
                          <span className="font-mono text-ink">{formatVector(forwardInspection.outputActivation, 5)}</span>
                          {' · '}pre-activation z ={' '}
                          <span className="font-mono text-ink">{formatVector(forwardInspection.outputPre, 5)}</span>
                        </p>
                        <p className="mt-1">
                          Predicted class <span className="font-mono font-medium text-ink">{predictedClass}</span>
                          {' · '}selected sample target{' '}
                          <span className="font-mono text-ink">{formatVector(currentSample.target, 2)}</span>
                          {targetClassValue !== null ? ` (target class ${targetClassValue})` : ''}
                          {' · '}squared error to selected sample target{' '}
                          <span className="font-mono text-ink">{sampleSquaredError !== null ? fmt(sampleSquaredError, 6) : '—'}</span>
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          {sampleInputMatches
                            ? 'Inputs match the selected teaching sample, so this is the sample’s actual forward-pass error.'
                            : 'Inputs are custom, so the squared error is computed against the selected sample’s target only as a comparison; it is not the sample’s own input error.'}
                        </p>
                      </div>
                    </>
                  ) : (
                    <p data-testid="np-output-pending" className="mt-4 border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                      Output layer not revealed yet.{' '}
                      {layerStage === 'input'
                        ? 'Step to the hidden layer first, then to the output layer, or run the full forward pass.'
                        : 'Select Step forward to reveal the output layer.'}
                    </p>
                  )}
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="np-training-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 id="np-training-heading" className="font-display text-2xl leading-tight text-ink">
                Training &amp; backpropagation
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">η {fmt(params.learningRate, 3)}</Badge>
                <Badge tone="neutral">Full batch · {session ? samples.length : '—'} samples</Badge>
              </div>
            </div>

            {!session ? (
              <p className="px-4 py-6 text-sm leading-relaxed text-ink-soft sm:px-5">
                Training is unavailable until the configuration is valid.
              </p>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                  <div className="min-w-0 bg-raised px-4 py-3.5">
                    <dt className="label-mono text-muted">Epoch / target</dt>
                    <dd className="mt-2 text-ink">
                      <span data-testid="np-epoch" className="block font-mono text-[1.5rem] leading-none">
                        {epoch} <span className="text-xs text-muted">/ {params.epochs}</span>
                      </span>
                      <span className="mt-1.5 block text-[11px] leading-snug text-muted">Full-batch updates applied</span>
                    </dd>
                  </div>
                  <div className="min-w-0 bg-raised px-4 py-3.5">
                    <dt className="label-mono text-muted">Current loss L</dt>
                    <dd className="mt-2 text-ink">
                      <span data-testid="np-current-loss" className="block break-words font-mono text-[1.35rem] leading-none">
                        {currentLoss !== null && Number.isFinite(currentLoss) ? fmt(currentLoss, 6) : '—'}
                      </span>
                      <span className="mt-1.5 block text-[11px] leading-snug text-muted">
                        Epoch 0 initial loss {fmt(initialLoss, 6)}
                      </span>
                    </dd>
                  </div>
                  <div className="min-w-0 bg-raised px-4 py-3.5">
                    <dt className="label-mono text-muted">Last one-epoch step</dt>
                    <dd className="mt-2 text-ink">
                      <span className="block break-words font-mono text-[1.35rem] leading-none">
                        {lastRunInfo
                          ? `${lastRunInfo.epochs} epochs`
                          : lastStep
                            ? `${fmtSigned(lastStep.lossAfter - lastStep.lossBefore, 5)}`
                            : '—'}
                      </span>
                      <span className="mt-1.5 block text-[11px] leading-snug text-muted">
                        {lastRunInfo
                          ? `Loss ${fmt(lastRunInfo.lossBefore, 5)} → ${fmt(lastRunInfo.lossAfter, 5)}`
                          : lastStep
                            ? `Loss ${fmt(lastStep.lossBefore, 5)} → ${fmt(lastStep.lossAfter, 5)}`
                            : 'Train 1 epoch to record gradients'}
                      </span>
                    </dd>
                  </div>
                  <div className="min-w-0 bg-raised px-4 py-3.5">
                    <dt className="label-mono text-muted">Parameters</dt>
                    <dd className="mt-2 text-ink">
                      <span className="block font-mono text-[1.5rem] leading-none">
                        {params.inputDim * params.hiddenDim + params.hiddenDim + params.hiddenDim * params.outputDim + params.outputDim}
                      </span>
                      <span className="mt-1.5 block text-[11px] leading-snug text-muted">Weights + biases updated by gradient descent</span>
                    </dd>
                  </div>
                </dl>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <h3 className="font-display text-xl leading-tight text-ink">Training loss history</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Every point is an actual full-batch loss computed by the existing training
                    function after each epoch. The curve connects computed points only.
                  </p>
                  <div className="mt-2.5">
                    <LossTrace initialLoss={initialLoss} lossHistory={lossHistory} epoch={epoch} />
                  </div>
                </div>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl leading-tight text-ink">One-epoch gradients and weight updates</h3>
                    <span className="font-mono text-[10.5px] text-muted">
                      {lastStep ? `Computed at learning rate ${fmt(params.learningRate, 3)}` : 'No single-epoch step recorded'}
                    </span>
                  </div>
                  {lastStep && lastStepPrediction ? (
                    <div data-testid="np-last-step" className="mt-3">
                      <p className="rounded-sm border border-line bg-paper px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
                        Full-batch loss{' '}
                        <span className="font-mono text-ink">{fmt(lastStep.lossBefore, 6)}</span> →{' '}
                        <span className="font-mono text-ink">{fmt(lastStep.lossAfter, 6)}</span>. After the
                        update, the selected teaching sample ({currentSample?.label}) gives output a ={' '}
                        <span className="font-mono text-ink">{formatVector(lastStepPrediction.inspection.outputActivation, 5)}</span>,
                        predicted class <span className="font-mono text-ink">{lastStepPrediction.prediction}</span>,
                        target <span className="font-mono text-ink">{formatVector(currentSample?.target ?? [], 2)}</span>,
                        squared error <span className="font-mono text-ink">{fmt(lastStepPrediction.error, 6)}</span>.
                        Gradients below were evaluated at the pre-update weights; updates are the actual
                        change applied (Δw = −η·∂L/∂w; for biases too).
                      </p>
                      <div tabIndex={0} role="region" aria-label="Scrollable gradient and weight update table" className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                        <table data-testid="np-gradient-table" className="w-full min-w-[660px] border-collapse text-left text-[11px]">
                          <caption className="sr-only">
                            Full-batch gradient, update, and weight before and after for every parameter in the last one-epoch step
                          </caption>
                          <thead className="bg-raised">
                            <tr className="border-b border-line-strong">
                              <th scope="col" className="label-mono px-2.5 py-2 text-muted">Parameter</th>
                              <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Weight before</th>
                              <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Gradient ∂L/∂w</th>
                              <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Update Δw</th>
                              <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Weight after</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {gradientRows.map((row) => (
                              <tr key={row.label}>
                                <th scope="row" className="whitespace-nowrap px-2.5 py-1.5 font-medium text-ink">{row.label}</th>
                                <td className="px-2.5 py-1.5 text-right font-mono text-ink-soft">{fmtSigned(row.before, 5)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-ink-soft">{fmtSigned(row.gradient, 5)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-ink">{fmtSigned(row.update, 5)}</td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-ink">{fmtSigned(row.after, 5)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <p data-testid="np-step-note" className="mt-2 text-xs leading-relaxed text-ink-soft">
                      No single-epoch step is stored for display.{' '}
                      {lastRunInfo
                        ? `The last action trained ${lastRunInfo.epochs} epochs as a block to epoch ${lastRunInfo.fromEpoch + lastRunInfo.epochs}; use Train 1 epoch to inspect full-batch gradients and the actual parameter update for one iteration.`
                        : 'Select Train 1 epoch to compute full-batch gradients and apply one actual gradient-descent update.'}
                    </p>
                  )}
                </div>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h3 className="font-display text-xl leading-tight text-ink">Weights over time</h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        Select an exact snapshot produced during this session. Change is relative to
                        the initialised epoch-0 weights; learning rate, activation, architecture, or
                        seed changes re-initialise the network.
                      </p>
                    </div>
                    <div className="min-w-[15rem] max-w-full">
                      <label htmlFor="np-snapshot-select" className="label-mono block text-muted">
                        Weight snapshot
                      </label>
                      <select
                        id="np-snapshot-select"
                        value={selectedSnapshot?.epoch ?? 0}
                        onChange={(event) => setSelectedSnapshotEpoch(Number(event.target.value))}
                        className="mt-1.5 h-9 w-full rounded-sm border border-line bg-paper px-2 text-xs text-ink"
                      >
                        {snapshots.map((snapshot) => (
                          <option key={snapshot.epoch} value={snapshot.epoch}>
                            Epoch {snapshot.epoch} · loss {fmt(snapshot.loss, 5)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {selectedSnapshot ? (
                    <div tabIndex={0} role="region" aria-label="Scrollable weight snapshot table" className="mt-2.5 overflow-x-auto rounded-sm border border-line">
                      <table data-testid="np-snapshot-table" className="w-full min-w-[560px] border-collapse text-left text-[11px]">
                        <caption className="sr-only">
                          Actual connection weights and biases at epoch 0 and at the selected snapshot epoch
                        </caption>
                        <thead className="bg-raised">
                          <tr className="border-b border-line-strong">
                            <th scope="col" className="label-mono px-2.5 py-2 text-muted">Parameter</th>
                            <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Initial · epoch 0</th>
                            <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Epoch {selectedSnapshot.epoch}</th>
                            <th scope="col" className="label-mono px-2.5 py-2 text-right text-muted">Change</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {snapshotRows.map((row) => (
                            <tr key={row.label}>
                              <th scope="row" className="whitespace-nowrap px-2.5 py-1.5 font-medium text-ink">{row.label}</th>
                              <td className="px-2.5 py-1.5 text-right font-mono text-ink-soft">{fmtSigned(row.initial, 5)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-ink">{fmtSigned(row.selected, 5)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-ink-soft">{fmtSigned(row.selected - row.initial, 5)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted">No weight snapshot is available.</p>
                  )}
                  <p data-testid="np-last-run-note" className="mt-2 text-[11px] leading-relaxed text-muted">
                    {lastRunInfo
                      ? `Last block: ${lastRunInfo.epochs} epoch${lastRunInfo.epochs === 1 ? '' : 's'} from epoch ${lastRunInfo.fromEpoch} to ${lastRunInfo.fromEpoch + lastRunInfo.epochs}; loss ${fmt(lastRunInfo.lossBefore, 6)} → ${fmt(lastRunInfo.lossAfter, 6)}.`
                      : 'Snapshots are stored only within this view and are discarded when you re-initialise the network or change architecture, activation, dataset, or seed.'}
                  </p>
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="np-bio-heading" className="rounded-sm border border-line bg-raised">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 id="np-bio-heading" className="font-display text-2xl leading-tight text-ink">
                Biological comparison: activations, spikes, and timing
              </h2>
              <p className="mt-1 max-w-[76ch] text-xs leading-relaxed text-muted">
                This playground connects the artificial network to the spiking network and
                rate-versus-timing comparison already in NEUROSYNTH. The models share a laboratory
                but not equations, units, or a claim of equivalence.
              </p>
            </div>
            <div className="grid gap-0 sm:grid-cols-3 sm:divide-x sm:divide-line">
              <div className="border-b border-line px-4 py-4 sm:border-b-0 sm:px-5">
                <h3 className="font-display text-xl leading-tight text-ink">Artificial activations</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  Each unit in this playground outputs a continuous activation f(Σ w·x + b): sigmoid
                  values in (0, 1) or tanh values in (−1, 1). A single forward pass maps the input
                  vector through the hidden layer to the output layer, and full-batch backpropagation
                  updates every weight and bias. There are no spikes, membrane potentials, or time
                  steps here; a training “epoch” is one parameter update, not biological time.
                </p>
              </div>
              <div className="border-b border-line px-4 py-4 sm:border-b-0 sm:px-5">
                <h3 className="font-display text-xl leading-tight text-ink">Spiking network in NEUROSYNTH</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  The existing <span className="font-mono text-[11px]">{spikingNetworkModel.id}</span> sends
                  discrete spikes from three input trains through current-based exponential synapses
                  (τ_s = 10 ms) into two LIF output neurons. Output activity is a set of spike times
                  and a membrane trace, not a continuous activation vector. It does not learn: the
                  weights are fixed nA values, and regular versus seeded Poisson input changes the
                  spike trains rather than a gradient.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {spikingNetworkModel.limitations[0]}
                </p>
              </div>
              <div className="px-4 py-4 sm:px-5">
                <h3 className="font-display text-xl leading-tight text-ink">Rate coding and spike timing</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  A rate code summarises spikes by count in an observation window, r = N / T; a timing
                  code keeps the spike times themselves. The existing{' '}
                  <span className="font-mono text-[11px]">{rateTimingModel.id}</span> shows two
                  constructed trains with the same whole-window rate (20 Hz over 400 ms) that differ
                  sharply in a shorter window: the bursty train has four spikes at 0–100 ms (40 Hz)
                  while the regular train has two (20 Hz). Rate and timing are complementary views of
                  spiking activity, not explanations of this feedforward network.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  {rateTimingModel.limitations[0]}
                </p>
              </div>
            </div>
            <div className="border-t border-orange/40 bg-orange-wash px-4 py-3.5 sm:px-5">
              <p className="label-mono text-orange-text">Scope statement</p>
              <p className="mt-1.5 max-w-[82ch] text-sm leading-relaxed text-ink-soft">
                A feedforward network with sigmoid or tanh units trained by backpropagation is not a
                biologically accurate brain simulation. It omits spiking, membrane dynamics, synaptic
                kinetics, anatomy, and biological credit assignment. The spiking network in this
                laboratory is also a small hand-built circuit, not a cortical network. These models
                are transparent teaching instruments; comparisons here are about specific mechanisms
                and representations, not biological realism or equivalence.
              </p>
            </div>
            <div className="grid gap-6 border-t border-line px-4 py-4 sm:px-5 lg:grid-cols-2">
              <div>
                <h3 className="label-mono text-muted">Model assumptions &amp; limitations</h3>
                <ul className="mt-2 space-y-1.5">
                  {artificialNetworkModel.limitations.map((limitation) => (
                    <li key={limitation} className="border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-ink-soft">
                      {limitation}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="label-mono text-muted">Verified references for the compared models</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  From the registered metadata of {artificialNetworkModel.id}, {spikingNetworkModel.id},
                  and {rateTimingModel.id}. No new references are introduced by the playground.
                </p>
                <ReferenceList
                  referenceIds={[
                    ...new Set([
                      ...artificialNetworkModel.references,
                      ...spikingNetworkModel.references,
                      ...rateTimingModel.references,
                    ]),
                  ]}
                  className="mt-2.5"
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
