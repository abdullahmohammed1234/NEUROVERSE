import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { PREFERENCES_STORAGE_KEY, type ThemePreference } from '@/services/theme';
import { createSafeStateStorage } from '@/stores/storageStatus';

interface PreferencesState {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
}

/**
 * User preferences that survive reloads. Kept small on purpose: only the
 * theme preference belongs here today.
 */
export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      storage: createJSONStorage(() => createSafeStateStorage()),
      partialize: (state) => ({ theme: state.theme }),
      version: 0,
    },
  ),
);
