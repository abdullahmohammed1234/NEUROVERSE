/**
 * NEUROCHEM — educational neurotransmitter profiles and receptor-mode guide.
 *
 * Each profile gives a compact, cautious overview of one neurotransmitter:
 * synthesis, clearance, broad physiological roles, receptor families, selected
 * circuit associations, scientific nuance, and verified references. Profiles
 * are teaching summaries, not dosing or clinical guidance. The same simplified
 * concentration–occupancy model is used for every profile; the profiles are
 * not parameter sets for that model.
 */

export type NeurotransmitterId =
  | 'dopamine'
  | 'serotonin'
  | 'acetylcholine'
  | 'gaba'
  | 'glutamate'
  | 'norepinephrine';

export type ReceptorMode = 'ionotropic' | 'metabotropic';

export interface NeurotransmitterReceptorFamily {
  /** Receptor family or subtype name, for example "D1-like (D1, D5)". */
  readonly name: string;
  readonly mode: ReceptorMode;
  /** Short signalling summary (G-protein class or channel type). */
  readonly signalling: string;
  readonly notes: string;
}

export interface NeurotransmitterProfile {
  readonly id: NeurotransmitterId;
  readonly name: string;
  readonly abbreviation: string;
  /** Broad chemical class, for example "monoamine (catecholamine)". */
  readonly chemicalClass: string;
  /** Precursors and key enzymes, summarised. */
  readonly synthesis: string;
  /** Main reuptake and enzymatic clearance routes, summarised. */
  readonly clearance: string;
  /** Broad physiological roles, phrased as contributions rather than single purposes. */
  readonly roles: readonly string[];
  readonly receptorFamilies: readonly NeurotransmitterReceptorFamily[];
  /** Selected circuit or system associations. */
  readonly circuitAssociations: readonly string[];
  /** Scientific nuance and common oversimplifications to avoid. */
  readonly nuance: readonly string[];
  /** Verified reference IDs from the research reference registry. */
  readonly references: readonly string[];
}

