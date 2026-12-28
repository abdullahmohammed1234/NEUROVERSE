import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../support/renderApp';

function expectAccessibleName(element: HTMLElement) {
  const name =
    element.getAttribute('aria-label') ??
    element.getAttribute('title') ??
    element.textContent?.replace(/\s+/g, ' ').trim() ??
    '';
  expect(name.length, `accessible name for <${element.tagName.toLowerCase()}>`).toBeGreaterThan(0);
}

describe('accessibility basics', () => {
  it('gives the landing page landmarks, one h1, and a skip link', async () => {
    renderApp(['/']);

    const banner = screen.getByRole('banner');
    const main = screen.getByRole('main');
    const contentinfo = screen.getByRole('contentinfo');
    expect(banner).toBeInTheDocument();
    expect(main).toHaveAttribute('id', 'main-content');
    expect(contentinfo).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main-content');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('sends the first Tab press to the skip link', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
  });

  it('gives every interactive control on the landing page an accessible name', () => {
    renderApp(['/']);

    const controls = [...screen.getAllByRole('link'), ...screen.getAllByRole('button')];
    expect(controls.length).toBeGreaterThan(20);
    for (const control of controls) expectAccessibleName(control);

    const images = screen.getAllByRole('img');
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expectAccessibleName(image);
  });

  it('labels the neural field canvas as illustrative and gives its control a real button', () => {
    renderApp(['/']);

    const canvas = screen.getByRole('img', { name: /Schematic of an interconnected neural network/ });
    expect(canvas.getAttribute('aria-label')).toMatch(/not simulation data/i);
    expect(screen.getByRole('status')).toHaveTextContent(/Resting network/);
    expect(screen.getByRole('button', { name: 'Stimulate a neuron' })).toBeEnabled();
  });

  it('uses a labeled theme group with pressed states', () => {
    renderApp(['/']);

    const group = screen.getByRole('group', { name: 'Theme' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Light theme',
      'System theme',
      'Dark theme',
    ]);
    expect(within(group).getByRole('button', { name: 'System theme' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('labels workspace regions and figures for assistive technology', async () => {
    renderApp(['/labs/neurogenesis']);

    await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' });
    const main = screen.getByRole('main');
    expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(main).getByRole('region', { name: /01\s*Visualization/ })).toBeInTheDocument();
    expect(within(main).getByRole('region', { name: /02\s*Parameters/ })).toBeInTheDocument();
    expect(within(main).getByRole('region', { name: /03\s*Results/ })).toBeInTheDocument();
    expect(within(main).getByRole('region', { name: /04\s*Scientific notes/ })).toBeInTheDocument();
    expect(within(main).getByRole('img', { name: /Schematic of a neuron/ })).toBeInTheDocument();
    expect(within(main).getByRole('img', { name: /Membrane potential axes/ })).toBeInTheDocument();
    expect(within(main).getByRole('img', { name: /Injected current axes/ })).toBeInTheDocument();
    expect(within(main).getByRole('img', { name: /Spike activity axes/ })).toBeInTheDocument();
    expect(within(main).getByRole('group', { name: 'Simulation controls' })).toHaveAttribute(
      'aria-describedby',
      'simulation-controls-note',
    );
    expect(within(main).getByRole('spinbutton', { name: 'Spike threshold' })).toBeInTheDocument();
    expect(within(main).getByRole('slider', { name: 'Spike threshold slider' })).toBeInTheDocument();
    expect(within(main).getByRole('group', { name: 'Input protocol' })).toBeInTheDocument();
    expect(within(main).getByRole('button', { name: 'Run' })).toBeEnabled();
  });

  it('supports keyboard operation of the figure tabs', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurogenesis']);

    const neuronTab = await screen.findByRole('tab', { name: /Neuron schematic/ });
    neuronTab.focus();
    expect(neuronTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowRight}');
    const circuitTab = screen.getByRole('tab', { name: /Membrane circuit/ });
    expect(circuitTab).toHaveAttribute('aria-selected', 'true');
    expect(circuitTab).toHaveFocus();
    expect(await screen.findByRole('img', { name: /Equivalent circuit/ })).toBeInTheDocument();

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /Spatial view/ })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: /Neuron schematic/ })).toHaveAttribute('aria-selected', 'true');
  });
});
