import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCircuitLibraryStore } from '@/stores/circuitStore';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { useResearchPackageStore } from '@/stores/researchPackageStore';
import { renderApp } from '../support/renderApp';

function makeFile(content: string, name = 'circuit.json'): File {
  const file = new File([content], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) });
  return file;
}

async function openBuilder() {
  renderApp(['/labs/neuropath']);
  await screen.findByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' });
  fireEvent.click(screen.getByTestId('open-circuit-builder'));
  await screen.findByTestId('circuit-builder');
}

function tauInput(): HTMLInputElement {
  return screen.getByTestId('circuit-node-tau') as HTMLInputElement;
}

beforeEach(() => {
  useCircuitLibraryStore.setState({ circuits: [] });
  useResearchPackageStore.setState({ packages: [] });
  useExperimentHistoryStore.setState({ entries: [], comparedIds: [] });
  localStorage.clear();
});

describe('NEUROPATH circuit builder integration', () => {
  it('opens from the workspace with the baseline preset, edits nodes and edges with undo/redo, rejects invalid circuits, runs, saves, reopens, imports, and packages', async () => {
    await openBuilder();

    // Nothing is computed before Run.
    expect(screen.queryByTestId('circuit-results')).toBeNull();
    const graph = screen.getByTestId('circuit-graph');
    // The graph is an interactive group (SVG buttons inside), not a static image.
    expect(graph).toHaveAttribute('role', 'group');
    expect(graph).toHaveAccessibleName(/Circuit connectivity diagram/i);
    for (const id of ['cortex', 'direct', 'indirect', 'gpe', 'stn', 'output', 'thalamus']) {
      expect(screen.getByTestId(`circuit-node-${id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('circuit-edge-cortex-to-direct')).toBeInTheDocument();
    expect(screen.getByTestId('circuit-edge-direct-to-output')).toBeInTheDocument();
    expect(screen.getByTestId('circuit-node-inspector')).toHaveTextContent('Cortex');
    expect(screen.getByTestId('undo-circuit')).toBeDisabled();
    expect(screen.getByTestId('redo-circuit')).toBeDisabled();

    // Edit the selected population's time constant; undo and redo work.
    expect(tauInput().value).toBe('10');
    fireEvent.change(tauInput(), { target: { value: '20' } });
    expect(tauInput().value).toBe('20');
    expect(screen.getByTestId('undo-circuit')).toBeEnabled();
    fireEvent.click(screen.getByTestId('undo-circuit'));
    expect(tauInput().value).toBe('10');
    expect(screen.getByTestId('redo-circuit')).toBeEnabled();
    fireEvent.click(screen.getByTestId('redo-circuit'));
    expect(tauInput().value).toBe('20');

    // An out-of-range edit is rejected and never reaches the circuit.
    fireEvent.change(tauInput(), { target: { value: '99999' } });
    expect(screen.getByTestId('circuit-edit-error')).toHaveTextContent('Change rejected.');
    expect(tauInput().value).toBe('20');

    // Invalid new connection (self-connection) is rejected; a valid one is added.
    fireEvent.change(screen.getByTestId('circuit-edge-from'), { target: { value: 'cortex' } });
    fireEvent.change(screen.getByTestId('circuit-edge-to'), { target: { value: 'cortex' } });
    fireEvent.click(screen.getByTestId('add-circuit-edge'));
    expect(screen.getByTestId('circuit-edit-error')).toHaveTextContent('Change rejected.');
    fireEvent.change(screen.getByTestId('circuit-edge-from'), { target: { value: 'direct' } });
    fireEvent.change(screen.getByTestId('circuit-edge-to'), { target: { value: 'thalamus' } });
    fireEvent.change(screen.getByTestId('circuit-new-edge-sign'), { target: { value: 'excitatory' } });
    fireEvent.change(screen.getByTestId('circuit-new-edge-weight'), { target: { value: '0.25' } });
    fireEvent.click(screen.getByTestId('add-circuit-edge'));
    expect(screen.queryByTestId('circuit-edit-error')).toBeNull();
    expect(screen.getByTestId('circuit-edge-inspector')).toBeInTheDocument();
    expect(screen.getByTestId('circuit-edge-sign')).toHaveValue('excitatory');
    expect(screen.getByTestId('circuit-edge-weight')).toHaveValue(0.25);

    // Add a new population of a supported type; it becomes selected.
    fireEvent.change(screen.getByTestId('circuit-new-node-type'), { target: { value: 'striatum' } });
    fireEvent.click(screen.getByTestId('add-circuit-node'));
    expect(screen.getByTestId('circuit-node-inspector')).toHaveTextContent('Striatum');
    expect(screen.getByTestId('circuit-node-striatum')).toBeInTheDocument();
    expect(graph.querySelectorAll('[data-testid^="circuit-node-"]')).toHaveLength(8);

    // Presets replace the graph, add an undo step, and never run the engine.
    fireEvent.click(screen.getByTestId('circuit-preset-reciprocal-loop'));
    expect(screen.queryByTestId('circuit-node-direct')).toBeNull();
    expect(screen.getByTestId('circuit-node-cortex')).toBeInTheDocument();
    expect(screen.getByTestId('circuit-node-thalamus')).toBeInTheDocument();
    expect(graph.querySelectorAll('[data-testid^="circuit-node-"]')).toHaveLength(2);
    expect(screen.getByTestId('circuit-status')).toHaveTextContent(/Preset applied/);
    expect(screen.queryByTestId('circuit-results')).toBeNull();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Reset restores the baseline preset and default settings.
    fireEvent.click(screen.getByTestId('reset-circuit'));
    expect(screen.getByTestId('circuit-node-direct')).toBeInTheDocument();
    expect(screen.getByTestId('circuit-status')).toHaveTextContent(/Editor reset to the basal ganglia baseline preset/);
    expect(tauInput().value).toBe('10');

    // Run the deterministic rate network on the valid default circuit.
    expect(screen.getByTestId('run-circuit')).toBeEnabled();
    fireEvent.click(screen.getByTestId('run-circuit'));
    const results = await screen.findByTestId('circuit-results');
    expect(screen.getByTestId('circuit-status')).toHaveTextContent(/Simulation complete: 7 populations, 11 connections/);
    expect(screen.getByTestId('circuit-activity-plot')).toHaveAttribute('role', 'img');
    expect(screen.getByTestId('circuit-series-cortex')).toBeInTheDocument();
    const resultsTable = screen.getByTestId('circuit-results-table');
    expect(within(resultsTable).getAllByRole('row')).toHaveLength(1 + 7);
    expect(results).toHaveTextContent(/not fitted physiology/);
    // Running the builder never writes per-lab run history.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Editing after a run marks the displayed results as outdated.
    fireEvent.change(screen.getByTestId('circuit-name'), { target: { value: 'Edited after run' } });
    expect(screen.getByText('Displayed results outdated')).toBeInTheDocument();
    expect(within(results).getByText(/Outdated: these figures and numbers were computed with the previous circuit/)).toBeInTheDocument();

    // Save to the separate circuit library, change the name, then reopen the saved record.
    fireEvent.change(screen.getByTestId('circuit-description'), { target: { value: 'Saved from integration test' } });
    fireEvent.click(screen.getByTestId('save-circuit-record'));
    await waitFor(() => expect(useCircuitLibraryStore.getState().circuits).toHaveLength(1));
    const saved = useCircuitLibraryStore.getState().circuits[0]!;
    expect(saved.config.name).toBe('Edited after run');
    expect(saved.description).toBe('Saved from integration test');
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    const libraryEntry = screen.getByTestId('circuit-library-entry');
    expect(libraryEntry).toHaveTextContent('Edited after run');
    fireEvent.change(screen.getByTestId('circuit-name'), { target: { value: 'Temporary name' } });
    fireEvent.click(within(libraryEntry).getByTestId('load-circuit'));
    expect((screen.getByTestId('circuit-name') as HTMLInputElement).value).toBe('Edited after run');
    expect(screen.getByTestId('circuit-status')).toHaveTextContent(/Loaded saved circuit/);

    // Delete asks for confirmation.
    fireEvent.click(within(screen.getByTestId('circuit-library-entry')).getByTestId('delete-circuit'));
    expect(screen.getByTestId('confirm-delete-circuit')).toBeInTheDocument();
    expect(useCircuitLibraryStore.getState().circuits).toHaveLength(1);
    fireEvent.click(screen.getByTestId('confirm-delete-circuit'));
    await waitFor(() => expect(useCircuitLibraryStore.getState().circuits).toHaveLength(0));
    expect(screen.getByTestId('circuit-library-empty')).toBeInTheDocument();

    // Malformed import is rejected without changing the circuit or running the engine.
    const nameBefore = (screen.getByTestId('circuit-name') as HTMLInputElement).value;
    fireEvent.change(screen.getByTestId('import-circuit-file'), {
      target: { files: [makeFile('{"format":"not-a-circuit"}', 'bad.json')] },
    });
    expect(await screen.findByText('Circuit import rejected:')).toBeInTheDocument();
    expect((screen.getByTestId('circuit-name') as HTMLInputElement).value).toBe(nameBefore);
    expect(useCircuitLibraryStore.getState().circuits).toHaveLength(0);

    // Save a research package from the circuit builder: stored configuration, never auto-executed.
    fireEvent.click(screen.getByTestId('circuit-save-package'));
    await waitFor(() => expect(useResearchPackageStore.getState().packages).toHaveLength(1));
    const pkg = useResearchPackageStore.getState().packages[0]!;
    expect(pkg.subject.kind).toBe('circuit');
    expect(pkg.title).toBe('Edited after run');
    expect(pkg.provenance.origin).toBe('original');
    expect(pkg.subject.kind === 'circuit' ? pkg.subject.config.name : '').toBe('Edited after run');
    expect(pkg.subject.kind === 'circuit' ? pkg.subject.output.summary.nodeCount : 0).toBe(7);
    expect(screen.getByTestId('circuit-status')).toHaveTextContent(/Saved research package .* to the local package library/);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Return to the fixed basal ganglia workspace.
    fireEvent.click(screen.getByTestId('close-circuit-builder'));
    await screen.findByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' });
  }, 30000);
});
