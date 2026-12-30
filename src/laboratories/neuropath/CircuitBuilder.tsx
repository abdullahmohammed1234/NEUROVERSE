import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FigureFrame } from '@/components/ui/FigureFrame';
import { Icon } from '@/components/ui/Icon';
import type { SimulationSettings } from '@/engine/core';
import {
  CIRCUIT_ALLOWED_DT_MS,
  CIRCUIT_ALLOWED_DURATIONS_MS,
  CIRCUIT_LIMITATIONS,
  CIRCUIT_MAX_CONNECTIONS,
  CIRCUIT_MAX_INPUT,
  CIRCUIT_MAX_INITIAL_ACTIVITY,
  CIRCUIT_MAX_POPULATIONS,
  CIRCUIT_MAX_TIME_CONSTANT_MS,
  CIRCUIT_MAX_WEIGHT,
  CIRCUIT_MIN_INPUT,
  CIRCUIT_MIN_INITIAL_ACTIVITY,
  CIRCUIT_MIN_TIME_CONSTANT_MS,
  CIRCUIT_MIN_WEIGHT,
  CIRCUIT_METHOD_NOTE,
  CIRCUIT_POPULATION_TYPES,
  CIRCUIT_POPULATION_TYPE_BY_ID,
  CIRCUIT_PRESETS,
  DEFAULT_CIRCUIT_SETTINGS,
  addCircuitConnection,
  addCircuitPopulation,
  buildCircuitRecord,
  cloneCircuitConfig,
  createCircuitHistory,
  defaultCircuitConfig,
  exportCircuitRecordJson,
  parseCircuitImport,
  pushCircuitHistory,
  redoCircuitHistory,
  removeCircuitConnection,
  removeCircuitPopulation,
  renameCircuit,
  resetCircuitHistory,
  runCircuitSimulation,
  summarizeCircuitResult,
  undoCircuitHistory,
  updateCircuitConnection,
  updateCircuitPopulation,
  validateCircuitConfiguration,
  type CircuitConfig,
  type CircuitConnectionSign,
  type CircuitEditResult,
  type CircuitPopulationType,
  type CircuitSimulationResult,
} from '@/engine/networks/circuit';
import { MAX_CIRCUIT_IMPORT_CHARS } from '@/engine/networks/circuit';
import {
  createCircuitResearchPackage,
  exportResearchPackageJson,
  researchPackageFilename,
} from '@/experiments/researchPackage';
import { useAlertDialogFocus } from '@/hooks/useAlertDialogFocus';
import { useCircuitLibraryStore } from '@/stores/circuitStore';
import { useResearchPackageStore } from '@/stores/researchPackageStore';
import { formatDecimal } from '@/utils/format';
import { ErrorList } from '../discovery/DiscoveryBits';

export interface CircuitBuilderProps {
  /** Return to the fixed basal ganglia experiment workspace. */
  readonly onClose?: () => void;
}

const NODE_RADIUS = 24;
const GRAPH_WIDTH = 640;
const GRAPH_HEIGHT = 390;
const SERIES_COLORS = [
  '#d4703a',
  '#4c9a8f',
  '#8b7fc7',
  '#c9a227',
  '#6b8fc9',
  '#b56576',
  '#6a9a3f',
  '#9a6a4b',
  '#5f8f9f',
  '#a35d8f',
] as const;

const BASAL_GANGLIA_POSITIONS: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
  cortex: { x: 320, y: 50 },
  'striatum-d1': { x: 160, y: 125 },
  'striatum-d2': { x: 480, y: 125 },
  gpe: { x: 540, y: 235 },
  stn: { x: 100, y: 235 },
  'gpi-snr': { x: 440, y: 330 },
  thalamus: { x: 200, y: 330 },
};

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

function positionsFor(config: CircuitConfig): Record<string, { x: number; y: number }> {
  const allKnown = config.populations.every((population) => BASAL_GANGLIA_POSITIONS[population.id]);
  if (allKnown && config.populations.length <= 7) {
    const result: Record<string, { x: number; y: number }> = {};
    for (const population of config.populations) {
      const known = BASAL_GANGLIA_POSITIONS[population.id]!;
      result[population.id] = { x: known.x, y: known.y };
    }
    return result;
  }
  const result: Record<string, { x: number; y: number }> = {};
  const count = Math.max(config.populations.length, 1);
  const centerX = GRAPH_WIDTH / 2;
  const centerY = 195;
  const radiusX = count <= 2 ? 170 : 225;
  const radiusY = count <= 2 ? 35 : 140;
  config.populations.forEach((population, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
    result[population.id] = {
      x: centerX + radiusX * Math.cos(angle),
      y: centerY + radiusY * Math.sin(angle),
    };
  });
  return result;
}

function configKeyOf(config: CircuitConfig, settings: SimulationSettings): string {
  return JSON.stringify({ config, settings });
}

type CircuitSelection = { readonly kind: 'node' | 'edge'; readonly id: string } | null;

