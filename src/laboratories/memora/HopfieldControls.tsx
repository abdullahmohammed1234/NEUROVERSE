import {
  FieldGroup,
  LabNumberField,
  LabSelectField,
  SegmentedControl,
  collectValidationErrors,
  errorCountOf,
} from '@/components/scientific/LabNumberField';
import { PatternGrid } from '@/components/visualization/HopfieldGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { HOPFIELD_GRID_SIZES } from '@/engine/networks/hopfield';
import type { HopfieldParameters, ValidationResult } from '@/engine';

export type HopfieldScalarKey = 'noiseProbability' | 'seed' | 'initMode' | 'updateMode';

interface HopfieldControlsProps {
  readonly params: HopfieldParameters;
  readonly iterationLimit: number;
  readonly validation: ValidationResult;
  readonly patterns: readonly (readonly number[])[];
  readonly editorPattern: readonly number[];
  readonly onChangeGridSize: (gridSize: number) => void;
  readonly onChangeScalar: (key: HopfieldScalarKey, value: number | string) => void;
  readonly onChangeIterationLimit: (value: number) => void;
  readonly onToggleEditorCell: (index: number) => void;
  readonly onPresetEditor: (presetIndex: number) => void;
  readonly onStoreEditor: () => void;
  readonly onRemovePattern: (index: number) => void;
  readonly onSetTarget: (index: number) => void;
  readonly onRestoreDefaults: () => void;
}

const PRESET_LABELS = ['Quadrants', 'Vertical split', 'Horizontal split'] as const;
const MAX_PATTERNS = 6;

