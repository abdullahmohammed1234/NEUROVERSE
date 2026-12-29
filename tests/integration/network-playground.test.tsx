import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ARTIFICIAL_PARAMETERS,
  artificialSettingsFor,
  buildDataset,
  computeLoss,
  createNetwork,
  forwardNetwork,
  predictClass,
  runArtificialSimulation,
  trainNetwork,
  type ArtificialNetworkParameters,
} from '@/engine/learning/artificial';
import { inspectTrainingStep } from '@/engine/learning/artificial/inspection';
import { formatDecimal, formatSigned } from '@/utils/format';
import { NetworkPlayground } from '@/laboratories/neurosynth/NetworkPlayground';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';

function fmt(value: number, digits = 3): string {
  return Number.isFinite(value) ? formatDecimal(value, digits) : '—';
}

function fmtSigned(value: number, digits = 4): string {
  return Number.isFinite(value) ? formatSigned(value, digits) : '—';
}

function numberField(name: string): HTMLInputElement {
  return screen.getByRole('spinbutton', { name }) as HTMLInputElement;
}

function rowByHeader(table: HTMLElement, name: string): HTMLElement {
  return within(table).getByRole('rowheader', { name }).closest('tr') as HTMLElement;
}

beforeEach(() => {
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('M7 neural network playground', () => {
  it('shows the real initialised architecture, steps through a real forward pass, and inspects neurons and connections', () => {
    render(<NetworkPlayground />);

    expect(screen.getByRole('heading', { level: 1, name: 'Neural Network Playground' })).toBeInTheDocument();
    expect(screen.getByTestId('np-status')).toHaveTextContent(/Xavier-uniform weights from mulberry32\(seed 7\)/);
    expect(screen.getByRole('group', { name: /Network architecture diagram: 2 input units, 4 hidden units with tanh activation, and 1 output unit/ })).toBeInTheDocument();
    expect(screen.getByTestId('np-network-svg')).toBeInTheDocument();
    expect(numberField('Input units').value).toBe('2');
    expect(numberField('Hidden units').value).toBe('4');
    expect(numberField('Output units').value).toBe('1');
    expect(numberField('Learning rate').value).toBe('0.5');
    expect(numberField('Epochs').value).toBe('800');
    expect(numberField('Initialisation seed').value).toBe('7');
    expect(screen.getByTestId('np-inputs')).toHaveTextContent('Input 1');
    expect((screen.getByLabelText('Input 1 value') as HTMLInputElement).value).toBe('0');
    expect((screen.getByLabelText('Input 2 value') as HTMLInputElement).value).toBe('0');
    expect(screen.getByTestId('np-output-pending')).toHaveTextContent('Output layer not revealed yet.');
    expect(screen.queryByTestId('np-hidden-table')).toBeNull();
    expect(screen.queryByTestId('np-output-table')).toBeNull();
    const network = createNetwork(2, 4, 1, 'tanh', 7);
    const initialSamples = buildDataset('xor', 2, 1);
    expect(screen.getByTestId('np-current-loss')).toHaveTextContent(fmt(computeLoss(network, initialSamples), 6));
    expect(screen.getByTestId('np-loss-trace')).toHaveTextContent('No training epochs have been applied yet.');

    // The diagram reflects the actual architecture: 2 inputs + 4 hidden + 1 output.
    const svg = screen.getByTestId('np-network-svg');
    expect(within(svg).getAllByRole('button')).toHaveLength(5);
    expect(within(svg).getByRole('button', { name: /Hidden neuron 1, activation not yet revealed/ })).toBeInTheDocument();
    expect(within(svg).getByRole('button', { name: /Output neuron 1, activation not yet revealed/ })).toBeInTheDocument();

    // Focus a neuron to select it without relying on hover.
    fireEvent.focus(within(svg).getByRole('button', { name: /Hidden neuron 2/ }));
    expect((screen.getByLabelText('Inspect neuron') as HTMLSelectElement).value).toBe('hidden:1');
    expect(screen.getByTestId('np-node-title')).toHaveTextContent('Hidden neuron 2');

    // Choose the (0, 1) XOR teaching sample and compare with the engine initial network.
    fireEvent.change(screen.getByLabelText('Teaching sample'), { target: { value: '1' } });
    expect((screen.getByLabelText('Input 1 value') as HTMLInputElement).value).toBe('0');
    expect((screen.getByLabelText('Input 2 value') as HTMLInputElement).value).toBe('1');
    const pass = forwardNetwork(network, [0, 1]);
    const predicted = predictClass(pass.outputActivation).toString();

    // Step through: hidden first, output still hidden.
    fireEvent.click(screen.getByTestId('np-step-forward'));
    expect(screen.getByTestId('np-hidden-table')).toHaveTextContent(fmt(pass.hiddenActivation[0] as number, 5));
    expect(screen.getByTestId('np-output-pending')).toHaveTextContent('Select Step forward to reveal the output layer.');
    expect(screen.queryByTestId('np-output-table')).toBeNull();
    expect(screen.queryByTestId('np-forward-prediction')).toBeNull();
    expect(screen.getByTestId('np-node-detail-table')).toHaveTextContent(fmtSigned(network.hidden.biases[1] as number, 4));

    // Step to output: actual forward activations and prediction are shown.
    fireEvent.click(screen.getByTestId('np-step-forward'));
    expect(screen.getByTestId('np-output-table')).toHaveTextContent(fmt(pass.outputActivation[0] as number, 5));
    expect(screen.getByTestId('np-output-table')).toHaveTextContent(fmt(pass.outputPre[0] as number, 5));
    expect(screen.getByTestId('np-forward-prediction')).toHaveTextContent(`Predicted class ${predicted}`);
    expect(screen.getByTestId('np-forward-prediction')).toHaveTextContent('Inputs match the selected teaching sample');
    expect(screen.getByTestId('np-forward-summary')).toHaveTextContent(
      `Hidden activations (tanh): [${pass.hiddenActivation.map((value) => fmt(value, 4)).join(', ')}]`,
    );
    expect(screen.getByTestId('np-forward-summary')).toHaveTextContent(
      `Output activations: [${pass.outputActivation.map((value) => fmt(value, 4)).join(', ')}]`,
    );
    expect(screen.getByTestId('np-node-detail')).toHaveTextContent(fmt(pass.hiddenPre[1] as number, 5));
    expect(screen.getByTestId('np-forward-prediction')).toHaveTextContent(
      `squared error to selected sample target ${fmt((pass.outputActivation[0]! - 1) ** 2, 6)}`,
    );

    // Connection inspector uses the actual weight array.
    fireEvent.change(screen.getByLabelText('Inspect connection'), { target: { value: 'o-0-0' } });
    expect(screen.getByTestId('np-connection-detail')).toHaveTextContent(
      fmtSigned(network.output.weights[0]?.[0] as number, 5),
    );

    // Replay hides activations; editing inputs hides old activations; Run computes the customs pass.
    fireEvent.click(screen.getByTestId('np-replay-layers'));
    expect(screen.queryByTestId('np-hidden-table')).toBeNull();
    expect(screen.getByTestId('np-replay-layers')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Input 1 value'), { target: { value: '1' } });
    expect(screen.getByTestId('np-output-pending')).toBeInTheDocument();
    expect(screen.getByTestId('np-forward-summary')).toHaveTextContent('x = [1, 1]');
    fireEvent.click(screen.getByTestId('np-run-forward'));
    const customPass = forwardNetwork(network, [1, 1]);
    expect(screen.getByTestId('np-output-table')).toHaveTextContent(fmt(customPass.outputActivation[0] as number, 5));
    expect(screen.getByTestId('np-forward-prediction')).toHaveTextContent('Inputs are custom');
    expect(screen.getByTestId('np-forward-prediction')).toHaveTextContent(
      `Predicted class ${predictClass(customPass.outputActivation)}`,
    );

    // No playback writes history.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  });

  it('trains one real epoch with gradients and updates, continues to the target, and shows exact weight snapshots', () => {
    render(<NetworkPlayground />);
    const samples = buildDataset('xor', 2, 1);
    const initial = createNetwork(2, 4, 1, 'tanh', 7);
    const lr = 0.5;

    const step = inspectTrainingStep(initial, samples, lr);
    fireEvent.click(screen.getByTestId('np-train-one'));
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('1 / 800');
    expect(screen.getByTestId('np-current-loss')).toHaveTextContent(fmt(step.lossAfter, 6));
    expect(screen.getByTestId('np-status')).toHaveTextContent(
      `Epoch 1 complete: full-batch loss ${fmt(step.lossBefore, 6)} → ${fmt(step.lossAfter, 6)}`,
    );
    expect(screen.getByTestId('np-last-step')).toHaveTextContent(
      `Full-batch loss ${fmt(step.lossBefore, 6)} → ${fmt(step.lossAfter, 6)}`,
    );

    // Every weight and bias is present with its real gradient and actual update.
    const parameterCount = 2 * 4 + 4 + 4 * 1 + 1;
    const gradientTable = screen.getByTestId('np-gradient-table');
    expect(within(gradientTable).getAllByRole('row')).toHaveLength(parameterCount + 1);
    const firstRow = rowByHeader(gradientTable, 'Input 1 → Hidden 1 (w)');
    expect(firstRow).toHaveTextContent(fmtSigned(initial.hidden.weights[0]?.[0] as number, 5));
    expect(firstRow).toHaveTextContent(fmtSigned(step.gradients.hidden.weights[0]?.[0] as number, 5));
    expect(firstRow).toHaveTextContent(fmtSigned(step.weightUpdates.hidden.weights[0]?.[0] as number, 5));
    expect(firstRow).toHaveTextContent(fmtSigned(step.nextNetwork.hidden.weights[0]?.[0] as number, 5));
    const lastRow = rowByHeader(gradientTable, 'Output 1 bias');
    expect(lastRow).toHaveTextContent(fmtSigned(step.gradients.output.biases[0] as number, 5));
    expect(lastRow).toHaveTextContent(fmtSigned(step.weightUpdates.output.biases[0] as number, 5));

    // Snapshot at epoch 1 matches the actual updated network.
    const snapshotSelect = screen.getByLabelText('Weight snapshot') as HTMLSelectElement;
    expect([...snapshotSelect.options].map((option) => option.value)).toEqual(['0', '1']);
    expect(snapshotSelect.value).toBe('1');
    const snapshotTable = screen.getByTestId('np-snapshot-table');
    const snapshotRow = rowByHeader(snapshotTable, 'Input 1 → Hidden 1 (w)');
    expect(snapshotRow).toHaveTextContent(fmtSigned(initial.hidden.weights[0]?.[0] as number, 5));
    expect(snapshotRow).toHaveTextContent(fmtSigned(step.nextNetwork.hidden.weights[0]?.[0] as number, 5));
    expect(snapshotRow).toHaveTextContent(
      fmtSigned(
        (step.nextNetwork.hidden.weights[0]?.[0] as number) - (initial.hidden.weights[0]?.[0] as number),
        5,
      ),
    );
    expect(screen.getByTestId('np-loss-trace')).toHaveTextContent('Full-batch loss L over epochs');

    // Continue to a smaller target. Changing epochs keeps current weights/history and clears the last-step table.
    fireEvent.change(numberField('Epochs'), { target: { value: '40' } });
    expect(screen.getByTestId('np-step-note')).toHaveTextContent('No single-epoch step is stored');
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('1 / 40');
    const target = { ...DEFAULT_ARTIFICIAL_PARAMETERS, epochs: 40 } as ArtificialNetworkParameters;
    const expected = runArtificialSimulation(target, artificialSettingsFor(target));
    const expectedNetwork = trainNetwork(initial, samples, lr, 40).network;

    fireEvent.click(screen.getByTestId('np-train-all'));
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('40 / 40');
    expect(screen.getByTestId('np-current-loss')).toHaveTextContent(fmt(expected.data.finalLoss, 6));
    expect(screen.getByTestId('np-train-all')).toBeDisabled();
    expect(screen.getByTestId('np-status')).toHaveTextContent('Trained 39 full-batch epochs to epoch 40');
    expect(screen.getByTestId('np-status')).toHaveTextContent(
      `loss ${fmt(step.lossAfter, 6)} → ${fmt(expected.data.finalLoss, 6)}`,
    );

    // The final snapshot is the exact epoch-40 network; select it and verify a weight.
    const finalSelect = screen.getByLabelText('Weight snapshot') as HTMLSelectElement;
    expect([...finalSelect.options].map((option) => option.value)).toContain('40');
    expect(finalSelect.value).toBe('40');
    const finalTable = screen.getByTestId('np-snapshot-table');
    const finalRow = rowByHeader(finalTable, 'Input 1 → Hidden 1 (w)');
    expect(finalRow).toHaveTextContent(fmtSigned(initial.hidden.weights[0]?.[0] as number, 5));
    expect(finalRow).toHaveTextContent(fmtSigned(expectedNetwork.hidden.weights[0]?.[0] as number, 5));
    expect(within(screen.getByTestId('np-loss-trace')).getByRole('img').getAttribute('aria-label')).toContain(
      `Loss starts at ${fmt(expected.data.initialLoss, 5)} and ends at ${fmt(expected.data.finalLoss, 6)}`,
    );
    expect(screen.getByTestId('np-last-run-note')).toHaveTextContent(/Last block: 39 epochs from epoch 1 to 40/);

    // No fake progress and no history writes.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  });

  it('validates configurations and inputs honestly, restores defaults, and re-initialises with real weights', () => {
    render(<NetworkPlayground />);

    // Invalid XOR dimensions block the network and show validation issues; no placeholder diagram remains.
    fireEvent.change(numberField('Input units'), { target: { value: '3' } });
    expect(screen.getByTestId('np-validation-errors')).toHaveTextContent(
      'The XOR dataset needs 2 inputs and 1 output. Use two-cluster for other dimensions.',
    );
    expect(screen.getByTestId('np-unavailable')).toHaveTextContent('No network initialised');
    expect(screen.queryByTestId('np-network-svg')).toBeNull();
    expect(screen.getByTestId('np-train-one')).toBeDisabled();
    expect(screen.getByTestId('np-run-forward')).toBeDisabled();

    // Two-cluster supports 3 inputs; the network re-initialises with actual Xavier weights.
    fireEvent.click(screen.getByRole('button', { name: 'Two clusters' }));
    expect(screen.getByTestId('np-network-svg')).toBeInTheDocument();
    expect(screen.queryByTestId('np-validation-errors')).toBeNull();
    expect(screen.getAllByLabelText(/^Input \d value$/)).toHaveLength(3);
    expect((screen.getByLabelText('Input 3 value') as HTMLInputElement).value).toBe('0.15');
    expect(screen.getByTestId('np-train-one')).toBeEnabled();
    expect(screen.getByTestId('np-output-pending')).toBeInTheDocument();

    // Non-finite input blocks only the forward pass; training remains available.
    fireEvent.change(screen.getByLabelText('Input 1 value'), { target: { value: '' } });
    expect(screen.getByTestId('np-input-error')).toHaveTextContent('Every input value must be a finite number.');
    expect(screen.getByTestId('np-run-forward')).toBeDisabled();
    expect(screen.getByTestId('np-step-forward')).toBeDisabled();
    expect(screen.getByTestId('np-train-one')).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Input 1 value'), { target: { value: '0.5' } });
    expect(screen.queryByTestId('np-input-error')).toBeNull();
    expect(screen.getByTestId('np-run-forward')).toBeEnabled();

    // Re-initialise resets training progress and sample inputs without changing parameters.
    fireEvent.click(screen.getByTestId('np-train-one'));
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('1 / 800');
    fireEvent.click(screen.getByTestId('np-reinitialise'));
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('0 / 800');
    expect((screen.getByLabelText('Input 1 value') as HTMLInputElement).value).toBe('0.15');
    expect(screen.getByTestId('np-status')).toHaveTextContent(/Network re-initialised with Xavier-uniform weights/);

    // Restore defaults returns to the exact documented default configuration.
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(numberField('Input units').value).toBe('2');
    expect(numberField('Hidden units').value).toBe('4');
    expect(numberField('Output units').value).toBe('1');
    expect(numberField('Epochs').value).toBe('800');
    expect(numberField('Initialisation seed').value).toBe('7');
    expect(screen.getByRole('button', { name: 'XOR' })).toHaveAttribute('aria-pressed', 'true');
    expect((screen.getByLabelText('Input 1 value') as HTMLInputElement).value).toBe('0');
    expect(screen.getByTestId('np-epoch')).toHaveTextContent('0 / 800');

    // A different initialisation seed produces different real weights at epoch 0.
    const beforeSeed = screen.getByTestId('np-snapshot-table').textContent;
    fireEvent.change(numberField('Initialisation seed'), { target: { value: '8' } });
    expect(screen.getByTestId('np-snapshot-table').textContent).not.toBe(beforeSeed);
    expect(screen.getByTestId('np-status')).toHaveTextContent(/re-initialised with Xavier-uniform weights from mulberry32\(seed 8\)/);
  });

  it('explains the biological comparison and keeps explicit scope limits', () => {
    render(<NetworkPlayground />);
    expect(screen.getByRole('heading', { level: 2, name: 'Biological comparison: activations, spikes, and timing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Artificial activations' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Spiking network in NEUROSYNTH' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Rate coding and spike timing' })).toBeInTheDocument();
    expect(screen.getByText(/A feedforward network with sigmoid or tanh units trained by backpropagation is not a\s+biologically accurate brain simulation\./)).toBeInTheDocument();
    expect(screen.getAllByText(/neurosynth-spiking-network/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/neurosynth-rate-vs-timing/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Rate and timing are complementary views of/)).toBeInTheDocument();
  });
});
