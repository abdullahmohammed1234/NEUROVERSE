import { Button } from '@/components/ui/Button';
import { CompactNumberField } from '@/components/scientific/CompactNumberField';
import {
  FieldGroup,
  LabNumberField,
  SegmentedControl,
  collectValidationErrors,
  errorCountOf,
} from '@/components/scientific/LabNumberField';
import { Icon } from '@/components/ui/Icon';
import type {
  SimulationSettings,
  ValidationResult,
} from '@/engine/core';
import type {
  ArtificialNetworkParameterKey,
  ArtificialNetworkParameters,
} from '@/engine/learning/artificial';
import type {
  RateTimingParameterKey,
  RateTimingParameters,
} from '@/engine/networks/rate-coding';
import type {
  SpikingNetworkParameterKey,
  SpikingNetworkParameters,
} from '@/engine/networks/spiking';
import { SPIKING_MAX_SEED } from '@/engine/networks/spiking/parameters';

function ValidationFooter({
  validation,
  onRestoreDefaults,
  validNote,
}: {
  readonly validation: ValidationResult;
  readonly onRestoreDefaults: () => void;
  readonly validNote: string;
}) {
  const errorCount = errorCountOf(validation);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
        {errorCount === 0
          ? validNote
          : `${errorCount} validation ${errorCount === 1 ? 'error' : 'errors'} — fix the highlighted fields to enable Run.`}
      </p>
      <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
        <Icon name="reset" className="h-3.5 w-3.5" />
        Restore defaults
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------- artificial */

interface ArtificialControlsProps {
  readonly params: ArtificialNetworkParameters;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: ArtificialNetworkParameterKey, value: number | string) => void;
  readonly onRestoreDefaults: () => void;
}

export function ArtificialControls({
  params,
  validation,
  onChangeParam,
  onRestoreDefaults,
}: ArtificialControlsProps) {
  const errors = collectValidationErrors(validation);
  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Task & activation">
        <p className="mb-2 text-xs leading-relaxed text-muted">
          Choose the activation used by both hidden and output units, and the deterministic teaching
          set.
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
              onChange={(value) => onChangeParam('activation', value)}
            />
            {errors.get('activation') ? <p className="mt-1 text-xs text-danger">{errors.get('activation')}</p> : null}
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
              onChange={(value) => onChangeParam('dataset', value)}
            />
            <p className="mt-1 text-[11px] leading-snug text-muted">
              XOR needs 2 inputs and 1 output (four samples). Two clusters works with any dimensions
              (four samples, two per class).
            </p>
            {errors.get('dataset') ? <p className="mt-1 text-xs text-danger">{errors.get('dataset')}</p> : null}
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="Architecture">
        <LabNumberField
          id="artificial-input-dim"
          label="Input units"
          symbol="d_in"
          unit="units"
          value={params.inputDim}
          min={1}
          max={4}
          step={1}
          error={errors.get('inputDim')}
          onChange={(value) => onChangeParam('inputDim', value)}
        />
        <LabNumberField
          id="artificial-hidden-dim"
          label="Hidden units"
          symbol="d_h"
          unit="units"
          value={params.hiddenDim}
          min={1}
          max={8}
          step={1}
          error={errors.get('hiddenDim')}
          onChange={(value) => onChangeParam('hiddenDim', value)}
        />
        <LabNumberField
          id="artificial-output-dim"
          label="Output units"
          symbol="d_out"
          unit="units"
          value={params.outputDim}
          min={1}
          max={4}
          step={1}
          error={errors.get('outputDim')}
          onChange={(value) => onChangeParam('outputDim', value)}
        />
      </FieldGroup>

      <FieldGroup title="Training">
        <LabNumberField
          id="artificial-learning-rate"
          label="Learning rate"
          symbol="η"
          unit="/step"
          value={params.learningRate}
          min={0.001}
          max={1}
          step={0.01}
          error={errors.get('learningRate')}
          hint="Full-batch gradient descent: one update per epoch, gradient averaged over all four samples."
          onChange={(value) => onChangeParam('learningRate', value)}
        />
        <LabNumberField
          id="artificial-epochs"
          label="Epochs"
          symbol="E"
          unit="steps"
          value={params.epochs}
          min={1}
          max={2000}
          step={10}
          error={errors.get('epochs')}
          onChange={(value) => onChangeParam('epochs', value)}
        />
        <CompactNumberField
          id="artificial-init-seed"
          label="Initialisation seed"
          symbol="s"
          unit="—"
          value={params.initSeed}
          step={1}
          error={errors.get('initSeed')}
          hint="Xavier-uniform weights from mulberry32(initSeed); biases start at 0."
          onChange={(value) => onChangeParam('initSeed', value)}
        />
      </FieldGroup>

      <ValidationFooter
        validation={validation}
        onRestoreDefaults={onRestoreDefaults}
        validNote="Valid configuration. Run trains the network deterministically for the selected seed."
      />
    </div>
  );
}

/* ---------------------------------------------------------------- spiking */

interface SpikingControlsProps {
  readonly params: SpikingNetworkParameters;
  readonly settings: SimulationSettings;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: SpikingNetworkParameterKey, value: number | string) => void;
  readonly onChangeSettings: (settings: SimulationSettings) => void;
  readonly onRestoreDefaults: () => void;
}

const WEIGHT_FIELDS: readonly { readonly key: 'w11' | 'w21' | 'w31' | 'w12' | 'w22' | 'w32'; readonly label: string }[] = [
  { key: 'w11', label: 'Weight input 1 → output 1' },
  { key: 'w21', label: 'Weight input 2 → output 1' },
  { key: 'w31', label: 'Weight input 3 → output 1' },
  { key: 'w12', label: 'Weight input 1 → output 2' },
  { key: 'w22', label: 'Weight input 2 → output 2' },
  { key: 'w32', label: 'Weight input 3 → output 2' },
];

