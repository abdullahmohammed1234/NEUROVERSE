import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { readStorageItem, removeStorageItem, writeStorageJson } from '@/stores/storageStatus';
import {
  MAX_SAVED_RESEARCH_PACKAGES,
  RESEARCH_PACKAGE_LIBRARY_SCHEMA_VERSION,
  RESEARCH_PACKAGE_LIBRARY_STORAGE_KEY,
  sanitizeStoredResearchPackages,
  type ResearchPackage,
} from '@/experiments/researchPackage';

export {
  MAX_SAVED_RESEARCH_PACKAGES,
  RESEARCH_PACKAGE_LIBRARY_SCHEMA_VERSION,
  RESEARCH_PACKAGE_LIBRARY_STORAGE_KEY,
} from '@/experiments/researchPackage';

/**
 * Local research-package library (`neuroverse.research-packages`, schema 1).
 * Separate from the experiment library, sweep library, circuit library, and
 * per-lab run history. Every package is re-validated defensively on hydration;
 * packages with unsupported model or engine versions are kept as archived.
 */
interface PersistedResearchPackageLibrary {
  packages: ResearchPackage[];
}

export interface ResearchPackageLibraryState {
  packages: ResearchPackage[];
  addPackage: (pkg: ResearchPackage) => { ok: boolean; message: string };
  replacePackage: (pkg: ResearchPackage) => boolean;
  removePackage: (packageId: string) => void;
  clearPackages: () => void;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function migratePersistedResearchPackageLibrary(persisted: unknown): PersistedResearchPackageLibrary {
  if (isRecordObject(persisted)) {
    return { packages: sanitizeStoredResearchPackages(persisted.packages) };
  }
  return { packages: [] };
}

function createSafeStorage(): PersistStorage<PersistedResearchPackageLibrary> {
  return {
    getItem: (name) => {
      try {
        const raw = readStorageItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecordObject(parsed)) return null;
        const version = typeof parsed.version === 'number' ? parsed.version : 0;
        return { state: migratePersistedResearchPackageLibrary(parsed.state), version };
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      writeStorageJson(name, value);
    },
    removeItem: (name) => {
      removeStorageItem(name);
    },
  };
}

export const useResearchPackageStore = create<ResearchPackageLibraryState>()(
  persist(
    (set, get) => ({
      packages: [],
      addPackage: (pkg) => {
        const existing = get().packages;
        if (existing.some((item) => item.packageId === pkg.packageId)) {
          return { ok: false, message: `A research package with ID "${pkg.packageId}" is already in the library.` };
        }
        if (existing.length >= MAX_SAVED_RESEARCH_PACKAGES) {
          return {
            ok: false,
            message: `The package library is full (${MAX_SAVED_RESEARCH_PACKAGES} packages). Delete a package before adding another.`,
          };
        }
        set({ packages: [pkg, ...existing] });
        return { ok: true, message: 'Research package saved to the local package library.' };
      },
      replacePackage: (pkg) => {
        const existing = get().packages;
        if (!existing.some((item) => item.packageId === pkg.packageId)) return false;
        set({ packages: existing.map((item) => (item.packageId === pkg.packageId ? pkg : item)) });
        return true;
      },
      removePackage: (packageId) => {
        set({ packages: get().packages.filter((item) => item.packageId !== packageId) });
      },
      clearPackages: () => set({ packages: [] }),
    }),
    {
      name: RESEARCH_PACKAGE_LIBRARY_STORAGE_KEY,
      version: RESEARCH_PACKAGE_LIBRARY_SCHEMA_VERSION,
      storage: createSafeStorage(),
      partialize: (state) => ({ packages: state.packages }),
      migrate: (persisted) => migratePersistedResearchPackageLibrary(persisted),
      merge: (persisted, current) => ({
        ...current,
        packages: sanitizeStoredResearchPackages(
          isRecordObject(persisted) ? persisted.packages : undefined,
        ),
      }),
    },
  ),
);
