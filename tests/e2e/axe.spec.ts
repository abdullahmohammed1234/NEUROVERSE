import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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
});
