import { useCallback } from 'react';
import { DARK_SCHEME_QUERY, resolveTheme, type ResolvedTheme, type ThemePreference } from '@/services/theme';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useMediaQuery } from './useMediaQuery';

export interface ThemeControls {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  systemPrefersDark: boolean;
  setTheme: (theme: ThemePreference) => void;
  /** Set an explicit theme opposite to the one currently shown. */
  toggleResolvedTheme: () => void;
}

export function useTheme(): ThemeControls {
  const preference = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const systemPrefersDark = useMediaQuery(DARK_SCHEME_QUERY);
  const resolved = resolveTheme(preference, systemPrefersDark);

  const toggleResolvedTheme = useCallback(() => {
    setTheme(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setTheme]);

  return { preference, resolved, systemPrefersDark, setTheme, toggleResolvedTheme };
}
