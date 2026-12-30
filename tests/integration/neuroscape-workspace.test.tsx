import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_CONNECTION_TYPE_ORDER,
  BRAIN_CONNECTIONS,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_BY_ID,
  BRAIN_REGION_IDS,
  filterBrainRegions,
} from '@/research';
import { HISTORY_STORAGE_KEY, useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

async function openNeuroscape() {
  renderApp(['/labs/neuroscape']);
  await screen.findByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' });
}

function regionListIds(): string[] {
  return within(screen.getByTestId('ns-region-list'))
    .getAllByRole('button')
    .map((button) => (button.getAttribute('data-testid') ?? '').replace('ns-region-option-', ''));
}

describe('NEUROSCAPE workspace', () => {
  it('presents an atlas explorer (not a simulation), ten regions, curated connection types, and a non-3D fallback', async () => {
    await openNeuroscape();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(/NEUROSCAPE · Anatomy & connectivity explorer/)).toBeInTheDocument();
    expect(screen.getByText('Available · M4')).toBeInTheDocument();
    expect(screen.getByText('Atlas explorer · not a simulation')).toBeInTheDocument();
    expect(
      screen.getByText(`${BRAIN_REGION_IDS.length} regions · ${BRAIN_CONNECTIONS.length} connections`),
    ).toBeInTheDocument();

    // The schematic note is present and explicitly limits use.
    expect(screen.getAllByText(/NEUROSCAPE is a simplified educational schematic\./).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/must not be used for diagnosis, surgery, or any clinical decision/).length,
    ).toBeGreaterThanOrEqual(2);

    // The immediate non-3D fallback replaces the lazily loaded viewer when WebGL is unavailable.
    const fallback = screen.getByTestId('ns-3d-fallback');
    expect(fallback).toHaveTextContent('3D view unavailable');
    expect(fallback).toHaveTextContent(/needs WebGL, which is not available in this browser/);
    expect(fallback).toHaveTextContent(/region list, region details, connection list, and guided paths work without 3D/);
    expect(screen.queryByTestId('ns-3d-viewer')).toBeNull();

    // No simulation controls, no Run action, and no experiment history.
    expect(screen.queryAllByRole('button', { name: /^Run\b/ })).toHaveLength(0);
    expect(screen.queryByText('Experiment history')).toBeNull();
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);

    // Region navigator: ten regions, default selection is the frontal lobe.
    const search = screen.getByTestId('ns-region-search');
    expect(search).toHaveAttribute('type', 'search');
    expect(screen.getByRole('searchbox', { name: 'Search regions' })).toBe(search);
    expect(screen.getByTestId('ns-region-list').querySelectorAll('button')).toHaveLength(10);
    expect(regionListIds()).toEqual([...BRAIN_REGION_IDS]);
    expect(screen.getByTestId('ns-region-option-frontal')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('10 of 10 regions shown')).toBeInTheDocument();
    for (const filter of ['all', 'cerebral-cortex', 'subcortical', 'hindbrain', 'brainstem']) {
      const button = screen.getByTestId(`ns-group-filter-${filter}`);
      expect(button).toHaveAttribute('aria-pressed', filter === 'all' ? 'true' : 'false');
    }

    const detail = screen.getByTestId('ns-region-detail');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(BRAIN_REGION_BY_ID.frontal.name);
    expect(detail).toHaveTextContent('Anatomical location');
    expect(detail).toHaveTextContent('Broad functional associations');
    expect(detail).toHaveTextContent('Connections of this region');
    expect(detail).toHaveTextContent('Anatomical nuance & limits');
    expect(detail).toHaveTextContent('References');
    expect(detail).toHaveTextContent(BRAIN_REGION_BY_ID.frontal.functions[0]!);
    expect(detail).toHaveTextContent(BRAIN_REGION_BY_ID.frontal.nuance[0]!);

    // Curated connections are grouped under all three connection types.
    const list = screen.getByTestId('ns-connections-list');
    expect(list.querySelectorAll('[data-testid^="ns-connection-item-"]')).toHaveLength(BRAIN_CONNECTIONS.length);
    for (const type of BRAIN_CONNECTION_TYPE_ORDER) {
      expect(within(list).getByRole('heading', { name: new RegExp(BRAIN_CONNECTION_TYPE_META[type].label) })).toBeInTheDocument();
      expect(within(list).getByText(BRAIN_CONNECTION_TYPE_META[type].label)).toBeInTheDocument();
    }
    // The legend above the list explains each connection type; all three descriptions are shown.
    for (const type of BRAIN_CONNECTION_TYPE_ORDER) {
      expect(screen.getAllByText(BRAIN_CONNECTION_TYPE_META[type].description, { exact: false }).length).toBeGreaterThanOrEqual(1);
    }

    // Five guided path options, none active before selection.
    for (const path of BRAIN_GUIDED_PATHS) {
      const option = screen.getByTestId(`ns-path-option-${path.id}`);
      expect(option).toHaveTextContent(path.title);
      expect(option).toHaveAttribute('aria-pressed', 'false');
      expect(option).toHaveAttribute('type', 'button');
    }
    expect(screen.queryByTestId('ns-active-path')).toBeNull();

    // Scientific notes state scope and show references.
    expect(screen.getByRole('heading', { name: 'What NEUROSCAPE is, and what it is not' })).toBeInTheDocument();
    expect(
      screen.getByText(/It is not a simulation model, is not part of the scientific model registry, and does not record runs in experiment history/),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How connections are classified' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Limitations of this explorer' })).toBeInTheDocument();
    expect(screen.getByText(/docs\/science\/brain-anatomy-connectivity\.md/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'References' }).length).toBeGreaterThanOrEqual(1);
  });

  it('selects regions from the navigator, highlights connections, and shows details with references', async () => {
    await openNeuroscape();

    fireEvent.click(screen.getByTestId('ns-region-option-hippocampus'));
    const hippocampus = BRAIN_REGION_BY_ID.hippocampus;
    expect(screen.getByTestId('ns-region-option-hippocampus')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(hippocampus.name);
    const detail = screen.getByTestId('ns-region-detail');
    expect(detail).toHaveTextContent('Bilateral representation');
    expect(detail).toHaveTextContent(hippocampus.location);
    for (const item of hippocampus.functions) expect(detail).toHaveTextContent(item);
    for (const note of hippocampus.nuance) expect(detail).toHaveTextContent(note);
    // Region detail lists the curated connections of the selected region.
    expect(within(detail).getByRole('button', { name: /Amygdala/ })).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { name: 'References' })).toBeInTheDocument();
    // The region's reference list renders one ordered-list entry per curated reference.
    expect(detail.querySelectorAll('ol > li')).toHaveLength(hippocampus.references.length);
    expect(detail.querySelector('ol')?.textContent).toContain('Kandel');

    // Selecting a reciprocal anatomical connection highlights it and moves selection to its source.
    fireEvent.click(screen.getByTestId('ns-connection-option-amygdala-to-hippocampus'));
    expect(screen.getByTestId('ns-connection-option-amygdala-to-hippocampus')).toHaveAttribute('aria-pressed', 'true');
    const amygdalaHippocampus = BRAIN_CONNECTIONS.find((connection) => connection.id === 'amygdala-to-hippocampus')!;
    const selected = screen.getByTestId('ns-selected-connection');
    expect(selected).toHaveTextContent(amygdalaHippocampus.label);
    expect(selected).toHaveTextContent('Anatomical connection');
    expect(selected).toHaveTextContent(amygdalaHippocampus.description);
    expect(selected).toHaveTextContent(BRAIN_CONNECTION_TYPE_META.anatomical.description);
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(BRAIN_REGION_BY_ID.amygdala.name);

    // An educational pathway is labelled as simplified, not as an anatomical tract.
    const educational = BRAIN_CONNECTIONS.find((connection) => connection.type === 'educational-pathway')!;
    fireEvent.click(screen.getByTestId(`ns-connection-option-${educational.id}`));
    expect(screen.getByTestId(`ns-connection-option-${educational.id}`)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-connection-option-amygdala-to-hippocampus')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(educational.label);
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent('Simplified educational pathway');
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(
      BRAIN_CONNECTION_TYPE_META['educational-pathway'].description,
    );

    // A functional association carries its explicit "not a direct anatomical connection" caveat.
    const functional = BRAIN_CONNECTIONS.find((connection) => connection.type === 'functional-association')!;
    fireEvent.click(screen.getByTestId(`ns-connection-option-${functional.id}`));
    const functionalPanel = screen.getByTestId('ns-selected-connection');
    expect(functionalPanel).toHaveTextContent(functional.label);
    expect(functionalPanel).toHaveTextContent('Functional association');
    expect(functionalPanel).toHaveTextContent(functional.description);
    expect(functionalPanel).toHaveTextContent(BRAIN_CONNECTION_TYPE_META['functional-association'].description);
    expect(functional.description).toMatch(/not a direct anatomical connection|functional association/i);
    expect(functionalPanel.textContent).not.toMatch(/^Anatomical connection/);

    // Null-result regions: selection via region list clears any selected connection.
    fireEvent.click(screen.getByTestId('ns-region-option-basal-ganglia'));
    expect(screen.queryByTestId('ns-selected-connection')).toBeNull();
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Basal ganglia');
    expect(screen.getByTestId('ns-region-detail')).toHaveTextContent(/teaching simplifications/i);

    // Exploration is never recorded as an experiment.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
  });

  it('filters regions by search text and group, and recovers from an empty filter', async () => {
    await openNeuroscape();
    const search = screen.getByTestId('ns-region-search') as HTMLInputElement;

    // Search text.
    fireEvent.change(search, { target: { value: 'memory' } });
    const memoryExpected = filterBrainRegions('memory', 'all').map((region) => region.id);
    expect(memoryExpected).toContain('hippocampus');
    expect(memoryExpected).toContain('amygdala');
    expect(regionListIds()).toEqual(memoryExpected);
    expect(screen.getByText(`${memoryExpected.length} of 10 regions shown`)).toBeInTheDocument();

    // Search + group filter combine.
    fireEvent.click(screen.getByTestId('ns-group-filter-cerebral-cortex'));
    expect(screen.getByTestId('ns-group-filter-cerebral-cortex')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-group-filter-all')).toHaveAttribute('aria-pressed', 'false');
    const expectedCortical = filterBrainRegions('memory', 'cerebral-cortex');
    if (expectedCortical.length === 0) {
      expect(screen.getByTestId('ns-empty-filter')).toBeInTheDocument();
    } else {
      expect(regionListIds()).toEqual(expectedCortical.map((region) => region.id));
    }

    // Group alone: the cortex has four lobe regions.
    fireEvent.change(search, { target: { value: '' } });
    expect(regionListIds()).toEqual(['frontal', 'parietal', 'temporal', 'occipital']);
    expect(screen.getByText('4 of 10 regions shown')).toBeInTheDocument();

    // Subcortical filter then an unmatched search gives honest empty feedback.
    fireEvent.click(screen.getByTestId('ns-group-filter-subcortical'));
    expect(regionListIds()).toEqual(['hippocampus', 'amygdala', 'thalamus', 'basal-ganglia']);
    fireEvent.change(search, { target: { value: 'zzzz-no-region' } });
    expect(screen.queryByTestId('ns-region-list')).toBeNull();
    const empty = screen.getByTestId('ns-empty-filter');
    expect(empty).toHaveTextContent('No regions match “zzzz-no-region” in Subcortical structures. Try a broader term or reset the filters.');
    expect(screen.getByText('0 of 10 regions shown')).toBeInTheDocument();
    expect(screen.queryByTestId('ns-region-list')).toBeNull();

    // The previously selected region remains visible in the detail panel.
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(BRAIN_REGION_BY_ID.frontal.name);

    // Reset filters restores the full list and the all-regions group.
    fireEvent.click(within(empty).getByRole('button', { name: 'Reset filters' }));
    expect(search.value).toBe('');
    expect(screen.getByTestId('ns-group-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(regionListIds()).toEqual([...BRAIN_REGION_IDS]);
    expect(screen.getByText('10 of 10 regions shown')).toBeInTheDocument();
    expect(screen.queryByTestId('ns-empty-filter')).toBeNull();

    // A filtered list still permits selection.
    fireEvent.click(screen.getByTestId('ns-group-filter-hindbrain'));
    expect(regionListIds()).toEqual(['cerebellum']);
    fireEvent.click(screen.getByTestId('ns-region-option-cerebellum'));
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Cerebellum');
    expect(screen.getByTestId('ns-region-option-cerebellum')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('ns-group-filter-brainstem'));
    expect(regionListIds()).toEqual(['brainstem']);
    fireEvent.click(screen.getByTestId('ns-group-filter-all'));
    expect(regionListIds()).toEqual([...BRAIN_REGION_IDS]);
  });

  it('follows guided paths, moves between their regions and connections, and clears the path', async () => {
    await openNeuroscape();

    const loop = BRAIN_GUIDED_PATHS.find((path) => path.id === 'basal-ganglia-loop')!;
    fireEvent.click(screen.getByTestId('ns-path-option-basal-ganglia-loop'));
    expect(screen.getByTestId('ns-path-option-basal-ganglia-loop')).toHaveAttribute('aria-pressed', 'true');
    const activePath = screen.getByTestId('ns-active-path');
    expect(activePath).toHaveTextContent(loop.title);
    expect(activePath).toHaveTextContent(loop.description);
    expect(activePath).toHaveTextContent(loop.note);
    for (const regionId of loop.regionIds) {
      expect(within(activePath).getByRole('button', { name: BRAIN_REGION_BY_ID[regionId].name })).toBeInTheDocument();
    }
    // The first region of the path becomes selected.
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(BRAIN_REGION_BY_ID[loop.regionIds[0]!].name);

    // Step to another region of the path: detail follows while the path stays active.
    const secondRegion = BRAIN_REGION_BY_ID[loop.regionIds[1]!];
    fireEvent.click(within(activePath).getByRole('button', { name: secondRegion.name }));
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent(secondRegion.name);
    expect(screen.getByTestId('ns-active-path')).toBeInTheDocument();
    expect(screen.getByTestId('ns-region-option-basal-ganglia')).toHaveAttribute('aria-pressed', 'true');

    // Select a path connection: it becomes the highlighted connection and the path mode ends.
    const pathConnection = BRAIN_CONNECTIONS.find((connection) => connection.id === loop.connectionIds[0])!;
    const connectionButton = within(screen.getByTestId('ns-active-path'))
      .getAllByRole('button')
      .find((button) => (button.textContent ?? '').includes(pathConnection.label));
    expect(connectionButton).toBeDefined();
    fireEvent.click(connectionButton!);
    expect(screen.queryByTestId('ns-active-path')).toBeNull();
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(pathConnection.label);
    expect(screen.getByTestId(`ns-connection-option-${pathConnection.id}`)).toHaveAttribute('aria-pressed', 'true');

    // A path with an explicit caution note: the visual pathway compresses several routes into one schematic.
    const visual = BRAIN_GUIDED_PATHS.find((path) => path.id === 'visual-streams')!;
    fireEvent.click(screen.getByTestId('ns-path-option-visual-streams'));
    expect(screen.getByTestId('ns-active-path')).toHaveTextContent(visual.note);
    expect(screen.queryByTestId('ns-selected-connection')).toBeNull();
    expect(screen.getByTestId('ns-path-option-visual-streams')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-path-option-basal-ganglia-loop')).toHaveAttribute('aria-pressed', 'false');

    // Clear guided path removes the active path panel and deselects the option.
    fireEvent.click(screen.getByRole('button', { name: 'Clear guided path' }));
    expect(screen.queryByTestId('ns-active-path')).toBeNull();
    expect(screen.getByTestId('ns-path-option-visual-streams')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Clear guided path' })).toBeNull();
  });

  it('keeps region content cautious and referenced, and never records exploration in history', async () => {
    await openNeuroscape();

    // Amygdala nuance rejects a single "fear centre" and cites its references.
    fireEvent.click(screen.getByTestId('ns-region-option-amygdala'));
    const amygdalaDetail = screen.getByTestId('ns-region-detail');
    const amygdala = BRAIN_REGION_BY_ID.amygdala;
    expect(amygdalaDetail).toHaveTextContent(/not a single "fear centre"/i);
    expect(amygdalaDetail).toHaveTextContent(/damage does not abolish all emotion/i);
    expect(within(amygdalaDetail).getByRole('heading', { name: 'References' })).toBeInTheDocument();
    // Each curated reference for the region is rendered as an ordered-list entry.
    expect(amygdalaDetail.querySelectorAll('ol > li')).toHaveLength(amygdala.references.length);
    expect(amygdalaDetail.querySelector('ol')?.textContent).toContain('Kandel');

    // Hippocampus nuance rejects a single "memory centre"; basal ganglia nuance flags teaching simplifications.
    fireEvent.click(screen.getByTestId('ns-region-option-hippocampus'));
    expect(screen.getByTestId('ns-region-detail')).toHaveTextContent(/not a single "memory centre"/i);
    fireEvent.click(screen.getByTestId('ns-region-option-basal-ganglia'));
    expect(screen.getByTestId('ns-region-detail')).toHaveTextContent(/teaching simplifications/i);

    // All ten regions can be visited from the non-3D navigator; the heading always follows.
    for (const id of BRAIN_REGION_IDS) {
      fireEvent.click(screen.getByTestId(`ns-region-option-${id}`));
      expect(screen.getByTestId('ns-region-name')).toHaveTextContent(BRAIN_REGION_BY_ID[id].name);
      expect(screen.getByTestId(`ns-region-option-${id}`)).toHaveAttribute('aria-pressed', 'true');
    }

    // No 3D viewer is mounted without WebGL, no run buttons exist, and nothing is stored.
    expect(screen.queryByTestId('ns-3d-viewer')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Run/ })).toHaveLength(0);
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as { state?: { entries?: unknown[] } };
      expect(parsed.state?.entries ?? []).toHaveLength(0);
    }
  });

  it('distinguishes structure classes, shows display-coordinate caveats, explains the atlas audit, and supports keyboard tour navigation', async () => {
    await openNeuroscape();

    // The non-3D fallback names the structure class and hemisphere representation.
    expect(screen.getByTestId('ns-fallback-structure')).toHaveTextContent(
      'Cortical lobe · Left and right hemispheres',
    );

    // Region detail badges and structure block for the default selection (frontal lobe).
    expect(screen.getByTestId('ns-region-structure-badge')).toHaveTextContent('Cortical lobe');
    const frontalStructure = screen.getByTestId('ns-region-structure');
    expect(frontalStructure).toHaveTextContent('Structure class: Cortical lobe');
    expect(frontalStructure).toHaveTextContent('Hemispheres: Left and right hemispheres');
    expect(frontalStructure).toHaveTextContent('Mean display centre (x, y, z):');
    expect(frontalStructure).toHaveTextContent('Display shapes: 2');
    expect(frontalStructure).toHaveTextContent(
      /Schematic display units, not millimetres and not MNI or Talairach coordinates/,
    );

    // The navigator subtext states the structure class for each region.
    expect(screen.getByTestId('ns-region-option-frontal')).toHaveTextContent('Cortical lobe');
    expect(screen.getByTestId('ns-region-option-hippocampus')).toHaveTextContent('Deep structure');
    expect(screen.getByTestId('ns-region-option-cerebellum')).toHaveTextContent('Cerebellum');

    // Deep structure selection updates the badge, hemisphere wording, and fallback summary.
    fireEvent.click(screen.getByTestId('ns-region-option-hippocampus'));
    expect(screen.getByTestId('ns-region-structure-badge')).toHaveTextContent('Deep structure');
    expect(screen.getByTestId('ns-region-structure')).toHaveTextContent('Hemispheres: Left and right hemispheres');
    expect(screen.getByTestId('ns-fallback-structure')).toHaveTextContent(
      'Deep structure · Left and right hemispheres',
    );

    // Midline brainstem.
    fireEvent.click(screen.getByTestId('ns-region-option-brainstem'));
    expect(screen.getByTestId('ns-region-structure-badge')).toHaveTextContent('Brainstem');
    expect(screen.getByTestId('ns-region-structure')).toHaveTextContent('Hemispheres: Midline only');
    expect(screen.getByTestId('ns-region-structure')).toHaveTextContent('Display shapes: 1');
    expect(screen.getByTestId('ns-fallback-structure')).toHaveTextContent('Brainstem · Midline only');

    // Atlas consistency panel reports the curated counts and states scope limits.
    const audit = screen.getByTestId('ns-atlas-audit');
    expect(screen.getByTestId('ns-audit-status')).toHaveTextContent('No internal issues found');
    const auditCounts = within(audit).getByTestId('ns-audit-counts');
    expect(auditCounts).toHaveTextContent('Regions: 10');
    expect(auditCounts).toHaveTextContent('Cortical lobes: 4');
    expect(auditCounts).toHaveTextContent('Deep structures: 4');
    expect(auditCounts).toHaveTextContent('Connections: 18');
    expect(auditCounts).toHaveTextContent('Anatomical: 14');
    expect(auditCounts).toHaveTextContent('Educational pathways: 3');
    expect(auditCounts).toHaveTextContent('Functional associations: 1');
    expect(auditCounts).toHaveTextContent('Guided paths: 5');
    expect(audit).toHaveTextContent(/does not check anatomy against a stereotaxic atlas, scan, or connectome/);
    expect(within(audit).queryByTestId('ns-audit-issues')).toBeNull();
    // Cautions are available in a disclosure and include the coordinate caveat.
    fireEvent.click(within(audit).getByText(/Scope and cautions/));
    expect(within(audit).getByTestId('ns-audit-cautions')).toHaveTextContent(/not stereotaxic coordinates/);
    expect(within(audit).getByTestId('ns-audit-cautions')).toHaveTextContent(
      /not millimetres, not MNI or Talairach space/,
    );

    // Guided tour: the step group is focusable, described by its hint, and supports Home / End / arrow keys.
    fireEvent.click(screen.getByTestId('ns-path-option-basal-ganglia-loop'));
    const controls = screen.getByTestId('ns-tour-controls');
    expect(controls).toHaveAttribute('tabindex', '0');
    expect(controls).toHaveAttribute('aria-describedby', 'ns-tour-keyboard-hint');
    expect(document.getElementById('ns-tour-keyboard-hint')).toHaveTextContent(/Home, or End/);
    const stepText = () => screen.getByTestId('ns-tour-step').textContent;
    const initial = stepText();
    expect(initial).toBe(BRAIN_REGION_BY_ID.frontal.name);

    fireEvent.keyDown(controls, { key: 'End' });
    expect(screen.getByTestId('ns-tour-prev')).not.toBeDisabled();
    expect(screen.getByTestId('ns-tour-next')).toBeDisabled();
    const lastStep = stepText();
    expect(lastStep).not.toBe(initial);

    fireEvent.keyDown(controls, { key: 'ArrowLeft' });
    expect(stepText()).not.toBe(lastStep);
    expect(screen.getByTestId('ns-tour-next')).not.toBeDisabled();

    fireEvent.keyDown(controls, { key: 'Home' });
    expect(stepText()).toBe(initial);
    expect(screen.getByTestId('ns-tour-prev')).toBeDisabled();
  });
});
