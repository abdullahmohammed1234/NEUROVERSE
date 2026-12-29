import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getExperimentAdapter } from '@/experiments';
import { LAB_GUIDES } from '@/neuroguide/labGuides';
import { MODEL_GUIDES } from '@/neuroguide/modelGuides';
import {
  BRAIN_CONNECTIONS,
  BRAIN_CONNECTION_TYPE_META,
  BRAIN_REGIONS,
  connectionsForRegion,
  type BrainConnectionType,
} from '@/research/brainAnatomy';
import { listReferences } from '@/research/referenceRegistry';
import { renderApp } from '../support/renderApp';

describe('NEUROGUIDE workspace — model guides', () => {
  it('explains all ten registered models with actual schema parameters, and search filters the guide index', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neuroguide?model=neurosynth-rate-vs-timing']);
    const main = screen.getByRole('main');
    const workspace = await within(main).findByTestId('neuroguide-workspace', {}, { timeout: 5000 });

    expect(within(workspace).getAllByTestId('neuroguide-model-item')).toHaveLength(10);
    expect(within(workspace).queryByText('NEUROSCAPE · v')).toBeNull();
    expect(within(workspace).getByText('10 model guides')).toBeInTheDocument();
    expect(within(workspace).getByText(`${listReferences().length} verified references`)).toBeInTheDocument();

    const detail = within(workspace).getByTestId('neuroguide-model-detail');
    expect(detail).toHaveAttribute('data-model-id', 'neurosynth-rate-vs-timing');
    for (const heading of [
      '01 · Concept',
      '02 · Mathematical formulation & variables',
      '03 · Model assumptions',
      '04 · Numerical method',
      '05 · Outputs and how to read them',
      '06 · Configurable parameters',
      '07 · Limitations · what the model does not represent',
      '08 · Scientific references',
    ]) {
      expect(within(detail).getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    }
    expect(detail).toHaveTextContent(/spike train/i);
    expect(detail).toHaveTextContent(/spikes/i);
    expect(detail).not.toHaveTextContent(/No curated interpretation note exists/);
    const parameterList = within(detail).getByTestId('neuroguide-parameter-list');
    const schema = getExperimentAdapter('neurosynth-rate-vs-timing')!.parameters;
    expect(parameterList.querySelectorAll('[data-parameter-key]')).toHaveLength(schema.length);
    for (const spec of schema) {
      expect(parameterList.querySelector(`[data-parameter-key="${spec.key}"]`)).not.toBeNull();
    }
    expect(parameterList).toHaveTextContent('windowStartMs');
    expect(within(detail).getAllByText('Scientific meaning').length).toBeGreaterThanOrEqual(schema.length);
    expect(within(detail).getAllByText('Caveats & conditionality').length).toBeGreaterThanOrEqual(schema.length);
    expect(detail).toHaveTextContent('This model is a simplified computational representation');
    expect(detail).toHaveTextContent('docs/science/rate-vs-spike-coding.md');
    expect(within(detail).getAllByRole('link').some((link) => link.getAttribute('href')?.startsWith('https://doi.org/'))).toBe(true);

    // Search narrows the model guide index.
    await user.type(within(workspace).getByLabelText('Search model guides'), 'Hopfield');
    expect(within(workspace).getAllByTestId('neuroguide-model-item')).toHaveLength(1);
    expect(within(workspace).getByText('1 of 10 registered models')).toBeInTheDocument();
    await user.click(within(workspace).getByTestId('neuroguide-model-item'));
    await waitFor(() => expect(within(workspace).getByTestId('neuroguide-model-detail')).toHaveAttribute('data-model-id', 'memora-hopfield'));
    const hopfield = within(workspace).getByTestId('neuroguide-model-detail');
    expect(within(hopfield).getByRole('heading', { level: 2, name: /Hopfield/i })).toBeInTheDocument();
    expect(hopfield).toHaveTextContent(/memory/i);
    expect(within(hopfield).getByRole('link', { name: /Run this model in DISCOVERY/i })).toBeInTheDocument();
    expect(within(hopfield).getAllByRole('link', { name: /MEMORA/i }).length).toBeGreaterThan(0);

    await user.clear(within(workspace).getByLabelText('Search model guides'));
    await user.type(within(workspace).getByLabelText('Search model guides'), 'no-such-model-xyz');
    expect(within(workspace).getByText(/No model guide matches this search/)).toBeInTheDocument();
    expect(within(workspace).queryAllByTestId('neuroguide-model-item')).toHaveLength(0);

    // Every model guide is complete and has no uncurated schema keys.
    for (const guide of MODEL_GUIDES) {
      expect(guide.equations.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.variables.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.assumptions.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.outputs.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.outputInterpretation.length, guide.modelId).toBeGreaterThan(0);
      expect(guide.references.length, guide.modelId).toBeGreaterThan(0);
      expect(Object.keys(guide.parameterNotes).sort(), guide.modelId).toEqual(
        getExperimentAdapter(guide.modelId)!.parameters.map((spec) => spec.key).sort(),
      );
    }
  }, 20000);
});

