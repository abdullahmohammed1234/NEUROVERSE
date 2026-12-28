import { RouterProvider } from 'react-router';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { router } from '@/app/router/router';

// Models are registered by each laboratory's lazy workspace chunk, so opening
// one laboratory does not download the scientific code of the others.
export function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}
