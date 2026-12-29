import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { ParameterLab } from '@/laboratories/discovery/ParameterLab';
import { registerSweepIds } from '@/experiments/sweep';
import {
  SWEEP_LIBRARY_SCHEMA_VERSION,
  SWEEP_LIBRARY_STORAGE_KEY,
  useSweepLibraryStore,
} from '@/stores/sweepLibraryStore';
import { HISTORY_STORAGE_KEY } from '@/stores/experimentHistoryStore';
import { EXPERIMENT_LIBRARY_STORAGE_KEY } from '@/stores/experimentLibraryStore';

function renderLab() {
  return render(
    <MemoryRouter initialEntries={['/labs/discovery?tab=parameter']}>
      <ParameterLab />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useSweepLibraryStore.setState({ sweeps: [] });
  registerSweepIds([]);
  localStorage.clear();
});

describe('PARAMETER LAB integration', () => {
  it('validates, reviews, runs a small real sweep, displays actual results and sensitivity, and saves/loads/deletes it', async () => {
    const user = userEvent.setup();
    renderLab();

    expect(screen.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeInTheDocument();
    const modelSelect = screen.getByLabelText('Registered model') as HTMLSelectElement;
    const parameterSelect = screen.getByLabelText('Approved sweep parameter') as HTMLSelectElement;
    expect(modelSelect.value).toBe('neurogenesis-lif');
    expect(parameterSelect.value).toBe('currentAmplitude');
    expect(screen.getByTestId('sweep-parameter-metadata')).toHaveTextContent('Current amplitude');
    expect(screen.getByText(/Deterministic — no random seed consumed/i)).toBeInTheDocument();

    // Invalid range: validation blocks the run and explains the bound.
    const minInput = screen.getByLabelText(/^Minimum/) as HTMLInputElement;
    const maxInput = screen.getByLabelText(/^Maximum/) as HTMLInputElement;
    const pointsInput = screen.getByLabelText('Number of sweep points') as HTMLInputElement;
    await user.clear(minInput);
    await user.type(minInput, '-100');
    expect(await screen.findByTestId('validation-errors')).toHaveTextContent(/Minimum must be at least -5/);
    expect(screen.getByTestId('run-sweep')).toBeDisabled();

    // Valid small LIF sweep: currentAmplitude 1, 3, 5 nA.
    await user.clear(minInput);
    await user.type(minInput, '1');
    await user.clear(maxInput);
    await user.type(maxInput, '5');
    await user.clear(pointsInput);
    await user.type(pointsInput, '3');
    expect(screen.queryByTestId('validation-errors')).toBeNull();
    const runButton = screen.getByTestId('run-sweep');
    expect(runButton).toBeEnabled();
    expect(screen.getByTestId('sweep-status')).toHaveTextContent(/Point count changed/i);
    expect(screen.getByText(/1\.000 · 3\.000 · 5\.000/)).toBeInTheDocument();

    await user.click(runButton);
    const results = await screen.findByTestId('sweep-results', {}, { timeout: 8000 });
    expect(results).toHaveTextContent('3 completed · 0 failed');
    expect(within(results).getByTestId('sweep-results-table')).toBeInTheDocument();
    expect(within(results).getByTestId('sweep-row-0')).toHaveTextContent('1.000');
    expect(within(results).getByTestId('sweep-row-2')).toHaveTextContent('5.000');
    expect(within(results).getAllByRole('img').length).toBeGreaterThanOrEqual(2);
    expect(within(results).getByTestId('sweep-chart-firingRateHz')).toBeInTheDocument();
    expect(within(results).getByTestId('sensitivity-firingRateHz')).toHaveTextContent(/Net direction|net:/i);
    expect(within(results).getByText(/Sensitivity is not causation/i)).toBeInTheDocument();
    expect(within(results).getByTestId('sweep-interpretation')).toHaveTextContent(/Sweep title|3 proposed points|currentAmplitude|describe this implemented/i);
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);

    // Save to the separate sweep library only.
    await user.click(within(results).getByTestId('save-sweep'));
    expect(await screen.findByText('Saved to sweep library')).toBeInTheDocument();
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(1);
    const saved = useSweepLibraryStore.getState().sweeps[0]!;
    expect(saved.modelId).toBe('neurogenesis-lif');
    expect(saved.points).toHaveLength(3);
    expect(saved.origin).toBe('local');
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY)).toBeNull();
    const persisted = JSON.parse(localStorage.getItem(SWEEP_LIBRARY_STORAGE_KEY) ?? '{}');
    expect(persisted.version).toBe(SWEEP_LIBRARY_SCHEMA_VERSION);
    expect(persisted.state.sweeps).toHaveLength(1);

    // Load from saved library restores stored results without running the engine.
    await user.clear(screen.getByLabelText('Sweep title'));
    await user.type(screen.getByLabelText('Sweep title'), 'Changed title after save');
    const libraryEntry = screen.getByTestId('sweep-library-entry');
    await user.click(within(libraryEntry).getByTestId('load-sweep'));
    expect(screen.getByTestId('sweep-status')).toHaveTextContent(/Loaded saved sweep/i);
    expect(screen.getByLabelText('Sweep title')).toHaveValue('Current amplitude sweep · Leaky integrate-and-fire neuron (LIF)');
    expect(screen.getByTestId('sweep-results')).toHaveTextContent(/Current amplitude sweep/);

    // Delete asks for confirmation and leaves run history and experiment library untouched.
    await user.click(within(screen.getByTestId('sweep-library-entry')).getByTestId('delete-sweep'));
    expect(screen.getByTestId('sweep-delete-confirmation')).toBeInTheDocument();
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(1);
    await user.click(screen.getByTestId('confirm-delete-sweep'));
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);
    expect(screen.getByTestId('sweep-library-empty')).toBeInTheDocument();
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(EXPERIMENT_LIBRARY_STORAGE_KEY)).toBeNull();
  }, 20000);

  it('shows seed policy controls for seeded models and excludes non-approved fields', async () => {
    const user = userEvent.setup();
    renderLab();
    await user.selectOptions(screen.getByLabelText('Registered model'), 'cognition-ddm');
    expect(screen.getByLabelText('Approved sweep parameter')).toHaveValue('driftRate');
    expect(screen.getByLabelText('Registered model')).toHaveValue('cognition-ddm');
    expect(screen.getByLabelText('For seeded or stochastic configurations')).toHaveValue('fixed');
    const parameterOptions = Array.from((screen.getByLabelText('Approved sweep parameter') as HTMLSelectElement).options).map((option) => option.value);
    expect(parameterOptions).toEqual(['driftRate', 'noiseSigma', 'boundarySeparation']);
    expect(parameterOptions).not.toContain('seed');
    expect(parameterOptions).not.toContain('trialCount');
    expect(screen.getByLabelText('Base seed')).toHaveValue(42);
    expect(screen.getByText(/common random numbers/i)).toBeInTheDocument();
  });
});
