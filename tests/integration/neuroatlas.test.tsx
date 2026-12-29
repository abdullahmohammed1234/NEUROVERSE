import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BRAIN_CONNECTIONS,
  BRAIN_GUIDED_PATHS,
  BRAIN_REGION_BY_ID,
} from '@/research';
import { useExperimentHistoryStore } from '@/stores/experimentHistoryStore';
import { renderApp } from '../support/renderApp';

async function openNeuroscape() {
  renderApp(['/labs/neuroscape']);
  await screen.findByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' });
}

describe('NEUROSCAPE M13 enhancements', () => {
  it('provides an accessible non-WebGL summary for the selected region and direction groups', async () => {
    await openNeuroscape();

    const fallback = screen.getByTestId('ns-3d-fallback');
    const summary = within(fallback).getByTestId('ns-fallback-summary');
    expect(summary).toHaveTextContent('Frontal lobe');
    expect(summary).toHaveTextContent('Outgoing (4):');
    expect(summary).toHaveTextContent('Incoming (2):');
    expect(summary).toHaveTextContent('Reciprocal (0):');
    expect(summary).toHaveTextContent('Frontal lobe → thalamus');

    fireEvent.click(screen.getByTestId('ns-region-option-hippocampus'));
    const nextSummary = within(screen.getByTestId('ns-3d-fallback')).getByTestId('ns-fallback-summary');
    expect(nextSummary).toHaveTextContent('Hippocampus');
    expect(nextSummary).toHaveTextContent('Reciprocal (2):');
    expect(nextSummary).toHaveTextContent('Amygdala ↔ hippocampus');
    expect(nextSummary).not.toHaveTextContent('Frontal lobe ·');
    expect(screen.queryByTestId('ns-3d-viewer')).toBeNull();
  });

  it('supports keyboard region selection with arrow, Home, and End keys and moves focus', async () => {
    await openNeuroscape();

    const frontal = screen.getByTestId('ns-region-option-frontal');
    expect(frontal).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('ns-region-option-parietal')).toHaveAttribute('tabindex', '-1');
    frontal.focus();

    fireEvent.keyDown(frontal, { key: 'ArrowDown' });
    const parietal = screen.getByTestId('ns-region-option-parietal');
    expect(parietal).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Parietal lobe');
    expect(document.activeElement).toBe(parietal);

    fireEvent.keyDown(parietal, { key: 'End' });
    const basal = screen.getByTestId('ns-region-option-basal-ganglia');
    expect(basal).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Basal ganglia');
    expect(document.activeElement).toBe(basal);

    fireEvent.keyDown(basal, { key: 'Home' });
    expect(screen.getByTestId('ns-region-option-frontal')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Frontal lobe');

    fireEvent.keyDown(screen.getByTestId('ns-region-option-frontal'), { key: 'ArrowUp' });
    expect(screen.getByTestId('ns-region-option-frontal')).toHaveAttribute('aria-pressed', 'true');

    // Arrow navigation respects the active filtered list.
    fireEvent.click(screen.getByTestId('ns-group-filter-hindbrain'));
    const cerebellum = screen.getByTestId('ns-region-option-cerebellum');
    expect(cerebellum).toHaveAttribute('tabindex', '0');
    cerebellum.focus();
    fireEvent.keyDown(cerebellum, { key: 'ArrowDown' });
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Cerebellum');
    expect(screen.getByTestId('ns-region-option-cerebellum')).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters the connection list by type with counts and keeps curated classifications intact', async () => {
    await openNeuroscape();

    const list = screen.getByTestId('ns-connections-list');
    expect(within(list).getAllByTestId(/^ns-connection-item-/)).toHaveLength(18);

    const anatomical = screen.getByTestId('ns-connection-type-filter-anatomical');
    expect(anatomical).toHaveTextContent('(14)');
    fireEvent.click(anatomical);
    expect(anatomical).toHaveAttribute('aria-pressed', 'true');
    expect(within(list).getAllByTestId(/^ns-connection-item-/)).toHaveLength(14);
    expect(screen.getByTestId('ns-connection-option-thalamus-to-frontal')).toBeInTheDocument();
    expect(screen.queryByTestId('ns-connection-option-hippocampus-to-thalamus')).toBeNull();
    expect(screen.queryByTestId('ns-connection-option-hippocampus-to-parietal')).toBeNull();

    const educational = screen.getByTestId('ns-connection-type-filter-educational-pathway');
    expect(educational).toHaveTextContent('(3)');
    fireEvent.click(educational);
    expect(within(list).getAllByTestId(/^ns-connection-item-/)).toHaveLength(3);
    expect(screen.getByTestId('ns-connection-option-hippocampus-to-thalamus')).toBeInTheDocument();
    expect(screen.queryByTestId('ns-connection-option-thalamus-to-frontal')).toBeNull();

    const functional = screen.getByTestId('ns-connection-type-filter-functional-association');
    expect(functional).toHaveTextContent('(1)');
    fireEvent.click(functional);
    expect(within(list).getAllByTestId(/^ns-connection-item-/)).toHaveLength(1);
    expect(screen.getByTestId('ns-connection-option-hippocampus-to-parietal')).toBeInTheDocument();
    // The functional association keeps its explicit not-anatomical caveat when opened.
    fireEvent.click(screen.getByTestId('ns-connection-option-hippocampus-to-parietal'));
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent('Functional association');
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(/not a direct anatomical connection/i);

    const all = screen.getByTestId('ns-connection-type-filter-all');
    expect(all).toHaveTextContent('(18)');
    fireEvent.click(all);
    expect(within(list).getAllByTestId(/^ns-connection-item-/)).toHaveLength(BRAIN_CONNECTIONS.length);

    // Selecting a region closes the connection detail and exposes direction groups.
    fireEvent.click(screen.getByTestId('ns-region-option-frontal'));
    const detail = screen.getByTestId('ns-region-detail');
    expect(detail).toHaveTextContent('4 outgoing · 2 incoming · 0 reciprocal (relative to Frontal lobe).');
    expect(within(screen.getByTestId('ns-region-connections-outgoing')).getByTestId('ns-region-connection-outgoing-frontal-to-thalamus')).toBeInTheDocument();
    expect(within(screen.getByTestId('ns-region-connections-incoming')).getByTestId('ns-region-connection-incoming-thalamus-to-frontal')).toBeInTheDocument();
    expect(screen.getByTestId('ns-connection-relation-thalamus-to-frontal')).toHaveTextContent('Incoming to selected region');
    expect(screen.getByTestId('ns-connection-relation-frontal-to-thalamus')).toHaveTextContent('Outgoing from selected region');

    fireEvent.click(screen.getByTestId('ns-region-option-hippocampus'));
    expect(screen.getByTestId('ns-region-detail')).toHaveTextContent('1 outgoing · 1 incoming · 2 reciprocal');
    expect(screen.getByTestId('ns-connection-relation-amygdala-to-hippocampus')).toHaveTextContent(
      'Reciprocal with selected region',
    );
  });

  it('steps through guided tours with previous/next controls and arrow keys', async () => {
    await openNeuroscape();
    const loop = BRAIN_GUIDED_PATHS.find((path) => path.id === 'basal-ganglia-loop')!;
    fireEvent.click(screen.getByTestId('ns-path-option-basal-ganglia-loop'));

    const activePath = screen.getByTestId('ns-active-path');
    expect(within(activePath).getByTestId('ns-tour-step')).toHaveTextContent(BRAIN_REGION_BY_ID.frontal.name);
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Frontal lobe');
    expect(screen.getByTestId('ns-tour-prev')).toBeDisabled();

    const next = screen.getByTestId('ns-tour-next');
    fireEvent.click(next);
    expect(within(activePath).getByTestId('ns-tour-step')).toHaveTextContent('Basal ganglia');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Basal ganglia');
    expect(screen.queryByTestId('ns-selected-connection')).toBeNull();

    // ArrowRight on the focused tour control advances; ArrowLeft goes back.
    next.focus();
    fireEvent.keyDown(next, { key: 'ArrowRight' });
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Thalamus');
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Basal ganglia');

    // The region step buttons keep path mode active and jump the tour and detail.
    const thalamusButton = within(screen.getByTestId('ns-active-path')).getByRole('button', { name: 'Thalamus' });
    fireEvent.click(thalamusButton);
    expect(within(screen.getByTestId('ns-active-path')).getByTestId('ns-tour-step')).toHaveTextContent('Thalamus');
    expect(screen.getByTestId('ns-region-name')).toHaveTextContent('Thalamus');

    // Region steps are followed by connection steps in the original curated order.
    fireEvent.click(screen.getByTestId('ns-tour-next'));
    const firstConnection = BRAIN_CONNECTIONS.find((connection) => connection.id === loop.connectionIds[0])!;
    expect(within(screen.getByTestId('ns-active-path')).getByTestId('ns-tour-step')).toHaveTextContent(firstConnection.label);
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(firstConnection.label);

    // Selecting a path connection ends path mode, preserving existing behaviour.
    fireEvent.click(screen.getByTestId(`ns-connection-option-${firstConnection.id}`));
    expect(screen.queryByTestId('ns-active-path')).toBeNull();
    expect(screen.getByTestId('ns-selected-connection')).toHaveTextContent(firstConnection.label);

    // Every path has a valid, bounded tour.
    for (const path of BRAIN_GUIDED_PATHS) {
      fireEvent.click(screen.getByTestId(`ns-path-option-${path.id}`));
      expect(within(screen.getByTestId('ns-active-path')).getByTestId('ns-tour-step')).toHaveTextContent(
        BRAIN_REGION_BY_ID[path.regionIds[0]!].name,
      );
    }
  });

  it('offers cautious related-model, guide, and experiment links without recording history', async () => {
    await openNeuroscape();
    fireEvent.click(screen.getByTestId('ns-region-option-basal-ganglia'));
    const detail = screen.getByTestId('ns-region-detail');

    const modelLink = within(detail).getByRole('link', { name: /Reduced basal ganglia rate circuit/ });
    expect(modelLink).toHaveAttribute('href', '/labs/neuroguide?model=neuropath-basal-ganglia');
    expect(within(detail).getByText(/not simulations of Basal ganglia/i)).toBeInTheDocument();
    expect(within(detail).getByText(/Educational only, not clinical/i)).toBeInTheDocument();

    const neuropath = within(detail).getByRole('link', { name: /Open NEUROPATH/ });
    expect(neuropath).toHaveAttribute('href', '/labs/neuropath');
    const library = within(detail).getByRole('link', { name: /Open DISCOVERY Library/ });
    expect(library).toHaveAttribute('href', '/labs/discovery?tab=library');
    const guide = within(detail).getByRole('link', { name: /NEUROGUIDE atlas entry/ });
    expect(guide).toHaveAttribute('href', '/labs/neuroguide?region=basal-ganglia');

    fireEvent.click(screen.getByTestId('ns-region-option-occipital'));
    const occipitalDetail = screen.getByTestId('ns-region-detail');
    expect(occipitalDetail).toHaveTextContent(/No registered computational model in NEUROVERSE targets this region/i);
    expect(within(occipitalDetail).queryByRole('link', { name: /Reduced basal ganglia rate circuit/ })).toBeNull();

    // Exploration remains unrecorded and NEUROSCAPE is not a model or experiment.
    expect(useExperimentHistoryStore.getState().entries).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /^Run\b/ })).toHaveLength(0);
  });
});
