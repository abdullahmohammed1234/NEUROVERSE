import { modelRegistry } from '@/engine/registry';
import { artificialNetworkModel } from '@/engine/learning/artificial';
import { rateTimingModel } from '@/engine/networks/rate-coding';
import { spikingNetworkModel } from '@/engine/networks/spiking';

/**
 * Register NEUROSYNTH models when this laboratory's lazy chunk loads.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerNeurosynthModels(): void {
  const builtIns = [
    { model: artificialNetworkModel, laboratoryId: 'neurosynth' },
    { model: spikingNetworkModel, laboratoryId: 'neurosynth' },
    { model: rateTimingModel, laboratoryId: 'neurosynth' },
  ];
  for (const { model, laboratoryId } of builtIns) {
    if (!modelRegistry.has(model.id)) {
      modelRegistry.register({ model, laboratoryId });
    }
  }
}
