import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderApp } from '../support/renderApp';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('NEUROVERSE 1.0 expansion wiring', () => {
  it('opens the M8 Signal Lab from WAVES without losing the spectral workbench', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/waves']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Signal Lab' }));
    expect(await screen.findByTestId('signal-lab')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'WAVES Neural Signal Lab' })).toBeInTheDocument();
    expect(screen.getAllByText(/synthetic/i)[0]).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Spectral workbench' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' })).toBeInTheDocument();
    expect(screen.queryByTestId('signal-lab')).toBeNull();
  });

  it('opens the M7 Network Playground inside NEUROSYNTH', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurosynth']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Artificial Feedforward Network' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Network playground/ }));
    expect(await screen.findByRole('heading', { level: 1, name: /Network Playground/i })).toBeInTheDocument();
  });

  it('serves the standalone M9 NeuroChallenges route', async () => {
    renderApp(['/challenges']);
    expect(await screen.findByRole('heading', { level: 1, name: 'NeuroChallenges' })).toBeInTheDocument();
    expect(screen.getByTestId('neurochallenges-workspace')).toBeInTheDocument();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    expect(screen.getByRole('button', { name: 'Laboratories — switch laboratory' })).toBeInTheDocument();
  });

  it('opens M9 NeuroChallenges embedded in DISCOVERY', async () => {
    renderApp(['/labs/discovery?tab=challenges']);
    expect(await screen.findByRole('heading', { level: 2, name: 'NeuroChallenges' })).toBeInTheDocument();
    expect(screen.getByTestId('neurochallenges-workspace')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Challenges' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens DISCOVERY research tool tabs directly from query parameters', async () => {
    renderApp(['/labs/discovery?tab=parameter']);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeInTheDocument());
    expect(screen.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parameter Lab' })).toHaveAttribute('aria-pressed', 'true');
  });
});
