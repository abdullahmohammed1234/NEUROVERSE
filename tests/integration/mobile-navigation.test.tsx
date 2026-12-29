import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LABORATORIES } from '@/laboratories/registry';
import { renderApp } from '../support/renderApp';

describe('mobile navigation', () => {
  it('opens the push-over menu, moves focus, and navigates', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();

    await user.click(menuButton);
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('button', { name: 'Close panel' })).toHaveFocus();

    await user.click(within(dialog).getByRole('link', { name: '01 Laboratories' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Ten laboratories\. One method\./ }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
  });

  it('closes the drawer with Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(menuButton);
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull();
    expect(menuButton).toHaveFocus();
  });

  it('expands the workspace bottom dock to list all ten laboratories', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurogenesis']);

    await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' });
    const dock = screen.getByRole('navigation', { name: 'Workspace mobile' });
    const labsButton = within(dock).getByRole('button', { name: 'Laboratories' });
    expect(labsButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(labsButton);
    expect(labsButton).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById('mobile-lab-panel');
    expect(panel).not.toBeNull();
    if (!panel) return;

    expect(within(panel).getByText('Laboratories · 10')).toBeInTheDocument();
    for (const laboratory of LABORATORIES) {
      expect(within(panel).getByRole('link', { name: new RegExp(laboratory.name) })).toBeInTheDocument();
    }

    await user.click(within(panel).getByRole('link', { name: /MEMORA/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(document.getElementById('mobile-lab-panel')).toBeNull();
    expect(within(dock).getByRole('button', { name: 'Laboratories' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('points the Workspace dock link at the current laboratory and marks it as the current page', async () => {
    renderApp(['/labs/memora']);
    await screen.findByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }, { timeout: 5000 });
    const dock = screen.getByRole('navigation', { name: 'Workspace mobile' });
    const workspace = within(dock).getByRole('link', { name: 'Workspace' });
    expect(workspace).toHaveAttribute('href', '/labs/memora');
    expect(workspace).toHaveAttribute('aria-current', 'page');
  });

  it('cycles the theme from the workspace dock', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurogenesis']);

    await screen.findByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' });
    const dock = screen.getByRole('navigation', { name: 'Workspace mobile' });

    await user.click(within(dock).getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(within(dock).getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('keeps the selected preview figure when navigating away and back', async () => {
    const user = userEvent.setup();
    renderApp(['/labs/neurogenesis']);

    const circuitTab = await screen.findByRole('tab', { name: /Membrane circuit/ });
    await user.click(circuitTab);
    expect(circuitTab).toHaveAttribute('aria-selected', 'true');

    const dock = screen.getByRole('navigation', { name: 'Workspace mobile' });
    await user.click(within(dock).getByRole('button', { name: 'Laboratories' }));
    const panel = document.getElementById('mobile-lab-panel');
    expect(panel).not.toBeNull();
    if (!panel) return;
    await user.click(within(panel).getByRole('link', { name: /NEUROGENESIS/ }));

    const restoredTab = await screen.findByRole('tab', { name: /Membrane circuit/ });
    expect(restoredTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('img', { name: /Equivalent circuit/ })).toBeInTheDocument();
  });
});
