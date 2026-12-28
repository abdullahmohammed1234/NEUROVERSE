import { ddmModel } from '@/engine/cognition/ddm';
import { artificialNetworkModel } from '@/engine/learning/artificial';
import { lifNeuronModel } from '@/engine/neurons/lif';
import { basalGangliaModel } from '@/engine/networks/basal-ganglia';
import { hopfieldModel } from '@/engine/networks/hopfield';
import { rateTimingModel } from '@/engine/networks/rate-coding';
import { spikingNetworkModel } from '@/engine/networks/spiking';
import { modelRegistry } from '@/engine/registry';
import { wavesModel } from '@/engine/signals/waves';
import { neurochemModel } from '@/engine/synapses/neurochem';
import { stdpModel } from '@/engine/synapses/stdp';

/**
 * Register all built-in scientific models in one call. Kept for tests and
 * tooling that need the full registry without opening a workspace. The
 * application itself registers each laboratory's models from that
 * laboratory's lazy workspace chunk (see `src/laboratories/<id>/register.ts`),
 * so the entry bundle does not contain model code for unopened laboratories.
 * Idempotent: calling it again does not throw or duplicate entries.
 */
export function registerBuiltInModels(): void {
  const builtIns = [
    { model: lifNeuronModel, laboratoryId: 'neurogenesis' },
    { model: stdpModel, laboratoryId: 'memora' },
    { model: hopfieldModel, laboratoryId: 'memora' },
    { model: artificialNetworkModel, laboratoryId: 'neurosynth' },
    { model: spikingNetworkModel, laboratoryId: 'neurosynth' },
    { model: rateTimingModel, laboratoryId: 'neurosynth' },
    { model: ddmModel, laboratoryId: 'cognition' },
    { model: wavesModel, laboratoryId: 'waves' },
    { model: basalGangliaModel, laboratoryId: 'neuropath' },
    { model: neurochemModel, laboratoryId: 'neurochem' },
  ];
  for (const { model, laboratoryId } of builtIns) {
    if (!modelRegistry.has(model.id)) {
      modelRegistry.register({ model, laboratoryId });
    }
  }
}
