import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { routes } from '@/app/router/routes';

/**
 * Render the real route table inside a memory router and the theme provider.
 * Like the application, it relies on each lazy laboratory workspace chunk to
 * register its own models.
 */
export function renderApp(initialEntries: string[] = ['/']) {
  const router = createMemoryRouter(routes, { initialEntries });
  const result = render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  );
  return { ...result, router };
}
