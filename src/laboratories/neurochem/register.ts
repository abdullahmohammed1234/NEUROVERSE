import { modelRegistry } from '@/engine/registry';
import { neurochemModel } from '@/engine/synapses/neurochem';

/**
 * Register NEUROCHEM models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerNeurochemModels(): void {
  if (!modelRegistry.has(neurochemModel.id)) {
    modelRegistry.register({ model: neurochemModel, laboratoryId: 'neurochem' });
  }
}
