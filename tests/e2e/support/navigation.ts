import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Open an in-app route and wait for meaningful, user-visible readiness.
 *
 * Vite compiles modules on demand in development mode. Under parallel test
 * workers, Chromium can drop module requests during a full-page navigation
 * (`net::ERR_NETWORK_CHANGED`), which leaves `#root` empty and turns the
 * caller's content assertion into a misleading timeout. When readiness does
 * not appear, reload once with a fresh document and wait again. A failed
 * script request with an empty application root is detected immediately; a
 * later readiness failure (for example a failed lazy chunk) retries after the
 * normal readiness wait. Real route errors still fail both attempts.
 *
 * When `errors` is supplied, console errors from the abandoned attempt are
 * removed before the retry so they are not reported against the recovered
 * document. Errors from the successful attempt are kept.
 */
export async function gotoReady(
  page: Page,
  route: string,
  ready: Locator,
  errors?: string[],
): Promise<{ readonly retried: boolean }> {
  let retried = false;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const errorMark = errors?.length ?? 0;
    let scriptRequestFailed = false;
    const onRequestFailed = (request: { resourceType(): string }) => {
      if (request.resourceType() === 'script') scriptRequestFailed = true;
    };
    page.on('requestfailed', onRequestFailed);
    try {
      await page.goto(route);
      const emptyRoot = await page.evaluate(
        () => (document.getElementById('root')?.childElementCount ?? 0) === 0,
      );
      if (scriptRequestFailed && emptyRoot) {
        throw new Error(`The application root stayed empty after a failed module request on ${route}.`);
      }
      await expect(ready).toBeVisible();
      return { retried };
    } catch (error) {
      if (attempt === 2) throw error;
      if (errors) errors.length = errorMark;
      retried = true;
    } finally {
      page.off('requestfailed', onRequestFailed);
    }
  }
  return { retried };
}
