import { modelRegistry } from '@/engine/registry';
import { lifNeuronModel } from '@/engine/neurons/lif';

/**
 * Register NEUROGENESIS models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerNeurogenesisModels(): void {
  if (!modelRegistry.has(lifNeuronModel.id)) {
    modelRegistry.register({ model: lifNeuronModel, laboratoryId: 'neurogenesis' });
  }
}