export const NEUROTRANSMITTER_PROFILES: readonly NeurotransmitterProfile[] = [
  {
    id: 'dopamine',
    name: 'Dopamine',
    abbreviation: 'DA',
    chemicalClass: 'Monoamine (catecholamine)',
    synthesis:
      'Tyrosine is converted to L-DOPA by tyrosine hydroxylase (the rate-limiting step), then to dopamine by aromatic L-amino acid decarboxylase.',
    clearance:
      'Reuptake through the dopamine transporter (DAT) into presynaptic terminals, repackaging into vesicles by VMAT2, and enzymatic breakdown by monoamine oxidase (MAO) and catechol-O-methyltransferase (COMT).',
    roles: [
      'Movement initiation and modulation through basal ganglia circuits',
      'Motivation, reinforcement learning, and reward prediction error signalling',
      'Working memory and cognitive control through prefrontal circuits',
      'Modulation of hormone secretion, including prolactin inhibition via the tuberoinfundibular pathway',
    ],
    receptorFamilies: [
      {
        name: 'D1-like (D1, D5)',
        mode: 'metabotropic',
        signalling: 'Gαs/olf-coupled; generally increases cAMP and cellular excitability',
        notes: 'Expressed by direct-pathway striatal projection neurons and in cortex; generally lower affinity than D2-like receptors.',
      },
      {
        name: 'D2-like (D2, D3, D4)',
        mode: 'metabotropic',
        signalling: 'Gαi/o-coupled; generally decreases cAMP and inhibits calcium channels or opens potassium channels',
        notes: 'Expressed by indirect-pathway striatal projection neurons and many other neurons; D2 receptors also act as presynaptic autoreceptors.',
      },
    ],
    circuitAssociations: [
      'Nigrostriatal pathway: substantia nigra pars compacta to dorsal striatum, important for movement',
      'Mesolimbic pathway: ventral tegmental area to nucleus accumbens, amygdala, and hippocampus',
      'Mesocortical pathway: ventral tegmental area to prefrontal cortex',
      'Tuberoinfundibular pathway: hypothalamic neurons to the pituitary gland',
    ],
    nuance: [
      'Dopamine is not simply a "pleasure chemical". It contributes to movement, motivation, learning, and salience, and its neurons respond to both rewarding and aversive or salient events.',
      'Dopamine signals are better described in terms of reward prediction error and incentive salience than as a direct readout of pleasure.',
      'Parkinson\u2019s disease involves degeneration of nigrostriatal dopamine neurons, but its motor and non-motor features are complex and not explained by "low dopamine" alone.',
      'D1-like and D2-like receptors differ in distribution, affinity, and downstream effects, so the same dopamine signal can have different consequences in different cells.',
    ],
    references: ['gerfen-surmeier-2011', 'kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'serotonin',
    name: 'Serotonin',
    abbreviation: '5-HT',
    chemicalClass: 'Monoamine (indoleamine)',
    synthesis:
      'Tryptophan is converted to 5-hydroxytryptophan by tryptophan hydroxylase (TPH2 in the brain, rate-limiting), then to serotonin by aromatic L-amino acid decarboxylase.',
    clearance:
      'Reuptake through the serotonin transporter (SERT) into presynaptic terminals and enzymatic breakdown by monoamine oxidase (MAO-A and MAO-B).',
    roles: [
      'Modulation of mood, affect, and stress responses',
      'Sleep\u2013wake regulation, arousal, and thermoregulation',
      'Appetite, gastrointestinal function, and pain modulation',
      'Contributions to cognition, impulsivity, and social behaviour',
    ],
    receptorFamilies: [
      {
        name: '5-HT1 family (5-HT1A, 1B, 1D, 1E, 1F)',
        mode: 'metabotropic',
        signalling: 'Gαi/o-coupled; inhibitory, with 5-HT1A also acting as a presynaptic autoreceptor',
        notes: 'Widely expressed in cortex, hippocampus, raphe nuclei, and other regions.',
      },
      {
        name: '5-HT2 family (5-HT2A, 2B, 2C)',
        mode: 'metabotropic',
        signalling: 'Gαq/11-coupled; excitatory on many target cells',
        notes: '5-HT2A receptors are abundant in cortex and are an important site of action of several psychoactive compounds.',
      },
      {
        name: '5-HT3',
        mode: 'ionotropic',
        signalling: 'Ligand-gated cation channel; fast depolarising',
        notes: 'The only ionotropic serotonin receptor; found on neurons and in the gut.',
      },
      {
        name: '5-HT4, 5-HT6, 5-HT7',
        mode: 'metabotropic',
        signalling: 'Gαs-coupled; increases cAMP',
        notes: 'Often excitatory; contribute to learning, memory, and circadian regulation.',
      },
    ],
    circuitAssociations: [
      'Raphe nuclei (dorsal and median raphe) in the brainstem project widely to cortex, basal ganglia, hippocampus, amygdala, thalamus, and cerebellum',
      'Descending raphe projections to the spinal cord modulate pain and motor circuits',
      'Most of the body\u2019s serotonin lies outside the brain, mainly in the gastrointestinal tract and in platelets',
    ],
    nuance: [
      'Serotonin is not simply a "happiness chemical". Its effects depend on receptor subtype, brain region, and cell type, and no simple serotonin level maps onto happiness or mood.',
      'SSRIs block SERT and raise extracellular serotonin over hours, but clinical improvement in depression typically takes weeks when it occurs. The relationship between serotonin and mood is not one-to-one.',
      'Different 5-HT receptors can have opposing effects on the same neuron, and only 5-HT3 is ionotropic.',
      'Serotonin also regulates gut motility, blood vessel tone, and platelet function, so its peripheral roles are substantial.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'acetylcholine',
    name: 'Acetylcholine',
    abbreviation: 'ACh',
    chemicalClass: 'Choline ester (small-molecule neurotransmitter)',
    synthesis:
      'Choline is acetylated by choline acetyltransferase (ChAT) using acetyl-CoA. Choline is supplied partly by recycled acetylcholine and by uptake into the terminal.',
    clearance:
      'Rapid enzymatic hydrolysis in the synaptic cleft by acetylcholinesterase (AChE) into choline and acetate. Choline is taken back up by the high-affinity choline transporter and reused for synthesis.',
    roles: [
      'Excitation of skeletal muscle at the neuromuscular junction',
      'Autonomic control: preganglionic neurons of both divisions and postganglionic parasympathetic neurons',
      'Attention, arousal, and cortical activation',
      'Learning and memory through central cholinergic projections',
    ],
    receptorFamilies: [
      {
        name: 'Nicotinic ACh receptors (nAChR)',
        mode: 'ionotropic',
        signalling: 'Ligand-gated nonselective cation channels; fast depolarising',
        notes: 'Muscle-type and several neuronal subtypes; also present on presynaptic terminals where they can modulate transmitter release.',
      },
      {
        name: 'Muscarinic receptors (M1–M5)',
        mode: 'metabotropic',
        signalling: 'M1, M3, M5 couple to Gq/11; M2 and M4 couple to Gi/o',
        notes: 'Slower and longer-lasting than nicotinic effects. M2 receptors act as presynaptic autoreceptors.',
      },
    ],
    circuitAssociations: [
      'Basal forebrain cholinergic neurons (for example, nucleus basalis of Meynert and medial septal nuclei) project to neocortex and hippocampus',
      'Pedunculopontine and laterodorsal tegmental nuclei in the brainstem project to thalamus and midbrain',
      'Cholinergic interneurons in the striatum modulate basal ganglia circuits',
      'Lower motor neurons release acetylcholine at the neuromuscular junction',
    ],
    nuance: [
      'Acetylcholine is not only a "memory chemical". It also controls skeletal muscle, autonomic functions, attention, and cortical arousal.',
      'Acetylcholine has both ionotropic (nicotinic) and metabotropic (muscarinic) receptors, producing fast and slow effects that can differ in sign depending on the target cell.',
      'Cholinergic deficits occur in Alzheimer\u2019s disease and related disorders, but memory loss is not explained by acetylcholine alone and cholinesterase inhibitors do not stop disease progression.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'gaba',
    name: 'GABA',
    abbreviation: 'GABA',
    chemicalClass: 'Amino acid (\u03b3-aminobutyric acid)',
    synthesis:
      'Glutamate is converted to GABA by glutamate decarboxylase (GAD65 and GAD67), an enzyme that requires pyridoxal phosphate (vitamin B6) as a cofactor.',
    clearance:
      'Reuptake into presynaptic terminals and astrocytes by GABA transporters (GAT1\u20133). Astrocytic GABA transaminase converts GABA to succinic semialdehyde (GABA shunt), linking it back to the glutamate\u2013glutamine cycle.',
    roles: [
      'Fast and slow inhibition that shapes neuronal excitability and network oscillations',
      'Control of muscle tone and motor coordination through spinal and cerebellar circuits',
      'Modulation of arousal, anxiety, and sensory gating through cortical and limbic circuits',
      'Developmental signalling, where GABA can be depolarising in some immature neurons',
    ],
    receptorFamilies: [
      {
        name: 'GABAA receptors',
        mode: 'ionotropic',
        signalling: 'Ligand-gated chloride channels; fast hyperpolarising (or shunting) inhibition in mature neurons',
        notes: 'A major site of action for benzodiazepines, barbiturates, and some anaesthetics; GABAA receptors containing ρ subunits (formerly called GABAC receptors) are also ionotropic.',
      },
      {
        name: 'GABAB receptors',
        mode: 'metabotropic',
        signalling: 'Gi/o-coupled GPCR (GB1\u2013GB2 heterodimer); opens potassium channels and inhibits calcium channels',
        notes: 'Slow, prolonged inhibition; also acts as a presynaptic autoreceptor and heteroreceptor.',
      },
    ],
    circuitAssociations: [
      'Striatal spiny projection neurons, including direct and indirect pathway neurons, are GABAergic',
      'Cortical and hippocampal inhibitory interneurons, for example parvalbumin- and somatostatin-expressing cells',
      'Purkinje cells of the cerebellar cortex are GABAergic',
      'Output nuclei of the basal ganglia, GPi and SNr, are GABAergic',
    ],
    nuance: [
      'GABA is usually inhibitory in the adult brain, but the effect depends on the chloride gradient and on the receptor. In some developing or pathological states, GABAA activation can depolarise neurons.',
      'Inhibition can increase the activity of downstream cells by suppressing inhibitory neurons (disinhibition), so "inhibitory" does not mean "reduces brain activity" in every circuit.',
      'GABAB receptors are metabotropic and slow, so GABA\u2019s effects are not limited to fast synaptic inhibition.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'glutamate',
    name: 'Glutamate',
    abbreviation: 'Glu',
    chemicalClass: 'Amino acid',
    synthesis:
      'Neurons convert glutamine to glutamate via phosphate-activated glutaminase; glutamate can also be formed from \u03b1-ketoglutarate by transamination. Glutamate is packaged into synaptic vesicles by VGLUT transporters.',
    clearance:
      'Rapid reuptake by excitatory amino acid transporters, mainly EAAT2 (GLT-1) and EAAT1 (GLAST) on astrocytes and EAAT3/EAAT4 on neurons. Astrocytes convert glutamate to glutamine (glutamine synthetase), which is returned to neurons.',
    roles: [
      'Main fast excitatory neurotransmission in the vertebrate central nervous system',
      'Synaptic plasticity underlying learning and memory, including long-term potentiation and depression',
      'Sensory processing, motor control, and development',
      'Metabolic precursor for GABA and part of the glutamate\u2013glutamine cycle',
    ],
    receptorFamilies: [
      {
        name: 'AMPA receptors',
        mode: 'ionotropic',
        signalling: 'Ligand-gated cation channels; fast excitatory currents',
        notes: 'Mediate most fast excitatory synaptic transmission in the brain.',
      },
      {
        name: 'Kainate receptors',
        mode: 'ionotropic',
        signalling: 'Ligand-gated cation channels; fast excitatory currents with presynaptic and postsynaptic roles',
        notes: 'Contribute to synaptic transmission and network oscillations.',
      },
      {
        name: 'NMDA receptors',
        mode: 'ionotropic',
        signalling: 'Ligand-gated cation channels with high calcium permeability; require glycine or D-serine as co-agonist and are blocked by Mg\u00b2\u207a at resting potential',
        notes: 'Voltage dependence makes NMDA receptors coincidence detectors important for plasticity.',
      },
      {
        name: 'Metabotropic glutamate receptors (mGlu1\u20138)',
        mode: 'metabotropic',
        signalling: 'Group I (mGlu1, 5) couple to Gq/11; group II (mGlu2, 3) and group III (mGlu4, 6, 7, 8) couple to Gi/o',
        notes: 'Modulate excitability and transmitter release on slower timescales.',
      },
    ],
    circuitAssociations: [
      'Cortical pyramidal neurons and their corticocortical and corticofugal projections',
      'Hippocampal circuits: perforant path, mossy fibres, and Schaffer collaterals',
      'Thalamocortical and cerebellar granule cell parallel-fibre projections',
      'Subthalamic nucleus neurons in the basal ganglia',
    ],
    nuance: [
      'Glutamate is not inherently harmful. It is the main excitatory neurotransmitter and is essential for normal brain function.',
      'Excitotoxicity occurs when extracellular glutamate accumulates and receptors are excessively activated, for example during ischaemia or in some neurodegenerative conditions. That is a pathological mechanism, not a normal property of glutamate.',
      'Glutamate in the brain is largely separated from dietary glutamate by the blood\u2013brain barrier, so dietary intake is not equivalent to brain glutamate levels.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'norepinephrine',
    name: 'Norepinephrine',
    abbreviation: 'NE',
    chemicalClass: 'Monoamine (catecholamine)',
    synthesis:
      'Dopamine is converted to norepinephrine by dopamine \u03b2-hydroxylase inside synaptic vesicles (with tyrosine and L-DOPA as upstream precursors). In the adrenal medulla and some brainstem neurons, norepinephrine can be further converted to epinephrine.',
    clearance:
      'Reuptake through the norepinephrine transporter (NET) into presynaptic terminals, with extraneuronal uptake and enzymatic breakdown by monoamine oxidase (MAO) and catechol-O-methyltransferase (COMT).',
    roles: [
      'Arousal, alertness, vigilance, and attention',
      'Sleep\u2013wake regulation and responses to stress',
      'Sympathetic control of heart rate, blood pressure, and other autonomic functions',
      'Modulation of learning and memory through actions in cortex, hippocampus, and amygdala',
    ],
    receptorFamilies: [
      {
        name: '\u03b11 adrenergic receptors (\u03b11A, \u03b11B, \u03b11D)',
        mode: 'metabotropic',
        signalling: 'Gq/11-coupled; generally excitatory',
        notes: 'Important for smooth muscle contraction and peripheral sympathetic effects.',
      },
      {
        name: '\u03b12 adrenergic receptors (\u03b12A, \u03b12B, \u03b12C)',
        mode: 'metabotropic',
        signalling: 'Gi/o-coupled; inhibitory',
        notes: '\u03b12A receptors act as presynaptic autoreceptors that limit further norepinephrine release.',
      },
      {
        name: '\u03b2 adrenergic receptors (\u03b21, \u03b22, \u03b23)',
        mode: 'metabotropic',
        signalling: 'Gs-coupled; generally excitatory',
        notes: 'Mediate sympathetic effects on the heart and other organs; \u03b23 receptors contribute to lipid metabolism.',
      },
    ],
    circuitAssociations: [
      'Locus coeruleus in the pons: the main source of norepinephrine in the brain, projecting widely to cortex, hippocampus, amygdala, thalamus, cerebellum, and spinal cord',
      'Lateral tegmental noradrenergic neurons projecting to brainstem, hypothalamus, and spinal cord',
      'Sympathetic postganglionic neurons releasing norepinephrine onto peripheral targets',
      'Adrenal medulla releasing norepinephrine and epinephrine into the bloodstream as hormones',
    ],
    nuance: [
      'Norepinephrine is not simply the "fight-or-flight chemical". Locus coeruleus activity tracks arousal, vigilance, and behavioural state and modulates attention and memory.',
      'Norepinephrine is both a neurotransmitter (in the central nervous system and sympathetic postganglionic neurons) and a hormone (released from the adrenal medulla into the blood).',
      'All norepinephrine receptors are metabotropic GPCRs. There are no ionotropic norepinephrine receptors.',
      'Autoreceptors and receptor subtype distribution shape the effect of norepinephrine, so the same molecule can excite some cells and inhibit others.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
];

export const NEUROTRANSMITTER_IDS: readonly NeurotransmitterId[] = NEUROTRANSMITTER_PROFILES.map(
  (profile) => profile.id,
);

export const NEUROTRANSMITTER_BY_ID: Readonly<Record<NeurotransmitterId, NeurotransmitterProfile>> =
  Object.fromEntries(NEUROTRANSMITTER_PROFILES.map((profile) => [profile.id, profile])) as Record<
    NeurotransmitterId,
    NeurotransmitterProfile
  >;

/* ------------------------------------------------ receptor mode comparison */

export interface ReceptorModeEntry {
  readonly mode: ReceptorMode;
  readonly label: string;
  readonly timescale: string;
  readonly description: string;
  readonly examples: readonly string[];
  readonly caution: string;
}

export const RECEPTOR_MODE_GUIDE: readonly ReceptorModeEntry[] = [
  {
    mode: 'ionotropic',
    label: 'Ionotropic receptors',
    timescale: 'Fast, milliseconds',
    description:
      'The receptor is itself a ligand-gated ion channel. Binding of the neurotransmitter opens a pore, and ions flow across the membrane, changing the membrane potential within milliseconds.',
    examples: [
      'Nicotinic ACh receptors (Na\u207a, K\u207a; excitatory)',
      'GABAA receptors (Cl\u207b; usually inhibitory in mature neurons)',
      'AMPA, kainate, and NMDA glutamate receptors (cation channels; excitatory)',
      '5-HT3 receptors (cation channel; excitatory)',
    ],
    caution:
      'Fast does not always mean excitatory: GABAA receptors are ionotropic and usually hyperpolarising or shunting.',
  },
  {
    mode: 'metabotropic',
    label: 'Metabotropic receptors',
    timescale: 'Slower, tens of milliseconds to minutes or longer',
    description:
      'The receptor is a G-protein-coupled receptor. Binding activates intracellular G proteins and downstream effectors, which can open or close ion channels or change enzyme activity and gene expression.',
    examples: [
      'Dopamine D1-like and D2-like receptors',
      'Serotonin 5-HT1, 5-HT2, 5-HT4, 5-HT6, and 5-HT7 receptors',
      'Muscarinic ACh receptors (M1\u2013M5)',
      'GABAB receptors',
      'Metabotropic glutamate receptors (mGlu1\u20138)',
      'All adrenergic receptors (\u03b11, \u03b12, \u03b2)',
    ],
    caution:
      'Metabotropic signalling involves many steps that are not simulated here. The schematic shows only the broad distinction between fast channel opening and slower G-protein-mediated modulation.',
  },
];

export const NEUROCHEM_PROFILE_CAUTION =
  'These profiles are concise teaching summaries. A neurotransmitter\u2019s effect depends on receptor subtype, receptor location, cell type, circuit context, concentration, and timing. No profile is a complete account, and nothing here is medical advice.';
