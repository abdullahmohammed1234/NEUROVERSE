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
  BASAL_GANGLIA_POPULATIONS,
  BASAL_GANGLIA_PRESETS,
  BASAL_GANGLIA_POPULATION_BY_ID,
  dopamineFactors,
  type BasalGangliaParameterKey,
  type BasalGangliaParameters,
  type BasalGangliaPopulationId,
  type BasalGangliaPresetId,
} from '@/engine/networks/basal-ganglia';
import { cn } from '@/utils/cn';

/** Internal helper kept out of the engine: exact preset match check. */
function paramsMatch(a: BasalGangliaParameters, b: BasalGangliaParameters): boolean {
  return (
    a.corticalInput === b.corticalInput &&
    a.directPathwayGain === b.directPathwayGain &&
    a.indirectPathwayGain === b.indirectPathwayGain &&
    a.subthalamicDrive === b.subthalamicDrive &&
    a.dopamineModulation === b.dopamineModulation
  );
}

interface BasalGangliaControlsProps {
  readonly params: BasalGangliaParameters;
  readonly settings: SimulationSettings;
  readonly validation: ValidationResult;
  readonly selectedPopulation: BasalGangliaPopulationId;
  readonly onChangeParam: (key: BasalGangliaParameterKey, value: number) => void;
  readonly onChangeSettings: (settings: SimulationSettings) => void;
  readonly onSelectPopulation: (population: BasalGangliaPopulationId) => void;
  readonly onApplyPreset: (presetId: BasalGangliaPresetId) => void;
  readonly onRestoreDefaults: () => void;
}

/** NEUROPATH controls: presets, circuit drives, pathway gains, population selection, and settings. */
export function BasalGangliaControls({
  params,
  settings,
  validation,
  selectedPopulation,
  onChangeParam,
  onChangeSettings,
  onSelectPopulation,
  onApplyPreset,
  onRestoreDefaults,
}: BasalGangliaControlsProps) {
  const errors = collectValidationErrors(validation);
  const errorCount = errorCountOf(validation);
  const factors = dopamineFactors(params.dopamineModulation);
  const activePreset = BASAL_GANGLIA_PRESETS.find((preset) => paramsMatch(preset.parameters, params));

  return (
    <div className="rounded-sm border border-line bg-raised">
      <FieldGroup title="Educational presets">
        <div className="flex flex-wrap gap-1.5 pb-1">
          {BASAL_GANGLIA_PRESETS.map((preset) => {
            const active = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`bg-preset-${preset.id}`}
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
        <p data-testid="bg-preset-description" className="text-xs leading-relaxed text-muted">
          {activePreset
            ? activePreset.description
            : 'Custom configuration: parameters no longer match a preset. Every parameter below can be adjusted within its validated range.'}
        </p>
      </FieldGroup>

      <FieldGroup title="Circuit inputs">
        <LabNumberField
          id="bg-cortical-input"
          label="Cortical input"
          symbol="u"
          unit="a.u."
          value={params.corticalInput}
          min={0}
          max={2}
          step={0.05}
          error={errors.get('corticalInput')}
          hint="Normalised excitatory drive to the cortical population."
          onChange={(value) => onChangeParam('corticalInput', value)}
        />
        <LabNumberField
          id="bg-dopamine"
          label="Effective dopamine modulation"
          symbol="d"
          unit="a.u."
          value={params.dopamineModulation}
          min={0}
          max={1.5}
          step={0.05}
          error={errors.get('dopamineModulation')}
          hint="Not a measured dopamine concentration. Direct-pathway cortical drive is multiplied by d (D1-like); indirect-pathway drive by 1.5 − 0.5·d (D2-like). Baseline is d = 1."
          onChange={(value) => onChangeParam('dopamineModulation', value)}
        />
        <p className="font-mono text-[11px] leading-relaxed text-muted" data-testid="bg-dopamine-factors">
          Pathway factors at d = {params.dopamineModulation}: direct ×{Math.round(factors.direct * 1000) / 1000} ·
          indirect ×{Math.round(factors.indirect * 1000) / 1000}
        </p>
      </FieldGroup>

      <FieldGroup title="Pathway drive">
        <LabNumberField
          id="bg-direct-gain"
          label="Direct-pathway gain"
          symbol="gD1"
          unit="×"
          value={params.directPathwayGain}
          min={0}
          max={2}
          step={0.05}
          error={errors.get('directPathwayGain')}
          hint="Multiplier on cortical drive to the direct striatum (cortex → direct weight +0.7 · gD1 · d)."
          onChange={(value) => onChangeParam('directPathwayGain', value)}
        />
        <LabNumberField
          id="bg-indirect-gain"
          label="Indirect-pathway gain"
          symbol="gD2"
          unit="×"
          value={params.indirectPathwayGain}
          min={0}
          max={2}
          step={0.05}
          error={errors.get('indirectPathwayGain')}
          hint="Multiplier on cortical drive to the indirect striatum (cortex → indirect weight +0.7 · gD2 · (1.5 − 0.5·d))."
          onChange={(value) => onChangeParam('indirectPathwayGain', value)}
        />
        <LabNumberField
          id="bg-stn-drive"
          label="STN drive"
          symbol="gSTN"
          unit="×"
          value={params.subthalamicDrive}
          min={0}
          max={2}
          step={0.05}
          error={errors.get('subthalamicDrive')}
          hint="Multiplier on the hyperdirect cortex → STN weight (+0.6 · gSTN) and on the tonic STN input (0.2 · gSTN)."
          onChange={(value) => onChangeParam('subthalamicDrive', value)}
        />
      </FieldGroup>

      <FieldGroup title="Display">
        <label htmlFor="bg-selected-population" className="block text-sm leading-snug text-ink">
          Selected population
        </label>
        <select
          id="bg-selected-population"
          data-testid="bg-selected-population"
          value={selectedPopulation}
          onChange={(event) => onSelectPopulation(event.target.value as BasalGangliaPopulationId)}
          className="h-9 w-full rounded-sm border border-line bg-paper px-2.5 text-sm text-ink"
        >
          {BASAL_GANGLIA_POPULATIONS.map((population) => (
            <option key={population.id} value={population.id}>
              {population.name} ({population.shortName})
            </option>
          ))}
        </select>
        <p className="text-xs leading-relaxed text-muted">
          {BASAL_GANGLIA_POPULATION_BY_ID[selectedPopulation].nucleus}. Highlighted in the activity plot,
          circuit diagram, and selected-population figure. You can also select a population from the plot
          legend or the circuit diagram.
        </p>
      </FieldGroup>

      <FieldGroup title="Simulation settings">
        <LabNumberField
          id="bg-dt"
          label="Timestep"
          symbol="Δt"
          unit="ms"
          value={settings.dt}
          min={0.25}
          max={2}
          step={0.25}
          error={errors.get('dt')}
          hint="Explicit Euler step. Supported range 0.25–2 ms; duration must be an integer number of steps."
          onChange={(value) => onChangeSettings({ ...settings, dt: value })}
        />
        <LabNumberField
          id="bg-duration"
          label="Duration"
          symbol="T"
          unit="ms"
          value={settings.duration}
          min={100}
          max={5000}
          step={100}
          error={errors.get('duration')}
          hint="Simulated time from r(0) = 0. Duration / Δt must not exceed 20,000 steps."
          onChange={(value) => onChangeSettings({ ...settings, duration: value })}
        />
      </FieldGroup>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
          {errorCount === 0
            ? 'Valid configuration. Run computes the deterministic trajectory from r(0) = 0.'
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
