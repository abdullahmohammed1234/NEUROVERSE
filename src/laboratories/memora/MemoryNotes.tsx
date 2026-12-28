import { ReferenceList } from '@/components/scientific/ReferenceList';
import { getReference } from '@/research';
import { hopfieldModel } from '@/engine/networks/hopfield';
import { stdpModel } from '@/engine/synapses/stdp';

/** All MEMORA sources: STDP, associative memory, plus the LTP and Hebb background readings. */
const MEMORA_REFERENCE_IDS: readonly string[] = [
  'hebb-1949',
  'bliss-lomo-1973',
  'markram-1997',
  'bi-poo-1998',
  'song-abbott-2000',
  'caporale-dan-2008',
  'gerstner-2014',
  'hopfield-1982',
  'hertz-krogh-palmer-1991',
  'amit-gutfreund-sompolinsky-1985',
];

const MODEL_COMPARISON: readonly {
  readonly aspect: string;
  readonly plasticity: string;
  readonly associative: string;
}[] = [
  {
    aspect: 'What is modelled',
    plasticity: 'One synapse between two neurons (pre and post).',
    associative: 'A recurrent network of N bipolar neurons (+1 / −1).',
  },
  {
    aspect: 'What changes',
    plasticity: 'Synaptic weight w changes after each spike pair, within [w_min, w_max].',
    associative: 'Neuron states change during retrieval; weights are fixed once patterns are stored.',
  },
  {
    aspect: 'Learning rule',
    plasticity: 'Pair-based STDP: Δw = +A+·exp(−Δt/τ+) for Δt > 0, −A−·exp(Δt/τ−) for Δt < 0, 0 at Δt = 0, with Δt = t_post − t_pre.',
    associative: 'Hebbian outer products: w_ij = (1/N) Σ_μ x_i^μ x_j^μ for i ≠ j, zero diagonal, symmetric.',
  },
  {
    aspect: 'Experiment',
    plasticity: 'Move pre and post spikes (live), then run explicit spike trains with all-to-all pairing.',
    associative: 'Store patterns, corrupt a target cue with seeded bit flips, retrieve up to an iteration limit.',
  },
  {
    aspect: 'Measured',
    plasticity: 'Timing difference, learning window, Δw, weight before and after, clipped pairs.',
    associative: 'Retrieval accuracy, exact recall, bit errors, iterations, convergence, overlap, energy E.',
  },
  {
    aspect: 'Randomness',
    plasticity: 'Deterministic: no random numbers are drawn.',
    associative: 'Deterministic when p = 0; seeded mulberry32 corruption when p > 0 (seed recorded).',
  },
];

/**
 * MEMORA · Memory Research Notes. Scientific explanations, equations,
 * assumptions, and verified references for both MEMORA models.
 */
