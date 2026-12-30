import { expect, test, type Page } from '@playwright/test';
import { gotoReady } from './support/navigation';

/**
 * Browser-level checks for the NEUROSCAPE 3D viewer that need a real rendered
 * WebGL canvas and real pointer movement.
 *
 * Headless Chromium on this machine renders WebGL through its software
 * renderer, so these tests run against the actual R3F canvas. If a future
 * environment has no WebGL, the hover test is skipped with an explicit reason
 * (it is never faked) and the fallback test still verifies the non-3D
 * interface. The 3D scene itself remains an automated pixel/raycast check,
 * not a substitute for manual visual review.
 */
function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

const KNOWN_REGION_NAMES = [
  'Frontal lobe',
  'Parietal lobe',
  'Temporal lobe',
  'Occipital lobe',
  'Insula',
  'Hippocampus',
  'Amygdala',
  'Basal ganglia',
  'Cerebellum',
  'Brainstem',
];

test.describe('NEUROSCAPE WebGL hover and fallback', () => {
  test('hover shows the rendered region under the pointer, clears on leave and region switch, and clicking the hovered point selects it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    const main = page.getByRole('main');
    const surface = main.locator('[data-testid="ns-3d-viewer"], [data-testid="ns-3d-fallback"]').first();
    await gotoReady(page, '/labs/neuroscape', surface, errors);
    const viewer = main.getByTestId('ns-3d-viewer');
    if ((await viewer.count()) === 0) {
      test.skip(true, 'WebGL is unavailable in this browser; the fallback test verifies the non-3D interface instead.');
    }
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('canvas')).toBeVisible();

    // Let the demand-rendered canvas complete its first frame and settle layout.
    await viewer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1_000);
    const box = await viewer.boundingBox();
    expect(box, 'The 3D viewer must have a rendered bounding box.').not.toBeNull();
    if (!box) return;

    const hoverLabel = main.getByTestId('ns-3d-hover');
    const regionName = main.getByTestId('ns-region-name');
    const defaultRegion = (await regionName.innerText()).trim();
    const hits = new Map<string, { x: number; y: number }>();

    // Probe a coarse grid with real pointer moves until several regions respond.
    const columns = 16;
    const rows = 11;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = box.x + (box.width * (column + 0.5)) / columns;
        const y = box.y + (box.height * (row + 0.5)) / rows;
        await page.mouse.move(x, y);
        await page.waitForTimeout(35);
        if ((await hoverLabel.count()) > 0) {
          const name = ((await hoverLabel.innerText()).split('\n')[0] ?? '').trim();
          if (KNOWN_REGION_NAMES.includes(name) && !hits.has(name)) hits.set(name, { x, y });
        }
      }
    }
    expect(hits.size, `Expected hover labels on rendered regions, found: ${[...hits.keys()].join(', ') || 'none'}`).toBeGreaterThanOrEqual(1);

    // Prefer a region other than the initially selected one so the click proves a real change.
    const targetEntry =
      [...hits.entries()].find(([name]) => name !== defaultRegion) ?? [...hits.entries()][0]!;
    const [targetName, targetPoint] = targetEntry;

    // 1. Hover shows the label for the region actually under the pointer.
    await page.mouse.move(targetPoint.x, targetPoint.y);
    await expect(hoverLabel).toBeVisible();
    const labelText = await hoverLabel.innerText();
    expect(labelText.split('\n')[0]?.trim()).toBe(targetName);
    // The structure line is styled uppercase, so innerText returns it in capitals.
    expect(labelText).toMatch(/Cortical lobe|Cerebellum|Brainstem|Deep structure/i);
    expect(labelText).toMatch(/Left and right hemispheres|Midline only/i);

    // 2. Clicking the same point selects the region named by the hover label.
    await page.mouse.click(targetPoint.x, targetPoint.y);
    await expect(regionName).toHaveText(targetName);

    // 3. Moving the pointer away removes the label.
    await page.mouse.move(5, 5);
    await expect(hoverLabel).toHaveCount(0);

    // 4. Hovering another point and then switching region from the navigator clears stale hover text.
    await page.mouse.move(targetPoint.x, targetPoint.y);
    await expect(hoverLabel).toBeVisible();
    await main.getByTestId('ns-region-option-hippocampus').click();
    await expect(regionName).toHaveText('Hippocampus');
    await expect(hoverLabel).toHaveCount(0);

    // 5. Dragging rotates the scene without selecting the region under the pointer.
    await page.mouse.move(targetPoint.x, targetPoint.y);
    await page.waitForTimeout(80);
    const labelBeforeDrag = (await hoverLabel.count()) > 0 ? (await hoverLabel.innerText()).split('\n')[0]?.trim() : null;
    await page.mouse.down();
    await page.mouse.move(targetPoint.x + 70, targetPoint.y + 18, { steps: 6 });
    await page.mouse.move(targetPoint.x + 210, targetPoint.y + 42, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    await expect(regionName).toHaveText('Hippocampus');
    if (labelBeforeDrag) {
      // The rotated scene must no longer report the same region at the original screen point.
      await page.mouse.move(5, 5);
      await page.waitForTimeout(80);
      await page.mouse.move(targetPoint.x, targetPoint.y);
      await page.waitForTimeout(120);
      const labelAfterDrag = (await hoverLabel.count()) > 0 ? (await hoverLabel.innerText()).split('\n')[0]?.trim() : null;
      expect(labelAfterDrag).not.toBe(labelBeforeDrag);
    }

    expect(errors).toEqual([]);
  });

  test('without WebGL the fallback navigator keeps the same atlas selection, details, and guided tour usable', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = collectConsoleErrors(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type.includes('webgl')) return null;
        return (original as (...args: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    const main = page.getByRole('main');
    await gotoReady(page, '/labs/neuroscape', main.locator('[data-testid="ns-3d-fallback"], [data-testid="ns-3d-viewer"]').first(), errors);

    await expect(main.getByTestId('ns-3d-fallback')).toBeVisible();
    await expect(main.getByTestId('ns-3d-viewer')).toHaveCount(0);
    await main.getByTestId('ns-region-option-cerebellum').click();
    await expect(main.getByTestId('ns-region-name')).toHaveText('Cerebellum');
    await expect(main.getByTestId('ns-fallback-structure')).toContainText('Cerebellum');
    await expect(main.getByTestId('ns-fallback-summary')).toContainText('Cerebellum');

    // The guided tour still works without 3D.
    await main.getByTestId('ns-path-option-basal-ganglia-loop').click();
    await expect(main.getByTestId('ns-tour')).toBeVisible();
    const step = main.getByTestId('ns-tour-step');
    const firstStep = await step.innerText();
    await main.getByTestId('ns-tour-next').click();
    await expect(step).not.toHaveText(firstStep);
    await expect(main.locator('canvas')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});
