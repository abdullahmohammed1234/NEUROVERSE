import { expect, test, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const visibleWidth = window.visualViewport?.width ?? window.innerWidth;
    return Math.round(document.documentElement.scrollWidth - visibleWidth);
  });
}

test.describe('NEUROVERSE Phase 2 · research packages, sensitivity statistics, multichannel signals, circuit builder, atlas refinement', () => {
  test('Parameter Lab: runs a deterministic two-parameter grid and a seeded multi-replicate sweep with statistics, bands, and ranking', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await gotoReady(page, '/labs/discovery?tab=parameter', page.getByRole('heading', { level: 2, name: 'Parameter Lab' }), errors);
    const main = page.getByRole('main');

    // Deterministic LIF: no replicate control.
    await expect(main.getByTestId('sweep-replicates')).toHaveCount(0);

    // Two-parameter grid: 2 × 2 LIF cells run through the real adapter.
    await main.getByTestId('parameter-mode-2d').click();
    const panel = main.getByTestId('grid-sweep-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('grid-empty-state')).toBeVisible();
    await panel.getByLabel('Points on X axis').fill('2');
    await panel.getByLabel('Points on Y axis').fill('2');
    await expect(panel.getByText('Grid configuration is valid.')).toBeVisible();
    await panel.getByTestId('run-grid-sweep').click();
    const gridResults = panel.getByTestId('grid-results');
    await expect(gridResults).toBeVisible({ timeout: 20_000 });
    await expect(gridResults).toContainText('2 × 2 = 4 cells');
    await expect(gridResults).toContainText('4 completed · 0 failed');
    await expect(gridResults.getByTestId('grid-heatmap-firingRateHz')).toBeVisible();
    await expect(gridResults.getByTestId('grid-sensitivity-firingRateHz')).toBeVisible();
    await expect(gridResults.getByTestId('grid-cell-table').locator('tbody tr')).toHaveCount(4);
    await expect(gridResults.getByTestId('grid-interpretation')).toBeVisible();

    // One-dimensional seeded sweep with three replicates per point.
    await main.getByTestId('parameter-mode-1d').click();
    await main.locator('#sweep-model').selectOption('memora-hopfield');
    await main.getByLabel(/^Minimum/).fill('0.2');
    await main.getByLabel(/^Maximum/).fill('0.4');
    await main.getByLabel('Number of sweep points').fill('2');
    await expect(main.getByTestId('sweep-replicates')).toBeVisible();
    await main.getByTestId('sweep-replicates').fill('3');
    await expect(main.getByTestId('validation-errors')).toHaveCount(0);
    await main.getByTestId('run-sweep').click();
    const results = main.getByTestId('sweep-results');
    await expect(results).toBeVisible({ timeout: 30_000 });
    await expect(results).toContainText('2 completed · 0 failed');
    await expect(results.getByTestId('sweep-statistics')).toContainText('Sample SD');
    await expect(results.getByTestId('sweep-statistics')).toContainText('95% t-interval');
    expect(await results.locator('[data-testid^="sweep-band-"]').count()).toBeGreaterThan(0);
    await expect(results.getByTestId('sensitivity-ranking')).toBeVisible();
    await expect(results.getByTestId('sensitivity-rank-cueBitErrors')).toBeVisible();
    expect(await results.getByTestId('sensitivity-ranking').locator('tbody tr').count()).toBeGreaterThan(0);

    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Research packages: creates a package from a saved experiment, recomputes explicitly, and rejects a malformed import', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await gotoReady(page, '/labs/discovery', page.getByRole('button', { name: 'New experiment' }), errors);
    const main = page.getByRole('main');

    // Create and save a real LIF experiment in Studio.
    await main.getByRole('button', { name: 'New experiment' }).click();
    await main.getByLabel('Experiment title').fill('E2E package experiment');
    await main.getByLabel('Research question or hypothesis').fill('How does current amplitude change LIF spiking?');
    await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
    await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill('4');
    await main.getByTestId('run-experiment').click();
    await expect(main.getByTestId('studio-results')).toBeVisible();
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();

    // Open the Packages tab.
    await main.getByRole('button', { name: 'Packages', exact: true }).click();
    await expect(main.getByTestId('research-packages')).toBeVisible();
    await expect(main.getByTestId('package-library-empty')).toBeVisible();

    // Create a package from stored outputs only.
    await main.getByTestId('package-experiment-select').selectOption({ index: 1 });
    await main.getByLabel(/Package title/).fill('E2E packaged LIF');
    await main.getByLabel(/Hypothesis/).fill('Larger current raises the firing rate.');
    await main.getByTestId('create-package-from-experiment').click();
    const inspector = main.getByTestId('package-inspector');
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText('E2E packaged LIF');
    await expect(main.getByTestId('package-origin')).toHaveText('Original stored results');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();

    // Explicit recompute replaces stored outputs and marks the package recomputed.
    await inspector.getByTestId('recompute-package').click();
    await expect(main.getByTestId('package-origin')).toHaveText('Recomputed results', { timeout: 15_000 });
    await expect(inspector).toContainText('Recomputed outputs match stored outputs');

    // A malformed import is rejected without changing the library.
    await main.getByTestId('import-package-file').setInputFiles({
      name: 'malformed-package.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"not-a-neuroverse-package"}'),
    });
    await expect(main.getByTestId('package-import-errors')).toBeVisible();
    await expect(main.locator('[data-package-id]')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.research-packages'))).not.toBeNull();
    expect(errors).toEqual([]);
  });

  test('Signal Lab: shows channel metadata, three-channel cross-correlation, rejects malformed import, and saves a package', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await gotoReady(page, '/labs/waves', page.getByRole('heading', { level: 1, name: 'Synthetic Neural Signals & Spectral Analysis' }), errors);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Signal Lab' }).click();
    await expect(main.getByTestId('signal-lab')).toBeVisible();

    // Three synthetic channels with metadata on the first.
    await main.getByTestId('signal-lab-channel-1-metadata').fill('synthetic proxy A');
    await main.getByRole('button', { name: 'Add channel' }).click();
    await expect(main.getByTestId('signal-lab-channel-config-3')).toBeVisible();
    await main.getByTestId('signal-lab-run').click();
    const results = main.getByTestId('signal-lab-results');
    await expect(results).toBeVisible({ timeout: 15_000 });
    await expect(results).toContainText('synthetic proxy A');
    const crossCorrelation = results.getByTestId('signal-lab-cross-correlation-table');
    await expect(crossCorrelation).toBeVisible();
    await expect(crossCorrelation).toContainText('Best lag (samples)');
    await expect(crossCorrelation.locator('tbody tr')).toHaveCount(3);

    // Malformed JSON import is rejected and leaves the configuration and results untouched.
    await main.getByTestId('signal-import-file').setInputFiles({
      name: 'malformed-signal.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"wrong","exportSchemaVersion":99}'),
    });
    await expect(main.getByTestId('signal-lab-transfer-errors')).toBeVisible();
    await expect(main.getByTestId('signal-lab-channel-1-metadata')).toHaveValue('synthetic proxy A');
    await expect(main.getByTestId('signal-lab-results')).toBeVisible();

    // Explicit package creation runs the generator once and stores to the separate package library.
    await main.getByTestId('signal-package-title').fill('E2E synthetic package');
    await main.getByTestId('signal-save-package').click();
    await expect(main.getByTestId('signal-lab-status')).toContainText('Saved research package');
    const storedPackages = await page.evaluate(() => localStorage.getItem('neuroverse.research-packages'));
    expect(storedPackages).toContain('E2E synthetic package');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Circuit Builder: opens from NEUROPATH, edits with validation and undo/redo, runs a preset, saves, reopens, deletes, and closes', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);
    await gotoReady(page, '/labs/neuropath', page.getByTestId('open-circuit-builder'), errors);
    const main = page.getByRole('main');
    await main.getByTestId('open-circuit-builder').click();
    await expect(main.getByTestId('circuit-builder')).toBeVisible();

    // Baseline circuit is the 7-population basal ganglia preset.
    for (const id of ['cortex', 'direct', 'indirect', 'gpe', 'stn', 'output', 'thalamus']) {
      await expect(main.getByTestId(`circuit-node-${id}`)).toBeVisible();
    }
    await expect(main.getByTestId('circuit-node-inspector')).toContainText('Cortex');
    const tau = main.getByTestId('circuit-node-tau');
    await expect(tau).toHaveValue('10');
    await tau.fill('20');
    await expect(tau).toHaveValue('20');
    await expect(main.getByTestId('undo-circuit')).toBeEnabled();
    await main.getByTestId('undo-circuit').click();
    await expect(tau).toHaveValue('10');
    await main.getByTestId('redo-circuit').click();
    await expect(tau).toHaveValue('20');
    await tau.fill('99999');
    await expect(main.getByTestId('circuit-edit-error')).toContainText('Change rejected.');
    await expect(tau).toHaveValue('20');

    // Preset, run, and inspect real population results.
    await main.getByTestId('circuit-preset-reciprocal-loop').click();
    await expect(main.getByTestId('circuit-node-cortex')).toBeVisible();
    await expect(main.getByTestId('circuit-node-thalamus')).toBeVisible();
    await expect(main.getByTestId('circuit-node-direct')).toHaveCount(0);
    await main.getByTestId('run-circuit').click();
    const circuitResults = main.getByTestId('circuit-results');
    await expect(circuitResults).toBeVisible({ timeout: 15_000 });
    await expect(main.getByTestId('circuit-results-table').locator('tbody tr')).toHaveCount(2);
    await expect(main.getByTestId('circuit-activity-plot')).toBeVisible();
    await expect(main.getByTestId('circuit-series-cortex')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();

    // Edit the name, save, reopen, and delete with confirmation.
    await main.getByTestId('circuit-name').fill('E2E reciprocal loop');
    await main.getByTestId('save-circuit-record').click();
    const entry = main.getByTestId('circuit-library-entry');
    await expect(entry).toBeVisible();
    await expect(entry).toContainText('E2E reciprocal loop');
    await main.getByTestId('circuit-name').fill('Temporary name');
    await entry.getByTestId('load-circuit').click();
    await expect(main.getByTestId('circuit-name')).toHaveValue('E2E reciprocal loop');
    await main.getByTestId('circuit-library-entry').getByTestId('delete-circuit').click();
    await main.getByTestId('confirm-delete-circuit').click();
    await expect(main.getByTestId('circuit-library-empty')).toBeVisible();

    // Close the builder and return to the fixed NEUROPATH workspace.
    await main.getByTestId('close-circuit-builder').click();
    await expect(main.getByTestId('open-circuit-builder')).toBeVisible();
    await expect(main.getByRole('heading', { level: 1, name: 'Basal Ganglia Circuit' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('NEUROSCAPE: structure classes, display-coordinate caveats, audit panel, and keyboard tour controls work in the browser', async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    await gotoReady(page, '/labs/neuroscape', page.getByRole('heading', { level: 1, name: 'Brain Anatomy Explorer' }), errors);
    const main = page.getByRole('main');

    // Structure block and audit panel.
    const structure = main.getByTestId('ns-region-structure');
    await expect(structure).toBeVisible();
    await expect(structure).toContainText(/Schematic display units/i);
    await expect(structure).toContainText(/not millimetres and not MNI or Talairach/i);
    await expect(main.getByTestId('ns-region-structure-badge')).toBeVisible();
    await expect(main.getByTestId('ns-atlas-audit')).toBeVisible();
    await expect(main.getByTestId('ns-audit-status')).toHaveText('No internal issues found');
    await expect(main.getByTestId('ns-audit-counts')).toContainText('Regions: 10');
    await expect(main.getByTestId('ns-audit-counts')).toContainText('Connections: 18');

    // Fallback (when WebGL is unavailable in the browser) keeps structure classes.
    if ((await main.getByTestId('ns-3d-fallback').count()) > 0) {
      await expect(main.getByTestId('ns-fallback-structure')).toBeVisible();
    }

    // Guided tour controls are focusable and respond to Home/End/ArrowRight.
    await main.locator('[data-testid^="ns-path-option-"]').first().click();
    await expect(main.getByTestId('ns-tour')).toBeVisible();
    const step = main.getByTestId('ns-tour-step');
    const firstStep = await step.textContent();
    const controls = main.getByTestId('ns-tour-controls');
    await controls.focus();
    await page.keyboard.press('End');
    await expect(main.getByTestId('ns-tour-next')).toBeDisabled();
    await expect(step).not.toHaveText(firstStep ?? '');
    await page.keyboard.press('Home');
    await expect(main.getByTestId('ns-tour-prev')).toBeDisabled();
    await page.keyboard.press('ArrowRight');
    await expect(main.getByTestId('ns-tour-prev')).toBeEnabled();
    await expect(main.getByTestId('ns-tour-step')).toBeVisible();

    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Phase 2 responsive check: Packages tab and Circuit Builder do not overflow narrow viewports', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = collectConsoleErrors(page);

    for (const width of [360, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoReady(page, '/labs/discovery?tab=packages', page.getByTestId('research-packages'), errors);
      expect(await horizontalOverflow(page), `packages at ${width}px`).toBeLessThanOrEqual(1);
    }

    await page.setViewportSize({ width: 390, height: 900 });
    await gotoReady(page, '/labs/neuropath', page.getByTestId('open-circuit-builder'), errors);
    await page.getByTestId('open-circuit-builder').click();
    await expect(page.getByTestId('circuit-builder')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await gotoReady(page, '/labs/waves', page.getByRole('button', { name: 'Signal Lab' }), errors);
    await page.getByRole('button', { name: 'Signal Lab' }).click();
    await expect(page.getByTestId('signal-lab')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    expect(errors).toEqual([]);
  });
});
