import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHALLENGE_STORAGE_KEY, useChallengeStore } from '@/challenges';
import { NeuroChallengesWorkspace } from '@/laboratories/challenges/NeuroChallengesWorkspace';

function renderChallenges() {
  return render(
    <MemoryRouter initialEntries={['/challenges']}>
      <NeuroChallengesWorkspace />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useChallengeStore.setState({ progress: {} });
  localStorage.clear();
});

describe('NEUROCHALLENGES workspace', () => {
  it('lists all eight challenges, runs the real LIF engine for a failed and a passed attempt, unlocks the solution, records actual metrics, and resets', async () => {
    const user = userEvent.setup();
    renderChallenges();

    const workspace = screen.getByTestId('neurochallenges-workspace');
    expect(within(workspace).getByRole('heading', { level: 1, name: 'NeuroChallenges' })).toBeInTheDocument();
    expect(within(workspace).getAllByTestId('challenge-item')).toHaveLength(8);
    expect(within(workspace).getByText(/0 of 8 completed · 0 attempted/)).toBeInTheDocument();

    // The first challenge is open with its real starting configuration and no result yet.
    const detail = within(workspace).getByTestId('challenge-detail');
    expect(detail).toHaveAttribute('data-challenge-id', 'make-neuron-fire');
    expect(within(detail).getByRole('heading', { level: 2, name: 'Make the Neuron Fire' })).toBeInTheDocument();
    const amplitude = within(detail).getByRole('spinbutton', { name: 'Constant current amplitude' }) as HTMLInputElement;
    expect(amplitude.value).toBe('1');
    expect(within(detail).getByRole('spinbutton', { name: 'Membrane resistance' })).toHaveValue(10);
    expect(within(detail).getByRole('spinbutton', { name: 'Membrane time constant' })).toHaveValue(20);
    expect(within(detail).getByText('No result for this configuration yet')).toBeInTheDocument();
    expect(within(detail).queryByTestId('challenge-result')).toBeNull();
    const runButton = within(detail).getByTestId('run-challenge');
    expect(runButton).toBeEnabled();

    // First attempt at the starting amplitude (1 nA) fails using actual LIF output.
    await user.click(runButton);
    const failedResult = await within(detail).findByTestId('challenge-result', {}, { timeout: 3000 });
    expect(within(failedResult).getByRole('heading', { name: 'The neuron stayed below the firing target' })).toBeInTheDocument();
    expect(failedResult).toHaveTextContent(/recorded 0 spikes/i);
    expect(failedResult).toHaveTextContent(/V_∞ = V_rest \+ R·I = -60 mV/);
    expect(failedResult).toHaveTextContent('Record at least 3 spikes in the 500 ms window');
    expect(failedResult).toHaveTextContent('Not met');
    expect(failedResult).toHaveTextContent('Actual: 0 spikes');
    expect(failedResult).toHaveTextContent('Spike count');
    expect(within(failedResult).getByTestId('challenge-solution')).toHaveTextContent(/Raise the current amplitude|R = 10 MΩ|D\.|V_∞/);
    expect(within(failedResult).getAllByRole('img').length).toBeGreaterThan(0);

    let progress = useChallengeStore.getState().progress['make-neuron-fire'];
    expect(progress?.status).toBe('attempted');
    expect(progress?.attempts).toBe(1);
    expect(progress?.passed).toBe(false);
    expect(progress?.lastAttempt?.passed).toBe(false);
    expect(within(detail).getByTestId('challenge-status')).toHaveTextContent(/Attempt recorded for “Make the Neuron Fire”/i);
    expect(within(workspace).getAllByTestId('challenge-item')[0]).toHaveAttribute('data-challenge-id', 'make-neuron-fire');
    expect(within(workspace).getAllByTestId('challenge-item')[0]).toHaveTextContent('Attempted');

    // Change the current amplitude: the old result is hidden, then a real run passes.
    await user.clear(amplitude);
    await user.type(amplitude, '2.5');
    expect(within(detail).queryByTestId('challenge-result')).toBeNull();
    expect(within(detail).getByTestId('challenge-status')).toHaveTextContent(/Configuration changed/i);
    await waitFor(() => expect(within(detail).getByTestId('run-challenge')).toBeEnabled());
    await user.click(within(detail).getByTestId('run-challenge'));

    const passedResult = await within(detail).findByTestId('challenge-result', {}, { timeout: 3000 });
    expect(within(passedResult).getByRole('heading', { name: 'The neuron fires' })).toBeInTheDocument();
    expect(passedResult).toHaveTextContent(/recorded \d+ spikes/i);
    expect(passedResult).toHaveTextContent('Objective met');
    expect(passedResult).toHaveTextContent('Met');
    expect(passedResult).not.toHaveTextContent('Not met');
    expect(passedResult).toHaveTextContent('Spike count');
    expect(passedResult).toHaveTextContent('Steady-state drive V_∞');
    expect(passedResult).toHaveTextContent('-45 mV');
    expect(within(passedResult).getByTestId('challenge-solution')).toHaveTextContent(/2\.5 nA/);
    expect(within(passedResult).getAllByRole('img').length).toBeGreaterThan(0);

    progress = useChallengeStore.getState().progress['make-neuron-fire'];
    expect(progress?.status).toBe('completed');
    expect(progress?.attempts).toBe(2);
    expect(progress?.passed).toBe(true);
    expect(progress?.completedAt).toBeTruthy();
    expect(progress?.lastAttempt?.passed).toBe(true);
    expect(progress?.lastAttempt?.metrics.some((metric) => metric.label === 'Spike count')).toBe(true);
    expect(within(detail).getByTestId('challenge-status')).toHaveTextContent(/Objective met for “Make the Neuron Fire”/i);

    // Completion is reflected in the index, summary line, and local persistence.
    expect(within(workspace).getAllByTestId('challenge-item')[0]).toHaveTextContent('Completed');
    expect(within(workspace).getByText(/1 of 8 completed · 1 attempted/)).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(CHALLENGE_STORAGE_KEY)!) as {
      version: number;
      state: { progress: Record<string, { passed: boolean; lastAttempt: { metrics: unknown[] } }> };
    };
    expect(stored.version).toBe(1);
    expect(stored.state.progress['make-neuron-fire']?.passed).toBe(true);
    expect(Array.isArray(stored.state.progress['make-neuron-fire']?.lastAttempt.metrics)).toBe(true);

    // Reset clears this challenge's progress, result, and configuration.
    await user.click(within(detail).getByTestId('reset-challenge'));
    expect(useChallengeStore.getState().progress['make-neuron-fire']).toBeUndefined();
    expect(within(detail).getByRole('heading', { name: 'No result for this configuration yet' })).toBeInTheDocument();
    expect((within(detail).getByRole('spinbutton', { name: 'Constant current amplitude' }) as HTMLInputElement).value).toBe('1');
    expect(within(detail).getByTestId('challenge-status')).toHaveTextContent(/reset to not started/i);
    expect(within(workspace).getAllByTestId('challenge-item')[0]).toHaveTextContent('Not started');
    expect(within(workspace).getByText(/0 of 8 completed · 0 attempted/)).toBeInTheDocument();
  }, 20000);

  it('opens another challenge with its own model controls, shows scope limits and verified links, and validates before running', async () => {
    const user = userEvent.setup();
    renderChallenges();
    const workspace = screen.getByTestId('neurochallenges-workspace');

    const ddItem = within(workspace)
      .getAllByTestId('challenge-item')
      .find((item) => item.getAttribute('data-challenge-id') === 'decode-decision')!;
    await user.click(ddItem);
    const detail = within(workspace).getByTestId('challenge-detail');
    expect(detail).toHaveAttribute('data-challenge-id', 'decode-decision');
    expect(within(detail).getByRole('heading', { level: 2, name: 'Decode the Decision' })).toBeInTheDocument();
    expect(within(detail).getByRole('link', { name: /Open COGNITION workspace/i })).toHaveAttribute('href', '/labs/cognition');
    expect(within(detail).getByRole('link', { name: /Model guide/i })).toHaveAttribute('href', '/labs/neuroguide?model=cognition-ddm');
    expect(detail).toHaveTextContent(/never forced to a boundary/i);
    expect(detail).toHaveTextContent(/not a complete account of human cognition/i);
    expect(within(detail).getAllByRole('link').some((link) => link.getAttribute('href')?.startsWith('https://doi.org/'))).toBe(true);

    const drift = within(detail).getByRole('spinbutton', { name: 'Drift rate' }) as HTMLInputElement;
    expect(drift.value).toBe('0');
    await user.clear(drift);
    await user.type(drift, '12');
    await waitFor(() => expect(within(detail).getByTestId('run-challenge')).toBeDisabled());
    expect(detail).toHaveTextContent(/Drift rate must lie between/i);
    expect(useChallengeStore.getState().progress['decode-decision']?.status).toBe('in-progress');

    await user.clear(drift);
    await user.type(drift, '2');
    await waitFor(() => expect(within(detail).getByTestId('run-challenge')).toBeEnabled());
    await user.click(within(detail).getByTestId('run-challenge'));
    const result = await within(detail).findByTestId('challenge-result', {}, { timeout: 3000 });
    expect(result).toHaveTextContent(/Across 200 seeded simulated trials/i);
    expect(result).toHaveTextContent(/timeouts are counted as timeouts/i);
    expect(result).toHaveTextContent(/Upper choices dominate/i);
    expect(useChallengeStore.getState().progress['decode-decision']?.status).toBe('completed');
    expect(useChallengeStore.getState().progress['decode-decision']?.passed).toBe(true);

    // Previous/next navigation switches challenge and preserves earlier local progress.
    await user.click(within(detail).getByRole('button', { name: /Previous challenge/i }));
    const previous = within(workspace).getByTestId('challenge-detail');
    expect(previous).toHaveAttribute('data-challenge-id', 'recover-memory');
    expect(useChallengeStore.getState().progress['decode-decision']?.status).toBe('completed');
  }, 20000);
});