function CircuitGraph({
  config,
  selection,
  onSelect,
}: {
  readonly config: CircuitConfig;
  readonly selection: CircuitSelection;
  readonly onSelect: (selection: CircuitSelection) => void;
}) {
  const positions = useMemo(() => positionsFor(config), [config]);
  const sortedPopulations = config.populations;

  const edgeGeometry = useMemo(() => {
    return config.connections.map((connection) => {
      const from = positions[connection.from];
      const to = positions[connection.to];
      if (!from || !to) return null;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const start = { x: from.x + ux * (NODE_RADIUS + 3), y: from.y + uy * (NODE_RADIUS + 3) };
      const end = { x: to.x - ux * (NODE_RADIUS + 5), y: to.y - uy * (NODE_RADIUS + 5) };
      const reverseExists = config.connections.some(
        (other) => other.id !== connection.id && other.from === connection.to && other.to === connection.from,
      );
      let path: string;
      if (reverseExists) {
        const nx = -uy;
        const ny = ux;
        const cx = (start.x + end.x) / 2 + nx * 30;
        const cy = (start.y + end.y) / 2 + ny * 30;
        path = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
      } else {
        path = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
      }
      return { connection, path };
    });
  }, [config.connections, positions]);

  const readable = `Circuit connectivity diagram: ${config.populations.length} populations and ${config.connections.length} directed connections. Excitatory connections are solid orange lines; inhibitory connections are dashed teal lines; line thickness increases with weight magnitude. Nodes can be selected by pointer or from the population and connection lists.`;

  return (
    <div className="min-w-0">
      <div tabIndex={0} role="group" aria-label="Scrollable circuit connectivity diagram" className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
          role="group"
          aria-label={readable}
          data-testid="circuit-graph"
          className="h-auto w-full min-w-[520px]"
        >
          <defs>
            <marker id="circuit-arrow-exc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-signal)" />
            </marker>
            <marker id="circuit-arrow-inh" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-node-jade)" />
            </marker>
          </defs>
          <text x={16} y={20} className="fill-[var(--viz-label)] font-mono text-[10px] uppercase tracking-[0.08em]">
            Solid orange: excitatory · dashed teal: inhibitory · thickness ∝ weight magnitude
          </text>
          {edgeGeometry.map((geometry) => {
            if (!geometry) return null;
            const { connection, path } = geometry;
            const selected = selection?.kind === 'edge' && selection.id === connection.id;
            const excitatory = connection.sign === 'excitatory';
            const color = excitatory ? 'var(--viz-signal)' : 'var(--viz-node-jade)';
            const fromName = config.populations.find((population) => population.id === connection.from)?.name ?? connection.from;
            const toName = config.populations.find((population) => population.id === connection.to)?.name ?? connection.to;
            return (
              <g
                key={connection.id}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={`Connection ${fromName} to ${toName}, ${connection.sign}, weight ${connection.weight}`}
                data-testid={`circuit-edge-${connection.id}`}
                onClick={() => onSelect({ kind: 'edge', id: connection.id })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect({ kind: 'edge', id: connection.id });
                  }
                }}
                className="cursor-pointer outline-none focus-visible:opacity-80"
              >
                <path d={path} fill="none" stroke={color} strokeWidth={selected ? 3.6 : 1 + Math.min(2.2, connection.weight * 1.4)} strokeDasharray={excitatory ? undefined : '7 4'} markerEnd={excitatory ? 'url(#circuit-arrow-exc)' : 'url(#circuit-arrow-inh)'} opacity={selected ? 1 : 0.82} />
                <path d={path} fill="none" stroke="transparent" strokeWidth="13" />
              </g>
            );
          })}
          {sortedPopulations.map((population, index) => {
            const position = positions[population.id];
            if (!position) return null;
            const selected = selection?.kind === 'node' && selection.id === population.id;
            const spec = CIRCUIT_POPULATION_TYPE_BY_ID[population.type];
            const displayName = population.name.length > 20 ? `${population.name.slice(0, 19)}…` : population.name;
            return (
              <g
                key={population.id}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                // Start with the exact visible labels (short name, then name) so the accessible name contains the visible text (WCAG 2.5.3).
                aria-label={`${spec.shortName} ${displayName}, population ${population.name}, ${spec.label}, ID ${population.id}`}
                data-testid={`circuit-node-${population.id}`}
                onClick={() => onSelect({ kind: 'node', id: population.id })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect({ kind: 'node', id: population.id });
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <circle
                  cx={position.x}
                  cy={position.y}
                  r={NODE_RADIUS}
                  fill={selected ? 'var(--viz-signal-soft)' : 'var(--viz-surface)'}
                  stroke={selected ? 'var(--viz-signal)' : SERIES_COLORS[index % SERIES_COLORS.length]}
                  strokeWidth={selected ? 3.4 : 2.2}
                />
                <text x={position.x} y={position.y + 4} textAnchor="middle" className="fill-[var(--ink)] font-mono text-[11px] font-medium">
                  {spec.shortName}
                </text>
                {/* Explicit space keeps the visible label tokens (short name, then name) contiguous in the accessible name. */}
                {' '}
                <text
                  x={position.x}
                  y={position.y + NODE_RADIUS + 15}
                  textAnchor="middle"
                  className="fill-[var(--viz-label)] font-mono text-[10px]"
                  // A paper-coloured halo keeps connection lines from striking through the label text.
                  paintOrder="stroke"
                  stroke="var(--paper)"
                  strokeWidth={3}
                  strokeLinejoin="round"
                >
                  {displayName}
                </text>
                <title>{`${population.name} (${population.id}) · ${spec.label} · τ ${population.timeConstantMs} ms · input ${population.externalInput} a.u. · initial ${population.initialActivity} a.u.`}</title>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function ActivityPlot({ result }: { readonly result: CircuitSimulationResult }) {
  const geometry = useMemo(() => {
    const width = 700;
    const height = 300;
    const margin = { top: 20, right: 18, bottom: 46, left: 58 };
    const times = result.data.timesMs;
    const populations = result.data.config.populations;
    if (times.length < 2 || populations.length === 0) return null;
    const stride = Math.max(1, Math.ceil(times.length / 260));
    const indices: number[] = [];
    for (let index = 0; index < times.length; index += stride) indices.push(index);
    if (indices[indices.length - 1] !== times.length - 1) indices.push(times.length - 1);
    let maxY = 0;
    for (const population of populations) {
      for (const value of result.data.activities[population.id] ?? []) {
        if (Number.isFinite(value) && value > maxY) maxY = value;
      }
    }
    if (maxY <= 0) maxY = 1;
    const yMax = maxY * 1.08;
    const duration = result.data.durationMs > 0 ? result.data.durationMs : times[times.length - 1] ?? 1;
    const plotLeft = margin.left;
    const plotRight = width - margin.right;
    const plotTop = margin.top;
    const plotBottom = height - margin.bottom;
    const x = (timeMs: number) => plotLeft + (timeMs / duration) * (plotRight - plotLeft);
    const y = (value: number) => plotBottom - (value / yMax) * (plotBottom - plotTop);
    const series = populations.map((population, index) => {
      const values = result.data.activities[population.id] ?? [];
      const points = indices
        .map((sampleIndex) => `${x(times[sampleIndex] as number).toFixed(2)},${y(values[sampleIndex] ?? 0).toFixed(2)}`)
        .join(' ');
      return { population, color: SERIES_COLORS[index % SERIES_COLORS.length], points };
    });
    return { width, height, margin, plotLeft, plotRight, plotTop, plotBottom, x, y, yMax, duration, series };
  }, [result]);

  if (!geometry) {
    return <p className="px-4 py-6 text-sm text-muted">The stored activity series is empty.</p>;
  }

  const readable = `Line chart of population activity in a.u. over ${formatDecimal(geometry.duration, 1)} ms for ${result.data.config.populations.length} populations. Final activities: ${result.data.config.populations
    .map((population) => `${population.name} ${formatDecimal(result.data.finalActivities[population.id] ?? 0, 4)}`)
    .join('; ')}.`;

  return (
    <div className="min-w-0">
      <div tabIndex={0} role="group" aria-label="Scrollable circuit activity chart" className="overflow-x-auto">
        <svg viewBox={`0 0 ${geometry.width} ${geometry.height}`} role="img" aria-label={readable} data-testid="circuit-activity-plot" className="h-auto w-full min-w-[520px]">
          {[0, 0.5, 1].map((fraction) => {
            const tickValue = geometry.yMax * fraction;
            const tickY = geometry.y(tickValue);
            return (
              <g key={fraction}>
                <line x1={geometry.plotLeft} x2={geometry.plotRight} y1={tickY} y2={tickY} stroke="var(--viz-line)" strokeWidth="1" />
                <text x={geometry.plotLeft - 8} y={tickY + 4} textAnchor="end" className="fill-[var(--viz-label)] font-mono text-[11px]">
                  {formatDecimal(tickValue, 3)}
                </text>
              </g>
            );
          })}
          {[0, 0.5, 1].map((fraction) => {
            const timeValue = geometry.duration * fraction;
            return (
              <text key={fraction} x={geometry.x(timeValue)} y={geometry.plotBottom + 18} textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[11px]">
                {formatDecimal(timeValue, 1)}
              </text>
            );
          })}
          <g stroke="var(--viz-line-strong)" strokeWidth="1.2">
            <line x1={geometry.plotLeft} x2={geometry.plotLeft} y1={geometry.plotTop} y2={geometry.plotBottom} />
            <line x1={geometry.plotLeft} x2={geometry.plotRight} y1={geometry.plotBottom} y2={geometry.plotBottom} />
          </g>
          {geometry.series.map((series) => (
            <polyline key={series.population.id} points={series.points} fill="none" stroke={series.color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" data-testid={`circuit-series-${series.population.id}`} />
          ))}
          <text x={(geometry.plotLeft + geometry.plotRight) / 2} y={geometry.height - 10} textAnchor="middle" className="fill-[var(--viz-label)] font-mono text-[11px] uppercase tracking-[0.08em]">
            Time (ms)
          </text>
          <text x={15} y={(geometry.plotTop + geometry.plotBottom) / 2} textAnchor="middle" transform={`rotate(-90 15 ${(geometry.plotTop + geometry.plotBottom) / 2})`} className="fill-[var(--viz-label)] font-mono text-[11px] uppercase tracking-[0.08em]">
            Activity (a.u.)
          </text>
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 text-[11px] text-ink-soft" aria-label="Activity chart legend">
        {result.data.config.populations.map((population, index) => (
          <li key={population.id} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SERIES_COLORS[index % SERIES_COLORS.length] }} />
            <span>{population.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CircuitBuilder({ onClose }: CircuitBuilderProps) {
  const initialConfig = useMemo(() => defaultCircuitConfig(), []);
  const [history, setHistory] = useState(() => createCircuitHistory(initialConfig));
  const [settings, setSettings] = useState<SimulationSettings>({ ...DEFAULT_CIRCUIT_SETTINGS });
  const [selection, setSelection] = useState<CircuitSelection>(() => ({
    kind: 'node',
    id: initialConfig.populations[0]?.id ?? '',
  }));
  const [result, setResult] = useState<CircuitSimulationResult | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState(
    'Edit the circuit, choose a preset, or load a saved circuit, then select Run simulation. Every edit is validated before it changes the circuit; the engine never receives an invalid circuit.',
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [newNodeType, setNewNodeType] = useState<CircuitPopulationType>('cortex');
  const [edgeFrom, setEdgeFrom] = useState(() => initialConfig.populations[0]?.id ?? '');
  const [edgeTo, setEdgeTo] = useState(() => initialConfig.populations[1]?.id ?? '');
  const [edgeSign, setEdgeSign] = useState<CircuitConnectionSign>('excitatory');
  const [edgeWeight, setEdgeWeight] = useState(0.5);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [circuitDescription, setCircuitDescription] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const deleteDialogRef = useAlertDialogFocus(pendingDeleteId !== null, () => setPendingDeleteId(null));

  const circuits = useCircuitLibraryStore((state) => state.circuits);
  const addCircuit = useCircuitLibraryStore((state) => state.addCircuit);
  const removeCircuit = useCircuitLibraryStore((state) => state.removeCircuit);
  const packages = useResearchPackageStore((state) => state.packages);
  const addResearchPackage = useResearchPackageStore((state) => state.addPackage);
  const importRef = useRef<HTMLInputElement | null>(null);

  const config = history.present;
  const validation = useMemo(() => validateCircuitConfiguration(config, settings), [config, settings]);
  const validationErrors = validation.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  const canRun = validation.valid;
  const currentKey = useMemo(() => configKeyOf(config, settings), [config, settings]);
  const isStale = result !== null && resultKey !== null && resultKey !== currentKey;

  const selectedNode = selection?.kind === 'node' ? config.populations.find((population) => population.id === selection.id) ?? null : null;
  const selectedEdge = selection?.kind === 'edge' ? config.connections.find((connection) => connection.id === selection.id) ?? null : null;

  useEffect(() => {
    setSelection((previous) => {
      if (!previous) return previous;
      const exists =
        previous.kind === 'node'
          ? config.populations.some((population) => population.id === previous.id)
          : config.connections.some((connection) => connection.id === previous.id);
      return exists ? previous : null;
    });
  }, [config]);

  const edgeFromValue = config.populations.some((population) => population.id === edgeFrom)
    ? edgeFrom
    : (config.populations[0]?.id ?? '');
  const edgeToValue = config.populations.some((population) => population.id === edgeTo)
    ? edgeTo
    : (config.populations[1]?.id ?? config.populations[0]?.id ?? '');

  const selectCircuitItem = (next: CircuitSelection | null) => {
    setEditError(null);
    setSelection(next);
  };

  const applyEdit = (outcome: CircuitEditResult): boolean => {
    if (!outcome.ok) {
      setEditError(outcome.message);
      setFeedback(outcome.message);
      return false;
    }
    setHistory((previous) => pushCircuitHistory(previous, outcome.config));
    setEditError(null);
    setFeedback(outcome.message);
    return true;
  };

  const applyPreset = (presetId: string) => {
    const preset = CIRCUIT_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setHistory((previous) => pushCircuitHistory(previous, cloneCircuitConfig(preset.config)));
    setSelection({ kind: 'node', id: preset.config.populations[0]?.id ?? '' });
    setEditError(null);
    setSavedId(null);
    setFeedback(`Preset applied: ${preset.label}. ${preset.description} The engine was not run; select Run simulation to compute.`);
  };

  const handleReset = () => {
    const defaults = defaultCircuitConfig();
    setHistory(resetCircuitHistory(defaults));
    setSettings({ ...DEFAULT_CIRCUIT_SETTINGS });
    setSelection({ kind: 'node', id: defaults.populations[0]?.id ?? '' });
    setResult(null);
    setResultKey(null);
    setSavedId(null);
    setEditError(null);
    setTransferError(null);
    setImportErrors([]);
    setImportWarnings([]);
    setFeedback('Editor reset to the basal ganglia baseline preset and default settings. Nothing was executed.');
  };

  const handleUndo = () => {
    if (history.past.length === 0) return;
    setHistory((previous) => undoCircuitHistory(previous));
    setEditError(null);
    setFeedback('Undid the last circuit edit.');
  };

  const handleRedo = () => {
    if (history.future.length === 0) return;
    setHistory((previous) => redoCircuitHistory(previous));
    setEditError(null);
    setFeedback('Redid the circuit edit.');
  };

  const handleRename = (name: string) => {
    const outcome = renameCircuit(config, name);
    if (!outcome.ok) {
      setEditError(outcome.message);
      return;
    }
    if (JSON.stringify(outcome.config) !== JSON.stringify(config)) {
      applyEdit(outcome);
    } else {
      setEditError(null);
    }
  };

  const handleAddNode = () => {
    const outcome = addCircuitPopulation(config, newNodeType);
    if (!applyEdit(outcome)) return;
    const added = outcome.config.populations[outcome.config.populations.length - 1];
    if (added) setSelection({ kind: 'node', id: added.id });
  };

  const handleRemoveNode = (populationId: string) => {
    const outcome = removeCircuitPopulation(config, populationId);
    if (!applyEdit(outcome)) return;
    const first = outcome.config.populations[0];
    setSelection(first ? { kind: 'node', id: first.id } : null);
  };

  const handleAddEdge = () => {
    const outcome = addCircuitConnection(config, edgeFromValue, edgeToValue, edgeSign, edgeWeight);
    if (!applyEdit(outcome)) return;
    const added = outcome.config.connections[outcome.config.connections.length - 1];
    if (added) setSelection({ kind: 'edge', id: added.id });
  };

  const handleRemoveEdge = (connectionId: string) => {
    const outcome = removeCircuitConnection(config, connectionId);
    if (!applyEdit(outcome)) return;
    setSelection(null);
  };

  const handleRun = () => {
    if (!canRun) {
      setEditError(validationErrors[0] ?? 'Fix the circuit validation issues before running.');
      return;
    }
    try {
      const snapshot = cloneCircuitConfig(config);
      const computed = runCircuitSimulation(snapshot, { ...settings });
      setResult(computed);
      setResultKey(configKeyOf(snapshot, settings));
      setEditError(null);
      setFeedback(
        `Simulation complete: ${computed.data.config.populations.length} populations, ${computed.data.config.connections.length} connections, ${computed.data.stepCount} explicit Euler steps over ${computed.data.durationMs} ms. Deterministic: seed 0, no random numbers drawn.`,
      );
    } catch (error) {
      setResult(null);
      setEditError(error instanceof Error ? error.message : 'The circuit simulation failed.');
      setFeedback('Circuit simulation failed. The invalid configuration was not run.');
    }
  };

  const handleSaveCircuit = () => {
    setTransferError(null);
    try {
      const record = buildCircuitRecord(config, settings, {
        description: circuitDescription.trim() === '' ? undefined : circuitDescription.trim(),
        existing: circuits,
      });
      const added = addCircuit(record);
      if (!added.ok) {
        setTransferError(added.message);
        setFeedback(added.message);
        return;
      }
      setSavedId(record.id);
      setCircuitDescription('');
      setFeedback(
        `Saved circuit “${record.config.name}” (${record.id}) to the local circuit library (${circuits.length + 1} of 24). Saving stores the configuration and settings; it does not run the engine.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The circuit could not be saved.';
      setTransferError(message);
      setFeedback(message);
    }
  };

  const loadCircuitRecord = (
    recordConfig: CircuitConfig,
    recordSettings: SimulationSettings,
    recordId: string | null,
    message: string,
  ) => {
    setHistory(resetCircuitHistory(cloneCircuitConfig(recordConfig)));
    setSettings({ ...recordSettings });
    setSelection({ kind: 'node', id: recordConfig.populations[0]?.id ?? '' });
    setResult(null);
    setResultKey(null);
    setSavedId(recordId);
    setEditError(null);
    setFeedback(message);
  };

  const handleLoadSaved = (id: string) => {
    const record = circuits.find((item) => item.id === id);
    if (!record) return;
    loadCircuitRecord(
      record.config,
      record.settings,
      record.id,
      `Loaded saved circuit “${record.config.name}” (${record.id}) from the local library. Stored configuration and settings are shown; nothing was executed until you choose Run simulation.`,
    );
  };

  const handleDeleteSaved = (id: string) => {
    const target = circuits.find((item) => item.id === id);
    removeCircuit(id);
    setPendingDeleteId(null);
    if (savedId === id) setSavedId(null);
    setFeedback(target ? `Deleted “${target.config.name}” (${id}) from the local circuit library.` : 'Circuit deleted from the local circuit library.');
  };

  const handleExportJson = () => {
    setTransferError(null);
    try {
      const record = buildCircuitRecord(config, settings, { id: savedId ?? undefined });
      const filename = `${record.id}.json`;
      if (downloadText(filename, exportCircuitRecordJson(record), 'application/json')) {
        setFeedback(`Exported the circuit configuration as versioned JSON (${filename}). Model code is not included and nothing is executed by the export.`);
      } else {
        setTransferError('The circuit JSON export was prepared, but this browser blocked the file download.');
      }
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : 'The circuit JSON export failed.');
    }
  };

  const handleImportFile = async (file: File | null | undefined) => {
    setImportErrors([]);
    setImportWarnings([]);
    setTransferError(null);
    if (!file) return;
    try {
      if (file.size > MAX_CIRCUIT_IMPORT_CHARS * 4) {
        setImportErrors([`The file is larger than the ${MAX_CIRCUIT_IMPORT_CHARS.toLocaleString('en-US')} character import limit.`]);
        setFeedback('Import rejected: the file is too large.');
        return;
      }
      const parsed = parseCircuitImport(await file.text(), new Date().toISOString());
      if (!parsed.ok || !parsed.record) {
        setImportErrors(parsed.errors.length > 0 ? [...parsed.errors] : ['The circuit file could not be imported.']);
        setImportWarnings([...parsed.warnings]);
        setFeedback('Import rejected. Nothing was executed and the editor is unchanged.');
        return;
      }
      const record = parsed.record;
      const added = addCircuit(record);
      loadCircuitRecord(
        record.config,
        record.settings,
        added.ok ? record.id : null,
        added.ok
          ? `Imported circuit “${record.config.name}” and added it to the local library (${record.id}). Files are validated as data only and never executed; select Run simulation to compute.`
          : `Imported circuit “${record.config.name}” into the editor. ${added.message} The local library was not changed.`,
      );
      setImportWarnings([...parsed.warnings]);
      if (!added.ok) setTransferError(added.message);
    } catch {
      setImportErrors(['The selected file could not be read.']);
      setFeedback('Import failed: the selected file could not be read.');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const handleSavePackage = () => {
    setTransferError(null);
    try {
      const pkg = createCircuitResearchPackage(cloneCircuitConfig(config), { ...settings }, { existing: packages });
      const added = addResearchPackage(pkg);
      if (!added.ok) {
        setTransferError(added.message);
        setFeedback(added.message);
        return;
      }
      setFeedback(
        `Saved research package “${pkg.title}” (${pkg.packageId}) to the local package library. Creating a package explicitly ran the integrator on the current valid configuration and stored the outputs, compact series, hash, provenance, and report. Inspect it in DISCOVERY → Packages.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The research package could not be created.';
      setTransferError(message);
      setFeedback(message);
    }
  };

  const handleDownloadPackage = () => {
    setTransferError(null);
    try {
      const pkg = createCircuitResearchPackage(cloneCircuitConfig(config), { ...settings });
      const filename = researchPackageFilename(pkg, 'json');
      if (downloadText(filename, exportResearchPackageJson(pkg), 'application/json')) {
        setFeedback(`Prepared and downloaded research package ${pkg.packageId} (${filename}). It was not added to the local package library.`);
      } else {
        setTransferError('The research package JSON was prepared, but this browser blocked the file download.');
      }
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : 'The research package could not be created.');
    }
  };

  const summary = result ? summarizeCircuitResult(result) : null;
  const inputPopulations = config.populations;

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:py-10" data-testid="circuit-builder">
      <header className="border-b border-line pb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[56rem]">
            <p className="label-mono text-orange-text">NEUROPATH · Editable rate-network circuit · Constrained builder</p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4.4vw,3rem)] leading-[1.03] tracking-[-0.01em] text-ink">
              Circuit Builder
            </h1>
            <p className="mt-3 max-w-[74ch] text-sm leading-relaxed text-ink-soft">
              Add, edit, and connect up to {CIRCUIT_MAX_POPULATIONS} simplified populations and{' '}
              {CIRCUIT_MAX_CONNECTIONS} signed connections, then run the same explicit-Euler rate equation used by the
              reduced NEUROPATH model. Every edit is validated before it is applied, and the engine never receives an
              invalid circuit. This is an educational rate model, not a clinical or predictive tool.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info" dot>
                {config.populations.length} / {CIRCUIT_MAX_POPULATIONS} populations
              </Badge>
              <Badge tone="neutral">
                {config.connections.length} / {CIRCUIT_MAX_CONNECTIONS} connections
              </Badge>
              <Badge tone="neutral">Deterministic · seed 0</Badge>
            </div>
            {onClose ? (
              <Button variant="secondary" size="sm" onClick={onClose} data-testid="close-circuit-builder">
                Back to Basal Ganglia Circuit
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {transferError ? (
        <div role="alert" data-testid="circuit-transfer-error" className="rounded-sm border border-danger/50 bg-danger-wash px-4 py-3 text-xs leading-relaxed text-danger">
          {transferError}
        </div>
      ) : null}

      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <section aria-labelledby="circuit-canvas-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 id="circuit-canvas-heading" className="font-display text-2xl leading-tight text-ink">
                1 · Presets and connectivity graph
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={handleUndo} disabled={history.past.length === 0} data-testid="undo-circuit">
                  Undo
                </Button>
                <Button variant="ghost" size="sm" onClick={handleRedo} disabled={history.future.length === 0} data-testid="redo-circuit">
                  Redo
                </Button>
                <Button variant="secondary" size="sm" onClick={handleReset} data-testid="reset-circuit">
                  Reset editor
                </Button>
              </div>
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-5">
              <div>
                <label htmlFor="circuit-name" className="text-sm font-medium text-ink">
                  Circuit name
                </label>
                <input
                  id="circuit-name"
                  data-testid="circuit-name"
                  type="text"
                  value={config.name}
                  maxLength={80}
                  aria-invalid={editError ? true : undefined}
                  onChange={(event) => handleRename(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <div>
                <p className="label-mono text-muted">Presets preserved from the engine</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CIRCUIT_PRESETS.map((preset) => (
                    <Button
                      key={preset.id}
                      variant="secondary"
                      size="sm"
                      title={preset.description}
                      onClick={() => applyPreset(preset.id)}
                      data-testid={`circuit-preset-${preset.id}`}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  Applying a preset replaces the current graph, adds an undo step, and never runs the engine. The basal
                  ganglia baseline preset matches the fixed reduced model at its baseline parameters.
                </p>
              </div>

              <div className="rounded-sm border border-line bg-paper">
                <CircuitGraph config={config} selection={selection} onSelect={selectCircuitItem} />
                <p className="border-t border-line px-3.5 py-2 text-[11px] leading-relaxed text-muted">
                  Select a population or connection in the graph, or use the lists in the inspector panel. Excitatory
                  weight is +w, inhibitory weight is −w; activity is clamped at zero after each Euler step.
                </p>
              </div>

              {editError ? (
                <div role="alert" data-testid="circuit-edit-error" className="rounded-sm border border-danger/50 bg-danger-wash px-3.5 py-2.5 text-xs leading-relaxed text-danger">
                  <span className="font-medium">Change rejected.</span> {editError} The circuit was not changed.
                </div>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="circuit-run-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 id="circuit-run-heading" className="font-display text-2xl leading-tight text-ink">
                2 · Settings and run
              </h2>
              {isStale ? <Badge tone="warning">Displayed results outdated</Badge> : result ? <Badge tone="positive" dot>Current results</Badge> : null}
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="circuit-dt" className="text-sm font-medium text-ink">
                    Timestep Δt (ms)
                  </label>
                  <select
                    id="circuit-dt"
                    value={settings.dt}
                    onChange={(event) => {
                      setSettings((previous) => ({ ...previous, dt: Number(event.target.value) }));
                      setEditError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                  >
                    {CIRCUIT_ALLOWED_DT_MS.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt} ms
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="circuit-duration" className="text-sm font-medium text-ink">
                    Duration (ms)
                  </label>
                  <select
                    id="circuit-duration"
                    value={settings.duration}
                    onChange={(event) => {
                      setSettings((previous) => ({ ...previous, duration: Number(event.target.value) }));
                      setEditError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                  >
                    {CIRCUIT_ALLOWED_DURATIONS_MS.map((duration) => (
                      <option key={duration} value={duration}>
                        {duration} ms
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Explicit Euler: r_i ← r_i + (Δt / τ_i) · (max(0, Σ_j w_ij r_j + I_i) − r_i). Activities use
                normalised arbitrary units (a.u.); time constants and time use ms. Seed field is 0 and no random
                numbers are drawn.
              </p>
              {validationErrors.length > 0 ? (
                <ErrorList title="Fix these circuit validation issues before running:" errors={validationErrors} />
              ) : (
                <p className="flex items-start gap-2 text-sm leading-relaxed text-positive">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
                  Circuit and settings are valid. Run executes exactly {Math.max(0, Math.floor(settings.duration / settings.dt))} deterministic Euler steps.
                </p>
              )}
              <p role="status" aria-live="polite" data-testid="circuit-status" className="min-h-5 text-xs leading-relaxed text-ink-soft">
                {feedback}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" onClick={handleRun} disabled={!canRun} data-testid="run-circuit">
                  <Icon name="play" className="h-4 w-4" />
                  Run simulation
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setResult(null);
                    setResultKey(null);
                    setFeedback('Displayed simulation cleared. The circuit configuration is unchanged.');
                  }}
                  disabled={!result}
                >
                  Clear results
                </Button>
              </div>
            </div>
          </section>

          {result && summary ? (
            <section aria-labelledby="circuit-results-heading" data-testid="circuit-results" className="space-y-4">
              {isStale ? (
                <p className="rounded-sm border border-warning/40 bg-warning-wash px-4 py-2.5 text-xs leading-relaxed text-warning">
                  Outdated: these figures and numbers were computed with the previous circuit or settings. Select Run
                  simulation to recompute the current configuration.
                </p>
              ) : null}
              <FigureFrame
                figureId="Fig. C-01"
                title="Population activity over time"
                aside={<Badge tone="orange">{result.data.stepCount} Euler steps</Badge>}
                caption={`Actual deterministic rate-network output for “${result.data.config.name}”: ${summary.nodeCount} populations, ${summary.edgeCount} connections, Δt ${formatDecimal(result.data.dtMs, 4)} ms, duration ${formatDecimal(result.data.durationMs, 1)} ms. Lines are the integrated activity r_i(t) in a.u. for each configured population. Activities are clamped at zero after each step. This is a simplified educational model, not fitted physiology and not a clinical or predictive tool.`}
              >
                <ActivityPlot result={result} />
              </FigureFrame>

              <div className="rounded-sm border border-line bg-raised">
                <div className="border-b border-line px-4 py-3 sm:px-5">
                  <h3 className="font-display text-xl leading-tight text-ink">Population results table</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Values are actual engine outputs in a.u.; τ in ms. Mean and peak are computed over the printed
                    time series of each population’s normalised activity.
                  </p>
                </div>
                <div tabIndex={0} role="region" aria-label="Scrollable circuit results table" className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs" data-testid="circuit-results-table">
                    <caption className="sr-only">Actual per-population simulation results for the configured circuit</caption>
                    <thead>
                      <tr className="border-b border-line-strong bg-paper">
                        <th scope="col" className="label-mono px-3 py-2 text-muted">Population</th>
                        <th scope="col" className="label-mono px-3 py-2 text-muted">Type</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">τ (ms)</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Input (a.u.)</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Initial (a.u.)</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Final (a.u.)</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Mean (a.u.)</th>
                        <th scope="col" className="label-mono px-3 py-2 text-right text-muted">Peak (a.u.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {result.data.config.populations.map((population) => {
                        const series = result.data.activities[population.id] ?? [];
                        const mean = series.length > 0 ? series.reduce((sum, value) => sum + value, 0) / series.length : 0;
                        const peak = series.length > 0 ? Math.max(...series) : 0;
                        return (
                          <tr key={population.id}>
                            <th scope="row" className="px-3 py-2 font-normal text-ink">
                              <span className="font-medium">{population.name}</span>
                              <span className="block font-mono text-[10px] text-muted">{population.id}</span>
                            </th>
                            <td className="px-3 py-2 text-ink-soft">{CIRCUIT_POPULATION_TYPE_BY_ID[population.type].label}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(population.timeConstantMs, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(population.externalInput, 3)}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(population.initialActivity, 3)}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(result.data.finalActivities[population.id] ?? 0, 5)}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(mean, 5)}</td>
                            <td className="px-3 py-2 text-right font-mono text-ink">{formatDecimal(peak, 5)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-line px-4 py-3 sm:px-5">
                  <p className="label-mono text-muted">Effective connections ({result.data.weights.length})</p>
                  <ul className="mt-2 grid gap-x-4 gap-y-1 text-xs text-ink-soft sm:grid-cols-2">
                    {result.data.weights.map((connection) => (
                      <li key={connection.id} className="font-mono text-[11px]">
                        {connection.from} → {connection.to}: {connection.signedWeight > 0 ? '+' : '−'}
                        {formatDecimal(Math.abs(connection.signedWeight), 3)} ({connection.sign})
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-sm border border-dashed border-line-strong bg-raised px-5 py-8" data-testid="circuit-empty-state">
              <p className="label-mono text-orange-text">Awaiting simulation</p>
              <h3 className="mt-2 font-display text-2xl leading-tight text-ink">No circuit simulation yet</h3>
              <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-ink-soft">
                Build a valid circuit and select Run simulation. Charts and tables show only actual engine output;
                nothing is computed while you edit.
              </p>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-5 lg:col-span-5">
          <section aria-labelledby="circuit-inspector-heading" className="rounded-sm border border-line bg-raised">
            <h2 id="circuit-inspector-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink">
              3 · Inspector
            </h2>
            <div className="space-y-4 px-4 py-4">
              {selectedNode ? (
                <div className="space-y-3" data-testid="circuit-node-inspector">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl leading-tight text-ink">
                      Population · {selectedNode.name}
                    </h3>
                    <span className="font-mono text-[11px] text-muted">{selectedNode.id}</span>
                  </div>
                  <div>
                    <label htmlFor="circuit-node-name" className="text-xs font-medium text-ink">
                      Name
                    </label>
                    <input
                      id="circuit-node-name"
                      data-testid="circuit-node-name"
                      type="text"
                      value={selectedNode.name}
                      maxLength={40}
                      onChange={(event) => applyEdit(updateCircuitPopulation(config, selectedNode.id, { name: event.target.value }))}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="circuit-node-type" className="text-xs font-medium text-ink">
                      Population type
                    </label>
                    <select
                      id="circuit-node-type"
                      data-testid="circuit-node-type"
                      value={selectedNode.type}
                      onChange={(event) => applyEdit(updateCircuitPopulation(config, selectedNode.id, { type: event.target.value as CircuitPopulationType }))}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                    >
                      {CIRCUIT_POPULATION_TYPES.map((spec) => (
                        <option key={spec.type} value={spec.type}>
                          {spec.label} · {spec.nucleus}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      {CIRCUIT_POPULATION_TYPE_BY_ID[selectedNode.type].description}
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="circuit-node-tau" className="text-xs font-medium text-ink">
                        τ (ms)
                      </label>
                      <input
                        id="circuit-node-tau"
                        data-testid="circuit-node-tau"
                        type="number"
                        inputMode="decimal"
                        min={CIRCUIT_MIN_TIME_CONSTANT_MS}
                        max={CIRCUIT_MAX_TIME_CONSTANT_MS}
                        step={1}
                        value={Number.isFinite(selectedNode.timeConstantMs) ? String(selectedNode.timeConstantMs) : ''}
                        onChange={(event) => {
                          const raw = event.target.value;
                          applyEdit(updateCircuitPopulation(config, selectedNode.id, { timeConstantMs: raw.trim() === '' ? Number.NaN : Number(raw) }));
                        }}
                        className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2 font-mono text-[12px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="circuit-node-input" className="text-xs font-medium text-ink">
                        Input I (a.u.)
                      </label>
                      <input
                        id="circuit-node-input"
                        data-testid="circuit-node-input"
                        type="number"
                        inputMode="decimal"
                        min={CIRCUIT_MIN_INPUT}
                        max={CIRCUIT_MAX_INPUT}
                        step={0.1}
                        value={Number.isFinite(selectedNode.externalInput) ? String(selectedNode.externalInput) : ''}
                        onChange={(event) => {
                          const raw = event.target.value;
                          applyEdit(updateCircuitPopulation(config, selectedNode.id, { externalInput: raw.trim() === '' ? Number.NaN : Number(raw) }));
                        }}
                        className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2 font-mono text-[12px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="circuit-node-initial" className="text-xs font-medium text-ink">
                        Initial r(0) (a.u.)
                      </label>
                      <input
                        id="circuit-node-initial"
                        data-testid="circuit-node-initial"
                        type="number"
                        inputMode="decimal"
                        min={CIRCUIT_MIN_INITIAL_ACTIVITY}
                        max={CIRCUIT_MAX_INITIAL_ACTIVITY}
                        step={0.1}
                        value={Number.isFinite(selectedNode.initialActivity) ? String(selectedNode.initialActivity) : ''}
                        onChange={(event) => {
                          const raw = event.target.value;
                          applyEdit(updateCircuitPopulation(config, selectedNode.id, { initialActivity: raw.trim() === '' ? Number.NaN : Number(raw) }));
                        }}
                        className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2 font-mono text-[12px] text-ink"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted">
                    Bounds: τ {CIRCUIT_MIN_TIME_CONSTANT_MS}–{CIRCUIT_MAX_TIME_CONSTANT_MS} ms, input{' '}
                    {CIRCUIT_MIN_INPUT}–{CIRCUIT_MAX_INPUT} a.u., initial activity {CIRCUIT_MIN_INITIAL_ACTIVITY}–
                    {CIRCUIT_MAX_INITIAL_ACTIVITY} a.u. Removing a population also removes its attached connections.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveNode(selectedNode.id)}
                    className="text-muted hover:text-ink"
                    data-testid="remove-circuit-node"
                  >
                    Remove population
                  </Button>
                </div>
              ) : null}

              {selectedEdge ? (
                <div className="space-y-3" data-testid="circuit-edge-inspector">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl leading-tight text-ink">Connection</h3>
                    <span className="font-mono text-[11px] text-muted">{selectedEdge.id}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-soft">
                    {config.populations.find((population) => population.id === selectedEdge.from)?.name ?? selectedEdge.from} →{' '}
                    {config.populations.find((population) => population.id === selectedEdge.to)?.name ?? selectedEdge.to}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="circuit-edge-sign" className="text-xs font-medium text-ink">
                        Sign
                      </label>
                      <select
                        id="circuit-edge-sign"
                        data-testid="circuit-edge-sign"
                        value={selectedEdge.sign}
                        onChange={(event) => applyEdit(updateCircuitConnection(config, selectedEdge.id, { sign: event.target.value as CircuitConnectionSign }))}
                        className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                      >
                        <option value="excitatory">Excitatory (+w)</option>
                        <option value="inhibitory">Inhibitory (−w)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="circuit-edge-weight" className="text-xs font-medium text-ink">
                        Weight magnitude w
                      </label>
                      <input
                        id="circuit-edge-weight"
                        data-testid="circuit-edge-weight"
                        type="number"
                        inputMode="decimal"
                        min={CIRCUIT_MIN_WEIGHT}
                        max={CIRCUIT_MAX_WEIGHT}
                        step={0.05}
                        value={Number.isFinite(selectedEdge.weight) ? String(selectedEdge.weight) : ''}
                        onChange={(event) => {
                          const raw = event.target.value;
                          applyEdit(updateCircuitConnection(config, selectedEdge.id, { weight: raw.trim() === '' ? Number.NaN : Number(raw) }));
                        }}
                        className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2.5 font-mono text-[12px] text-ink"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted">
                    Weight magnitude must lie between {CIRCUIT_MIN_WEIGHT} and {CIRCUIT_MAX_WEIGHT}. Signed effective
                    weight is {selectedEdge.sign === 'excitatory' ? '+' : '−'}w. Duplicate and self-connections are
                    rejected before any change is applied.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveEdge(selectedEdge.id)}
                    className="text-muted hover:text-ink"
                    data-testid="remove-circuit-edge"
                  >
                    Remove connection
                  </Button>
                </div>
              ) : null}

              {!selectedNode && !selectedEdge ? (
                <p className="text-xs leading-relaxed text-muted" data-testid="circuit-inspector-empty">
                  Select a population or connection from the graph or the lists below to inspect and edit it.
                </p>
              ) : null}

              <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div>
                  <p className="label-mono text-muted">Populations ({config.populations.length})</p>
                  <ul className="mt-2 space-y-1">
                    {config.populations.map((population) => {
                      const active = selection?.kind === 'node' && selection.id === population.id;
                      return (
                        <li key={population.id}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => selectCircuitItem({ kind: 'node', id: population.id })}
                            data-testid={`circuit-node-list-${population.id}`}
                            className={`w-full rounded-sm border px-2 py-1.5 text-left text-xs transition-colors ${
                              active ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <span className="block font-medium">{population.name}</span>
                            <span className="block font-mono text-[10px]">
                              {population.id} · {CIRCUIT_POPULATION_TYPE_BY_ID[population.type].label}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div>
                  <p className="label-mono text-muted">Connections ({config.connections.length})</p>
                  <ul className="mt-2 space-y-1">
                    {config.connections.map((connection) => {
                      const active = selection?.kind === 'edge' && selection.id === connection.id;
                      return (
                        <li key={connection.id}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => selectCircuitItem({ kind: 'edge', id: connection.id })}
                            data-testid={`circuit-edge-list-${connection.id}`}
                            className={`w-full rounded-sm border px-2 py-1.5 text-left text-[11px] transition-colors ${
                              active ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <span className="block font-mono">
                              {connection.from} → {connection.to}
                            </span>
                            <span className="block">
                              {connection.sign === 'excitatory' ? '+' : '−'}
                              {formatDecimal(connection.weight, 2)} · {connection.sign}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="circuit-add-heading" className="rounded-sm border border-line bg-raised">
            <h2 id="circuit-add-heading" className="border-b border-line px-4 py-3 font-display text-2xl leading-tight text-ink">
              4 · Add elements
            </h2>
            <div className="space-y-5 px-4 py-4">
              <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
                <p className="label-mono text-muted">Add population</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="min-w-[10rem] flex-1">
                    <label htmlFor="circuit-new-node-type" className="text-xs font-medium text-ink">
                      Supported type
                    </label>
                    <select
                      id="circuit-new-node-type"
                      data-testid="circuit-new-node-type"
                      value={newNodeType}
                      onChange={(event) => setNewNodeType(event.target.value as CircuitPopulationType)}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2.5 text-sm text-ink"
                    >
                      {CIRCUIT_POPULATION_TYPES.map((spec) => (
                        <option key={spec.type} value={spec.type}>
                          {spec.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button variant="secondary" size="sm" onClick={handleAddNode} data-testid="add-circuit-node">
                    Add population
                  </Button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  A unique ID, name, default τ, zero input, and zero initial activity are generated automatically.
                  Maximum {CIRCUIT_MAX_POPULATIONS} populations.
                </p>
              </div>

              <div className="rounded-sm border border-line bg-paper px-3.5 py-3">
                <p className="label-mono text-muted">Add directed connection</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor="circuit-edge-from" className="text-xs font-medium text-ink">
                      From (presynaptic)
                    </label>
                    <select
                      id="circuit-edge-from"
                      data-testid="circuit-edge-from"
                      value={edgeFromValue}
                      onChange={(event) => setEdgeFrom(event.target.value)}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2 text-xs text-ink"
                    >
                      {inputPopulations.map((population) => (
                        <option key={population.id} value={population.id}>
                          {population.name} ({population.id})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="circuit-edge-to" className="text-xs font-medium text-ink">
                      To (postsynaptic)
                    </label>
                    <select
                      id="circuit-edge-to"
                      data-testid="circuit-edge-to"
                      value={edgeToValue}
                      onChange={(event) => setEdgeTo(event.target.value)}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2 text-xs text-ink"
                    >
                      {inputPopulations.map((population) => (
                        <option key={population.id} value={population.id}>
                          {population.name} ({population.id})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="circuit-new-edge-sign" className="text-xs font-medium text-ink">
                      Sign
                    </label>
                    <select
                      id="circuit-new-edge-sign"
                      data-testid="circuit-new-edge-sign"
                      value={edgeSign}
                      onChange={(event) => setEdgeSign(event.target.value === 'inhibitory' ? 'inhibitory' : 'excitatory')}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2 text-xs text-ink"
                    >
                      <option value="excitatory">Excitatory (+w)</option>
                      <option value="inhibitory">Inhibitory (−w)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="circuit-new-edge-weight" className="text-xs font-medium text-ink">
                      Weight magnitude w
                    </label>
                    <input
                      id="circuit-new-edge-weight"
                      data-testid="circuit-new-edge-weight"
                      type="number"
                      inputMode="decimal"
                      min={CIRCUIT_MIN_WEIGHT}
                      max={CIRCUIT_MAX_WEIGHT}
                      step={0.05}
                      value={Number.isFinite(edgeWeight) ? String(edgeWeight) : ''}
                      onChange={(event) => {
                        const raw = event.target.value;
                        setEdgeWeight(raw.trim() === '' ? Number.NaN : Number(raw));
                      }}
                      className="mt-1 h-9 w-full rounded-sm border border-line bg-bg px-2 font-mono text-xs text-ink"
                    />
                  </div>
                </div>
                <Button variant="secondary" size="sm" className="mt-2" onClick={handleAddEdge} data-testid="add-circuit-edge">
                  Add connection
                </Button>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  Endpoints must exist and differ; duplicates, self-connections, and weight magnitudes outside{' '}
                  {CIRCUIT_MIN_WEIGHT}–{CIRCUIT_MAX_WEIGHT} are rejected. Maximum {CIRCUIT_MAX_CONNECTIONS} connections.
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="circuit-library-heading" className="rounded-sm border border-line bg-raised">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
              <h2 id="circuit-library-heading" className="font-display text-2xl leading-tight text-ink">
                5 · Save, reopen, and portable files
              </h2>
              <Badge tone="neutral">{circuits.length} / 24 saved</Badge>
            </div>
            <div className="space-y-4 px-4 py-4">
              <div>
                <label htmlFor="circuit-description" className="text-xs font-medium text-ink">
                  Library description <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="circuit-description"
                  data-testid="circuit-description"
                  type="text"
                  value={circuitDescription}
                  maxLength={2000}
                  placeholder="Note stored with the saved circuit record"
                  onChange={(event) => setCircuitDescription(event.target.value)}
                  className="mt-1 h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" onClick={handleSaveCircuit} disabled={!validation.valid} data-testid="save-circuit-record">
                  <Icon name="document" className="h-4 w-4" />
                  Save circuit
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportJson} disabled={!validation.valid} data-testid="export-circuit-json">
                  Export JSON
                </Button>
              </div>

              <div className="border-t border-line pt-3">
                <label htmlFor="import-circuit-file" className="text-xs font-medium text-ink">
                  Import circuit JSON
                </label>
                <input
                  ref={importRef}
                  id="import-circuit-file"
                  data-testid="import-circuit-file"
                  type="file"
                  accept=".json,application/json"
                  onChange={(event) => void handleImportFile(event.target.files?.[0])}
                  className="mt-1 block w-full max-w-full text-xs text-ink-soft file:mr-2 file:rounded-sm file:border file:border-line file:bg-paper file:px-2.5 file:py-1.5 file:text-xs file:text-ink"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Files are validated as data only and never executed. Valid imports load the configuration and
                  settings into the editor and are added to the local circuit library when the ID is available.
                </p>
                {importErrors.length > 0 ? <ErrorList title="Circuit import rejected:" errors={importErrors} className="mt-2" /> : null}
                {importWarnings.length > 0 ? (
                  <ul data-testid="circuit-import-warnings" className="mt-2 list-disc space-y-1 rounded-sm border border-warning/40 bg-warning-wash py-2 pl-7 pr-3 text-[11px] leading-relaxed text-warning">
                    {importWarnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {circuits.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted" data-testid="circuit-library-empty">
                  No saved circuits yet. Saving stores the configuration, settings, and description in{' '}
                  <code>neuroverse.circuits</code> (separate from run history), so you can reopen them later. Nothing is
                  executed by saving or reopening.
                </p>
              ) : (
                <ul className="space-y-2.5" data-testid="circuit-library-list">
                  {circuits.map((record) => (
                    <li key={record.id} className="rounded-sm border border-line bg-paper px-3 py-2.5" data-testid="circuit-library-entry">
                      <p className="break-words text-sm font-medium text-ink">{record.config.name}</p>
                      <p className="mt-1 break-all font-mono text-[10px] leading-relaxed text-muted">
                        {record.id} · {record.config.populations.length} populations · {record.config.connections.length} connections · {record.settings.dt} ms / {record.settings.duration} ms · {record.origin} · {record.updatedAt.slice(0, 10)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => handleLoadSaved(record.id)} data-testid="load-circuit">
                          Load
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPendingDeleteId(record.id)}
                          aria-label={`Delete saved circuit ${record.config.name}`}
                          className="text-muted hover:text-ink"
                          data-testid="delete-circuit"
                        >
                          Delete
                        </Button>
                      </div>
                      {pendingDeleteId === record.id ? (
                        <div ref={deleteDialogRef} role="alertdialog" aria-label={`Confirm delete ${record.config.name}`} tabIndex={-1} className="mt-2 rounded-sm border border-danger/50 bg-danger-wash px-3 py-2.5 outline-none">
                          <p className="text-xs leading-relaxed text-danger">
                            Delete “{record.config.name}” from the local circuit library? Run history and other
                            libraries are not affected.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Button variant="primary" size="sm" onClick={() => handleDeleteSaved(record.id)} data-testid="confirm-delete-circuit">
                              Confirm delete
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => setPendingDeleteId(null)} data-autofocus data-testid="cancel-delete-circuit">
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-line pt-3" data-testid="circuit-package-panel">
                <p className="label-mono text-muted">Research packages ({packages.length} saved)</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleSavePackage} disabled={!validation.valid} data-testid="circuit-save-package">
                    Save as research package
                  </Button>
                  <Button variant="secondary" size="sm" onClick={handleDownloadPackage} disabled={!validation.valid} data-testid="circuit-download-package">
                    Download package JSON
                  </Button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  Packages capture the circuit configuration, settings, configuration hash, stored outputs, compact
                  activity series, provenance, methods, limitations, and Markdown report in{' '}
                  <code>neuroverse.research-packages</code>. Creating a package runs the integrator once on this explicit
                  action; importing a package never executes it.
                </p>
              </div>

              <details className="border-t border-line pt-3">
                <summary className="cursor-pointer text-xs text-ink">Methods, model scope, and limitations</summary>
                <p className="mt-2 text-[11px] leading-relaxed text-ink-soft">{CIRCUIT_METHOD_NOTE}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-ink-soft">
                  {CIRCUIT_LIMITATIONS.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </details>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