export function MemoryNotes() {
  const references = MEMORA_REFERENCE_IDS.map((id) => getReference(id)).filter(
    (reference): reference is NonNullable<typeof reference> => reference !== undefined,
  );
  const referenceCount = references.length;

  return (
    <article className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
      <header className="border-b border-line pb-6">
        <p className="label-mono text-orange-text">MEMORA · Research notes · Available · M2</p>
        <h1 className="mt-3 font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-ink">
          Memory Research Notes
        </h1>
        <p className="mt-3 max-w-[64ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          MEMORA contains two related but distinct models: a single-synapse spike-timing-dependent
          plasticity rule and a Hopfield-style associative memory network. These notes set out the
          equations, conventions, assumptions, and limitations behind both, and explain why neither
          one is a theory of human memory. Every claim is tied to a source in the reference list.
        </p>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 space-y-12 lg:col-span-8">
          <section aria-labelledby="notes-two-ideas">
            <h2 id="notes-two-ideas" className="label-mono border-b border-line pb-2 text-muted">
              <span className="mr-2.5 text-orange-text">01</span>Two ideas, two models
            </h2>
            <p className="mt-4 max-w-[68ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Synaptic plasticity is the activity-dependent change of a connection between neurons.
              Associative memory is the retrieval of a stored pattern from a partial or noisy cue.
              They are often linked — Hebb&rsquo;s postulate proposed that coincident activity
              strengthens connections [1], and LTP was the first well-studied long-lasting example
              [2] — but they are modelled separately here. The STDP studio changes one synapse; the
              Hopfield lab uses fixed Hebbian weights to retrieve patterns. No weights are shared
              between the two tabs, and neither tab feeds the other.
            </p>
            <div className="mt-4 overflow-x-auto rounded-sm border border-line">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Comparison of the MEMORA synaptic plasticity and associative memory models
                </caption>
                <thead className="bg-raised">
                  <tr className="border-b border-line-strong">
                    <th scope="col" className="label-mono px-3 py-2.5 text-muted">
                      Aspect
                    </th>
                    <th scope="col" className="label-mono px-3 py-2.5 text-muted">
                      Synaptic plasticity studio (STDP)
                    </th>
                    <th scope="col" className="label-mono px-3 py-2.5 text-muted">
                      Associative memory lab (Hopfield)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {MODEL_COMPARISON.map((row) => (
                    <tr key={row.aspect}>
                      <th scope="row" className="px-3 py-3 align-top text-xs font-medium text-ink">
                        {row.aspect}
                      </th>
                      <td className="px-3 py-3 align-top text-[13px] leading-relaxed text-ink-soft">
                        {row.plasticity}
                      </td>
                      <td className="px-3 py-3 align-top text-[13px] leading-relaxed text-ink-soft">
                        {row.associative}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="notes-stdp">
            <h2 id="notes-stdp" className="label-mono border-b border-line pb-2 text-muted">
              <span className="mr-2.5 text-orange-text">02</span>Synaptic plasticity: STDP
            </h2>
            <p className="mt-4 max-w-[68ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              The studio implements a pair-based, phenomenological STDP rule [3, 4, 5, 6]. Timing is
              defined as Δt = t_post − t_pre. A presynaptic spike before a postsynaptic spike
              (Δt &gt; 0) potentiates the synapse by +A+·exp(−Δt/τ+). A postsynaptic spike before a
              presynaptic one (Δt &lt; 0) depresses it by −A−·exp(Δt/τ−). Coincident spikes
              (Δt = 0) produce no change under this convention. The new weight is clipped to the
              configured bounds: w_new = clip(w + Δw, w_min, w_max).
            </p>
            <p className="mt-3 max-w-[68ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              The multi-pair protocol uses explicit spike trains and{' '}
              <span className="font-medium text-ink">all-to-all pairing</span>: every presynaptic
              spike is paired with every postsynaptic spike once, applied at the later spike&rsquo;s
              time, with clipping after each pair. The protocol is deterministic and independent of
              the timestep. The rule summarises many mechanisms in two exponentials; it omits
              triplet interactions, calcium dynamics, receptor saturation, neuromodulation, dendritic
              integration, and interactions between neighbouring synapses. Its illustrative defaults
              (A+ = A− = 0.05, τ+ = τ− = 20 ms, bounds [0, 1]) are teaching values, not measured
              constants for any particular synapse.
            </p>
          </section>

          <section aria-labelledby="notes-hopfield">
            <h2 id="notes-hopfield" className="label-mono border-b border-line pb-2 text-muted">
              <span className="mr-2.5 text-orange-text">03</span>Associative memory: Hopfield network
            </h2>
            <p className="mt-4 max-w-[68ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              The lab is a Hopfield-style network [7, 8] with bipolar states s_i ∈ {'{'}−1, +1{'}'}.
              Stored patterns x^μ ∈ {'{'}−1, +1{'}'}^N are encoded in symmetric weights with a zero
              diagonal: w_ij = (1/N) Σ_μ x_i^μ x_j^μ for i ≠ j and w_ii = 0 [1, 8]. During
              retrieval, neuron i computes its local field h_i = Σ_j w_ij s_j and takes sign(h_i);
              when h_i = 0 it keeps its current state. Asynchronous updates visit neurons 0…N−1 in
              order using the latest state; synchronous updates compute every new state from the
              previous one. Convergence is declared when a full iteration changes nothing. The
              energy E = −½ Σ_{'{i,j}'} w_ij s_i s_j is tracked after every iteration. Energy is
              guaranteed not to increase at a single-neuron flip under asynchronous updates because
              the weights are symmetric with zero diagonal and ties do not flip; synchronous updates
              carry no such guarantee and can oscillate, so the iteration limit is a real stopping
              rule [8].
            </p>
            <p className="mt-3 max-w-[68ch] text-[0.9375rem] leading-relaxed text-ink-soft">
              Storage capacity is limited: for random patterns the conventional result is about
              0.138·N patterns [9], and interference grows as patterns are added. The dynamics can
              settle in states that were never stored — mixtures, complements, and spurious
              attractors — and the outcome depends on cue overlap, the update scheme and order, and
              the initialization (the lab can start from the cue or from its sign-inverted copy).
              Retrieval accuracy is defined as the fraction of retrieved bits that equal the target,
              1 − bitErrorsAfter / N, and exact recall requires every bit to match. A run that
              converges to a different state is reported as not recalled.
            </p>
          </section>

          <section aria-labelledby="notes-human-memory">
            <h2 id="notes-human-memory" className="label-mono border-b border-line pb-2 text-muted">
              <span className="mr-2.5 text-orange-text">04</span>Why neither model is human memory
            </h2>
            <ul className="mt-4 space-y-3">
              {[
                'Synaptic plasticity experiments (for example [3, 4]) measure specific synapses under specific preparation conditions. They show that timing-dependent changes exist; they do not show that one exponential rule describes all synapses or all learning.',
                'A Hopfield network is an abstract recurrent model [7]. Its binary neurons, symmetric weights, and single energy function are deliberate simplifications, not measurements of brain circuits.',
                'Human memory is spread across multiple systems and brain regions. It includes encoding, consolidation, reconsolidation, forgetting, and reconstruction. Recalling a noisy binary pattern is a useful analogy for pattern completion, not a model of remembering.',
                'The lab reports what the equations compute — weight changes, bit errors, energy, convergence — and makes no claim about emotion, intelligence, memory disorders, or any individual person.',
              ].map((note) => (
                <li key={note} className="border-l-2 border-line-strong pl-3 text-sm leading-relaxed text-ink-soft">
                  {note}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="rounded-sm border border-line bg-raised px-4 py-4">
            <h2 className="label-mono text-muted">Registered models behind these notes</h2>
            <dl className="mt-3 divide-y divide-line text-sm">
              {[
                ['Synaptic plasticity', `${stdpModel.id} · v${stdpModel.version}`],
                ['Associative memory', `${hopfieldModel.id} · v${hopfieldModel.version}`],
              ].map(([term, detail]) => (
                <div key={term} className="py-2 first:pt-0 last:pb-0">
                  <dt className="text-xs text-muted">{term}</dt>
                  <dd className="mt-0.5 font-mono text-xs text-ink">{detail}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Both models are deterministic or explicitly seeded, registered in the shared model
              registry, and document their assumptions and limits in the workspace and in{' '}
              <span className="font-mono text-[11px]">docs/science/</span>.
            </p>
          </div>

          <h2 className="label-mono mt-8 border-b border-line pb-2 text-muted">References</h2>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {referenceCount} sources: Hebb&rsquo;s learning postulate, LTP, STDP experiments, the
            pair-based rule, the Hopfield network, and its capacity. Every entry was checked against
            the publisher, PubMed, Crossref, or DOI record before inclusion.
          </p>
          <ReferenceList referenceIds={MEMORA_REFERENCE_IDS} className="mt-4" />

          <div className="mt-8 rounded-sm border border-line bg-paper px-4 py-3.5">
            <p className="label-mono text-muted">Try this next</p>
            <ol className="mt-2 list-decimal space-y-2 pl-4 text-sm leading-relaxed text-ink-soft">
              <li>In Synaptic plasticity, compare Δt = +10 ms and Δt = −10 ms with symmetric parameters.</li>
              <li>Push the spike trains until clipping occurs; check the clipped count in the pair table.</li>
              <li>In Associative memory, store a fourth pattern and compare recall accuracy with three patterns.</li>
              <li>Switch between asynchronous and synchronous updates; compare convergence and energy.</li>
            </ol>
          </div>
        </aside>
      </div>
    </article>
  );
}
