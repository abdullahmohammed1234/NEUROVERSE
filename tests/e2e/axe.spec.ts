import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Automated WCAG 2.2 A/AA accessibility regression checks for NEUROVERSE.
 *
 * These tests intentionally use AxeBuilder without excludes or rule
 * suppressions. Every assertion targets the default and representative
 * interactive states listed below; they are not a certification of screen
 * reader support or of every possible state.
 */
const WCAG_22_AA_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
];

const PREFERENCES_KEY = 'neuroverse.preferences';

async function setStoredTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, JSON.stringify({ state: { theme: value }, version: 0 }));
    },
    { key: PREFERENCES_KEY, value: theme },
  );
}

async function scanForViolations(page: Page, label: string): Promise<void> {
  test.info().annotations.push({ type: 'axe-scan', description: label });
  // Let demand-rendered charts and small CSS transitions settle before Axe
  // computes contrast and visibility from the live DOM.
  await page.waitForTimeout(250);
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  const details = results.violations
    .map((violation) => {
      const nodes = violation.nodes
        .slice(0, 8)
        .map((node) => `    - ${node.target.join(' ')}: ${(node.failureSummary ?? '').split('\n').slice(1, 2).join(' ').trim()}`)
        .join('\n');
      return `  ${violation.id} [${violation.impact ?? 'unknown'}] ${violation.help} (${violation.nodes.length} node${violation.nodes.length === 1 ? '' : 's'})\n${nodes}`;
    })
    .join('\n');
  expect(results.violations, `${label} has accessibility violations:\n${details}`).toEqual([]);
}

async function gotoAndWaitForPage(page: Page, route: string, theme: 'light' | 'dark'): Promise<void> {
  await page.goto(route);
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

const PUBLIC_ROUTES: readonly [string, string][] = [
  ['/', 'Landing'],
  ['/laboratories', 'Laboratory registry'],
  ['/science', 'Science'],
  ['/documentation', 'Documentation'],
  ['/challenges', 'NeuroChallenges'],
];

const LAB_ROUTES: readonly [string, string][] = [
  ['/labs/neurogenesis', 'NEUROGENESIS'],
  ['/labs/memora', 'MEMORA'],
  ['/labs/neurosynth', 'NEUROSYNTH'],
  ['/labs/cognition', 'COGNITION'],
  ['/labs/neuropath', 'NEUROPATH'],
  ['/labs/neuroscape', 'NEUROSCAPE'],
  ['/labs/waves', 'WAVES'],
  ['/labs/neurochem', 'NEUROCHEM'],
  ['/labs/discovery', 'DISCOVERY'],
  ['/labs/neuroguide', 'NEUROGUIDE'],
];

async function waitForLab(page: Page, route: string): Promise<void> {
  await expect(page.locator('main h1').first()).toBeVisible();
  if (route === '/labs/neuroscape') {
    await expect(page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first()).toBeVisible();
  }
  // Route-level h1 visibility above waits for each lazy workspace chunk; the
  // scan helper then waits briefly for demand-rendered charts to settle.
}

async function fillIdentity(page: Page, title: string): Promise<void> {
  const main = page.getByRole('main');
  await main.getByLabel('Experiment title').fill(title);
  await main.getByLabel('Research question or hypothesis').fill('How does the configuration change the model output?');
}

async function createLifExperiment(page: Page, title: string, amplitude: number): Promise<void> {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'New experiment' }).click();
  await fillIdentity(page, title);
  await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
  await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill(String(amplitude));
  await main.getByTestId('run-experiment').click();
  await expect(main.getByTestId('studio-results')).toBeVisible();
  await main.getByTestId('save-experiment').click();
  await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();
}

async function selectByOptionText(select: Locator, text: string): Promise<void> {
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  if (!value) throw new Error(`No select option matched "${text}".`);
  await select.selectOption(value);
}

async function fillValidDesignerProtocol(page: Page, title: string): Promise<void> {
  const main = page.getByRole('main');
  await main.getByLabel('Protocol title').fill(title);
  await main.getByLabel('Research question').fill('How does current amplitude change LIF spike count?');
  await main.getByLabel(/Hypothesis or prediction/).fill('Higher current should increase spike count in this model.');
  await main.getByLabel('Independent variable').selectOption('currentAmplitude');
  await main.getByLabel(/^Minimum independent value/).fill('0');
  await main.getByLabel('Maximum independent value').fill('5');
  await main.getByLabel('Planned value for the studio preview').fill('3');
  await main.getByLabel('Dependent variable / output metric').fill('spikeCount');
  await main.getByLabel(/Planned analysis/).fill('Inspect spike count across the planned range.');
}