describe('NEUROGUIDE workspace — laboratories and contextual access', () => {
  it('covers all ten laboratories and opens the requested lab from a workspace Guide link', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurosynth']);
    const main = screen.getByRole('main');
    const guideLink = await screen.findByRole('link', { name: 'Open the NEUROGUIDE guide for NEUROSYNTH' }, { timeout: 8000 });
    expect(guideLink).toHaveAttribute('href', '/labs/neuroguide?lab=neurosynth');
    await user.click(guideLink);

    const workspace = await within(main).findByTestId('neuroguide-workspace', {}, { timeout: 5000 });
    const detail = await within(workspace).findByTestId('neuroguide-lab-detail');
    expect(detail).toHaveAttribute('data-lab-id', 'neurosynth');
    expect(within(detail).getByRole('heading', { level: 2, name: 'NEUROSYNTH' })).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { level: 3, name: /What is the difference between rate coding and spike timing\?/ })).toBeInTheDocument();
    expect(detail).toHaveTextContent('docs/science/rate-vs-spike-coding.md');
    expect(within(detail).getByText(/Registered models in this laboratory/i)).toBeInTheDocument();
    const modelsSection = within(detail).getByRole('heading', { level: 2, name: /Registered models in this laboratory/i }).closest('section')!;
    expect(within(modelsSection).getAllByRole('button')).toHaveLength(3);

    const labItems = within(workspace).getAllByTestId('neuroguide-lab-item');
    expect(labItems).toHaveLength(10);
    expect(within(workspace).getByText('10 of 10 laboratories · all ten covered')).toBeInTheDocument();

    for (const lab of LAB_GUIDES) {
      const item = labItems.find((button) => button.getAttribute('data-lab-id') === lab.labId)!;
      await user.click(item);
      await waitFor(() => expect(within(workspace).getByTestId('neuroguide-lab-detail')).toHaveAttribute('data-lab-id', lab.labId));
      const current = within(workspace).getByTestId('neuroguide-lab-detail');
      expect(within(current).getByRole('heading', { level: 2, name: lab.labName })).toBeInTheDocument();
      expect(current.querySelectorAll('#lab-questions-heading ~ div h3')).toHaveLength(lab.questions.length);
      expect(current).toHaveTextContent(lab.overview);
    }

    // NEUROGENESIS contextual content and documentation.
    await user.click(labItems.find((button) => button.getAttribute('data-lab-id') === 'neurogenesis')!);
    await waitFor(() => expect(within(workspace).getByTestId('neuroguide-lab-detail')).toHaveAttribute('data-lab-id', 'neurogenesis'));
    const neurogenesis = within(workspace).getByTestId('neuroguide-lab-detail');
    expect(within(neurogenesis).getByRole('heading', { level: 3, name: /What is the membrane time constant\?/ })).toBeInTheDocument();
    expect(neurogenesis).toHaveTextContent('τ_m = R·C');
    expect(neurogenesis).toHaveTextContent('docs/science/lif-neuron-model.md');

    // NEUROSCAPE links to its atlas and is labelled as an explorer, not a model.
    await user.click(labItems.find((button) => button.getAttribute('data-lab-id') === 'neuroscape')!);
    const neuroscape = await within(workspace).findByTestId('neuroguide-lab-detail');
    expect(within(neuroscape).getByText('Explorer · not a simulation model')).toBeInTheDocument();
    expect(within(neuroscape).queryByRole('heading', { level: 2, name: /Registered models in this laboratory/ })).toBeNull();
    await user.click(within(neuroscape).getByRole('button', { name: /Browse region & connection explanations/i }));
    await within(workspace).findByTestId('neuroscape-guide');

    // DISCOVERY and NEUROGUIDE lab guides explain their workflow without invented model claims.
    await user.click(within(workspace).getByTestId('neuroguide-tab-labs'));
    const tabsAgain = within(workspace).getAllByTestId('neuroguide-lab-item');
    await user.click(tabsAgain.find((button) => button.getAttribute('data-lab-id') === 'discovery')!);
    const discoveryLab = await within(workspace).findByTestId('neuroguide-lab-detail');
    expect(discoveryLab).toHaveAttribute('data-lab-id', 'discovery');
    expect(discoveryLab).toHaveTextContent(/not a scientific model/i);
    expect(within(discoveryLab).getByRole('link', { name: 'Open Experiment Studio' })).toHaveAttribute('href', '/labs/discovery');

    await user.click(tabsAgain.find((button) => button.getAttribute('data-lab-id') === 'neuroguide')!);
    const neuroguideLab = await within(workspace).findByTestId('neuroguide-lab-detail');
    expect(neuroguideLab).toHaveAttribute('data-lab-id', 'neuroguide');
    expect(neuroguideLab).toHaveTextContent(/without AI services, network calls/i);
    expect(neuroguideLab).toHaveTextContent(/NEUROGUIDE is an explanation layer over the registered models/i);
  }, 25000);

  it('shows the contextual Guide link for available labs and hides it inside NEUROGUIDE and for unavailable labs', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurogenesis']);
    const main = screen.getByRole('main');
    const link = await screen.findByRole('link', { name: 'Open the NEUROGUIDE guide for NEUROGENESIS' }, { timeout: 8000 });
    await user.click(link);
    const workspace = await within(main).findByTestId('neuroguide-workspace', {}, { timeout: 5000 });
    const detail = await within(workspace).findByTestId('neuroguide-lab-detail');
    expect(detail).toHaveAttribute('data-lab-id', 'neurogenesis');
    expect(within(detail).getByRole('heading', { level: 3, name: /Why does a neuron spike\?/ })).toBeInTheDocument();
    expect(within(detail).getByRole('link', { name: /Open NEUROGENESIS workspace/i })).toHaveAttribute('href', '/labs/neurogenesis');
    expect(within(workspace).getByRole('heading', { level: 1, name: 'Scientific Companion' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open the NEUROGUIDE guide for NEUROGUIDE/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Open the NEUROGUIDE guide for/ })).toBeNull();
  }, 15000);
});

