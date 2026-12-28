import { create } from 'zustand';

export type PreviewFigure = 'neuron' | 'circuit' | 'spatial';

interface WorkspaceState {
  /** Selected static figure in the experiment workspace. Survives navigation. */
  previewFigure: PreviewFigure;
  setPreviewFigure: (figure: PreviewFigure) => void;
}

/** In-memory workspace UI state. Cleared on reload; kept across route changes. */
export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  previewFigure: 'neuron',
  setPreviewFigure: (previewFigure) => set({ previewFigure }),
}));