test.describe('axe WCAG 2.2 AA regression coverage', () => {
  test.describe('public pages', () => {
    for (const theme of ['light', 'dark'] as const) {
      test(`${theme}: landing, registry, science, documentation, and NeuroChallenges`, async ({ page }) => {
        test.setTimeout(120_000);
        await setStoredTheme(page, theme);
        for (const [route, label] of PUBLIC_ROUTES) {
          await gotoAndWaitForPage(page, route, theme);
          if (route === '/challenges') {
            await expect(page.getByTestId('challenge-detail')).toBeVisible();
          }
          await scanForViolations(page, `${label} (${theme})`);
        }
      });
    }
  });

  test.describe('ten laboratories', () => {
    for (const theme of ['light', 'dark'] as const) {
      test(`${theme}: all ten laboratory workspaces`, async ({ page }) => {
        test.setTimeout(180_000);
        await setStoredTheme(page, theme);
        for (const [route, label] of LAB_ROUTES) {
          await page.goto(route);
          await waitForLab(page, route);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await scanForViolations(page, `${label} (${theme})`);
        }
      });
    }
  });

  test.describe('mobile layouts', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    for (const theme of ['light', 'dark'] as const) {
      test(`${theme}: representative mobile routes and the open laboratory drawer`, async ({ page }) => {
        test.setTimeout(120_000);
        await setStoredTheme(page, theme);
        for (const [route, label] of [
          ['/', 'Landing'],
          ['/challenges', 'NeuroChallenges'],
          ['/labs/neuroscape', 'NEUROSCAPE'],
          ['/labs/waves', 'WAVES'],
          ['/labs/discovery', 'DISCOVERY'],
        ] as const) {
          await page.goto(route);
          await expect(page.locator('main h1').first()).toBeVisible();
          if (route === '/labs/neuroscape') {
            await expect(page.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first()).toBeVisible();
          }
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await scanForViolations(page, `${label} mobile (${theme})`);
        }

        // The mobile navigation drawer is the application's only modal dialog.
        await page.goto('/');
        await page.getByRole('button', { name: 'Open navigation menu' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await scanForViolations(page, `Navigation drawer mobile (${theme})`);
      });
    }

    test('mobile drawer moves focus inside, traps Tab, closes on Escape, and restores focus', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('main h1').first()).toBeVisible();
      const opener = page.getByRole('button', { name: 'Open navigation menu' });
      await opener.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Close panel' })).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  });

  test('keyboard-focused skip link and interactive laboratory states (light)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /skip to/i })).toBeFocused();
    await scanForViolations(page, 'Landing with keyboard-focused skip link');

    // NEUROSCAPE: selected deep region and an active guided connection path.
    await page.goto('/labs/neuroscape');
    await waitForLab(page, '/labs/neuroscape');
    await page.getByTestId('ns-region-option-hippocampus').click();
    await expect(page.getByTestId('ns-region-name')).toHaveText('Hippocampus');
    await scanForViolations(page, 'NEUROSCAPE with selected deep region');
    await page.getByTestId('ns-path-option-basal-ganglia-loop').click();
    await expect(page.getByTestId('ns-active-path')).toBeVisible();
    await scanForViolations(page, 'NEUROSCAPE with guided path and connection overlay');

    // NEUROGENESIS: validation error state and the circuit reference figure tab.
    await page.goto('/labs/neurogenesis');
    await waitForLab(page, '/labs/neurogenesis');
    const threshold = page.getByRole('spinbutton', { name: /^Spike threshold/ });
    await threshold.fill('-70');
    await expect(page.getByText(/configuration issue.*must be fixed before a run/i)).toBeVisible();
    await scanForViolations(page, 'NEUROGENESIS with validation error');
    await page.getByRole('tab', { name: /Membrane circuit/i }).click();
    await expect(page.getByRole('tab', { name: /Membrane circuit/i })).toHaveAttribute('aria-selected', 'true');
    await scanForViolations(page, 'NEUROGENESIS reference figure tab');

    // WAVES: expanded Signal Lab with computed results.
    await page.goto('/labs/waves');
    await waitForLab(page, '/labs/waves');
    await page.getByRole('button', { name: 'Signal Lab', exact: true }).click();
    await expect(page.getByTestId('signal-lab')).toBeVisible();
    await page.getByRole('button', { name: 'Run analysis' }).click();
    await expect(page.getByTestId('signal-lab-results')).toBeVisible();
    await scanForViolations(page, 'WAVES Signal Lab results');

    // NEUROCHEM: selected tab panels.
    await page.goto('/labs/neurochem');
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.getByTestId('nc-section-profiles').click();
    await expect(page.getByTestId('nc-section-profiles')).toHaveAttribute('aria-selected', 'true');
    await scanForViolations(page, 'NEUROCHEM profiles tab');
    await page.getByTestId('nc-section-receptors').click();
    await expect(page.getByTestId('nc-section-receptors')).toHaveAttribute('aria-selected', 'true');
    await scanForViolations(page, 'NEUROCHEM receptors tab');
  });

  test('NeuroChallenges failed attempt and result state (dark)', async ({ page }) => {
    test.setTimeout(60_000);
    await setStoredTheme(page, 'dark');
    await page.goto('/challenges');
    await expect(page.getByTestId('challenge-detail')).toBeVisible();
    await page.getByTestId('challenge-detail').getByTestId('run-challenge').click();
    await expect(page.getByTestId('challenge-result')).toContainText('The neuron stayed below the firing target');
    await scanForViolations(page, 'NeuroChallenges failed attempt (dark)');
  });

  test('DISCOVERY validation error, comparison view, delete confirmation, and report view (light)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/labs/discovery');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Experiment Studio' })).toBeVisible();

    // Studio validation error.
    await fillIdentity(page, 'Axe comparison LIF 4');
    await main.getByRole('radio', { name: /Leaky integrate-and-fire/i }).check();
    const threshold = main.getByRole('spinbutton', { name: /^Spike threshold/ });
    await threshold.fill('-70');
    await expect(main.getByTestId('validation-errors')).toBeVisible();
    await scanForViolations(page, 'DISCOVERY Studio validation error');
    await threshold.fill('-55');
    await main.getByRole('spinbutton', { name: /^Current amplitude/ }).fill('4');
    await main.getByTestId('run-experiment').click();
    await expect(main.getByTestId('studio-results')).toBeVisible();
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();

    await createLifExperiment(page, 'Axe comparison LIF 6', 6);
    await main.getByRole('button', { name: /^Library/ }).click();
    const library = main.getByTestId('discovery-library');
    await expect(library.getByTestId('library-entry')).toHaveCount(2);

    // Experiment comparison view.
    for (const entry of await library.getByTestId('compare-toggle').all()) {
      await entry.click();
    }
    await expect(library.getByTestId('library-comparison')).toBeVisible();
    await scanForViolations(page, 'DISCOVERY library comparison view');

    // Inline delete confirmation (alertdialog) without confirming deletion.
    const firstEntry = library.getByTestId('library-entry').first();
    await firstEntry.getByTestId('delete-experiment').click();
    await expect(firstEntry.getByTestId('delete-confirmation')).toBeVisible();
    await scanForViolations(page, 'DISCOVERY delete confirmation');
    await firstEntry.getByTestId('delete-confirmation').getByRole('button', { name: 'Cancel' }).click();

    // Full report view rendered from stored values.
    await library.getByTestId('library-entry').first().getByTestId('open-experiment').click();
    await expect(main.getByTestId('experiment-report')).toBeVisible();
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      await expect(main.getByTestId('experiment-report').getByRole('heading', { level: 2, name: new RegExp(`^${letter}\\.`) })).toBeVisible();
    }
    await scanForViolations(page, 'DISCOVERY A–G report view');
  });

  test('storage write warning in light and dark themes, retry feedback, and automatic recovery', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const originalSetItem = Storage.prototype.setItem;
      const state = window as Window & { __neuroverseBlockStorage?: boolean };
      state.__neuroverseBlockStorage = true;
      Storage.prototype.setItem = function setItem(key: string, value: string) {
        if (state.__neuroverseBlockStorage) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        originalSetItem.call(this, key, value);
      };
    });

    await page.goto('/labs/neurogenesis');
    await waitForLab(page, '/labs/neurogenesis');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Simulated results' })).toBeVisible();
    const warning = page.getByTestId('storage-warning');
    await expect(warning).toBeVisible();
    await expect(warning.getByRole('alert')).toContainText('Changes are not being saved in this browser.');
    await expect(warning).toContainText('kept in memory only');
    await expect(warning).toContainText('may be lost after a reload or when you close this browser');
    await scanForViolations(page, 'Storage warning (light)');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(warning).toBeVisible();
    await expect(warning.getByRole('alert')).toHaveCount(1);
    await scanForViolations(page, 'Storage warning (dark)');

    await page.getByTestId('storage-retry').click();
    await expect(page.getByTestId('storage-retry-status')).toContainText('Still unable to save.');
    await expect(warning.getByRole('alert')).toHaveCount(1);
    await scanForViolations(page, 'Storage warning after failed retry (dark)');

    await page.evaluate(() => {
      (window as Window & { __neuroverseBlockStorage?: boolean }).__neuroverseBlockStorage = false;
      window.dispatchEvent(new Event('focus'));
    });
    await expect(page.getByTestId('storage-warning')).toHaveCount(0);
    await expect(page.getByTestId('storage-recovered')).toBeVisible();
    await expect(page.getByTestId('storage-recovered')).toContainText('Local saving is available again');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.preferences'))).toContain('"theme":"dark"');
    expect(await page.evaluate(() => localStorage.getItem('neuroverse.history'))).toContain('neurogenesis-lif');
    await scanForViolations(page, 'Storage recovered status (dark)');
  });

  test('Parameter Lab: default, validation error, computed results, and sweep delete dialog (light and dark)', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/labs/discovery?tab=parameter');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeVisible();
    await scanForViolations(page, 'Parameter Lab default (light)');

    await main.getByLabel(/^Minimum/).fill('-100');
    await expect(main.getByTestId('validation-errors')).toContainText(/Minimum must be at least -5/);
    await expect(main.getByTestId('run-sweep')).toBeDisabled();
    await scanForViolations(page, 'Parameter Lab validation error (light)');

    await main.getByLabel(/^Minimum/).fill('1');
    await main.getByLabel(/^Maximum/).fill('5');
    await main.getByLabel('Number of sweep points').fill('3');
    await main.getByTestId('run-sweep').click();
    const results = main.getByTestId('sweep-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    await scanForViolations(page, 'Parameter Lab sweep results (light)');

    await results.getByTestId('save-sweep').click();
    await expect(main.getByTestId('sweep-library-entry')).toHaveCount(1);
    await main.getByTestId('delete-sweep').click();
    const dialog = main.getByTestId('sweep-delete-confirmation');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await scanForViolations(page, 'Parameter Lab sweep delete alertdialog (light)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(main.getByTestId('delete-sweep')).toBeFocused();

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Parameter Lab sweep results (dark)');
    await main.getByTestId('delete-sweep').click();
    await expect(dialog).toBeVisible();
    await scanForViolations(page, 'Parameter Lab sweep delete alertdialog (dark)');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(main.getByTestId('delete-sweep')).toBeFocused();
  });

  test('Neural Network Playground: default, validation error, forward pass, training, and dark state', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/labs/neurosynth');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' })).toBeVisible();
    await main.getByRole('button', { name: 'Network playground' }).click();
    await expect(main.getByRole('heading', { level: 1, name: 'Neural Network Playground' })).toBeVisible();
    const playground = main.getByTestId('network-playground');
    await expect(playground.getByTestId('np-network-svg')).toBeVisible();
    await scanForViolations(page, 'Network Playground default (light)');

    await playground.getByRole('spinbutton', { name: 'Input units' }).fill('3');
    await expect(playground.getByTestId('np-validation-errors')).toContainText(/XOR dataset needs 2 inputs and 1 output/);
    await expect(playground.getByTestId('np-run-forward')).toBeDisabled();
    await scanForViolations(page, 'Network Playground validation error (light)');

    await playground.getByRole('button', { name: 'Two clusters', exact: true }).click();
    await expect(playground.getByTestId('np-network-svg')).toBeVisible();
    await playground.getByLabel('Input 1 value').fill('');
    await expect(playground.getByTestId('np-input-error')).toContainText('Every input value must be a finite number.');
    await scanForViolations(page, 'Network Playground input error (light)');
    await playground.getByLabel('Input 1 value').fill('0.5');

    await playground.getByTestId('np-run-forward').click();
    await expect(playground.getByTestId('np-forward-summary')).toBeVisible();
    await expect(playground.getByTestId('np-hidden-table')).toBeVisible();
    await expect(playground.getByTestId('np-output-table')).toBeVisible();
    await playground.getByTestId('np-train-one').click();
    await expect(playground.getByTestId('np-gradient-table')).toBeVisible();
    await expect(playground.getByTestId('np-loss-trace').getByRole('img')).toBeVisible();
    await scanForViolations(page, 'Network Playground forward pass and training results (light)');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Network Playground forward pass and training results (dark)');
  });

  test('Signal Lab: default, validation error, results, outdated analysis, and dark state', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/labs/waves');
    const main = page.getByRole('main');
    await expect(main.locator('h1').first()).toBeVisible();
    await main.getByRole('button', { name: 'Signal Lab', exact: true }).click();
    const lab = main.getByTestId('signal-lab');
    await expect(lab).toBeVisible();
    await scanForViolations(page, 'Signal Lab default (light)');

    await main.getByLabel('Channel 1 name').fill('');
    await expect(lab.getByTestId('signal-lab-errors')).toContainText(/Channel 1 needs a name/);
    await expect(lab.getByTestId('signal-lab-run')).toBeDisabled();
    await scanForViolations(page, 'Signal Lab validation error (light)');

    await lab.getByRole('button', { name: 'Restore defaults' }).click();
    await lab.getByRole('button', { name: 'Run analysis' }).click();
    const results = lab.getByTestId('signal-lab-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    await scanForViolations(page, 'Signal Lab results (light)');

    await lab.getByLabel('Sample rate').selectOption('256');
    await expect(results).toContainText('Outdated analysis:');
    await scanForViolations(page, 'Signal Lab outdated analysis (light)');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Signal Lab outdated analysis (dark)');
  });

  test('NeuroChallenges validation error, passed state, and expanded solution (light and dark)', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/challenges');
    const detail = page.getByTestId('challenge-detail');
    await expect(detail).toBeVisible();
    const amplitude = detail.getByRole('spinbutton', { name: 'Constant current amplitude' });
    const resistance = detail.getByRole('spinbutton', { name: 'Membrane resistance' });
    await resistance.fill('0');
    await expect(resistance).toHaveAttribute('aria-invalid', 'true');
    await expect(detail.getByTestId('run-challenge')).toBeDisabled();
    await expect(detail).toContainText(/Fix the highlighted configuration issue/);
    await scanForViolations(page, 'NeuroChallenges validation error (light)');

    await resistance.fill('10');
    await amplitude.fill('2.5');
    await detail.getByTestId('run-challenge').click();
    await expect(detail.getByTestId('challenge-result')).toContainText('Objective met');
    const solution = detail.getByTestId('challenge-solution');
    await expect(solution).toBeVisible();
    await solution.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(solution).toHaveAttribute('open', '');
    await scanForViolations(page, 'NeuroChallenges passed state with expanded solution (light)');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'NeuroChallenges passed state with expanded solution (dark)');
  });

  test('Experiment Designer validation error, saved protocol, and delete dialog (light and dark)', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/labs/discovery?tab=designer');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Experiment Designer' })).toBeVisible();
    await expect(main.getByTestId('protocol-validation-errors')).toBeVisible();
    await scanForViolations(page, 'Experiment Designer validation errors (light)');

    await fillValidDesignerProtocol(page, 'Accessibility LIF protocol');
    await main.getByTestId('save-protocol').click();
    const entry = main.getByTestId('protocol-entry');
    await expect(entry).toContainText('Accessibility LIF protocol');
    await scanForViolations(page, 'Experiment Designer valid saved protocol (light)');

    await entry.getByTestId('delete-protocol').click();
    const dialog = entry.getByTestId('protocol-delete-confirmation');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await scanForViolations(page, 'Experiment Designer protocol delete alertdialog (light)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(entry.getByTestId('delete-protocol')).toBeFocused();

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Experiment Designer saved protocol (dark)');
    await entry.getByTestId('delete-protocol').click();
    await expect(dialog).toBeVisible();
    await scanForViolations(page, 'Experiment Designer protocol delete alertdialog (dark)');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(entry.getByTestId('delete-protocol')).toBeFocused();
  });

  test('Comparison Studio empty, refused, self-comparison alert, compatible, and sweeps states (light and dark)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/labs/discovery?tab=compare');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Comparison Studio' })).toBeVisible();
    await scanForViolations(page, 'Comparison Studio empty state (light)');

    await main.getByRole('button', { name: 'Studio', exact: true }).click();
    await createLifExperiment(page, 'Axe compare LIF 2', 2);
    await createLifExperiment(page, 'Axe compare LIF 4', 4);
    await main.getByRole('button', { name: 'New experiment' }).click();
    await fillIdentity(page, 'Axe compare DDM');
    await main.getByRole('radio', { name: /Drift diffusion/i }).check();
    await main.getByTestId('run-experiment').click();
    await expect(main.getByTestId('studio-results')).toBeVisible();
    await main.getByTestId('save-experiment').click();
    await expect(main.getByText('Saved to library', { exact: true })).toBeVisible();

    await main.getByRole('button', { name: 'Compare', exact: true }).click();
    const recordA = main.getByLabel('Record A');
    const recordB = main.getByLabel('Record B');
    await selectByOptionText(recordA, 'Axe compare LIF 4');
    await selectByOptionText(recordB, 'Axe compare DDM');
    const comparisonResult = main.getByTestId('comparison-studio-result');
    await expect(comparisonResult).toContainText(/not comparable/i);
    await scanForViolations(page, 'Comparison Studio refused different-model pair (light)');

    await selectByOptionText(recordB, 'Axe compare LIF 4');
    await expect(main.getByRole('alert')).toContainText('Select two different experiments.');
    await scanForViolations(page, 'Comparison Studio self-comparison alert (light)');

    await selectByOptionText(recordA, 'Axe compare LIF 2');
    await selectByOptionText(recordB, 'Axe compare LIF 4');
    await expect(comparisonResult).toContainText(/Same model and version/);
    await expect(comparisonResult).toContainText('Derived numeric summary deltas');
    await scanForViolations(page, 'Comparison Studio compatible experiments (light)');

    await main.getByRole('button', { name: 'Parameter sweeps' }).click();
    await expect(main.getByText(/Run and save at least two sweeps/)).toBeVisible();
    await scanForViolations(page, 'Comparison Studio empty sweeps state (light)');

    await main.getByRole('button', { name: 'Saved experiments' }).click();
    await expect(comparisonResult).toBeVisible();
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Comparison Studio compatible experiments (dark)');
  });

  test('Research Report Studio empty and populated report with protocol and analyst notes (light and dark)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/labs/discovery?tab=report-studio');
    const main = page.getByRole('main');
    await expect(main.getByTestId('report-studio-empty')).toBeVisible();
    await expect(main.getByRole('heading', { level: 2, name: 'No saved experiment to report yet' })).toBeVisible();
    await scanForViolations(page, 'Research Report Studio empty state (light)');

    await main.getByRole('button', { name: 'Studio', exact: true }).click();
    await createLifExperiment(page, 'Axe report studio LIF 3', 3);
    await main.getByRole('button', { name: 'Designer', exact: true }).click();
    await expect(main.getByRole('heading', { level: 2, name: 'Experiment Designer' })).toBeVisible();
    await fillValidDesignerProtocol(page, 'Axe report studio protocol');
    await main.getByTestId('save-protocol').click();
    await expect(main.getByTestId('protocol-entry')).toContainText('Axe report studio protocol');

    await main.getByRole('button', { name: 'Report Studio', exact: true }).click();
    const studio = main.getByTestId('report-studio');
    await expect(studio).toBeVisible();
    await main.getByLabel(/^Experiment \(required\)/).selectOption({ index: 1 });
    await main.getByLabel(/^Research protocol \(optional\)/).selectOption({ index: 1 });
    await main.getByLabel(/Analyst notes/).fill('Stored values only; no new runs.');
    const report = main.getByTestId('experiment-report');
    await expect(report).toBeVisible();
    for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K']) {
      await expect(report.getByRole('heading', { level: 2, name: new RegExp(`^${letter}\\.`) })).toBeVisible();
    }
    await expect(studio.getByTestId('research-report-download')).toBeEnabled();
    await scanForViolations(page, 'Research Report Studio populated report (light)');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Research Report Studio populated report (dark)');
  });

  test('NEUROATLAS connection filters, region direction groups, and guided tour (light and dark)', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/labs/neuroscape');
    await waitForLab(page, '/labs/neuroscape');
    const main = page.getByRole('main');
    await main.getByTestId('ns-connection-type-filter-functional-association').click();
    await expect(main.locator('[data-testid^="ns-connection-item-"]')).toHaveCount(1);
    await main.getByTestId('ns-connection-option-hippocampus-to-parietal').click();
    await expect(main.getByTestId('ns-selected-connection')).toBeVisible();
    await scanForViolations(page, 'NEUROATLAS functional connection filter and selection (light)');

    await main.getByTestId('ns-region-option-hippocampus').click();
    await expect(main.getByTestId('ns-region-detail')).toContainText('Reciprocal');
    await scanForViolations(page, 'NEUROATLAS selected region direction groups (light)');

    await main.getByTestId('ns-path-option-basal-ganglia-loop').click();
    await expect(main.getByTestId('ns-active-path')).toBeVisible();
    await main.getByTestId('ns-tour-next').click();
    await expect(main.getByTestId('ns-tour-step')).toContainText('Basal ganglia');
    await scanForViolations(page, 'NEUROATLAS guided tour step 2 (light)');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'NEUROATLAS guided tour step 2 (dark)');
    await main.getByTestId('ns-group-filter-hindbrain').click();
    await expect(main.getByTestId('ns-region-option-cerebellum')).toBeVisible();
    await scanForViolations(page, 'NEUROATLAS hindbrain region filter (dark)');
  });

  test('keyboard navigation, accessible names, focusable scroll regions, and chart descriptions', async ({ page }) => {
    test.setTimeout(180_000);

    // Parameter Lab: Enter activates Run sweep, charts have descriptions, and scroll regions are focusable.
    await page.goto('/labs/discovery?tab=parameter');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeVisible();
    await main.getByLabel(/^Minimum/).fill('1');
    await main.getByLabel(/^Maximum/).fill('5');
    await main.getByLabel('Number of sweep points').fill('3');
    const runSweep = main.getByTestId('run-sweep');
    await expect(runSweep).toBeEnabled();
    await runSweep.focus();
    await page.keyboard.press('Enter');
    const results = main.getByTestId('sweep-results');
    await expect(results).toBeVisible({ timeout: 10_000 });
    const chart = results.getByTestId('sweep-chart-firingRateHz');
    await expect(chart).toHaveAttribute('role', 'img');
    const chartLabel = await chart.getAttribute('aria-label');
    expect(chartLabel).toContain('Firing rate');
    expect(chartLabel).toMatch(/Actual computed sweep points: 3 finite/);
    const chartScroller = results.getByRole('group', { name: /Scrollable chart: Firing rate sensitivity/ });
    await expect(chartScroller).toHaveAttribute('tabindex', '0');
    await chartScroller.focus();
    await expect(chartScroller).toBeFocused();
    await expect(results.getByRole('region', { name: 'Scrollable sweep results table' })).toHaveAttribute('tabindex', '0');

    // Neural Network Playground: diagram description, keyboard neuron selection, forward pass, training chart.
    await page.goto('/labs/neurosynth');
    const synthMain = page.getByRole('main');
    await expect(synthMain.getByRole('heading', { level: 1, name: 'Artificial Feedforward Network' })).toBeVisible();
    await synthMain.getByRole('button', { name: 'Network playground' }).click();
    const playground = synthMain.getByTestId('network-playground');
    await expect(playground.getByTestId('np-network-svg')).toBeVisible();
    const diagram = playground.getByTestId('np-network-svg');
    await expect(diagram).toHaveAttribute('role', 'group');
    expect(await diagram.getAttribute('aria-label')).toMatch(/Network architecture diagram: 2 input units \(I1–I2\), 4 hidden units \(H1–H4\) with tanh activation, and 1 output unit \(O1\)/);
    const diagramScroller = playground.getByRole('group', { name: 'Scrollable network architecture diagram' });
    await expect(diagramScroller).toHaveAttribute('tabindex', '0');
    const neuron = playground.getByRole('button', { name: /^H1 a —; Hidden neuron H1, activation not yet revealed$/ });
    await neuron.focus();
    await page.keyboard.press('Enter');
    await expect(playground.getByTestId('np-node-title')).toHaveText('Hidden neuron H1');
    await expect(neuron).toHaveAttribute('aria-pressed', 'true');
    const stepButton = playground.getByTestId('np-step-forward');
    await stepButton.focus();
    await page.keyboard.press('Enter');
    await expect(playground.getByTestId('np-hidden-table')).toBeVisible();
    const trainButton = playground.getByTestId('np-train-one');
    await trainButton.focus();
    await page.keyboard.press('Enter');
    const lossChart = playground.getByTestId('np-loss-trace').getByRole('img');
    await expect(lossChart).toBeVisible();
    expect(await lossChart.getAttribute('aria-label')).toMatch(/Loss starts at/);
    await expect(playground.getByRole('region', { name: 'Scrollable gradient and weight update table' })).toHaveAttribute('tabindex', '0');

    // Signal Lab: chart descriptions, focusable chart scroller, and keyboard checkbox control.
    await page.goto('/labs/waves');
    const wavesMain = page.getByRole('main');
    await expect(wavesMain.locator('h1').first()).toBeVisible();
    await wavesMain.getByRole('button', { name: 'Signal Lab', exact: true }).click();
    const lab = wavesMain.getByTestId('signal-lab');
    await lab.getByRole('button', { name: 'Run analysis' }).click();
    const signalResults = lab.getByTestId('signal-lab-results');
    await expect(signalResults).toBeVisible({ timeout: 10_000 });
    const waveform = signalResults.getByTestId('signal-lab-waveform-plot');
    await expect(waveform).toHaveAttribute('role', 'img');
    expect(await waveform.getAttribute('aria-label')).toMatch(/Synthetic multi-channel waveform/);
    const spectrum = signalResults.getByTestId('signal-lab-spectrum-plot');
    expect(await spectrum.getAttribute('aria-label')).toMatch(/Synthetic multi-channel single-sided amplitude spectrum/);
    await expect(signalResults.getByRole('group', { name: 'Scrollable chart' }).first()).toHaveAttribute('tabindex', '0');
    const showChannel = signalResults.getByRole('checkbox', { name: /Show .* on plots/ }).first();
    await showChannel.focus();
    await page.keyboard.press('Space');
    await expect(showChannel).not.toBeChecked();

    // NeuroChallenges: validation error wiring and keyboard run.
    await page.goto('/challenges');
    const detail = page.getByTestId('challenge-detail');
    const amplitude = detail.getByRole('spinbutton', { name: 'Constant current amplitude' });
    const resistance = detail.getByRole('spinbutton', { name: 'Membrane resistance' });
    await expect(amplitude).toHaveAccessibleName('Constant current amplitude');
    await resistance.fill('0');
    await expect(resistance).toHaveAttribute('aria-invalid', 'true');
    await expect(resistance).toHaveAttribute('aria-describedby', /challenge-make-neuron-fire-membraneResistance-error/);
    await resistance.fill('10');
    await amplitude.fill('2.5');
    const runChallenge = detail.getByTestId('run-challenge');
    await runChallenge.focus();
    await page.keyboard.press('Enter');
    await expect(detail.getByTestId('challenge-result')).toContainText('Objective met');

    // Experiment Designer: validation alert and labelled controls.
    await page.goto('/labs/discovery?tab=designer');
    const designerMain = page.getByRole('main');
    await expect(designerMain.getByTestId('protocol-validation-errors')).toHaveAttribute('role', 'alert');
    await expect(designerMain.getByLabel('Protocol title')).toBeVisible();
    await expect(designerMain.getByTestId('save-protocol')).toBeDisabled();
  });

  test('Phase 2 views: Packages, Parameter Lab grid results, and Circuit Builder (light and dark)', async ({ page }) => {
    test.setTimeout(180_000);

    // Research packages empty state.
    await page.goto('/labs/discovery?tab=packages');
    const main = page.getByRole('main');
    await expect(main.getByTestId('research-packages')).toBeVisible();
    await scanForViolations(page, 'Research packages empty state (light)');

    // Parameter Lab two-parameter grid results.
    await page.goto('/labs/discovery?tab=parameter');
    await expect(main.getByRole('heading', { level: 2, name: 'Parameter Lab' })).toBeVisible();
    await main.getByTestId('parameter-mode-2d').click();
    const gridPanel = main.getByTestId('grid-sweep-panel');
    await expect(gridPanel).toBeVisible();
    await gridPanel.getByLabel('Points on X axis').fill('2');
    await gridPanel.getByLabel('Points on Y axis').fill('2');
    await gridPanel.getByTestId('run-grid-sweep').click();
    await expect(gridPanel.getByTestId('grid-results')).toBeVisible({ timeout: 15_000 });
    await scanForViolations(page, 'Parameter Lab 2D grid results (light)');

    // Circuit Builder baseline, results, and dark theme.
    await page.goto('/labs/neuropath');
    await expect(main.locator('h1').first()).toBeVisible();
    await main.getByTestId('open-circuit-builder').click();
    const builder = main.getByTestId('circuit-builder');
    await expect(builder).toBeVisible();
    await scanForViolations(page, 'Circuit Builder baseline (light)');
    await builder.getByTestId('run-circuit').click();
    await expect(builder.getByTestId('circuit-results')).toBeVisible({ timeout: 15_000 });
    await scanForViolations(page, 'Circuit Builder results (light)');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await scanForViolations(page, 'Circuit Builder results (dark)');
  });
});