describe('NEUROGUIDE workspace — NEUROSCAPE atlas and verified references', () => {
  it('uses the actual anatomy registry for region and connection explanations', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neuroguide?region=hippocampus']);
    const main = screen.getByRole('main');
    const workspace = await within(main).findByTestId('neuroguide-workspace', {}, { timeout: 5000 });
    const atlas = await within(workspace).findByTestId('neuroscape-guide');

    const region = BRAIN_REGIONS.find((item) => item.id === 'hippocampus')!;
    const regionDetail = within(atlas).getByTestId('region-detail');
    expect(within(regionDetail).getByRole('heading', { level: 2, name: region.name })).toBeInTheDocument();
    expect(regionDetail).toHaveTextContent(region.location);
    for (const fn of region.functions) expect(regionDetail).toHaveTextContent(fn);
    for (const nuance of region.nuance) expect(regionDetail).toHaveTextContent(nuance);
    expect(regionDetail).toHaveTextContent('display geometry only');

    const incident = connectionsForRegion('hippocampus');
    expect(incident.length).toBeGreaterThan(0);
    expect(within(regionDetail).getByRole('heading', { level: 3, name: new RegExp(`Connections involving this region \\(${incident.length}\\)`) })).toBeInTheDocument();
    for (const connection of incident) {
      expect(within(regionDetail).getAllByRole('button', { name: connection.label }).length).toBeGreaterThan(0);
    }

    // Connection explanations use the actual connection registry entry, type metadata, endpoints, and references.
    const target = BRAIN_CONNECTIONS.find((item) => item.id === 'basal-ganglia-to-thalamus')!;
    expect(target.references.some((id) => listReferences().some((reference) => reference.id === id && reference.doi))).toBe(true);
    await user.click(within(atlas).getByRole('button', { name: new RegExp(target.label) }));
    const connectionDetail = await within(atlas).findByTestId('connection-detail');
    expect(within(connectionDetail).getByRole('heading', { level: 2, name: target.label })).toBeInTheDocument();
    expect(connectionDetail).toHaveTextContent(target.description);
    expect(connectionDetail).toHaveTextContent(target.id);
    expect(connectionDetail).toHaveTextContent(BRAIN_CONNECTION_TYPE_META[target.type].label);
    expect(connectionDetail).toHaveTextContent(BRAIN_CONNECTION_TYPE_META[target.type].description);
    const fromRegion = BRAIN_REGIONS.find((item) => item.id === target.from)!;
    expect(within(connectionDetail).getByRole('button', { name: fromRegion.name })).toBeInTheDocument();
    const referenceLinks = within(connectionDetail).getAllByRole('link').filter((link) => link.getAttribute('href')?.includes('doi.org'));
    expect(referenceLinks.length).toBeGreaterThan(0);
    for (const connection of BRAIN_CONNECTIONS) {
      expect(BRAIN_CONNECTION_TYPE_META[connection.type as BrainConnectionType]).toBeDefined();
    }

    // Clicking an endpoint region opens that registry region.
    const endpointTo = BRAIN_REGIONS.find((item) => item.id === target.to)!;
    await user.click(within(connectionDetail).getByRole('button', { name: endpointTo.name }));
    const nextRegion = await within(atlas).findByTestId('region-detail');
    expect(within(nextRegion).getByRole('heading', { level: 2, name: endpointTo.name })).toBeInTheDocument();

    // Search narrows both lists and no-match states are explicit.
    const search = within(atlas).getByLabelText('Search regions and connections');
    await user.type(search, 'hippocampus');
    expect(atlas).not.toHaveTextContent('No regions match this search.');
    await user.clear(search);
    await user.type(search, 'no-such-anatomy-xyz');
    expect(within(atlas).getByText('No regions match this search.')).toBeInTheDocument();
    expect(within(atlas).getByText('No connections match this search.')).toBeInTheDocument();
    await user.clear(search);

    // The Connections list has every registry connection and the Regions list every region.
    const connectionSection = within(atlas).getByRole('heading', { level: 2, name: 'Connections' }).closest('section')!;
    expect(within(connectionSection).getAllByRole('button')).toHaveLength(BRAIN_CONNECTIONS.length);
    const regionsSection = within(atlas).getByRole('heading', { level: 2, name: 'Regions' }).closest('section')!;
    expect(within(regionsSection).getAllByRole('button')).toHaveLength(BRAIN_REGIONS.length);
  }, 20000);

  it('lists only verified registry references, grouped into research literature and books, with search', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neuroguide?section=references']);
    const main = screen.getByRole('main');
    const workspace = await within(main).findByTestId('neuroguide-workspace', {}, { timeout: 5000 });
    const references = await within(workspace).findByTestId('neuroguide-references');
    const all = listReferences();
    expect(references).toHaveTextContent(`${all.length} of ${all.length} entries shown`);
    expect(within(references).getByRole('heading', { level: 2, name: 'Research literature' })).toBeInTheDocument();
    expect(within(references).getByRole('heading', { level: 2, name: 'Books & reference texts' })).toBeInTheDocument();
    const doiLinks = within(references).getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('https://doi.org/'));
    expect(doiLinks.length).toBeGreaterThan(0);
    for (const link of doiLinks) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\/doi\.org\/10\.\d{4,9}\/\S+$/);
    }
    expect(references).not.toHaveTextContent(/Unresolved reference/);

    const search = within(references).getByLabelText('Search verified references');
    await user.type(search, 'Hodgkin');
    expect(references).toHaveTextContent(/1 of \d+ entries shown/);
    expect(references).toHaveTextContent('A quantitative description of membrane current');
    expect(references).toHaveTextContent('doi:10.1113/jphysiol.1952.sp004764');

    await user.clear(search);
    await user.type(search, 'no-such-reference-xyz');
    expect(within(references).getByText(/No reference matches this search/)).toBeInTheDocument();
  }, 15000);
});
