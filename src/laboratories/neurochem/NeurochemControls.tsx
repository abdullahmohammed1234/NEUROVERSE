import { Button } from '@/components/ui/Button';
import {
  FieldGroup,
  LabNumberField,
  collectValidationErrors,
  errorCountOf,
} from '@/components/scientific/LabNumberField';
import { Icon } from '@/components/ui/Icon';
import type { SimulationSettings, ValidationResult } from '@/engine/core';
import {
  NEUROCHEM_PRESETS,
  type NeurochemParameterKey,
  type NeurochemParameters,
  type NeurochemPresetId,
} from '@/engine/synapses/neurochem';
import { cn } from '@/utils/cn';

const PARAM_KEYS: readonly NeurochemParameterKey[] = [
  'releaseMagnitude',
  'releaseStartMs',
  'releaseDurationMs',
  'clearanceRatePerS',
  'receptorKd',
];

interface NeurochemControlsProps {
  readonly params: NeurochemParameters;
  readonly settings: SimulationSettings;
  readonly validation: ValidationResult;
  readonly onChangeParam: (key: NeurochemParameterKey, value: number) => void;
  readonly onChangeSettings: (settings: SimulationSettings) => void;
  readonly onApplyPreset: (presetId: NeurochemPresetId) => void;
  readonly onRestoreDefaults: () => void;
}

/** NEUROCHEM controls: presets, release pulse, clearance, receptor affinity, and time resolution. */
export function NeurochemControls({
  params,
  settings,
  validation,
  onChangeParam,
  onChangeSettings,
  onApplyPreset,
  onRestoreDefaults,
}: NeurochemControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);
  const activePreset = NEUROCHEM_PRESETS.find((preset) =>
    PARAM_KEYS.every((key) => preset.parameters[key] === params[key]),
  );

  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Educational presets">
        <div className="flex flex-wrap gap-1.5 pb-1">
          {NEUROCHEM_PRESETS.map((preset) => {
            const active = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`nc-preset-${preset.id}`}
                aria-pressed={active}
                onClick={() => onApplyPreset(preset.id)}
                className={cn(
                  'inline-flex min-h-8 items-center rounded-sm border px-2.5 py-1 text-xs transition-colors',
                  active
                    ? 'border-ink bg-ink font-medium text-paper'
                    : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <p data-testid="nc-preset-description" className="text-xs leading-relaxed text-muted">
          {activePreset
            ? activePreset.description
            : 'Custom configuration: parameters no longer match a preset. Every parameter below can be adjusted within its validated range.'}
        </p>
      </FieldGroup>

      <FieldGroup title="Release pulse">
        <LabNumberField
          id="nc-release-magnitude"
          label="Release magnitude"
          symbol="R"
          unit="a.u./s"
          value={params.releaseMagnitude}
          min={0}
          max={10}
          step={0.1}
          error={errors.get('releaseMagnitude')}
          hint="Constant release rate while the rectangular pulse is on. Zero gives no release and zero concentration."
          onChange={(value) => onChangeParam('releaseMagnitude', value)}
        />
        <LabNumberField
          id="nc-release-start"
          label="Release start"
          symbol="t_on"
          unit="ms"
          value={params.releaseStartMs}
          min={0}
          max={Math.max(100, settings.duration)}
          step={10}
          error={errors.get('releaseStartMs')}
          hint="Pulse onset time. The pulse is on over [start, start + duration); start + release duration must not exceed the simulated duration."
          onChange={(value) => onChangeParam('releaseStartMs', value)}
        />
        <LabNumberField
          id="nc-release-duration"
          label="Release duration"
          symbol="T_p"
          unit="ms"
          value={params.releaseDurationMs}
          min={5}
          max={500}
          step={5}
          error={errors.get('releaseDurationMs')}
          hint="Pulse width, 5–500 ms. Together with release magnitude it sets the total released amount R · T_p."
          onChange={(value) => onChangeParam('releaseDurationMs', value)}
        />
      </FieldGroup>

      <FieldGroup title="Clearance & receptor">
        <LabNumberField
          id="nc-clearance"
          label="Clearance rate"
          symbol="k_c"
          unit="1/s"
          value={params.clearanceRatePerS}
          min={0.1}
          max={20}
          step={0.1}
          error={errors.get('clearanceRatePerS')}
          hint={`First-order clearance rate constant dC/dt = R − k_c·C. Time constant 1/k_c = ${Math.round((1000 / params.clearanceRatePerS) * 10) / 10} ms.`}
          onChange={(value) => onChangeParam('clearanceRatePerS', value)}
        />
        <LabNumberField
          id="nc-kd"
          label="Receptor K_d"
          symbol="K_d"
          unit="a.u."
          value={params.receptorKd}
          min={0.05}
          max={5}
          step={0.05}
          error={errors.get('receptorKd')}
          hint="Dissociation constant in model concentration units. Occupancy θ = C/(K_d + C): lower K_d means higher affinity."
          onChange={(value) => onChangeParam('receptorKd', value)}
        />
      </FieldGroup>

      <FieldGroup title="Simulation settings">
        <LabNumberField
          id="nc-dt"
          label="Time resolution"
          symbol="Δt"
          unit="ms"
          value={settings.dt}
          min={0.1}
          max={2}
          step={0.1}
          error={errors.get('dt')}
          hint="Sampling and output step, 0.1–2 ms. Integration is exact per step, with steps split at pulse edges."
          onChange={(value) => onChangeSettings({ ...settings, dt: value })}
        />
        <LabNumberField
          id="nc-duration"
          label="Duration"
          symbol="T"
          unit="ms"
          value={settings.duration}
          min={100}
          max={5000}
          step={100}
          error={errors.get('duration')}
          hint="Total simulated time. Duration / Δt must not exceed 25,000 steps and the release pulse must fit inside."
          onChange={(value) => onChangeSettings({ ...settings, duration: value })}
        />
      </FieldGroup>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
          {errorCount === 0
            ? 'Valid configuration. Run computes the deterministic release, concentration, and occupancy time course.'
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
