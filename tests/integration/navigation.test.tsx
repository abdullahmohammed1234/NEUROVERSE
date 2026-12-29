import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LABORATORIES } from '@/laboratories/registry';
import { renderApp } from '../support/renderApp';

function renderAppAt(path: string) {
  return renderApp([path]);
}

describe('application navigation', () => {
  it('loads the landing page with both primary actions', async () => {
    renderAppAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'The Science of Intelligence, Explored.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore the Laboratories' })).toHaveAttribute(
      'href',
      '/laboratories',
    );
    expect(screen.getByRole('link', { name: 'Discover the Science' })).toHaveAttribute('href', '/science');
    expect(screen.getByRole('link', { name: 'Open workspace' })).toHaveAttribute('href', '/labs/neurogenesis');
  });

  it('navigates from the landing page to the laboratory index', async () => {
    const user = userEvent.setup();
    renderAppAt('/');

    await user.click(screen.getByRole('link', { name: 'Explore the Laboratories' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Ten laboratories\. One method\./ }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('lab-entry')).toHaveLength(10);
  });

  it('shows every laboratory with its real status on the discovery page', async () => {
    renderAppAt('/laboratories');

    await screen.findByRole('heading', { level: 1 });
    const entries = screen.getAllByTestId('lab-entry');
    expect(entries).toHaveLength(10);

    for (const laboratory of LABORATORIES) {
      const entry = entries.find((item) => item.getAttribute('data-lab-id') === laboratory.id);
      expect(entry, `entry for ${laboratory.id}`).toBeDefined();
      expect(within(entry as HTMLElement).getByRole('heading', { name: laboratory.name })).toBeInTheDocument();
    }

    const neurogenesis = entries.find((item) => item.getAttribute('data-lab-id') === 'neurogenesis');
    expect(within(neurogenesis as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neurogenesis as HTMLElement).getByRole('link', { name: 'Open NEUROGENESIS workspace' }),
    ).toHaveAttribute('href', '/labs/neurogenesis');

    const memora = entries.find((item) => item.getAttribute('data-lab-id') === 'memora');
    expect(within(memora as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(memora as HTMLElement).getByRole('link', { name: 'Open MEMORA workspace' }),
    ).toHaveAttribute('href', '/labs/memora');

    const waves = entries.find((item) => item.getAttribute('data-lab-id') === 'waves');
    expect(within(waves as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(waves as HTMLElement).getByRole('link', { name: 'Open WAVES workspace' }),
    ).toHaveAttribute('href', '/labs/waves');

    const neurosynth = entries.find((item) => item.getAttribute('data-lab-id') === 'neurosynth');
    expect(within(neurosynth as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neurosynth as HTMLElement).getByRole('link', { name: 'Open NEUROSYNTH workspace' }),
    ).toHaveAttribute('href', '/labs/neurosynth');

    const cognition = entries.find((item) => item.getAttribute('data-lab-id') === 'cognition');
    expect(within(cognition as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(cognition as HTMLElement).getByRole('link', { name: 'Open COGNITION workspace' }),
    ).toHaveAttribute('href', '/labs/cognition');

    const neuropath = entries.find((item) => item.getAttribute('data-lab-id') === 'neuropath');
    expect(within(neuropath as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neuropath as HTMLElement).getByRole('link', { name: 'Open NEUROPATH workspace' }),
    ).toHaveAttribute('href', '/labs/neuropath');

    const neuroscape = entries.find((item) => item.getAttribute('data-lab-id') === 'neuroscape');
    expect(within(neuroscape as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neuroscape as HTMLElement).getByRole('link', { name: 'Open NEUROSCAPE workspace' }),
    ).toHaveAttribute('href', '/labs/neuroscape');

    const neurochem = entries.find((item) => item.getAttribute('data-lab-id') === 'neurochem');
    expect(within(neurochem as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neurochem as HTMLElement).getByRole('link', { name: 'Open NEUROCHEM workspace' }),
    ).toHaveAttribute('href', '/labs/neurochem');

    const discovery = entries.find((item) => item.getAttribute('data-lab-id') === 'discovery');
    expect(within(discovery as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(discovery as HTMLElement).getByRole('link', { name: 'Open DISCOVERY workspace' }),
    ).toHaveAttribute('href', '/labs/discovery');
    const neuroguide = entries.find((item) => item.getAttribute('data-lab-id') === 'neuroguide');
    expect(within(neuroguide as HTMLElement).getByText('Available')).toBeInTheDocument();
    expect(
      within(neuroguide as HTMLElement).getByRole('link', { name: 'Open NEUROGUIDE workspace' }),
    ).toHaveAttribute('href', '/labs/neuroguide');
    for (const id of ['neurogenesis', 'memora', 'neurosynth', 'cognition', 'neuropath', 'neuroscape', 'waves', 'neurochem', 'discovery', 'neuroguide']) {
      const entry = entries.find((item) => item.getAttribute('data-lab-id') === id);
      expect(within(entry as HTMLElement).getByText('Available'), id).toBeInTheDocument();
    }
    expect(screen.queryByText('In development')).toBeNull();
  });

  it('opens the NEUROGENESIS workspace with a live LIF model and honest initial controls', async () => {
    const user = userEvent.setup();
    renderAppAt('/laboratories');

    const openButton = await within(screen.getByRole('main')).findByRole('link', {
      name: 'Open NEUROGENESIS workspace',
    });
    await user.click(openButton);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Available · M1')).toBeInTheDocument();
    expect(screen.getByText('Deterministic model')).toBeInTheDocument();
    expect(screen.getByText('No results yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByText(/Deterministic and computed in this browser/)).toBeInTheDocument();

    // Regions
    expect(screen.getByRole('heading', { level: 2, name: /01\s*Visualization/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /02\s*Parameters/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /03\s*Results/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /04\s*Scientific notes/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Run record/ })).toBeInTheDocument();
    expect(screen.getByText('No computed results yet')).toBeInTheDocument();
    expect(screen.getByText('No simulation yet')).toBeInTheDocument();
  });

  it('redirects /workspace to the open laboratory', async () => {
    const { router } = renderAppAt('/workspace');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/labs/neurogenesis');
  });

  it('opens DISCOVERY as a real M5 workspace instead of an in-development status page', async () => {
    renderAppAt('/labs/discovery');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Experiment Studio' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByText('Available · M5')).toBeInTheDocument();
    expect(within(main).queryByText('Not available yet')).toBeNull();
    expect(within(main).queryByText('In development')).toBeNull();
    expect(within(main).queryByText(/Reading list/)).toBeNull();
    expect(within(main).getByRole('heading', { level: 2, name: /Select a model/ })).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: 'Read the DISCOVERY guide in NEUROGUIDE' })).toHaveAttribute(
      'href',
      '/labs/neuroguide?lab=discovery',
    );
    expect(screen.getByRole('link', { name: 'Open the NEUROGUIDE guide for DISCOVERY' })).toHaveAttribute(
      'href',
      '/labs/neuroguide?lab=discovery',
    );
  });

  it('wires every laboratory route to a real destination', async () => {
    const workspaceHeadings: Record<string, string> = {
      neurogenesis: 'Leaky Integrate-and-Fire Neuron',
      memora: 'Spike-Timing-Dependent Plasticity',
      neurosynth: 'Artificial Feedforward Network',
      cognition: 'Drift Diffusion Decision Model',
      waves: 'Synthetic Neural Signals & Spectral Analysis',
      neuropath: 'Basal Ganglia Circuit',
      neuroscape: 'Brain Anatomy Explorer',
      neurochem: 'Synaptic Release & Receptor Occupancy',
      discovery: 'Experiment Studio',
      neuroguide: 'Scientific Companion',
    };
    // COGNITION offers two explicit run actions (single trial and N trials). NEUROSCAPE is an
    // explorer, not a simulation, so it has no Run action.
    const runActionCounts: Record<string, number> = {
      neurogenesis: 1,
      memora: 1,
      waves: 1,
      neurosynth: 1,
      cognition: 2,
      neuropath: 1,
      neuroscape: 0,
      neurochem: 1,
      discovery: 1,
      neuroguide: 0,
    };
    for (const laboratory of LABORATORIES) {
      const { unmount, router } = renderAppAt(laboratory.route);
      const isAvailable = laboratory.availability !== 'in-development';
      const expectedHeading = workspaceHeadings[laboratory.id] ?? laboratory.name;
      expect(
        await screen.findByRole('heading', { level: 1, name: expectedHeading }, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(laboratory.route);
      // Only available laboratories show Run actions; status pages show none.
      expect(screen.queryAllByRole('button', { name: /^Run\b/ })).toHaveLength(
        isAvailable ? (runActionCounts[laboratory.id] ?? 1) : 0,
      );
      unmount();
    }
  });

  it('renders the footer documents, including honest legal drafts', async () => {
    const user = userEvent.setup();
    renderAppAt('/');

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(within(footer).getByRole('link', { name: 'Research' })).toHaveAttribute('href', '/research');
    expect(within(footer).getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'href',
      '/documentation',
    );

    await user.click(within(footer).getByRole('link', { name: 'Privacy Policy' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy, stated plainly.' })).toBeInTheDocument();
    expect(screen.getAllByText(/Draft notice/).length).toBeGreaterThan(0);
    expect(screen.getByText(/no accounts, no backend, no analytics/i)).toBeInTheDocument();

    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Terms' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Terms for a tool under construction.' }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText(/not a medical device/i)).toBeInTheDocument();
  });

  it('shows an honest not-found page for unknown routes', async () => {
    renderAppAt('/this-route-does-not-exist');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This page is outside the map.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to the landing page' })).toHaveAttribute('href', '/');
  });

  it('shows the not-found page for an unknown laboratory ID', async () => {
    renderAppAt('/labs/unknown-lab');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This page is outside the map.' }),
    ).toBeInTheDocument();
  });

  it('switches laboratories through the workspace switcher drawer', async () => {
    const user = userEvent.setup();
    renderAppAt('/labs/neurogenesis');

    await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' });
    await user.click(screen.getByRole('button', { name: /Switch laboratory\. Current: NEUROGENESIS/ }));

    const dialog = screen.getByRole('dialog', { name: 'Laboratories' });
    expect(within(dialog).getByRole('link', { name: /NEUROGENESIS/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(dialog).getAllByRole('link', { name: /(MEMORA|WAVES|NEUROGUIDE)/ })).toHaveLength(3);

    await user.click(within(dialog).getByRole('link', { name: /WAVES/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Laboratories' })).toBeNull();
    expect(screen.getByTestId('waves-synthetic-label')).toHaveTextContent(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
  });

  it('switches theme from the site header', async () => {
    const user = userEvent.setup();
    renderAppAt('/');

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
