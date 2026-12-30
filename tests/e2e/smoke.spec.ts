import { expect, test, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';
import {
  loadedEngineModules,
  loadedLaboratories,
  requestedModuleNamed,
  requestedThreeDimensionalAssets,
} from './support/lazyLoading';

const LABORATORY_NAMES = [
  'NEUROGENESIS',
  'MEMORA',
  'NEUROSYNTH',
  'COGNITION',
  'NEUROPATH',
  'NEUROSCAPE',
  'WAVES',
  'NEUROCHEM',
  'DISCOVERY',
  'NEUROGUIDE',
];

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

/**
 * Mobile emulation widens the layout viewport when content overflows, which
 * hides the problem from `window.innerWidth`. Compare against the visible
 * viewport instead.
 */
async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const visibleWidth = window.visualViewport?.width ?? window.innerWidth;
    return Math.round(document.documentElement.scrollWidth - visibleWidth);
  });
}

test.describe('NEUROVERSE smoke', () => {
  test('1. landing page loads with hero, visual centerpiece, discovery link, and honest milestone copy', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/');

    await expect(
      page.getByRole('heading', { level: 1, name: 'The Science of Intelligence, Explored.' }),
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: /Schematic of an interconnected neural network/ }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explore the Laboratories' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Discover the Science' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'A field guide to the brain’s many scales.' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Questions you will be able to test.' })).toBeVisible();
    await expect(
      page.getByText(
        /The M6–M13 research expansion is open: Parameter Lab, Network Playground, Signal Lab,/,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(/future directions below are not/), 
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'M6–M13: a coherent computational research environment.' }),
    ).toBeVisible();
    await expect(page.getByText('Milestone M6–M13 · Version 1.0', { exact: true })).toBeVisible();
    await expect(page.getByText('Version 1.0.0 · Milestones M6–M13')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();

    await page.getByRole('link', { name: 'Explore the Laboratories' }).click();
    await expect(page).toHaveURL(/\/laboratories$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ten laboratories.');
    expect(errors).toEqual([]);
  });

  test('2–3. laboratory discovery page loads and shows all ten laboratories with real status', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/laboratories');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ten laboratories.');
    const entries = page.getByTestId('lab-entry');
    await expect(entries).toHaveCount(10);

    for (const name of LABORATORY_NAMES) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    }

    await expect(page.getByText('Open now', { exact: true })).toBeVisible();
    await expect(page.getByText('Available', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('In development', { exact: true })).toHaveCount(0);

    // All ten laboratories are available in M5.
    await expect(entries.filter({ hasText: 'In development' })).toHaveCount(0);
    await expect(entries.filter({ hasText: 'Available' })).toHaveCount(10);
    await expect(
      page.getByRole('main').getByRole('link', { name: /^Open .+ workspace$/ }),
    ).toHaveCount(10);
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open DISCOVERY workspace' }),
    ).toHaveAttribute('href', '/labs/discovery');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open NEUROGUIDE workspace' }),
    ).toHaveAttribute('href', '/labs/neuroguide');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open NEUROPATH workspace' }),
    ).toHaveAttribute('href', '/labs/neuropath');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open NEUROSCAPE workspace' }),
    ).toHaveAttribute('href', '/labs/neuroscape');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open NEUROCHEM workspace' }),
    ).toHaveAttribute('href', '/labs/neurochem');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open MEMORA workspace' }),
    ).toHaveAttribute('href', '/labs/memora');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open NEUROSYNTH workspace' }),
    ).toHaveAttribute('href', '/labs/neurosynth');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open COGNITION workspace' }),
    ).toHaveAttribute('href', '/labs/cognition');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open WAVES workspace' }),
    ).toHaveAttribute('href', '/labs/waves');
    expect(errors).toEqual([]);
  });

  test('4. NEUROGENESIS runs the LIF model, keeps history after reload, and reopens a stored run', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurogenesis');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
    ).toBeVisible();
    await expect(page.getByText('Available · M1')).toBeVisible();
    await expect(page.getByText('Deterministic model')).toBeVisible();
    await expect(page.getByText('No results yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled();
    await expect(page.getByRole('heading', { level: 2, name: /01\s*Visualization/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /02\s*Parameters/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /03\s*Results/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /Run record/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /04\s*Scientific notes/ })).toBeVisible();
    await expect(page.getByText('No simulation yet')).toBeVisible();
    await expect(page.getByText('No computed results yet')).toBeVisible();

    // The M0 reference plates are still available as labeled static schematics.
    await page.getByRole('tab', { name: /Membrane circuit/ }).click();
    await expect(page.getByRole('img', { name: /Equivalent circuit of a passive neuronal membrane/ })).toBeVisible();
    await page.getByRole('tab', { name: /Neuron schematic/ }).click();
    await expect(page.getByRole('img', { name: /Schematic of a neuron/ })).toBeVisible();

    // Run the real simulation.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByText(/Simulation complete: \d+ spikes/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();
    await expect(page.getByRole('img', { name: /Simulated membrane potential.*8 spikes/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /Simulated injected current/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /Spike times from the simulated leaky integrate-and-fire neuron/ })).toBeVisible();
    expect(await page.locator('figure polyline').count()).toBeGreaterThan(0);
    await expect(page.getByText('Deterministic · no random seed used')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(
      page.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();

    // History persists across reload (local storage, no backend).
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
    ).toBeVisible();
    await expect(page.getByText('No results yet')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry').getByText('Step · 2 nA · 500 ms')).toBeVisible();

    // Reopen recomputes deterministically from the stored record.
    await page.getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByText(/deterministic recomputation matches the stored record/).first()).toBeVisible();
    await expect(page.getByText('Reopened').first()).toBeVisible();
    await expect(page.getByText('Current configuration').first()).toBeVisible();
    await expect(page.getByRole('img', { name: /Simulated membrane potential/ })).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // The laboratory switcher opens the real M5 DISCOVERY workspace.
    await page.getByRole('button', { name: /NEUROGENESIS — switch laboratory/ }).click();
    const drawer = page.getByRole('dialog', { name: 'Laboratories' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: /DISCOVERY/ }).click();
    await expect(page).toHaveURL(/\/labs\/discovery$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();
    await expect(page.getByTestId('discovery-workspace')).toBeVisible();
    await expect(page.getByText('Available · M5')).toBeVisible();
    await expect(page.getByText('10 registered models', { exact: true })).toBeVisible();
    await expect(page.getByText('Not available yet')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('5. theme control switches theme and the choice persists after reload', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const darkBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBackground).toBe('rgb(16, 26, 31)');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const lightBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(lightBackground).toBe('rgb(243, 240, 232)');

    await page.getByRole('button', { name: 'System theme' }).click();
    const prefersDark = await page.evaluate(
      () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    );
    await expect(page.locator('html')).toHaveAttribute('data-theme', prefersDark ? 'dark' : 'light');
    expect(errors).toEqual([]);
  });

  test('6. reference plates switch to the lazy 3D view without errors', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurogenesis');
    await page.getByRole('tab', { name: /Spatial view/ }).click();

    // Either WebGL renders the canvas or the graceful fallback appears.
    await expect(
      page.locator('[role="tabpanel"] canvas, [role="tabpanel"] p').first(),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/3D view needs WebGL|Drag to rotate/).first()).toBeVisible({
      timeout: 15_000,
    });
    expect(errors).toEqual([]);
  });

  test('7. parameter edits mark results outdated, invalid input blocks Run, and two runs compare', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurogenesis');

    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();

    // Change threshold: previous result is clearly marked outdated.
    await page.getByRole('spinbutton', { name: 'Spike threshold' }).fill('-50');
    await expect(page.getByText(/Outdated result: these numbers and plots/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Previous run' })).toBeVisible();
    await expect(page.getByText('Outdated').first()).toBeVisible();

    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();
    await expect(page.getByText(/Outdated result: these numbers and plots/)).toHaveCount(0);

    // Restore the threshold, switch protocol to pulse, and run again.
    await page.getByRole('spinbutton', { name: 'Spike threshold' }).fill('-55');
    await page.getByRole('button', { name: 'Pulse', exact: true }).click();
    await expect(page.getByRole('spinbutton', { name: 'Pulse onset' })).toBeVisible();
    await expect(page.getByText(/Outdated result: these numbers and plots/)).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByText(/Simulation complete: 3 spikes/)).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(3);

    // Compare the two most recent runs (Step vs Pulse).
    const entries = page.getByTestId('history-entry');
    await entries.nth(0).getByRole('button', { name: 'Compare' }).click();
    await entries.nth(1).getByRole('button', { name: 'Compare' }).click();
    const comparison = page.getByTestId('history-comparison');
    await expect(comparison).toBeVisible();
    await expect(comparison.getByRole('heading', { name: 'Compare two runs' })).toBeVisible();
    await expect(comparison.getByText('Pulse current', { exact: true })).toBeVisible();
    await expect(comparison.getByText('Step current', { exact: true })).toBeVisible();

    // Invalid parameter blocks Run and explains the problem.
    await page.getByRole('spinbutton', { name: 'Membrane time constant' }).fill('0');
    await expect(page.getByText('Membrane time constant must be greater than zero.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await expect(page.getByRole('spinbutton', { name: 'Spike threshold' })).toHaveValue('-55');

    expect(errors).toEqual([]);
  });

  test('8. MEMORA runs live STDP, blocks invalid rules, records the all-to-all protocol, retrieves a Hopfield pattern, and persists history', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/memora');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }),
    ).toBeVisible();
    await expect(page.getByText('Available · M2')).toBeVisible();
    await expect(page.getByText('Pair rule live · protocol not run')).toBeVisible();

    // Live single-pair rule, computed from the current parameters.
    await expect(page.getByTestId('stdp-live-delta-t')).toHaveText('+10 ms');
    await expect(page.getByTestId('stdp-live-delta-w')).toHaveText('+0.0303');
    await expect(page.getByTestId('stdp-live-weight-after')).toHaveText('0.5303');
    await expect(page.getByTestId('stdp-live-classification')).toContainText('Potentiation');

    // Moving the presynaptic spike after the postsynaptic spike gives depression.
    await page.getByRole('spinbutton', { name: 'Presynaptic spike time' }).fill('40');
    await expect(page.getByTestId('stdp-live-delta-t')).toHaveText('-10 ms');
    await expect(page.getByTestId('stdp-live-classification')).toContainText('Depression');
    await expect(page.getByTestId('stdp-live-delta-w')).toHaveText('-0.0303');
    await expect(page.getByTestId('stdp-live-weight-after')).toHaveText('0.4697');
    await expect(page.getByTestId('stdp-learning-window')).toHaveAttribute(
      'aria-label',
      /Current pair: Δt = -10 ms, Δw = -0\.0303\./,
    );

    // Invalid amplitude blocks Run and explains the problem; the window is withdrawn honestly.
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByTestId('stdp-live-delta-t')).toHaveText('+10 ms');
    await page.getByRole('spinbutton', { name: 'Potentiation amplitude A+' }).fill('0');
    await expect(page.getByText('Potentiation amplitude must be greater than zero.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await expect(page.getByTestId('stdp-learning-window')).toHaveCount(0);
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();

    // A+ increases the live weight change and updates the learning-window computation.
    await page.getByRole('spinbutton', { name: 'Potentiation amplitude A+' }).fill('0.1');
    await expect(page.getByTestId('stdp-live-delta-w')).toHaveText('+0.0607');
    await expect(page.getByTestId('stdp-live-weight-after')).toHaveText('0.5607');
    await expect(page.getByTestId('stdp-learning-window')).toHaveAttribute(
      'aria-label',
      /A\+ = 0\.1, τ\+ = 20 ms/,
    );

    // Run the all-to-all multi-pair protocol: 9 pairs, shown in the table, metrics, record, and history.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByText(/Protocol recorded: 9 all-to-all pairs applied/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recorded protocol results' })).toBeVisible();
    await expect(page.getByTestId('stdp-pair-table').locator('tbody tr')).toHaveCount(9);
    await expect(page.getByTestId('stdp-metrics')).toContainText('Pairs applied');
    await expect(page.getByTestId('stdp-metrics')).toContainText('pot');
    await expect(page.getByTestId('stdp-protocol-trace')).toHaveAttribute(
      'aria-label',
      /9 pairs over 0 to 100 milliseconds/,
    );
    await expect(page.getByText('Deterministic · no random seed used')).toBeVisible();
    await expect(page.getByText('memora-stdp · v1.0.0').first()).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // History persists across reload; reopening restores the recorded parameters and recomputes identically.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }),
    ).toBeVisible();
    await expect(page.getByText('No protocol run yet', { exact: true })).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await page.getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByText(/deterministic recomputation matches the stored record/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reopened protocol run' })).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Potentiation amplitude A+' })).toHaveValue('0.1');
    await expect(page.getByTestId('stdp-live-delta-w')).toHaveText('+0.0607');
    await expect(page.getByTestId('stdp-pair-table').locator('tbody tr')).toHaveCount(9);
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // Associative memory tab: store/remove a pattern, then retrieve a seeded noisy cue.
    await page.getByRole('button', { name: 'Associative memory', exact: true }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Associative Memory: Hopfield Network' }),
    ).toBeVisible();
    await expect(page.getByText('Cue preview live · retrieval not run')).toBeVisible();
    await expect(page.getByTestId('hopfield-stored-pattern')).toHaveCount(3);
    await expect(page.getByTestId('hopfield-live-cue')).toContainText(/bits flipped \(p = 0\.2, seed 1, mulberry32\)/);
    await expect(page.getByTestId('hopfield-retrieved-empty')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(0);

    await page.getByRole('button', { name: 'Load Vertical split preset into the editor' }).click();
    await page.getByRole('button', { name: 'Store editor pattern in memory' }).click();
    await expect(page.getByTestId('hopfield-stored-pattern')).toHaveCount(4);
    await expect(page.getByText('Memory store · 4 / 6 patterns')).toBeVisible();
    await page.getByRole('button', { name: 'Remove pattern 4' }).click();
    await expect(page.getByTestId('hopfield-stored-pattern')).toHaveCount(3);
    await expect(page.getByText('Memory store · 3 / 6 patterns')).toBeVisible();

    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('hopfield-verdict')).toContainText('Exact recall.');
    await expect(page.getByTestId('hopfield-verdict')).toContainText('converged');
    await expect(page.getByTestId('hopfield-metrics')).toContainText('100%');
    await expect(page.getByTestId('hopfield-metrics')).toContainText('Exact recall');
    await expect(page.getByTestId('hopfield-metrics')).toContainText('Converged: a full iteration changed nothing');
    await expect(page.getByTestId('hopfield-retrieved-empty')).toHaveCount(0);
    await expect(page.getByTestId('hopfield-energy-trace')).toBeVisible();
    await expect(page.getByTestId('hopfield-energy-trace')).toHaveAttribute(
      'aria-label',
      /Asynchronous updates visit one neuron at a time, so energy never increases\./,
    );
    await expect(page.getByText('Seeded · mulberry32(seed = 1) for cue corruption')).toBeVisible();
    await expect(page.getByText('memora-hopfield · v1.0.0').first()).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry')).toContainText('seed 1 (mulberry32)');

    // Change the seed: the live cue changes, the recorded run is outdated; Run adds a second entry.
    await page.getByRole('spinbutton', { name: 'Noise seed' }).fill('2');
    await expect(page.getByTestId('hopfield-live-cue')).toContainText(/seed 2, mulberry32/);
    await expect(page.getByRole('heading', { name: 'Previous retrieval' })).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await expect(page.getByTestId('history-entry').nth(0)).toContainText('seed 2 (mulberry32)');

    // Reopen the older seed-1 run: seed, cue, and retrieval result are reconstructed.
    await page.getByTestId('history-entry').nth(1).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('spinbutton', { name: 'Noise seed' })).toHaveValue('1');
    await expect(page.getByText(/recomputation with seed 1 reproduces the stored record and the same corrupted cue/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reopened retrieval' })).toBeVisible();
    await expect(page.getByTestId('hopfield-verdict')).toContainText('Exact recall.');
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    // Reload: the Hopfield history persists; reopening the newest (seed 2) run reproduces exact recall.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Associative memory', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Associative Memory: Hopfield Network' })).toBeVisible();
    await expect(page.getByTestId('hopfield-retrieved-empty')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await page.getByTestId('history-entry').nth(0).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('spinbutton', { name: 'Noise seed' })).toHaveValue('2');
    await expect(page.getByText(/recomputation with seed 2 reproduces the stored record and the same corrupted cue/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reopened retrieval' })).toBeVisible();
    await expect(page.getByTestId('hopfield-verdict')).toBeVisible();
    await expect(page.getByTestId('hopfield-metrics')).toContainText('Retrieval accuracy');
    await expect(page.getByTestId('hopfield-verdict')).toContainText(/Exact recall\.|Not recalled\./);
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    await page.getByRole('button', { name: 'Memory research notes', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Memory Research Notes' })).toBeVisible();
    await expect(page.getByText(/neither one is a theory of human memory/i)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('9. WAVES generates a synthetic signal, computes FFT peaks and bands, updates on sample-rate and component changes, filters, and blocks invalid input', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/waves');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }),
    ).toBeVisible();
    await expect(page.getByTestId('waves-synthetic-label')).toBeVisible();
    await expect(page.getByTestId('waves-synthetic-label')).toHaveText(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
    await expect(page.getByText('Synthetic only')).toBeVisible();
    await expect(page.getByText('No signal yet')).toBeVisible();

    // Honest empty state: no plots, no results, and the synthetic label is repeated inside the frame.
    await expect(page.getByTestId('waves-empty-state')).toBeVisible();
    await expect(page.getByText('No synthetic signal yet')).toBeVisible();
    await expect(page.getByTestId('waves-empty-state')).toContainText('Synthetic signal · Educational model · Not clinical EEG');
    await expect(page.getByTestId('waves-empty-state')).toContainText('no placeholder waveform and no invented spectrum');
    await expect(page.getByTestId('waves-time-plot')).toHaveCount(0);
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveCount(0);
    await expect(page.getByTestId('waves-spectrogram-canvas')).toHaveCount(0);
    await expect(page.getByTestId('waves-metrics')).toHaveCount(0);
    await expect(page.getByText('No computed results yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();

    // Invalid component frequency (above Nyquist) blocks Run; raising the sample rate resolves it.
    await page.getByRole('spinbutton', { name: 'Component 1 frequency' }).fill('300');
    await expect(
      page.getByText('Component 1 frequency must be below the Nyquist frequency (256 Hz). Lower the frequency or raise the sample rate.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('combobox', { name: 'Sample rate' }).selectOption('1024');
    await expect(page.getByText(/below the Nyquist frequency/)).toHaveCount(0);
    await expect(page.getByText('N = 2048 samples · Δf = fs / N = 0.5 Hz · Nyquist = 512 Hz')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await expect(page.getByTestId('waves-empty-state')).toBeVisible();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('combobox', { name: 'Sample rate' })).toHaveValue('512');
    await expect(page.getByRole('spinbutton', { name: 'Component 1 frequency' })).toHaveValue('6');

    // Run the default synthetic mixture: 6, 10, and 25 Hz with seeded noise at 512 Hz over 2 s.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('waves-metrics')).toBeVisible();
    await expect(page.getByTestId('waves-empty-state')).toHaveCount(0);
    await expect(page.getByTestId('waves-synthetic-label')).toHaveText(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
    await expect(page.getByText(/Synthetic signal generated: 1024 samples at 512 Hz over 2 s\. Dominant peak 10 Hz/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Spectral analysis results' })).toBeVisible();
    await expect(page.getByTestId('waves-metrics')).toContainText(/Dominant peak\s*10\s*Hz/);
    await expect(page.getByText('0.5 Hz / 256 Hz')).toBeVisible();

    // Time-domain plot, zoom presets, spectrum, peaks, PSD toggle, bands, and spectrogram all derive from the signal.
    await expect(page.getByTestId('waves-time-plot')).toBeVisible();
    expect(await page.getByTestId('waves-time-plot').locator('polyline').count()).toBeGreaterThan(0);
    await page.getByRole('group', { name: 'Time-axis zoom' }).getByRole('button', { name: '0.5 s' }).click();
    await expect(page.getByTestId('waves-time-plot')).toHaveAttribute('data-zoom-s', '0.5');
    await expect(page.getByTestId('waves-time-plot')).toHaveAttribute('aria-label', /from 0 to 0\.5 seconds/);
    await page.getByRole('group', { name: 'Time-axis zoom' }).getByRole('button', { name: 'Full' }).click();

    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-peak-frequency-hz', '10');
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute(
      'aria-label',
      /3 detected peaks: 6 hertz, 10 hertz, 25 hertz\./,
    );
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /Nyquist frequency 256 hertz/);
    const peaks = page.getByTestId('waves-peaks');
    await expect(peaks.getByRole('listitem')).toHaveCount(3);
    await expect(peaks).toContainText(/6 Hz · .* mV/);
    await expect(peaks).toContainText(/10 Hz · .* mV · dominant/);
    await expect(peaks).toContainText(/25 Hz · .* mV/);
    await page.getByRole('group', { name: 'Spectrum quantity' }).getByRole('button', { name: 'PSD (mV²/Hz)' }).click();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-mode', 'psd');
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute(
      'aria-label',
      /power spectral density in millivolts squared per hertz/,
    );
    await page.getByRole('group', { name: 'Spectrum quantity' }).getByRole('button', { name: 'Amplitude (mV)' }).click();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-mode', 'amplitude');

    await expect(page.getByTestId('waves-band-table')).toContainText('Alpha');
    await expect(page.getByTestId('waves-band-table')).toContainText('8–13');
    await expect(page.getByTestId('waves-band-table')).toContainText('100%');

    // In Chromium the spectrogram renders on a real canvas computed from the STFT.
    await expect(page.getByTestId('waves-spectrogram-canvas')).toBeVisible();
    await expect(page.getByTestId('waves-spectrogram-canvas')).toHaveAttribute('aria-label', /13 frames/);

    await expect(page.getByText('Seeded', { exact: true })).toBeVisible();
    await expect(page.getByText('waves-synthetic-spectrum · v1.0.0').first()).toBeVisible();
    await expect(page.getByText('σ 0.15 mV · seed 7 · mulberry32 + Box–Muller (2 draws/sample)')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry')).toContainText('peak 10 Hz');

    // Sample-rate change: sampling preview updates, plots go stale, and Run recomputes Δf, Nyquist, and bins.
    await page.getByRole('combobox', { name: 'Sample rate' }).selectOption('256');
    await expect(page.getByText('N = 512 samples · Δf = fs / N = 0.5 Hz · Nyquist = 128 Hz')).toBeVisible();
    await expect(page.getByText(/Outdated plots: these figures were computed with the previous configuration/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Previous signal analysis' })).toBeVisible();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /over 0 to 256 hertz/);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByText(/Synthetic signal generated: 512 samples at 256 Hz over 2 s\. Dominant peak 10 Hz/)).toBeVisible();
    await expect(page.getByText('0.5 Hz / 128 Hz')).toBeVisible();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /over 0 to 128 hertz/);
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /Nyquist frequency 128 hertz/);
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-peak-frequency-hz', '10');
    await expect(page.getByTestId('waves-spectrogram-canvas')).toHaveAttribute('aria-label', /13 frames/);
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    // Component change: moving component 2 to 20 Hz changes the computed peaks after Run.
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await page.getByRole('spinbutton', { name: 'Component 2 frequency' }).fill('20');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-peak-frequency-hz', '20');
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute(
      'aria-label',
      /3 detected peaks: 6 hertz, 20 hertz, 25 hertz\./,
    );
    await expect(page.getByTestId('waves-peaks')).toContainText(/20 Hz · .* dominant/);
    await expect(page.getByTestId('waves-peaks')).not.toContainText('10 Hz');
    await expect(page.getByTestId('history-entry')).toHaveCount(3);

    // History persists across reload; reopening the oldest run restores 512 Hz, 10 Hz component, seed 7, and results.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }),
    ).toBeVisible();
    await expect(page.getByTestId('waves-synthetic-label')).toBeVisible();
    await expect(page.getByTestId('waves-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(3);
    await page.getByTestId('history-entry').nth(2).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByText(/recomputation with seed 7 matches the stored record/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reopened signal analysis' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Sample rate' })).toHaveValue('512');
    await expect(page.getByRole('spinbutton', { name: 'Component 2 frequency' })).toHaveValue('10');
    await expect(page.getByRole('spinbutton', { name: 'Noise seed' })).toHaveValue('7');
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('data-peak-frequency-hz', '10');
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /3 detected peaks: 6 hertz, 10 hertz, 25 hertz\./);
    await expect(page.getByTestId('waves-spectrogram-canvas')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(3);

    // Band-pass 8–13 Hz actually modifies the analysed signal and its spectrum.
    await page.getByRole('button', { name: 'Band-pass', exact: true }).click();
    await expect(page.getByRole('spinbutton', { name: 'Lower cutoff' })).toHaveValue('8');
    await expect(page.getByRole('spinbutton', { name: 'Upper cutoff' })).toHaveValue('13');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Spectral analysis results' })).toBeVisible();
    await expect(page.getByTestId('waves-spectrum-plot')).toHaveAttribute('aria-label', /1 detected peak: 10 hertz\./);
    await expect(page.getByTestId('waves-peaks').getByRole('listitem')).toHaveCount(1);
    await expect(page.getByTestId('waves-peaks')).toContainText(/10 Hz · .* dominant/);
    await expect(page.getByTestId('waves-time-plot')).toHaveAttribute('aria-label', /Analysed signal after filtering/);
    expect(await page.getByTestId('waves-time-plot').locator('polyline').count()).toBe(2);
    await expect(page.getByText('Band-pass 8–13 Hz · zero-phase', { exact: true })).toBeVisible();
    await expect(page.getByText('Band-pass 8–13 Hz · zero-phase raised-cosine edges (1 Hz half-width) · circular')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(4);
    await expect(page.getByTestId('waves-synthetic-label')).toHaveText(
      'Synthetic signal · Educational model · Not clinical EEG',
    );

    // Theme control still works on the workspace.
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    expect(errors).toEqual([]);
  });

  test('10. NEUROSYNTH runs the feedforward, spiking, and rate-versus-timing experiments with validation, persistence, and reopening', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurosynth');

    // Artificial feedforward network: honest empty state and defaults.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' }),
    ).toBeVisible();
    await expect(page.getByText('Available · M3')).toBeVisible();
    await expect(page.getByTestId('artificial-empty-state')).toBeVisible();
    await expect(page.getByTestId('artificial-loss-plot')).toHaveCount(0);
    await expect(page.getByRole('spinbutton', { name: 'Input units' })).toHaveValue('2');
    await expect(page.getByRole('spinbutton', { name: 'Epochs' })).toHaveValue('800');
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();

    // Invalid dimensions block training; switching to a compatible dataset resolves it.
    await page.getByRole('spinbutton', { name: 'Input units' }).fill('3');
    await expect(
      page.getByText('The XOR dataset needs 2 inputs and 1 output. Use two-cluster for other dimensions.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Two clusters' }).click();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Input units' })).toHaveValue('2');
    await expect(page.getByRole('button', { name: 'XOR' })).toHaveAttribute('aria-pressed', 'true');

    // Train the default 2→4→1 tanh network on XOR for 800 epochs.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('artificial-metrics')).toBeVisible();
    await expect(
      page.getByText(/Training complete: loss .+ over 800 epochs; \d of 4 samples classified correctly\./),
    ).toBeVisible();
    await expect(page.getByTestId('artificial-loss-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('artificial-boundary-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('artificial-predictions').getByRole('listitem')).toHaveCount(4);
    await expect(
      page.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // History persists across reload; Reopen retrains from the stored record and matches the summary.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' }),
    ).toBeVisible();
    await expect(page.getByTestId('artificial-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await page.getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('heading', { name: 'Reopened training run' })).toBeVisible();
    await expect(page.getByText('Reopened · matches record')).toBeVisible();
    await expect(
      page.getByText(/retraining with initialisation seed 7 matches the stored record/),
    ).toBeVisible();
    await expect(page.getByTestId('artificial-loss-plot')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // Spiking network: deterministic regular input at 40/80/120 Hz through the LIF engine.
    await page.getByRole('button', { name: 'Spiking network' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Spiking Network' })).toBeVisible();
    await expect(page.getByTestId('spiking-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(0);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(
      page.getByText(/Spiking network complete: 8 \/ 16 \/ 24 input spikes drove output 1 to 14 spikes/),
    ).toBeVisible();
    await expect(page.getByTestId('spiking-raster-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('spiking-membrane-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('spiking-weight-table').getByRole('row')).toHaveCount(3);
    await expect(page.getByText('Deterministic · seed field unused')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);

    // Poisson input is seeded: the old plots go stale, Run adds a second record.
    await page.getByRole('button', { name: 'Poisson' }).click();
    await expect(page.getByText('Seeded Poisson input')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Previous network run' })).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(
      page.getByText(/Spiking network complete: 9 \/ 19 \/ 27 input spikes drove output 1 to 15 spikes/),
    ).toBeVisible();
    await expect(page.getByTestId('spiking-raster-plot')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    // Invalid weight blocks Run; Restore defaults clears the error.
    await page.getByRole('spinbutton', { name: 'Weight input 3 → output 2' }).fill('12');
    await expect(
      page.getByText('1 validation error — fix the highlighted fields to enable Run.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();

    // Rate versus timing: equal whole-window rates, different spike timing, window dependence.
    await page.getByRole('button', { name: 'Rate vs timing' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Rate Coding vs Spike Timing' })).toBeVisible();
    await expect(page.getByTestId('rate-timing-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(0);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(
      page.getByText(
        'Window 0–400 ms: both trains have 8 spikes and the same rate (20 Hz), but different spike timing.',
      ),
    ).toBeVisible();
    await expect(page.getByTestId('rate-timing-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('rate-window-sweep').getByRole('row')).toHaveCount(6);

    await page.getByRole('spinbutton', { name: 'Window length' }).fill('100');
    await expect(page.getByRole('heading', { name: 'Previous window analysis' })).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(
      page.getByText(
        'Window 0–100 ms: regular 2 spikes (20 Hz) vs bursty 4 spikes (40 Hz). The whole-window rates remain 20 Hz for both.',
      ),
    ).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    // An observation window that ends after 400 ms is rejected.
    await page.getByRole('spinbutton', { name: 'Window start' }).fill('390');
    await expect(page.getByText('The observation window must end at or before 400 ms.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();

    expect(errors).toEqual([]);
  });

  test('11. COGNITION runs a single trial and a multi-trial experiment, excludes timeouts, persists history, reopens, and switches themes', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/cognition');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Drift Diffusion Decision Model' }),
    ).toBeVisible();
    await expect(page.getByText('Available · M3')).toBeVisible();
    await expect(page.getByText('Seeded Gaussian noise')).toBeVisible();
    await expect(page.getByTestId('cognition-empty-state')).toBeVisible();
    await expect(page.getByTestId('ddm-trajectory-plot')).toHaveCount(0);
    await expect(page.getByRole('spinbutton', { name: 'Drift rate' })).toHaveValue('1.2');
    await expect(page.getByRole('spinbutton', { name: 'Random seed' })).toHaveValue('42');

    // Starting point outside (0.05, 0.95) disables both run actions and explains why.
    await page.getByRole('spinbutton', { name: 'Starting point' }).fill('0.96');
    await expect(
      page.getByText('Starting point must lie between 0.05 and 0.95 so it stays strictly inside the boundaries.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run single trial' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Run N trials' })).toBeDisabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Starting point' })).toHaveValue('0.5');
    await expect(page.getByRole('button', { name: 'Run single trial' })).toBeEnabled();

    // Single trial: one seeded trajectory, decision time, non-decision time, reaction time.
    await page.getByRole('button', { name: 'Run single trial' }).click();
    await expect(page.getByTestId('ddm-single-metrics')).toBeVisible();
    await expect(
      page.getByText(
        /Single trial complete: upper decision at 1256 ms decision time; reaction time 1506 ms \(non-decision time 250 ms\)\. No other trial was simulated\./,
      ),
    ).toBeVisible();
    await expect(page.getByTestId('ddm-trajectory-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('ddm-trajectory-plot')).toContainText('DT 1256 ms · non-decision 250 ms → RT 1506 ms');
    await expect(page.getByTestId('ddm-distribution-plot')).toHaveCount(0);
    await expect(page.getByTestId('ddm-trial-table')).toHaveCount(0);
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry')).toContainText('Single trial · v +1.2 · a 1.2 · z 0.5');
    await expect(page.getByTestId('history-entry')).toContainText('Upper · RT 1506 ms');

    // Multi-trial experiment: 100 seeded trials; timeouts are counted but excluded from time statistics.
    await page.getByRole('button', { name: 'Run N trials' }).click();
    await expect(page.getByTestId('ddm-multi-metrics')).toBeVisible();
    await expect(
      page.getByText(
        /Multi-trial experiment complete: 100 trials · upper 81, lower 17, timeouts 2 \(2%\)\. Time statistics use the 98 completed trials only\./,
      ),
    ).toBeVisible();
    await expect(page.getByTestId('ddm-single-metrics')).toHaveCount(0);
    await expect(page.getByText('population: 98 of 100 trials reaching a boundary')).toBeVisible();
    await expect(page.getByTestId('ddm-time-stats')).toContainText('Mean decision time');
    await expect(page.getByTestId('ddm-time-stats')).toContainText('Mean reaction time');
    await expect(page.getByTestId('ddm-distribution-plot')).toHaveAttribute('role', 'img');
    const trialTable = page.getByTestId('ddm-trial-table');
    await expect(trialTable.getByRole('row')).toHaveCount(101);
    await expect(trialTable.getByText('Timeout', { exact: true })).toHaveCount(2);
    await expect(page.getByText('2 runs stored locally · newest first · up to 12 kept per model · 36 total')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await expect(page.getByTestId('history-entry').nth(0)).toContainText(
      '100 trials · v +1.2 ev/s · σ 1.5 · a 1.2 · z 0.5 · ter 250 ms',
    );

    // History persists across reload; reopening the single-trial record recomputes it with seed 42.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Drift Diffusion Decision Model' }),
    ).toBeVisible();
    await expect(page.getByTestId('cognition-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await page.getByTestId('history-entry').nth(1).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('heading', { name: 'Reopened single-trial run' })).toBeVisible();
    await expect(page.getByText('Reopened · matches record')).toBeVisible();
    await expect(
      page.getByText(/recomputation with seed 42 matches the stored record \(single trial\)\./),
    ).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Trials' })).toHaveValue('1');
    await expect(page.getByTestId('ddm-single-metrics')).toContainText('Trial 1 choiceUpper');
    await expect(page.getByTestId('ddm-trajectory-plot')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    // Theme control works inside the laboratory.
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    expect(errors).toEqual([]);
  });

  test('12. lazy chunks: NEUROGENESIS opens without loading NEUROSYNTH or COGNITION implementation code', async ({
    page,
  }) => {
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));

    await page.goto('/labs/neurogenesis');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();

    // Shared parameter validators are allowed (history persistence validates every model's
    // parameters); NEUROSYNTH and COGNITION simulation implementations must not be loaded.
    // Logical IDs work with both Vite development URLs and hashed production chunks.
    const neurogenesisLabs = loadedLaboratories(requested);
    expect(neurogenesisLabs).toContain('neurogenesis');
    expect(neurogenesisLabs).not.toContain('neurosynth');
    expect(neurogenesisLabs).not.toContain('cognition');
    const neurogenesisEngines = loadedEngineModules(requested);
    expect(neurogenesisEngines).not.toContain('artificial');
    expect(neurogenesisEngines).not.toContain('spiking');
    expect(neurogenesisEngines).not.toContain('rate-coding');
    expect(neurogenesisEngines).not.toContain('ddm');

    // Opening NEUROSYNTH loads its own workspace chunk and still not the COGNITION chunk.
    requested.length = 0;
    await page.goto('/labs/neurosynth');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' }),
    ).toBeVisible();
    const neurosynthLabs = loadedLaboratories(requested);
    expect(neurosynthLabs).toContain('neurosynth');
    expect(neurosynthLabs).not.toContain('cognition');
    expect(loadedEngineModules(requested)).not.toContain('ddm');

    // Opening NEUROPATH loads only its workspace; M4 laboratories do not preload each other.
    requested.length = 0;
    await page.goto('/labs/neuropath');
    await expect(page.getByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' })).toBeVisible();
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(page.getByTestId('bg-activity-plot')).toBeVisible();
    const neuropathLabs = loadedLaboratories(requested);
    expect(neuropathLabs).toContain('neuropath');
    expect(neuropathLabs).not.toContain('neuroscape');
    expect(neuropathLabs).not.toContain('neurochem');
    expect(neuropathLabs).not.toContain('neurosynth');
    expect(requestedThreeDimensionalAssets(requested)).toBe(false);

    // Opening NEUROCHEM loads only its workspace and never the NEUROSCAPE 3D viewer.
    requested.length = 0;
    await page.goto('/labs/neurochem');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Synaptic Release & Receptor Occupancy' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(page.getByTestId('nc-overview-plot')).toBeVisible();
    const neurochemLabs = loadedLaboratories(requested);
    expect(neurochemLabs).toContain('neurochem');
    expect(neurochemLabs).not.toContain('neuroscape');
    expect(neurochemLabs).not.toContain('neuropath');
    expect(neurochemLabs).not.toContain('neurosynth');
    expect(requestedThreeDimensionalAssets(requested)).toBe(false);

    // Opening NEUROSCAPE loads its explorer chunk; the 3D viewer chunk (and Three.js) loads only with WebGL.
    requested.length = 0;
    await page.goto('/labs/neuroscape');
    await expect(page.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' })).toBeVisible();
    await expect(
      page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first(),
    ).toBeVisible({ timeout: 15_000 });
    const neuroscapeLabs = loadedLaboratories(requested);
    expect(neuroscapeLabs).toContain('neuroscape');
    expect(neuroscapeLabs).not.toContain('neuropath');
    expect(neuroscapeLabs).not.toContain('neurochem');
    expect(neuroscapeLabs).not.toContain('neurosynth');
    if ((await page.getByTestId('ns-3d-viewer').count()) > 0) {
      expect(requestedModuleNamed(requested, 'BrainViewer3D')).toBe(true);
      expect(requestedThreeDimensionalAssets(requested)).toBe(true);
    } else {
      await expect(page.getByTestId('ns-3d-fallback')).toBeVisible();
    }
  });

  test('13. NEUROPATH runs the reduced basal ganglia circuit, compares runs, and reopens history after reload', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neuropath');

    await expect(page.getByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' })).toBeVisible();
    await expect(page.getByText('Available · M4')).toBeVisible();
    await expect(page.getByText('Deterministic rate model')).toBeVisible();
    await expect(page.getByTestId('neuropath-empty-state')).toBeVisible();
    await expect(page.getByTestId('bg-activity-plot')).toHaveCount(0);
    await expect(page.getByTestId('bg-circuit-diagram')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();
    await expect(page.getByTestId('history-entry')).toHaveCount(0);
    await expect(page.getByText(/not a model of Parkinson's disease/).first()).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Cortical input' })).toHaveValue('1');
    await expect(page.getByRole('combobox', { name: 'Selected population' })).toHaveValue('output');

    // Invalid input disables Run and explains the problem; Restore defaults recovers.
    await page.getByRole('spinbutton', { name: 'Cortical input' }).fill('2.5');
    await expect(
      page.getByText('Fix the highlighted configuration issues to enable runs.').first(),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    await expect(page.getByRole('spinbutton', { name: 'Cortical input' })).toHaveValue('1');

    // Run the baseline circuit: seven populations, effective-weight diagram, metrics table, and record.
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(
      page.getByText(/Simulation complete \(Baseline\): at 1000 ms, GPi\/SNr output is [0-9.]+ a\.u\. and thalamus is [0-9.]+ a\.u\./),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulation results' })).toBeVisible();
    await expect(page.getByTestId('bg-activity-plot')).toHaveAttribute('role', 'img');
    expect(await page.locator('[data-testid^="bg-series-"]').count()).toBe(7);
    await expect(page.getByTestId('bg-circuit-diagram').locator('[data-testid^="bg-node-"]')).toHaveCount(7);
    await expect(page.getByTestId('bg-circuit-diagram').locator('[data-testid^="bg-edge-"]')).toHaveCount(11);
    await expect(page.getByTestId('neuropath-summary-metrics')).toBeVisible();
    await expect(page.getByTestId('neuropath-population-table').locator('tbody tr')).toHaveCount(7);
    await expect(page.getByTestId('neuropath-population-table')).toContainText('Thalamus');
    await expect(page.getByTestId('bg-legend-cortex')).toHaveCount(1);
    await expect(page.getByTestId('bg-legend-output')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry')).toContainText('BG circuit · u 1 · d 1');
    await expect(
      page.getByText('1 run stored locally · newest first · up to 12 kept per model · 36 total'),
    ).toBeVisible();

    // Select a population from the plot legend: the selector, plots, and diagram follow.
    await page.getByTestId('bg-legend-thalamus').click();
    await expect(page.getByRole('combobox', { name: 'Selected population' })).toHaveValue('thalamus');
    await expect(page.getByTestId('bg-legend-thalamus')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('bg-selected-plot')).toHaveAttribute('aria-label', /^Thalamus activity over time\./);

    // Reduced-dopamine preset: old result marked outdated until re-run; second history entry appears.
    await page.getByTestId('bg-preset-reduced-dopamine').click();
    await expect(page.getByRole('heading', { name: 'Previous simulation' })).toBeVisible();
    await expect(page.getByText(/Preset applied: Reduced dopamine modulation\. The displayed result is outdated/)).toBeVisible();
    await expect(page.getByTestId('bg-dopamine-factors')).toContainText('direct ×0.35 · indirect ×1.325');
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(page.getByText(/Simulation complete \(Reduced dopamine modulation\)/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulation results' })).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await expect(page.getByTestId('history-entry').nth(0)).toContainText('d 0.35');

    // Compare newest (reduced dopamine) with oldest (baseline).
    const entries = page.getByTestId('history-entry');
    await entries.nth(0).getByRole('button', { name: 'Compare' }).click();
    await entries.nth(1).getByRole('button', { name: 'Compare' }).click();
    const comparison = page.getByTestId('history-comparison');
    await expect(comparison).toBeVisible();
    await expect(comparison).toContainText('GPi/SNr output final (a.u.)');
    const differenceRow = comparison.locator('tr', { hasText: 'Effective dopamine modulation d' });
    await expect(differenceRow).toContainText('0.35');
    await expect(differenceRow).toContainText('1');

    // Reopen the older baseline run: recomputation matches the stored record and restores parameters.
    await entries.nth(1).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('heading', { name: 'Reopened run' })).toBeVisible();
    await expect(page.getByText('Reopened · matches record')).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Effective dopamine modulation' })).toHaveValue('1');
    await expect(page.getByTestId('bg-selected-plot')).toHaveAttribute('aria-label', /^Thalamus activity over time\./);

    // History persists across reload; reopening the newest (reduced dopamine) run restores d = 0.35.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' })).toBeVisible();
    await expect(page.getByTestId('neuropath-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await page.getByTestId('history-entry').nth(0).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('heading', { name: 'Reopened run' })).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Effective dopamine modulation' })).toHaveValue('0.35');
    await expect(page.getByTestId('bg-preset-reduced-dopamine')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('bg-activity-plot')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);

    expect(errors).toEqual([]);
  });

  test('14. NEUROCHEM runs release–clearance–occupancy, compares runs, reopens after reload, and browses profiles and receptors', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurochem');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Synaptic Release & Receptor Occupancy' }),
    ).toBeVisible();
    await expect(page.getByText('Available · M4')).toBeVisible();
    await expect(page.getByText('Deterministic model')).toBeVisible();
    await expect(page.getByTestId('neurochem-empty-state')).toBeVisible();
    await expect(page.getByTestId('nc-overview-plot')).toHaveCount(0);
    await expect(page.getByTestId('nc-decay-plot')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();
    await expect(page.getByRole('spinbutton', { name: 'Release magnitude' })).toHaveValue('2');
    await expect(page.getByRole('spinbutton', { name: 'Release start' })).toHaveValue('100');
    await expect(page.getByRole('spinbutton', { name: 'Release duration' })).toHaveValue('50');
    await expect(page.getByRole('spinbutton', { name: 'Clearance rate' })).toHaveValue('2');
    await expect(page.getByRole('spinbutton', { name: 'Receptor K_d' })).toHaveValue('0.5');
    await expect(page.getByRole('spinbutton', { name: 'Time resolution' })).toHaveValue('1');
    await expect(page.getByRole('spinbutton', { name: 'Duration', exact: true })).toHaveValue('2000');
    await expect(page.getByTestId('history-entry')).toHaveCount(0);

    // A release pulse that runs past the simulated duration blocks Run; Restore defaults recovers.
    await page.getByRole('spinbutton', { name: 'Release start' }).fill('1950');
    await page.getByRole('spinbutton', { name: 'Release duration' }).fill('500');
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeDisabled();
    await expect(
      page.getByText('Fix the highlighted configuration issues to enable runs.').first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(page.getByRole('button', { name: 'Run simulation' })).toBeEnabled();
    await expect(page.getByRole('spinbutton', { name: 'Release start' })).toHaveValue('100');

    // Baseline run: peak 0.09516 a.u. at 150 ms, occupancy 15.99%, half-recovery 497 ms.
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(
      page.getByText(
        /Simulation complete \(Baseline\): peak concentration 0\.09516 a\.u\. at 150 ms, peak occupancy 15\.99%, half-recovery 497 ms\. Deterministic run, 2000 steps recorded to local history\./,
      ),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulation results' })).toBeVisible();
    const metrics = page.getByTestId('neurochem-summary-metrics');
    await expect(metrics).toContainText('Peak concentration');
    await expect(metrics).toContainText('0.09516');
    await expect(metrics).toContainText('15.99');
    await expect(metrics).toContainText('150');
    await expect(metrics).toContainText('497');
    await expect(page.getByTestId('nc-overview-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('nc-release-panel')).toBeVisible();
    await expect(page.getByTestId('nc-concentration-panel')).toBeVisible();
    await expect(page.getByTestId('nc-occupancy-panel')).toBeVisible();
    await expect(page.getByTestId('nc-decay-plot')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('neurochem-derived')).toContainText('100–150 ms (width 50 ms)');
    await expect(
      page.getByText(/All concentration values are in arbitrary model units \(a\.u\.\), not measured values\./).first(),
    ).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(1);
    await expect(page.getByTestId('history-entry')).toContainText('peak 0.0952 a.u. · θmax');
    await expect(page.getByTestId('history-entry')).toContainText('k_c 2 /s');

    // Fast clearance preset: lower peak, earlier half-recovery; compare with baseline.
    await page.getByTestId('nc-preset-fast-clearance').click();
    await expect(page.getByRole('heading', { name: 'Previous simulation' })).toBeVisible();
    await expect(page.getByText(/Preset applied: Fast clearance\. The displayed result is outdated/)).toBeVisible();
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(page.getByText(/Simulation complete \(Fast clearance\)/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulation results' })).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await expect(page.getByTestId('history-entry').nth(0)).toContainText('k_c 6 /s');
    const entries = page.getByTestId('history-entry');
    await entries.nth(0).getByRole('button', { name: 'Compare' }).click();
    await entries.nth(1).getByRole('button', { name: 'Compare' }).click();
    const comparison = page.getByTestId('history-comparison');
    await expect(comparison).toBeVisible();
    await expect(comparison).toContainText('Peak concentration (a.u.)');
    await expect(comparison).toContainText('Half-recovery (ms)');
    const differenceRow = comparison.locator('tr', { hasText: 'Clearance rate k_c (1/s)' });
    await expect(differenceRow).toContainText('6');
    await expect(differenceRow).toContainText('2');

    // Zero release: concentration stays zero and half-recovery is undefined.
    await page.getByRole('spinbutton', { name: 'Release magnitude' }).fill('0');
    await page.getByRole('button', { name: 'Run simulation' }).click();
    await expect(page.getByText('No release: concentration stays zero')).toBeVisible();
    await expect(page.getByText('Half-recovery not reached')).toBeVisible();
    await expect(page.getByTestId('nc-decay-plot')).toHaveAttribute('aria-label', /Concentration is zero throughout because release magnitude is zero/);
    await expect(page.getByTestId('history-entry')).toHaveCount(3);
    await expect(page.getByTestId('history-entry').nth(0)).toContainText('R 0 a.u./s');

    // History persists across reload; reopening the oldest (baseline) run restores R = 2 and k_c = 2.
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Synaptic Release & Receptor Occupancy' }),
    ).toBeVisible();
    await expect(page.getByTestId('neurochem-empty-state')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(3);
    await page.getByTestId('history-entry').nth(2).getByRole('button', { name: /Reopen run/ }).click();
    await expect(page.getByRole('heading', { name: 'Reopened run' })).toBeVisible();
    await expect(page.getByText('Reopened · matches record')).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Release magnitude' })).toHaveValue('2');
    await expect(page.getByRole('spinbutton', { name: 'Clearance rate' })).toHaveValue('2');
    await expect(page.getByText('Half-recovery 497 ms', { exact: true })).toBeVisible();
    await expect(page.getByTestId('nc-preset-baseline')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('history-entry')).toHaveCount(3);

    // Neurotransmitter profiles: six tabs, referenced content, cautious nuance.
    await page.getByRole('tab', { name: 'Neurotransmitter profiles' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Neurotransmitter Profiles' })).toBeVisible();
    await expect(page.getByTestId('nc-profile-name')).toHaveText('Dopamine');
    await expect(page.getByTestId('nc-profile-tab-gaba')).toHaveCount(1);
    await expect(page.locator('[data-testid^="nc-profile-tab-"]')).toHaveCount(6);
    await expect(page.getByTestId('nc-profile-panel')).toContainText('Synthesis');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('Clearance');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('not simply a "pleasure chemical"');
    await page.getByTestId('nc-profile-tab-gaba').click();
    await expect(page.getByTestId('nc-profile-name')).toHaveText('GABA');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('GABAA');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('GABAB');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('developing');
    await page.getByTestId('nc-profile-tab-serotonin').click();
    await expect(page.getByTestId('nc-profile-name')).toHaveText('Serotonin');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('5-HT3');
    await expect(page.getByTestId('nc-profile-panel')).toContainText('SSRIs');

    // Receptors & signalling: ionotropic vs metabotropic cards and the labelled schematic.
    await page.getByRole('tab', { name: 'Receptors & signalling' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Receptors & Signalling' })).toBeVisible();
    await expect(page.getByTestId('nc-receptor-mode-ionotropic')).toContainText('Ionotropic receptors');
    await expect(page.getByTestId('nc-receptor-mode-ionotropic')).toContainText('ligand-gated ion channel');
    await expect(page.getByTestId('nc-receptor-mode-metabotropic')).toContainText('Metabotropic receptors');
    await expect(page.getByTestId('nc-receptor-mode-metabotropic')).toContainText('G-protein-coupled receptor');
    await expect(page.getByTestId('nc-receptor-schematic')).toHaveAttribute('role', 'img');
    await expect(page.getByTestId('nc-receptor-schematic')).toHaveAttribute(
      'aria-label',
      /ionotropic receptor and a metabotropic receptor in a cell membrane/,
    );

    // Back to the model: history is intact and the theme control works inside the laboratory.
    await page.getByRole('tab', { name: 'Transmission model' }).click();
    await expect(page.getByTestId('history-entry')).toHaveCount(3);
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    expect(errors).toEqual([]);
  });

  test('15. NEUROSCAPE explores regions, search, guided paths, connections, and camera controls without recording history', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neuroscape');

    await expect(page.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' })).toBeVisible();
    await expect(page.getByText('Available · M4')).toBeVisible();
    await expect(page.getByText('Atlas explorer · not a simulation')).toBeVisible();
    await expect(page.getByText('10 regions · 18 connections')).toBeVisible();
    await expect(page.getByText(/NEUROSCAPE is a simplified educational schematic\./)).toBeVisible();
    await expect(page.getByText(/must not be used for diagnosis, surgery, or any clinical decision/).first()).toBeVisible();
    await expect(
      page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first(),
    ).toBeVisible({ timeout: 15_000 });
    // NEUROSCAPE is an explorer, not a simulation: no Run action and no experiment history.
    await expect(page.getByRole('button', { name: /^Run\b/ })).toHaveCount(0);
    await expect(page.getByTestId('history-entry')).toHaveCount(0);

    // Region navigator: all ten regions, default frontal lobe.
    await expect(page.getByTestId('ns-region-list').getByRole('button')).toHaveCount(10);
    await expect(page.getByRole('searchbox', { name: 'Search regions' })).toBeVisible();
    await expect(page.getByTestId('ns-region-name')).toHaveText('Frontal lobe');
    await expect(page.getByTestId('ns-region-detail')).toContainText('Anatomical nuance & limits');
    await expect(page.getByTestId('ns-region-detail').getByRole('heading', { name: 'References' })).toBeVisible();

    // Select a region from the non-3D navigator.
    await page.getByTestId('ns-region-option-hippocampus').click();
    await expect(page.getByTestId('ns-region-option-hippocampus')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('ns-region-name')).toHaveText('Hippocampus');
    await expect(page.getByTestId('ns-region-detail')).toContainText('not a single "memory centre"');

    // Search + group filter; unmatched search gives honest feedback and resets cleanly.
    await page.getByRole('searchbox', { name: 'Search regions' }).fill('memory');
    await expect(page.getByTestId('ns-region-option-hippocampus')).toBeVisible();
    await expect(page.getByTestId('ns-region-option-amygdala')).toBeVisible();
    await expect(page.getByTestId('ns-region-option-occipital')).toHaveCount(0);
    await page.getByTestId('ns-group-filter-cerebral-cortex').click();
    await page.getByRole('searchbox', { name: 'Search regions' }).fill('zzzz-no-region');
    await expect(page.getByTestId('ns-empty-filter')).toBeVisible();
    await expect(page.getByTestId('ns-empty-filter')).toContainText('No regions match');
    await page.getByTestId('ns-empty-filter').getByRole('button', { name: 'Reset filters' }).click();
    await expect(page.getByRole('searchbox', { name: 'Search regions' })).toHaveValue('');
    await expect(page.getByTestId('ns-region-list').getByRole('button')).toHaveCount(10);
    await page.getByTestId('ns-group-filter-subcortical').click();
    await expect(page.getByTestId('ns-region-list').getByRole('button')).toHaveCount(4);
    await page.getByTestId('ns-group-filter-all').click();

    // Guided path: highlights regions and connections; selecting a path connection ends path mode.
    await page.getByTestId('ns-path-option-basal-ganglia-loop').click();
    const activePath = page.getByTestId('ns-active-path');
    await expect(activePath).toBeVisible();
    await expect(activePath).toContainText('Cortico–basal ganglia–thalamo–cortical loop');
    await expect(activePath).toContainText('does not resolve them');
    await activePath.getByRole('button', { name: 'Basal ganglia', exact: true }).click();
    await expect(page.getByTestId('ns-region-name')).toHaveText('Basal ganglia');
    await expect(page.getByTestId('ns-region-detail')).toContainText('teaching simplifications');
    await activePath.getByRole('button', { name: 'Frontal lobe → basal ganglia' }).click();
    await expect(page.getByTestId('ns-active-path')).toHaveCount(0);
    await expect(page.getByTestId('ns-selected-connection')).toContainText('Frontal lobe → basal ganglia');
    await expect(page.getByTestId('ns-selected-connection')).toContainText('Anatomical connection');
    await page.getByTestId('ns-path-option-amygdala-network').click();
    await expect(page.getByTestId('ns-active-path')).toBeVisible();
    await page.getByRole('button', { name: 'Clear guided path' }).click();
    await expect(page.getByTestId('ns-active-path')).toHaveCount(0);

    // Connection list with explicit types: anatomical, educational pathway, and functional association.
    const list = page.getByTestId('ns-connections-list');
    await expect(list.locator('[data-testid^="ns-connection-item-"]')).toHaveCount(18);
    await expect(list).toContainText('Anatomical connection');
    await expect(list).toContainText('Simplified educational pathway');
    await expect(list).toContainText('Functional association');
    await list.getByRole('button', { name: /Amygdala ↔ hippocampus/ }).click();
    await expect(page.getByTestId('ns-selected-connection')).toContainText('Anatomical connection');
    await list.getByRole('button', { name: /Hippocampus · parietal lobe/ }).click();
    await expect(page.getByTestId('ns-selected-connection')).toContainText('Functional association');
    await expect(page.getByTestId('ns-selected-connection')).toContainText('not a direct anatomical connection');

    // 3D viewer controls (when WebGL is available): zoom and Reset view.
    if ((await page.getByTestId('ns-3d-viewer').count()) > 0) {
      await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await page.getByRole('button', { name: 'Zoom out' }).click();
      await page.getByTestId('ns-camera-reset').click();
      await expect(page.getByTestId('ns-camera-reset')).toBeVisible();
    } else {
      await expect(page.getByTestId('ns-3d-fallback')).toContainText('works without 3D');
    }

    // Theme control works on the explorer, and exploring never creates history entries.
    await page.getByRole('button', { name: 'Dark theme' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Light theme' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByTestId('history-entry')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});

test.describe('NEUROVERSE smoke · mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('8. mobile navigation, dock, theme, and the LIF workspace stay inside a phone viewport', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/');

    // The landing page must not scroll sideways on a phone.
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden();

    // Push-over menu.
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: '01 Laboratories' }).click();
    await expect(page).toHaveURL(/\/laboratories$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ten laboratories.');
    await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Workspace bottom dock.
    await page.goto('/labs/neurogenesis');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
    ).toBeVisible();
    const dock = page.getByRole('navigation', { name: 'Workspace mobile' });
    await expect(dock).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Run the simulation on a phone: plots stay inside their scroll frames.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    const labsButton = dock.getByRole('button', { name: 'Laboratories' });
    await expect(labsButton).toHaveAttribute('aria-expanded', 'false');
    await labsButton.click();
    await expect(labsButton).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator('#mobile-lab-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('link')).toHaveCount(10);
    await expect(panel.getByText('Laboratories · 10')).toBeVisible();

    await panel.getByRole('link', { name: /NEUROSCAPE/ }).click();
    await expect(page).toHaveURL(/\/labs\/neuroscape$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' })).toBeVisible();
    await expect(page.locator('#mobile-lab-panel')).toHaveCount(0);
    await expect(
      page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first(),
    ).toBeVisible({ timeout: 15_000 });
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Theme cycle from the dock.
    await dock.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(dock.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    expect(errors).toEqual([]);
  });

  test('10. MEMORA and WAVES stay inside a phone viewport on every run', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const heading = page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' });
    await gotoReady(page, '/labs/memora', heading, errors);
    const dock = page.getByRole('navigation', { name: 'Workspace mobile' });
    await expect(dock).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // STDP: on phones the pair updates use a compact stacked list; the wide table is desktop-only.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    const pairList = page.getByTestId('stdp-pair-list');
    await expect(pairList).toBeVisible();
    await expect(page.getByTestId('stdp-pair-item')).toHaveCount(9);
    const firstPair = page.getByTestId('stdp-pair-item').first();
    await expect(firstPair).toContainText('Pair 1 of 9');
    await expect(firstPair).toContainText('Pre → Post (ms)');
    await expect(firstPair).toContainText('Δt (ms)');
    await expect(firstPair).toContainText('Weight before → after');
    await expect(page.getByTestId('stdp-pair-table')).toBeHidden();
    await expect(page.getByTestId('stdp-metrics')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Associative memory tab.
    await page.getByRole('button', { name: 'Associative memory', exact: true }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Associative Memory: Hopfield Network' }),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('hopfield-verdict')).toContainText('Exact recall.');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Navigate to WAVES through the mobile dock's laboratory panel.
    await dock.getByRole('button', { name: 'Laboratories' }).click();
    const panel = page.locator('#mobile-lab-panel');
    await expect(panel).toBeVisible();
    await panel.getByRole('link', { name: /WAVES/ }).click();
    await expect(page).toHaveURL(/\/labs\/waves$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }),
    ).toBeVisible();
    await expect(page.getByTestId('waves-synthetic-label')).toHaveText(
      'Synthetic signal · Educational model · Not clinical EEG',
    );
    await expect(page.getByTestId('waves-empty-state')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // WAVES after Run: waveform, spectrum, band table, and spectrogram all stay inside the phone viewport.
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('waves-metrics')).toBeVisible();
    await expect(page.getByTestId('waves-time-plot')).toBeVisible();
    await expect(page.getByTestId('waves-spectrum-plot')).toBeVisible();
    await expect(page.getByTestId('waves-band-table')).toBeVisible();
    await expect(page.getByTestId('waves-spectrogram-canvas')).toBeVisible();
    await expect(page.getByTestId('waves-synthetic-label')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await expect(dock).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('11. NEUROSYNTH and COGNITION stay inside a phone viewport on every run', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/labs/neurosynth');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' }),
    ).toBeVisible();
    const dock = page.getByRole('navigation', { name: 'Workspace mobile' });
    await expect(dock).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('artificial-loss-plot')).toBeVisible();
    await expect(page.getByTestId('artificial-predictions').getByRole('listitem')).toHaveCount(4);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Spiking network' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Spiking Network' })).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('spiking-raster-plot')).toBeVisible();
    await expect(page.getByTestId('spiking-membrane-plot')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Rate vs timing' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Rate Coding vs Spike Timing' })).toBeVisible();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByTestId('rate-timing-plot')).toBeVisible();
    await expect(page.getByTestId('rate-window-sweep')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.goto('/labs/cognition');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Drift Diffusion Decision Model' }),
    ).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Run single trial' }).click();
    await expect(page.getByTestId('ddm-single-metrics')).toBeVisible();
    await expect(page.getByTestId('ddm-trajectory-plot')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Run N trials' }).click();
    await expect(page.getByTestId('ddm-multi-metrics')).toBeVisible();
    await expect(page.getByTestId('ddm-distribution-plot')).toBeVisible();
    await expect(page.getByTestId('ddm-trial-table')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await expect(dock).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('navigation readiness reloads once when the first document fails to boot', async ({ page }) => {
  let blocked = false;
  // Match the development entry module and the production-preview entry bundle.
  await page.route(/\/src\/main\.tsx|\/assets\/index-/, async (route) => {
    if (!blocked) {
      blocked = true;
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  const errors = collectConsoleErrors(page);
  const heading = page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' });
  const navigation = await gotoReady(page, '/labs/memora', heading, errors);
  expect(navigation.retried).toBe(true);
  expect(blocked).toBe(true);
  await expect(heading).toBeVisible();
  // Errors from the failed document must not leak into the recovered page's checks.
  expect(errors).toEqual([]);
});

// Responsive layout matrix: phones (360, 390, 430), tablet (768), and desktop (1280).
for (const width of [360, 390, 430, 768, 1280]) {
  test.describe(`NEUROVERSE smoke · responsive ${width}px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 800 : 900 } });

    test(`the eight scientific laboratories run without horizontal page overflow at ${width}px`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const assertNoOverflow = async (label: string) => {
        const overflow = await horizontalOverflow(page);
        expect(overflow, `${label} at ${width}px`).toBeLessThanOrEqual(1);
      };

      // NEUROGENESIS.
      await page.goto('/labs/neurogenesis');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Leaky Integrate-and-Fire Neuron' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();
      await assertNoOverflow('NEUROGENESIS results');

      // MEMORA: STDP pairs as a compact stacked list below 768px, full table at 768px and above.
      await page.goto('/labs/memora');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Spike-Timing-Dependent Plasticity' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByTestId('stdp-metrics')).toBeVisible();
      if (width < 768) {
        await expect(page.getByTestId('stdp-pair-list')).toBeVisible();
        await expect(page.getByTestId('stdp-pair-item')).toHaveCount(9);
        await expect(page.getByTestId('stdp-pair-table')).toBeHidden();
      } else {
        await expect(page.getByTestId('stdp-pair-table')).toBeVisible();
        await expect(page.getByTestId('stdp-pair-table').locator('tbody tr')).toHaveCount(9);
        await expect(page.getByTestId('stdp-pair-list')).toBeHidden();
      }
      await assertNoOverflow('MEMORA STDP results');

      // NEUROSYNTH: artificial network, spiking network, and rate-versus-timing sections.
      await page.goto('/labs/neurosynth');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' }),
      ).toBeVisible();
      await assertNoOverflow('NEUROSYNTH empty state');
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByTestId('artificial-loss-plot')).toBeVisible();
      await expect(page.getByTestId('artificial-boundary-plot')).toBeVisible();
      await assertNoOverflow('NEUROSYNTH artificial results');

      await page.getByRole('button', { name: 'Spiking network' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Spiking Network' })).toBeVisible();
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByTestId('spiking-raster-plot')).toBeVisible();
      await expect(page.getByTestId('spiking-membrane-plot')).toBeVisible();
      await assertNoOverflow('NEUROSYNTH spiking results');

      await page.getByRole('button', { name: 'Rate vs timing' }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Rate Coding vs Spike Timing' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByTestId('rate-timing-plot')).toBeVisible();
      await assertNoOverflow('NEUROSYNTH rate results');

      // COGNITION: multi-trial experiment with trajectory, distributions, and trial table.
      await page.goto('/labs/cognition');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Drift Diffusion Decision Model' }),
      ).toBeVisible();
      await assertNoOverflow('COGNITION empty state');
      await page.getByRole('button', { name: 'Run N trials' }).click();
      await expect(page.getByTestId('ddm-multi-metrics')).toBeVisible();
      await expect(page.getByTestId('ddm-distribution-plot')).toBeVisible();
      await expect(page.getByTestId('ddm-trial-table')).toBeVisible();
      await assertNoOverflow('COGNITION multi-trial results');

      // WAVES: waveform, spectrum, band table, and spectrogram.
      await page.goto('/labs/waves');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Run', exact: true }).click();
      await expect(page.getByTestId('waves-metrics')).toBeVisible();
      await expect(page.getByTestId('waves-spectrogram-canvas')).toBeVisible();
      await assertNoOverflow('WAVES results');

      // NEUROPATH: run the reduced basal ganglia circuit and show plots, diagram, and table.
      await page.goto('/labs/neuropath');
      await expect(page.getByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' })).toBeVisible();
      await assertNoOverflow('NEUROPATH empty state');
      await page.getByRole('button', { name: 'Run simulation' }).click();
      await expect(page.getByTestId('bg-activity-plot')).toBeVisible();
      await expect(page.getByTestId('bg-circuit-diagram')).toBeVisible();
      await expect(page.getByTestId('neuropath-population-table')).toBeVisible();
      await assertNoOverflow('NEUROPATH results');

      // NEUROSCAPE: explorer with non-3D navigator (and the 3D viewer when WebGL is available).
      await page.goto('/labs/neuroscape');
      await expect(page.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' })).toBeVisible();
      await expect(
        page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first(),
      ).toBeVisible({ timeout: 15_000 });
      await assertNoOverflow('NEUROSCAPE explorer');
      await page.getByTestId('ns-region-option-hippocampus').click();
      await expect(page.getByTestId('ns-region-name')).toHaveText('Hippocampus');
      await page.getByTestId('ns-path-option-visual-streams').click();
      await expect(page.getByTestId('ns-active-path')).toBeVisible();
      await assertNoOverflow('NEUROSCAPE guided path');

      // NEUROCHEM: run the release–clearance–occupancy model, then open profiles and receptor sections.
      await page.goto('/labs/neurochem');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Synaptic Release & Receptor Occupancy' }),
      ).toBeVisible();
      await assertNoOverflow('NEUROCHEM empty state');
      await page.getByRole('button', { name: 'Run simulation' }).click();
      await expect(page.getByTestId('nc-overview-plot')).toBeVisible();
      await expect(page.getByTestId('nc-decay-plot')).toBeVisible();
      await assertNoOverflow('NEUROCHEM results');
      await page.getByRole('tab', { name: 'Neurotransmitter profiles' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Neurotransmitter Profiles' })).toBeVisible();
      await expect(page.getByTestId('nc-profile-panel')).toBeVisible();
      await assertNoOverflow('NEUROCHEM profiles');
      await page.getByRole('tab', { name: 'Receptors & signalling' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Receptors & Signalling' })).toBeVisible();
      await expect(page.getByTestId('nc-receptor-schematic')).toBeVisible();
      await assertNoOverflow('NEUROCHEM receptors');

      expect(errors).toEqual([]);
    });
  });
}
