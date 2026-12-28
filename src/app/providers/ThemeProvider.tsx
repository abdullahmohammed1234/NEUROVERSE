import { useLayoutEffect, type ReactNode } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { applyThemeToDocument } from '@/services/theme';

/**
 * Keeps the document root in sync with the resolved theme (explicit choice or
 * the operating system setting). Renders children without a wrapper element.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { resolved } = useTheme();

  useLayoutEffect(() => {
    applyThemeToDocument(resolved);
  }, [resolved]);

  return <>{children}</>;
}
