import { modelRegistry } from '@/engine/registry';
import { hopfieldModel } from '@/engine/networks/hopfield';
import { stdpModel } from '@/engine/synapses/stdp';

/**
 * Register MEMORA models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerMemoraModels(): void {
  if (!modelRegistry.has(stdpModel.id)) {
    modelRegistry.register({ model: stdpModel, laboratoryId: 'memora' });
  }
  if (!modelRegistry.has(hopfieldModel.id)) {
    modelRegistry.register({ model: hopfieldModel, laboratoryId: 'memora' });
  }
}
