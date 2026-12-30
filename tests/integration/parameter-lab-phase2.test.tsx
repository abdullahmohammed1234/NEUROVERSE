import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { ParameterLab } from '@/laboratories/discovery/ParameterLab';
import { registerSweepIds } from '@/experiments/sweep';
import { useSweepLibraryStore } from '@/stores/sweepLibraryStore';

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

describe('PARAMETER LAB phase 2 — multi-seed statistics and two-parameter grids', () => {
  it('keeps deterministic models free of replicate controls and shows multi-seed statistics, bands, and a normalized sensitivity ranking for a seeded model', async () => {
    renderLab();

    // Deterministic LIF: no replicate control, explicit explanation.
    expect(screen.queryByTestId('sweep-replicates')).toBeNull();
    expect(screen.getByText(/Deterministic — no random seed consumed/i)).toBeInTheDocument();

    // Seeded Hopfield model: replicate control appears with the policy note.
    fireEvent.change(screen.getByLabelText('Registered model'), { target: { value: 'memora-hopfield' } });
    expect(screen.getByLabelText('Approved sweep parameter')).toHaveValue('noiseProbability');
    const replicates = screen.getByTestId('sweep-replicates') as HTMLInputElement;
    expect(replicates.value).toBe('1');
    expect(screen.getByText(/common random numbers/i)).toBeInTheDocument();

    // Small seeded sweep: two flip probabilities, three seeds per point.
    fireEvent.change(screen.getByLabelText(/^Minimum/), { target: { value: '0.2' } });
    fireEvent.change(screen.getByLabelText(/^Maximum/), { target: { value: '0.4' } });
    fireEvent.change(screen.getByLabelText('Number of sweep points'), { target: { value: '2' } });
    fireEvent.change(replicates, { target: { value: '3' } });
    expect(screen.queryByTestId('validation-errors')).toBeNull();

    // Out-of-range replicate counts are blocked with a visible validation error.
    fireEvent.change(replicates, { target: { value: '9' } });
    expect(screen.getByTestId('validation-errors')).toBeInTheDocument();
    expect(screen.getByTestId('run-sweep')).toBeDisabled();
    fireEvent.change(replicates, { target: { value: '3' } });
    expect(screen.queryByTestId('validation-errors')).toBeNull();
    expect(screen.getByTestId('run-sweep')).toBeEnabled();

    fireEvent.click(screen.getByTestId('run-sweep'));
    const results = await screen.findByTestId('sweep-results', {}, { timeout: 20000 });
    expect(results).toHaveTextContent('2 completed · 0 failed');

    // Per-point summary statistics: mean, sample SD, median, min, max, n, and a labelled 95% t-interval.
    const statistics = within(results).getByTestId('sweep-statistics');
    expect(statistics).toHaveTextContent('Replicate statistics and uncertainty intervals');
    const statsTable = within(statistics).getByTestId('sweep-statistics-table');
    expect(statsTable).toHaveTextContent('Sample SD');
    expect(statsTable).toHaveTextContent('95% t-interval');
    const statHeaders = within(statsTable)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent ?? '');
    expect(statHeaders).toEqual(
      expect.arrayContaining(['n', 'Mean', 'Sample SD', 'Median', 'Min', 'Max', '95% t-interval']),
    );
    // Two points × four Hopfield metrics + header row.
    expect(within(statsTable).getAllByRole('row')).toHaveLength(1 + 2 * 4);
    expect(statsTable).toHaveTextContent('(df 2)');

    // Uncertainty bands are drawn on the seeded response charts.
    const bands = within(results).getAllByTestId(/^sweep-band-/);
    expect(bands.length).toBeGreaterThan(0);

    // Normalized sensitivity ranking lists the observed metrics with normalized columns.
    const ranking = within(results).getByTestId('sensitivity-ranking');
    expect(ranking).toHaveTextContent('Normalized sensitivity ranking');
    expect(within(ranking).getByTestId('sensitivity-rank-cueBitErrors')).toBeInTheDocument();
    expect(within(ranking).getByTestId('sensitivity-rank-energyFinal')).toBeInTheDocument();
    expect(ranking).toHaveTextContent('Mean |normalized|');

    // Grounded interpretation and separate sweep library (results are not auto-saved).
    expect(within(results).getByTestId('sweep-interpretation')).toHaveTextContent(/not biological or clinical conclusions/i);
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);
  }, 30000);

  it('runs a deterministic two-parameter grid and a seeded multi-replicate grid, showing heatmaps, marginal sensitivity, and the cell table', async () => {
    renderLab();
    fireEvent.click(screen.getByTestId('parameter-mode-2d'));
    const panel = await screen.findByTestId('grid-sweep-panel');
    expect(within(panel).getByTestId('grid-empty-state')).toBeInTheDocument();

    // Default grid model (LIF) is deterministic: no seed controls, explicit note.
    expect(within(panel).getByText(/deterministic for all grid configurations/i)).toBeInTheDocument();
    expect(within(panel).queryByLabelText('Seeds per cell (replicates)')).toBeNull();

    // 2 × 3 grid: six LIF cells.
    fireEvent.change(within(panel).getByLabelText('Points on X axis'), { target: { value: '2' } });
    fireEvent.change(within(panel).getByLabelText('Points on Y axis'), { target: { value: '3' } });
    expect(within(panel).getByText('Grid configuration is valid.')).toBeInTheDocument();
    fireEvent.click(within(panel).getByTestId('run-grid-sweep'));
    const gridResults = await within(panel).findByTestId('grid-results', {}, { timeout: 20000 });
    expect(gridResults).toHaveTextContent('2 × 3 = 6 cells');
    expect(gridResults).toHaveTextContent('6 completed · 0 failed');
    expect(within(gridResults).getByTestId('grid-heatmap-firingRateHz')).toBeInTheDocument();
    expect(within(gridResults).getByTestId('grid-sensitivity-firingRateHz')).toBeInTheDocument();
    const cellTable = within(gridResults).getByTestId('grid-cell-table');
    expect(within(cellTable).getAllByRole('row')).toHaveLength(1 + 6);
    expect(within(gridResults).getByTestId('grid-interpretation')).toHaveTextContent(
      /not biological or clinical conclusions/i,
    );
    expect(within(gridResults).getByTestId('export-grid-sweep')).toBeInTheDocument();
    expect(within(gridResults).getByText(/exported as JSON only/i)).toBeInTheDocument();
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);

    // Seeded artificial network grid with two seeds per cell: 2 × 2 cells.
    fireEvent.change(within(panel).getByLabelText('Registered model'), {
      target: { value: 'neurosynth-artificial-network' },
    });
    expect(within(panel).getByText(/Multi-seed replicates are supported only for stochastic models that consume a seed/)).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText('Minimum (dimensionless)'), { target: { value: '0.2' } });
    fireEvent.change(within(panel).getByLabelText('Maximum (dimensionless)'), { target: { value: '0.4' } });
    fireEvent.change(within(panel).getByLabelText('Points on X axis'), { target: { value: '2' } });
    fireEvent.change(within(panel).getByLabelText('Minimum (epochs)'), { target: { value: '100' } });
    fireEvent.change(within(panel).getByLabelText('Maximum (epochs)'), { target: { value: '200' } });
    fireEvent.change(within(panel).getByLabelText('Points on Y axis'), { target: { value: '2' } });
    fireEvent.change(within(panel).getByLabelText('Seeds per cell (replicates)'), { target: { value: '2' } });
    expect(within(panel).queryByText(/Fix these validation issues before running the grid/)).toBeNull();
    expect(within(panel).getByTestId('run-grid-sweep')).toBeEnabled();

    fireEvent.click(within(panel).getByTestId('run-grid-sweep'));
    await waitFor(
      () => {
        expect(within(panel).getByTestId('grid-results')).toHaveTextContent('2 × 2 = 4 cells');
        expect(within(panel).getByTestId('grid-results')).toHaveTextContent('4 completed · 0 failed');
      },
      { timeout: 30000 },
    );
    const seededResults = within(panel).getByTestId('grid-results');
    expect(seededResults).toHaveTextContent(/base \d+ · 2 seeds per cell/);
    expect(within(seededResults).getByTestId('grid-heatmap-finalLoss')).toBeInTheDocument();
    expect(within(seededResults).getByTestId('grid-sensitivity-finalLoss')).toBeInTheDocument();
    expect(within(within(seededResults).getByTestId('grid-cell-table')).getAllByRole('row')).toHaveLength(1 + 4);
    expect(useSweepLibraryStore.getState().sweeps).toHaveLength(0);
  }, 40000);
});