export function SpikingControls({
  params,
  settings,
  validation,
  onChangeParam,
  onChangeSettings,
  onRestoreDefaults,
}: SpikingControlsProps) {
  const errors = collectValidationErrors(validation);
  const poisson = params.inputMode === 'poisson';
  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Input spike trains">
        <p className="mb-2 text-xs leading-relaxed text-muted">
          Three input neurons project to two LIF output neurons. Regular trains are evenly spaced
          and deterministic; Poisson trains are seeded.
        </p>
        <SegmentedControl
          label="Input spike-train mode"
          value={params.inputMode}
          options={[
            { value: 'regular', label: 'Regular' },
            { value: 'poisson', label: 'Poisson' },
          ]}
          onChange={(value) => onChangeParam('inputMode', value)}
        />
        {errors.get('inputMode') ? <p className="mt-1 text-xs text-danger">{errors.get('inputMode')}</p> : null}
        <LabNumberField
          id="spiking-rate-1"
          label="Input 1 rate"
          symbol="r₁"
          unit="Hz"
          value={params.rate1Hz}
          min={5}
          max={200}
          step={1}
          error={errors.get('rate1Hz')}
          onChange={(value) => onChangeParam('rate1Hz', value)}
        />
        <LabNumberField
          id="spiking-rate-2"
          label="Input 2 rate"
          symbol="r₂"
          unit="Hz"
          value={params.rate2Hz}
          min={5}
          max={200}
          step={1}
          error={errors.get('rate2Hz')}
          onChange={(value) => onChangeParam('rate2Hz', value)}
        />
        <LabNumberField
          id="spiking-rate-3"
          label="Input 3 rate"
          symbol="r₃"
          unit="Hz"
          value={params.rate3Hz}
          min={5}
          max={200}
          step={1}
          error={errors.get('rate3Hz')}
          onChange={(value) => onChangeParam('rate3Hz', value)}
        />
        <CompactNumberField
          id="spiking-seed"
          label="Poisson seed"
          symbol="s"
          unit="—"
          value={params.seed}
          step={1}
          error={errors.get('seed')}
          hint={
            poisson
              ? `Used for mulberry32 Poisson trains (0–${SPIKING_MAX_SEED}).`
              : 'Not used for regular trains; no random numbers are drawn.'
          }
          disabled={!poisson}
          onChange={(value) => onChangeParam('seed', value)}
        />
      </FieldGroup>

      <FieldGroup title="Synaptic weights (nA per spike)">
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {WEIGHT_FIELDS.map((field) => (
            <CompactNumberField
              key={field.key}
              id={`spiking-${field.key}`}
              label={field.label}
              unit="nA"
              value={params[field.key]}
              step={0.1}
              error={errors.get(field.key)}
              onChange={(value) => onChangeParam(field.key, value)}
            />
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted">
          Positive weights excite, negative weights inhibit. Each input spike adds its weight to the
          synaptic current I_s (nA); between spikes, τ_s dI_s/dt = −I_s with τ_s = 10 ms.
        </p>
      </FieldGroup>

      <FieldGroup title="Simulation settings">
        <LabNumberField
          id="spiking-dt"
          label="Timestep"
          symbol="Δt"
          unit="ms"
          value={settings.dt}
          min={0.25}
          max={2}
          step={0.25}
          error={errors.get('dt')}
          onChange={(value) => onChangeSettings({ ...settings, dt: value })}
        />
        <LabNumberField
          id="spiking-duration"
          label="Duration"
          symbol="T"
          unit="ms"
          value={settings.duration}
          min={20}
          max={1000}
          step={10}
          error={errors.get('duration')}
          onChange={(value) => onChangeSettings({ ...settings, duration: value })}
        />
      </FieldGroup>

      <ValidationFooter
        validation={validation}
        onRestoreDefaults={onRestoreDefaults}
        validNote="Valid configuration. Run integrates both LIF output neurons from the generated spike trains."
      />
    </div>
  );
}

/* ------------------------------------------------------------ rate timing */

interface RateTimingControlsProps {
  readonly params: RateTimingParameters;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: RateTimingParameterKey, value: number) => void;
  readonly onRestoreDefaults: () => void;
}

export function RateTimingControls({
  params,
  validation,
  onChangeParam,
  onRestoreDefaults,
}: RateTimingControlsProps) {
  const errors = collectValidationErrors(validation);
  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Observation window">
        <p className="mb-1 text-xs leading-relaxed text-muted">
          Firing rate is estimated from spike count N inside a half-open window [start, start + T):
          r = N / T. Move or resize the window to see how the estimate changes.
        </p>
        <LabNumberField
          id="rate-window-start"
          label="Window start"
          symbol="t₀"
          unit="ms"
          value={params.windowStartMs}
          min={0}
          max={390}
          step={5}
          error={errors.get('windowStartMs')}
          onChange={(value) => onChangeParam('windowStartMs', value)}
        />
        <LabNumberField
          id="rate-window-duration"
          label="Window length"
          symbol="T"
          unit="ms"
          value={params.windowDurationMs}
          min={10}
          max={400}
          step={5}
          error={errors.get('windowDurationMs')}
          hint="The window must end at or before 400 ms."
          onChange={(value) => onChangeParam('windowDurationMs', value)}
        />
      </FieldGroup>

      <ValidationFooter
        validation={validation}
        onRestoreDefaults={onRestoreDefaults}
        validNote="Valid window. Run compares both trains inside the selected observation window."
      />
    </div>
  );
}
