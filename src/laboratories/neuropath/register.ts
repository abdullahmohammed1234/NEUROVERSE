import { modelRegistry } from '@/engine/registry';
import { basalGangliaModel } from '@/engine/networks/basal-ganglia';

/**
 * Register NEUROPATH models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerNeuropathModels(): void {
  if (!modelRegistry.has(basalGangliaModel.id)) {
    modelRegistry.register({ model: basalGangliaModel, laboratoryId: 'neuropath' });
  }
}