/** Pattern store, editor, and retrieval controls for the Hopfield lab. */
export function HopfieldControls({
  params,
  iterationLimit,
  validation,
  patterns,
  editorPattern,
  onChangeGridSize,
  onChangeScalar,
  onChangeIterationLimit,
  onToggleEditorCell,
  onPresetEditor,
  onStoreEditor,
  onRemovePattern,
  onSetTarget,
  onRestoreDefaults,
}: HopfieldControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);
  const storeFull = patterns.length >= MAX_PATTERNS;

  return (
    <div className="rounded-sm border border-line bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="max-w-[26ch] text-xs leading-relaxed text-muted">
          Units: bipolar states ±1 and dimensionless weights. Changes mark an existing result as
          outdated.
        </p>
        <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
          Restore defaults
        </Button>
      </div>

      <FieldGroup title="Network">
        <LabSelectField
          id="hopfield-grid-size"
          label="Grid size"
          value={String(params.gridSize)}
          options={HOPFIELD_GRID_SIZES.map((size) => ({
            value: String(size),
            label: `${size} × ${size} · ${size * size} neurons`,
          }))}
          error={errors.get('gridSize')}
          hint="Changing the grid rebuilds memory with the three default orthogonal patterns."
          onChange={(value) => onChangeGridSize(Number(value))}
        />
      </FieldGroup>

      <FieldGroup title={`Memory store · ${patterns.length} / ${MAX_PATTERNS} patterns`}>
        <ul className="space-y-2.5" aria-label="Stored patterns">
          {patterns.map((pattern, index) => {
            const isTarget = index === params.targetIndex;
            return (
              <li
                key={index}
                data-testid="hopfield-stored-pattern"
                className="flex items-center gap-3 rounded-sm border border-line bg-paper px-2.5 py-2"
              >
                <PatternGrid
                  gridSize={params.gridSize}
                  pattern={pattern}
                  label={`Stored pattern ${index + 1}${isTarget ? ' (target)' : ''}`}
                  className="w-14 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-ink">Pattern {index + 1}</span>
                    {isTarget ? (
                      <Badge tone="info" dot>
                        Target
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {!isTarget ? (
                      <button
                        type="button"
                        onClick={() => onSetTarget(index)}
                        aria-label={`Set pattern ${index + 1} as the target`}
                        className="link-editorial rounded-sm font-mono text-[10px] uppercase tracking-[0.08em] text-jade-text"
                      >
                        Set target
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onRemovePattern(index)}
                      disabled={patterns.length <= 1}
                      aria-label={`Remove pattern ${index + 1}`}
                      className="rounded-sm font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {errors.get('patternsEncoded') ? (
          <p className="mt-2 text-xs leading-snug text-danger">{errors.get('patternsEncoded')}</p>
        ) : null}
        {errors.get('targetIndex') ? (
          <p className="mt-2 text-xs leading-snug text-danger">{errors.get('targetIndex')}</p>
        ) : null}
        {storeFull ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Memory is full (6 patterns). Remove a pattern to store another.
          </p>
        ) : null}
      </FieldGroup>

      <FieldGroup title="Pattern editor">
        <PatternGrid
          gridSize={params.gridSize}
          pattern={editorPattern}
          label="Editable pattern"
          onToggle={onToggleEditorCell}
          className="mx-auto w-full max-w-[248px]"
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Pattern presets">
          {PRESET_LABELS.map((label, index) => (
            <Button
              key={label}
              variant="secondary"
              size="sm"
              onClick={() => onPresetEditor(index)}
              aria-label={`Load ${label} preset into the editor`}
              className="min-h-8 px-2.5 text-xs"
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onStoreEditor}
            disabled={storeFull}
            aria-label="Store editor pattern in memory"
          >
            Store pattern
          </Button>
          <span className="text-[11px] leading-relaxed text-muted">
            Select cells to flip +1 ↔ −1, or load a preset, then store.
          </span>
        </div>
      </FieldGroup>

      <FieldGroup title="Cue corruption & limit">
        <LabNumberField
          id="hopfield-noise"
          label="Flip probability"
          symbol="p"
          unit="prob."
          value={params.noiseProbability}
          min={0}
          max={0.5}
          step={0.01}
          error={errors.get('noiseProbability')}
          onChange={(value) => onChangeScalar('noiseProbability', value)}
        />
        <LabNumberField
          id="hopfield-seed"
          label="Noise seed"
          symbol="seed"
          unit=""
          value={params.seed}
          min={0}
          max={1000000}
          step={1}
          error={errors.get('seed')}
          hint="Each bit is flipped independently with probability p using mulberry32(seed). The seed is recorded with every seeded run and is unused when p = 0."
          onChange={(value) => onChangeScalar('seed', value)}
        />
        <LabNumberField
          id="hopfield-iteration-limit"
          label="Iteration limit"
          symbol="T"
          unit="steps"
          value={iterationLimit}
          min={1}
          max={100}
          step={1}
          error={errors.get('duration')}
          hint="One iteration is one full sweep (asynchronous) or one parallel update (synchronous). Retrieval stops earlier when it converges."
          onChange={onChangeIterationLimit}
        />
      </FieldGroup>

      <FieldGroup title="Retrieval rule">
        <div className="pb-3">
          <p id="hopfield-init-heading" className="text-sm leading-snug text-ink">
            Initialization
          </p>
          <SegmentedControl
            ariaLabelledBy="hopfield-init-heading"
            label="Retrieval initialization"
            value={params.initMode}
            options={[
              { value: 'cue', label: 'Cue' },
              { value: 'inverted', label: 'Inverted cue' },
            ]}
            onChange={(value) => onChangeScalar('initMode', value)}
            className="mt-1.5"
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            {params.initMode === 'cue'
              ? 'Retrieval starts from the corrupted cue.'
              : 'Retrieval starts from the sign-inverted corrupted cue (each +1 ↔ −1).'}
          </p>
          {errors.get('initMode') ? (
            <p className="mt-1 text-xs leading-snug text-danger">{errors.get('initMode')}</p>
          ) : null}
        </div>
        <div>
          <p id="hopfield-update-heading" className="text-sm leading-snug text-ink">
            Update mode
          </p>
          <SegmentedControl
            ariaLabelledBy="hopfield-update-heading"
            label="Update mode"
            value={params.updateMode}
            options={[
              { value: 'asynchronous', label: 'Asynchronous' },
              { value: 'synchronous', label: 'Synchronous' },
            ]}
            onChange={(value) => onChangeScalar('updateMode', value)}
            className="mt-1.5"
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            {params.updateMode === 'asynchronous'
              ? 'Asynchronous: one sweep visits neurons 0…N−1 in fixed row-major order, each updated from the latest state. With symmetric zero-diagonal weights and the tie rule (h = 0 keeps the current state), energy never increases at any flip.'
              : 'Synchronous: all neurons update at once from the previous state. Energy is not guaranteed to decrease and the network can oscillate; the iteration limit stops the run.'}
          </p>
          {errors.get('updateMode') ? (
            <p className="mt-1 text-xs leading-snug text-danger">{errors.get('updateMode')}</p>
          ) : null}
        </div>
      </FieldGroup>

      <div className="px-4 py-3">
        <p className="text-[11px] leading-relaxed text-muted">
          Ties: when the local field h_i = Σ w_ij s_j equals zero, neuron i keeps its current state
          (+1 or −1). Weights use 1/N normalization with w_ii = 0 and w_ij = w_ji.
        </p>
        {errorCount > 0 ? (
          <p className="mt-2 border-t border-line pt-3 text-xs leading-relaxed text-danger" role="status">
            {errorCount === 1
              ? '1 configuration issue must be fixed before a run.'
              : `${errorCount} configuration issues must be fixed before a run.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
