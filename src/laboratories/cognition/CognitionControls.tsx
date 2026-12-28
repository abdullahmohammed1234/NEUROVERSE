import { Button } from '@/components/ui/Button';
import { CompactNumberField } from '@/components/scientific/CompactNumberField';
import {
  FieldGroup,
  LabNumberField,
  collectValidationErrors,
  errorCountOf,
} from '@/components/scientific/LabNumberField';
import { Icon } from '@/components/ui/Icon';
import type { SimulationSettings, ValidationResult } from '@/engine/core';
import type { DdmParameters } from '@/engine/cognition/ddm';
import {
  DDM_MAX_NON_DECISION_MS,
  DDM_MAX_SEED,
  DDM_MAX_TRIALS,
} from '@/engine/cognition/ddm/parameters';

interface CognitionControlsProps {
  readonly params: DdmParameters;
  readonly settings: SimulationSettings;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: keyof DdmParameters, value: number) => void;
  readonly onChangeSettings: (settings: SimulationSettings) => void;
  readonly onRestoreDefaults: () => void;
}

/** COGNITION parameter controls for the drift diffusion model. */
export function CognitionControls({
  params,
  settings,
  validation,
  onChangeParam,
  onChangeSettings,
  onRestoreDefaults,
}: CognitionControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);
  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Evidence process">
        <LabNumberField
          id="ddm-drift"
          label="Drift rate"
          symbol="v"
          unit="ev/s"
          value={params.driftRate}
          min={-10}
          max={10}
          step={0.1}
          error={errors.get('driftRate')}
          hint="Positive drift favours the upper boundary; negative drift favours the lower boundary."
          onChange={(value) => onChangeParam('driftRate', value)}
        />
        <LabNumberField
          id="ddm-sigma"
          label="Noise magnitude"
          symbol="σ"
          unit="ev/√s"
          value={params.noiseSigma}
          min={0}
          max={10}
          step={0.1}
          error={errors.get('noiseSigma')}
          hint="σ = 0 removes all randomness and the seed is not used."
          onChange={(value) => onChangeParam('noiseSigma', value)}
        />
        <LabNumberField
          id="ddm-boundary"
          label="Boundary separation"
          symbol="a"
          unit="ev"
          value={params.boundarySeparation}
          min={0.1}
          max={5}
          step={0.05}
          error={errors.get('boundarySeparation')}
          hint="The decision boundaries sit at +a (upper) and −a (lower)."
          onChange={(value) => onChangeParam('boundarySeparation', value)}
        />
        <LabNumberField
          id="ddm-starting-point"
          label="Starting point"
          symbol="z"
          unit="frac"
          value={params.startingPoint}
          min={0.05}
          max={0.95}
          step={0.01}
          error={errors.get('startingPoint')}
          hint="Relative starting point: 0.5 is centred, above 0.5 starts nearer the upper boundary. x(0) = (2z − 1)·a."
          onChange={(value) => onChangeParam('startingPoint', value)}
        />
      </FieldGroup>

      <FieldGroup title="Timing & trials">
        <LabNumberField
          id="ddm-non-decision"
          label="Non-decision time"
          symbol="ter"
          unit="ms"
          value={params.nonDecisionTimeMs}
          min={0}
          max={DDM_MAX_NON_DECISION_MS}
          step={10}
          error={errors.get('nonDecisionTimeMs')}
          hint="Added to every completed decision time to give reaction time; does not change choices."
          onChange={(value) => onChangeParam('nonDecisionTimeMs', value)}
        />
        <CompactNumberField
          id="ddm-trials"
          label="Trials"
          symbol="N"
          unit="trials"
          value={params.trialCount}
          step={1}
          error={errors.get('trialCount')}
          hint={`Independent trials for the multi-trial experiment (1–${DDM_MAX_TRIALS}).`}
          onChange={(value) => onChangeParam('trialCount', value)}
        />
        <CompactNumberField
          id="ddm-seed"
          label="Random seed"
          symbol="s"
          unit="—"
          value={params.seed}
          step={1}
          error={errors.get('seed')}
          hint={`Reproducibility seed for mulberry32 + Box–Muller (0–${DDM_MAX_SEED}); not a scientific parameter. Unused when σ = 0.`}
          onChange={(value) => onChangeParam('seed', value)}
        />
      </FieldGroup>

      <FieldGroup title="Simulation settings">
        <LabNumberField
          id="ddm-dt"
          label="Timestep"
          symbol="Δt"
          unit="ms"
          value={settings.dt}
          min={0.1}
          max={5}
          step={0.1}
          error={errors.get('dt')}
          onChange={(value) => onChangeSettings({ ...settings, dt: value })}
        />
        <LabNumberField
          id="ddm-max-duration"
          label="Maximum duration"
          symbol="T_max"
          unit="ms"
          value={settings.duration}
          min={100}
          max={10000}
          step={100}
          error={errors.get('duration')}
          hint="Trials that reach neither boundary by this time are recorded as timeouts."
          onChange={(value) => onChangeSettings({ ...settings, duration: value })}
        />
      </FieldGroup>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
          {errorCount === 0
            ? 'Valid configuration. Run simulates either trial 1 or all N trials.'
            : `${errorCount} validation ${errorCount === 1 ? 'error' : 'errors'} — fix the highlighted fields to enable Run.`}
        </p>
        <Button variant="secondary" size="sm" onClick={onRestoreDefaults}>
          <Icon name="reset" className="h-3.5 w-3.5" />
          Restore defaults
        </Button>
      </div>
    </div>
  );
}
