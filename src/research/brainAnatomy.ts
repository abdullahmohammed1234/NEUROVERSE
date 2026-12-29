/**
 * NEUROSCAPE — curated brain anatomy and connectivity data.
 *
 * This module is the single source of truth for the ten represented brain
 * regions, the curated educational connections between them, and the guided
 * exploration paths. It contains no simulation model: NEUROSCAPE is an
 * anatomical and connectivity explorer.
 *
 * Geometry is a deliberately simplified educational schematic. The viewer
 * builds a procedural folded cortical shell, a shaped cerebellum, and a
 * tapered brainstem; the region entries below supply coarse display volumes
 * for deep structures. Shapes, positions, and sizes are display parameters,
 * not stereotaxic coordinates, not measurements, and not anatomically
 * precise. Each region is a coarse lumped label; real nuclei and areas are
 * subdivided and vary between individuals.
 *
 * Connection types:
 *  - 'anatomical': a direct or well-established anatomical projection or
 *    fibre tract between the represented regions (solid line).
 *  - 'educational-pathway': a simplified multi-structure or polysynaptic route
 *    compressed into one edge (dashed line). It is not a single direct fibre.
 *  - 'functional-association': a documented functional interaction that is
 *    not claimed to be a direct anatomical connection (dotted line).
 *
 * Reference IDs resolve against src/research/referenceRegistry.ts and are
 * checked by tests/unit/brain-anatomy.test.ts. See
 * docs/science/brain-anatomy-connectivity.md.
 */

export type BrainRegionId =
  | 'frontal'
  | 'parietal'
  | 'temporal'
  | 'occipital'
  | 'cerebellum'
  | 'brainstem'
  | 'hippocampus'
  | 'amygdala'
  | 'thalamus'
  | 'basal-ganglia';

export type BrainRegionGroup = 'cerebral-cortex' | 'subcortical' | 'hindbrain' | 'brainstem';

export const BRAIN_REGION_GROUP_LABELS: Readonly<Record<BrainRegionGroup, string>> = {
  'cerebral-cortex': 'Cerebral cortex',
  subcortical: 'Subcortical structures',
  hindbrain: 'Hindbrain',
  brainstem: 'Brainstem',
};

export type BrainRegionSide = 'left' | 'right' | 'midline';

/** One coarse ellipsoid display volume for a region, in display units. */
export interface BrainRegionShape {
  readonly side: BrainRegionSide;
  /** Centre [x, y, z]: x > 0 right, y > 0 superior, z > 0 anterior. Display units only. */
  readonly center: readonly [number, number, number];
  /** Ellipsoid semi-axes [x, y, z] in display units. */
  readonly radii: readonly [number, number, number];
  /** Euler rotation in radians (right-side orientation; left side is mirrored). */
  readonly rotation?: readonly [number, number, number];
}

export interface BrainRegion {
  readonly id: BrainRegionId;
  readonly name: string;
  /** Short label for diagrams, for example "Cortex: frontal". */
  readonly shortLabel: string;
  readonly group: BrainRegionGroup;
  /** True when the region is represented on both sides. */
  readonly bilateral: boolean;
  readonly shapes: readonly BrainRegionShape[];
  /** Anatomical location in plain language. */
  readonly location: string;
  /** Broad functional associations; deliberately not single "centres". */
  readonly functions: readonly string[];
  /** Anatomical nuance and limits of the simplified representation. */
  readonly nuance: readonly string[];
  /** Verified reference IDs from the research reference registry. */
  readonly references: readonly string[];
}

function bilateral(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  rotation?: readonly [number, number, number],
): BrainRegionShape[] {
  const left: BrainRegionShape = {
    side: 'left',
    center: [-x, y, z],
    radii: [rx, ry, rz],
    ...(rotation ? { rotation: [rotation[0], -rotation[1], -rotation[2]] as const } : {}),
  };
  const right: BrainRegionShape = {
    side: 'right',
    center: [x, y, z],
    radii: [rx, ry, rz],
    ...(rotation ? { rotation } : {}),
  };
  return [left, right];
}

function midline(
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): BrainRegionShape[] {
  return [{ side: 'midline', center: [0, y, z], radii: [rx, ry, rz] }];
}

export const BRAIN_REGIONS: readonly BrainRegion[] = [
  {
    id: 'frontal',
    name: 'Frontal lobe',
    shortLabel: 'Frontal',
    group: 'cerebral-cortex',
    bilateral: true,
    shapes: bilateral(0.95, 0.75, 1.45, 0.92, 0.85, 1.0),
    location:
      'Anterior part of each cerebral hemisphere, from the frontal pole back to the central sulcus, above the lateral fissure. It includes motor, premotor, and prefrontal areas.',
    functions: [
      'Voluntary movement control through primary motor and premotor areas',
      'Executive functions such as planning, working memory, and cognitive control, mainly in prefrontal cortex',
      'Speech production, usually involving Broca\u2019s area in the dominant hemisphere',
      'Top-down modulation of sensory processing, memory, and emotion through connections with other regions',
    ],
    nuance: [
      'The frontal lobe is not one function. Motor, premotor, prefrontal, and orbitofrontal regions have different roles and connections.',
      'Functional localisation is not strict: complex behaviours depend on distributed networks that include many regions.',
      'Hemispheric specialisation such as language dominance is common but not uniform across individuals.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'parietal',
    name: 'Parietal lobe',
    shortLabel: 'Parietal',
    group: 'cerebral-cortex',
    bilateral: true,
    shapes: bilateral(0.95, 1.05, -0.15, 0.9, 0.8, 0.95),
    location:
      'Posterior to the central sulcus and superior to the temporal lobe, extending back to the occipital lobe.',
    functions: [
      'Somatosensory processing in the postcentral gyrus',
      'Spatial attention and sensorimotor integration in posterior parietal cortex',
      'Spatial representation and navigation, interacting with the hippocampus and frontal cortex',
      'Contributions to numerical and visuospatial processing',
    ],
    nuance: [
      'The parietal lobe contains functionally distinct areas, from primary somatosensory cortex to multimodal association cortex.',
      'Dorsal and ventral attention or spatial systems are convenient labels for overlapping networks, not isolated modules.',
      'Damage can produce disorders such as hemispatial neglect, but symptoms depend on lesion location and are not one uniform syndrome.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'temporal',
    name: 'Temporal lobe',
    shortLabel: 'Temporal',
    group: 'cerebral-cortex',
    bilateral: true,
    shapes: bilateral(1.55, -0.35, 0.25, 0.55, 0.6, 1.05),
    location:
      'Lateral part of each cerebral hemisphere below the lateral (Sylvian) fissure, extending from the temporal pole toward the occipital lobe. It contains auditory cortex, language-related areas, and medial temporal structures.',
    functions: [
      'Auditory processing in superior temporal cortex',
      'Language comprehension, usually involving Wernicke\u2019s area and surrounding cortex in the dominant hemisphere',
      'Visual object and face recognition along the ventral visual stream',
      'Memory and emotion through the medial temporal structures hippocampus and amygdala, shown separately in this schematic',
    ],
    nuance: [
      'The temporal lobe includes both neocortex and medial temporal structures. Hippocampus and amygdala are drawn as separate regions here.',
      'Language functions are usually lateralised to the left hemisphere but vary between individuals.',
      'Category-selective responses, for example to faces, are useful findings, but no area processes a single category in isolation.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'occipital',
    name: 'Occipital lobe',
    shortLabel: 'Occipital',
    group: 'cerebral-cortex',
    bilateral: true,
    shapes: bilateral(0.82, 0.5, -1.65, 0.78, 0.72, 0.82),
    location: 'Posterior pole of each cerebral hemisphere, above the cerebellum.',
    functions: [
      'Primary visual processing in primary visual cortex (V1)',
      'Early and intermediate analysis of orientation, motion, colour, and depth',
      'Origin of the dorsal and ventral visual streams that project to parietal and temporal cortex',
    ],
    nuance: [
      'Visual processing extends far beyond the occipital lobe; parietal and temporal areas are essential for spatial vision, motion, and object recognition.',
      'Retinotopic maps are systematic, but cortical magnification varies across the visual field.',
      'The visual pathway begins in the retina and passes through the lateral geniculate nucleus of the thalamus before reaching occipital cortex. Retina and geniculate nucleus are not shown separately.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'cerebellum',
    name: 'Cerebellum',
    shortLabel: 'Cerebellum',
    group: 'hindbrain',
    bilateral: true,
    shapes: bilateral(0.72, -1.15, -1.45, 0.78, 0.5, 0.72),
    location:
      'Posterior fossa, dorsal to the brainstem and inferior to the occipital lobes, with two lateral hemispheres and a midline vermis.',
    functions: [
      'Coordination and timing of movement',
      'Motor learning and adaptation, for example adaptation of eye movements and reaching',
      'Error detection and prediction through climbing-fibre and mossy-fibre inputs',
      'Contributions to some cognitive and affective processes, an area of active research',
    ],
    nuance: [
      'The cerebellum does not initiate movement. It modulates and refines motor and other circuits through connections with the brainstem, thalamus, and cortex.',
      'Cerebellar cortex has a highly uniform circuit architecture, but its inputs and outputs are distributed across different functional zones.',
      'Non-motor roles are recognised but should not be overstated. The cerebellum is not a single "cognition centre".',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'brainstem',
    name: 'Brainstem',
    shortLabel: 'Brainstem',
    group: 'brainstem',
    bilateral: false,
    shapes: midline(-1.55, -0.35, 0.3, 0.82, 0.36),
    location:
      'Stalk connecting the cerebrum and cerebellum to the spinal cord. It includes the midbrain, pons, and medulla oblongata.',
    functions: [
      'Conduit for ascending sensory and descending motor pathways',
      'Control of vital autonomic functions such as breathing, heart rate, and blood pressure',
      'Sleep\u2013wake and arousal systems, including the locus coeruleus, raphe nuclei, and cholinergic nuclei',
      'Cranial nerve nuclei and relay nuclei such as the pontine nuclei, which project to the cerebellum',
    ],
    nuance: [
      'The brainstem is a collection of many nuclei and fibre tracts, not one homogeneous structure. It is shown as a single midline region here.',
      'Arousal and autonomic control depend on distributed brainstem, hypothalamic, and forebrain networks.',
      'The brainstem is far more than a passive relay; its nuclei control vital functions and modulate cortical state.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'hippocampus',
    name: 'Hippocampus',
    shortLabel: 'Hippocampus',
    group: 'subcortical',
    bilateral: true,
    shapes: bilateral(0.66, -0.42, -0.42, 0.17, 0.2, 0.62, [0.3, 0.22, 0.16]),
    location:
      'Medial temporal lobe, part of the hippocampal formation along the floor of the temporal horn of the lateral ventricle. It is a curved archicortical structure, shown here as a simplified elongated shape.',
    functions: [
      'Formation, consolidation, and retrieval of declarative memory',
      'Spatial representation and navigation, including place-cell and grid-cell interactions with entorhinal cortex',
      'Pattern separation and completion in memory processing',
      'Stress and affective regulation through connections with the amygdala and hypothalamus',
    ],
    nuance: [
      'The hippocampus is not the only site of memory. Remote memories are represented in distributed cortical networks, and non-declarative memory depends on other systems.',
      'The hippocampal formation includes the dentate gyrus, CA fields, subiculum, and entorhinal cortex. This schematic collapses them into one region.',
      'The hippocampus is one node in a network that includes entorhinal, parahippocampal, and association cortices, not a single "memory centre".',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'amygdala',
    name: 'Amygdala',
    shortLabel: 'Amygdala',
    group: 'subcortical',
    bilateral: true,
    shapes: bilateral(0.78, -0.62, 0.38, 0.2, 0.2, 0.24),
    location:
      'Anterior medial temporal lobe, just anterior to the hippocampus and deep to the uncus.',
    functions: [
      'Detecting and responding to emotionally salient stimuli, especially threat-related cues',
      'Associative emotional learning, including fear conditioning',
      'Modulating memory consolidation and attention through interactions with the hippocampus, prefrontal cortex, and brainstem',
      'Social and reward-related processing through connections with the ventral striatum and prefrontal cortex',
    ],
    nuance: [
      'The amygdala is a complex of subnuclei, such as the basolateral and central groups, with different connections and functions. It is not a single "fear centre".',
      'Amygdala activity is associated with both negative and positive salience, and damage does not abolish all emotion.',
      'Emotion regulation depends on interactions with prefrontal cortex and other regions. The amygdala is one component of distributed networks.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'thalamus',
    name: 'Thalamus',
    shortLabel: 'Thalamus',
    group: 'subcortical',
    bilateral: true,
    shapes: bilateral(0.34, 0.05, -0.2, 0.34, 0.3, 0.48),
    location:
      'Deep structure of the diencephalon, superior to the brainstem and medial to the basal ganglia, forming the walls of the third ventricle. It consists of many nuclei.',
    functions: [
      'Relay of sensory information to cortex, including visual, auditory, and somatosensory nuclei; most olfaction reaches cortex without a thalamic relay',
      'Relay and modulation of motor information from the basal ganglia and cerebellum to cortex',
      'Regulation of cortical arousal, attention, and sleep\u2013wake rhythms, with intralaminar, midline, and reticular nuclei',
      'Reciprocal thalamocortical and corticothalamic interactions that shape cortical activity',
    ],
    nuance: [
      'The thalamus is not a passive relay. Thalamic nuclei receive cortical feedback and neuromodulatory input that change how signals are transmitted.',
      'Different nuclei have distinct inputs, outputs, and functions. The schematic merges them into one bilateral region.',
      'The reticular nucleus is a shell of GABAergic neurons around the thalamus. It is not shown separately.',
    ],
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'basal-ganglia',
    name: 'Basal ganglia',
    shortLabel: 'Basal ganglia',
    group: 'subcortical',
    bilateral: true,
    shapes: bilateral(0.88, 0.3, 0.32, 0.3, 0.42, 0.6, [0.15, 0.2, -0.2]),
    location:
      'Group of deep subcortical nuclei in the forebrain: striatum (caudate nucleus and putamen), globus pallidus (external and internal segments), subthalamic nucleus, and substantia nigra. Shown here as one schematic region lateral to the thalamus.',
    functions: [
      'Selection and initiation of voluntary actions through cortico\u2013basal ganglia\u2013thalamo\u2013cortical loops',
      'Learning from reinforcement and reward prediction error, including habits and action values',
      'Regulation of movement vigour, sequencing, and suppression of unwanted actions',
      'Non-motor contributions to cognition, motivation, and eye movements through separate loops',
    ],
    nuance: [
      'The basal ganglia are several nuclei with different cell types, transmitters, and connections, not a single structure. The NEUROPATH laboratory models a reduced circuit with direct, indirect, and hyperdirect pathways.',
      'Opposing "go" and "stop" pathway descriptions are teaching simplifications. Direct and indirect pathway activity overlaps in time, and both contribute to action selection.',
      'Dopamine modulates striatal projection systems in a pathway-dependent way. Basal ganglia disorders produce complex motor and non-motor features that a simple pathway imbalance does not fully explain.',
    ],
    references: ['albin-1989', 'delong-1990', 'gerfen-surmeier-2011', 'kandel-2021'],
  },
];

export const BRAIN_REGION_IDS: readonly BrainRegionId[] = BRAIN_REGIONS.map((region) => region.id);

export const BRAIN_REGION_BY_ID: Readonly<Record<BrainRegionId, BrainRegion>> = Object.fromEntries(
  BRAIN_REGIONS.map((region) => [region.id, region]),
) as Record<BrainRegionId, BrainRegion>;

/* ------------------------------------------------------------- connections */

export type BrainConnectionType = 'anatomical' | 'educational-pathway' | 'functional-association';

export interface BrainConnectionTypeMeta {
  readonly label: string;
  readonly legendLine: string;
  readonly description: string;
}

export const BRAIN_CONNECTION_TYPE_META: Readonly<Record<BrainConnectionType, BrainConnectionTypeMeta>> = {
  anatomical: {
    label: 'Anatomical connection',
    legendLine: 'Solid line',
    description:
      'A direct or well-established anatomical projection or fibre tract between the represented regions, simplified to one edge.',
  },
  'educational-pathway': {
    label: 'Simplified educational pathway',
    legendLine: 'Dashed line',
    description:
      'A multi-structure or polysynaptic route compressed into one edge for teaching. It is not a single direct fibre.',
  },
  'functional-association': {
    label: 'Functional association',
    legendLine: 'Dotted line',
    description:
      'A documented functional interaction that is not claimed to be a direct anatomical connection. No anatomical edge is drawn for it.',
  },
};

export interface BrainConnection {
  readonly id: string;
  readonly from: BrainRegionId;
  readonly to: BrainRegionId;
  readonly type: BrainConnectionType;
  /** False when the relationship is reciprocal (shown with ↔). */
  readonly directed: boolean;
  readonly label: string;
  readonly description: string;
  readonly references: readonly string[];
}

export const BRAIN_CONNECTIONS: readonly BrainConnection[] = [
  /* Thalamocortical and corticothalamic relationships */
  {
    id: 'thalamus-to-frontal',
    from: 'thalamus',
    to: 'frontal',
    type: 'anatomical',
    directed: true,
    label: 'Thalamus → frontal lobe',
    description:
      'Thalamocortical projections from thalamic nuclei, including mediodorsal and motor-related nuclei, to frontal cortex. Individual nuclei are not distinguished in this schematic.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'thalamus-to-parietal',
    from: 'thalamus',
    to: 'parietal',
    type: 'anatomical',
    directed: true,
    label: 'Thalamus → parietal lobe',
    description:
      'Thalamocortical projections to parietal cortex, including somatosensory relays (ventral posterior nuclei) and association-related nuclei. Simplified to one edge.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'thalamus-to-occipital',
    from: 'thalamus',
    to: 'occipital',
    type: 'anatomical',
    directed: true,
    label: 'Thalamus → occipital lobe',
    description:
      'Thalamocortical visual projections from the lateral geniculate nucleus and pulvinar to occipital cortex. The retina and individual nuclei are not shown.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'thalamus-to-temporal',
    from: 'thalamus',
    to: 'temporal',
    type: 'anatomical',
    directed: true,
    label: 'Thalamus → temporal lobe',
    description:
      'Thalamocortical projections to temporal cortex, including auditory relay and association-related thalamic nuclei. Simplified to one edge.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'frontal-to-thalamus',
    from: 'frontal',
    to: 'thalamus',
    type: 'anatomical',
    directed: true,
    label: 'Frontal lobe → thalamus',
    description:
      'Corticothalamic feedback from frontal cortex to the thalamus. Corticothalamic projections are reciprocal with thalamocortical projections and are numerically extensive.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'thalamus-to-basal-ganglia',
    from: 'thalamus',
    to: 'basal-ganglia',
    type: 'anatomical',
    directed: true,
    label: 'Thalamus → basal ganglia',
    description:
      'Thalamostriatal projections, mainly from intralaminar and midline thalamic nuclei to the striatum. Other thalamic nuclei also project to basal ganglia nuclei.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },

  /* Basal ganglia pathways */
  {
    id: 'frontal-to-basal-ganglia',
    from: 'frontal',
    to: 'basal-ganglia',
    type: 'anatomical',
    directed: true,
    label: 'Frontal lobe → basal ganglia',
    description:
      'Corticostriatal projections from frontal cortex to the striatum. All cortical areas contribute to corticostriatal input; this edge simplifies that input to the frontal lobe.',
    references: ['gerfen-surmeier-2011', 'kandel-2021'],
  },
  {
    id: 'basal-ganglia-to-thalamus',
    from: 'basal-ganglia',
    to: 'thalamus',
    type: 'anatomical',
    directed: true,
    label: 'Basal ganglia → thalamus',
    description:
      'Inhibitory GABAergic output from the internal globus pallidus (GPi) and substantia nigra pars reticulata (SNr) to thalamic nuclei. Direct and indirect pathway effects converge on this output stage.',
    references: ['albin-1989', 'delong-1990', 'kandel-2021'],
  },

  /* Cerebellar and brainstem routes */
  {
    id: 'cerebellum-to-thalamus',
    from: 'cerebellum',
    to: 'thalamus',
    type: 'anatomical',
    directed: true,
    label: 'Cerebellum → thalamus',
    description:
      'Excitatory output from the deep cerebellar nuclei to thalamic nuclei, which in turn project to motor and premotor cortex.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'frontal-to-brainstem',
    from: 'frontal',
    to: 'brainstem',
    type: 'anatomical',
    directed: true,
    label: 'Frontal lobe → brainstem',
    description:
      'Descending frontal projections to brainstem nuclei, including corticopontine fibres to the pontine nuclei and corticobulbar fibres to cranial nerve nuclei. Corticospinal fibres also pass through the brainstem.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'brainstem-to-cerebellum',
    from: 'brainstem',
    to: 'cerebellum',
    type: 'anatomical',
    directed: true,
    label: 'Brainstem → cerebellum',
    description:
      'Pontocerebellar projections: pontine nuclei in the brainstem relay cortical input to the contralateral cerebellum through the middle cerebellar peduncle. Simplified to one edge.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },

  /* Visual streams */
  {
    id: 'occipital-to-parietal',
    from: 'occipital',
    to: 'parietal',
    type: 'anatomical',
    directed: true,
    label: 'Occipital lobe → parietal lobe',
    description:
      'Cortico-cortical association fibres linking occipital visual areas with parietal cortex, including routes of the dorsal visual stream. Fibre bundles are simplified to one edge.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'occipital-to-temporal',
    from: 'occipital',
    to: 'temporal',
    type: 'anatomical',
    directed: true,
    label: 'Occipital lobe → temporal lobe',
    description:
      'Cortico-cortical association fibres linking occipital visual areas with temporal cortex, including routes of the ventral visual stream. Fibre bundles are simplified to one edge.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },

  /* Medial temporal lobe and amygdala */
  {
    id: 'amygdala-to-hippocampus',
    from: 'amygdala',
    to: 'hippocampus',
    type: 'anatomical',
    directed: false,
    label: 'Amygdala ↔ hippocampus',
    description:
      'Reciprocal connections between the amygdala, especially the basolateral complex, and the hippocampal formation. These connections support emotionally modulated memory.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },

  /* Simplified educational pathways */
  {
    id: 'hippocampus-to-thalamus',
    from: 'hippocampus',
    to: 'thalamus',
    type: 'educational-pathway',
    directed: true,
    label: 'Hippocampus → thalamus',
    description:
      'Simplified educational pathway: hippocampal output reaches the anterior thalamus through the fornix and mammillary bodies. The mammillary bodies are not shown separately, and no single direct fibre is implied.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'frontal-to-hippocampus',
    from: 'frontal',
    to: 'hippocampus',
    type: 'educational-pathway',
    directed: true,
    label: 'Frontal lobe → hippocampus',
    description:
      'Simplified educational pathway: routes from frontal cortex to the hippocampal formation are compressed into one edge. They include relays through the cingulum and entorhinal or parahippocampal cortex; no single direct fibre is implied.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
  {
    id: 'amygdala-to-frontal',
    from: 'amygdala',
    to: 'frontal',
    type: 'educational-pathway',
    directed: true,
    label: 'Amygdala → frontal lobe',
    description:
      'Simplified educational pathway: routes from the amygdala to frontal cortex are compressed into one edge. They include direct projections from the basal amygdala as well as relays through the thalamus and other regions.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },

  /* Functional associations (explicitly not anatomical edges) */
  {
    id: 'hippocampus-to-parietal',
    from: 'hippocampus',
    to: 'parietal',
    type: 'functional-association',
    directed: false,
    label: 'Hippocampus · parietal lobe',
    description:
      'Functional association: the hippocampus and posterior parietal cortex interact during spatial navigation and memory-guided behaviour. This is not a direct anatomical connection; the regions communicate through polysynaptic routes and association fibres.',
    references: ['kandel-2021', 'purves-neuroscience'],
  },
];

export const BRAIN_CONNECTION_TYPE_ORDER: readonly BrainConnectionType[] = [
  'anatomical',
  'educational-pathway',
  'functional-association',
];

/* ------------------------------------------------------------ guided paths */

export interface BrainGuidedPath {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** Regions visited, in order. */
  readonly regionIds: readonly BrainRegionId[];
  /** Connections emphasised for this path, in order. */
  readonly connectionIds: readonly string[];
  /** Caution about what the path simplifies. */
  readonly note: string;
}

export const BRAIN_GUIDED_PATHS: readonly BrainGuidedPath[] = [
  {
    id: 'basal-ganglia-loop',
    title: 'Cortico–basal ganglia–thalamo–cortical loop',
    description:
      'A simplified loop from frontal cortex through the basal ganglia and thalamus and back. The basal ganglia receive cortical input, send output through the thalamus, and influence frontal cortex.',
    regionIds: ['frontal', 'basal-ganglia', 'thalamus'],
    connectionIds: ['frontal-to-basal-ganglia', 'basal-ganglia-to-thalamus', 'thalamus-to-frontal'],
    note: 'Real circuits contain parallel loops and direct, indirect, and hyperdirect pathways. The NEUROPATH laboratory models a reduced version of those pathways. This path does not resolve them.',
  },
  {
    id: 'visual-streams',
    title: 'Thalamus and the cortical visual streams',
    description:
      'Visual information reaches occipital cortex through the thalamus. From occipital cortex, two broad cortical streams continue into parietal cortex (dorsal) and temporal cortex (ventral).',
    regionIds: ['thalamus', 'occipital', 'parietal', 'temporal'],
    connectionIds: ['thalamus-to-occipital', 'occipital-to-parietal', 'occipital-to-temporal'],
    note: 'Dorsal and ventral streams are simplified labels for overlapping, interacting networks. The retina, lateral geniculate nucleus, and individual fibre bundles are not shown.',
  },
  {
    id: 'cerebellar-loop',
    title: 'Cortico–ponto–cerebello–thalamo–cortical loop',
    description:
      'Frontal cortex projects to the brainstem, the brainstem relays to the cerebellum, the cerebellum projects to the thalamus, and the thalamus projects back to frontal cortex.',
    regionIds: ['frontal', 'brainstem', 'cerebellum', 'thalamus'],
    connectionIds: [
      'frontal-to-brainstem',
      'brainstem-to-cerebellum',
      'cerebellum-to-thalamus',
      'thalamus-to-frontal',
    ],
    note: 'This is a compressed teaching loop. Real cerebellar circuits include mossy-fibre and climbing-fibre inputs, inhibitory Purkinje cells, and multiple deep nuclei that are not shown.',
  },
  {
    id: 'hippocampal-loop',
    title: 'Hippocampal–diencephalic–frontal loop',
    description:
      'A simplified loop linking the hippocampus with the thalamus and frontal cortex, inspired by the fornix–mammillary–anterior thalamic–cingulate route often called the Papez circuit.',
    regionIds: ['hippocampus', 'thalamus', 'frontal'],
    connectionIds: ['hippocampus-to-thalamus', 'thalamus-to-frontal', 'frontal-to-hippocampus'],
    note: 'Two of the three edges are simplified educational pathways. The mammillary bodies, cingulate cortex, and entorhinal relays are not shown separately, and the loop is not a complete account of episodic memory circuitry.',
  },
  {
    id: 'amygdala-network',
    title: 'Amygdala, hippocampus, and frontal cortex',
    description:
      'The amygdala is reciprocally connected with the hippocampus and influences frontal cortex. Together these regions support emotionally modulated memory, threat appraisal, and emotion regulation.',
    regionIds: ['amygdala', 'hippocampus', 'frontal'],
    connectionIds: ['amygdala-to-hippocampus', 'amygdala-to-frontal'],
    note: 'The amygdala–frontal edge is a simplified educational pathway that bundles direct and indirect routes. The amygdala is a group of nuclei, not a single structure.',
  },
];

/* ---------------------------------------------------------------- helpers */

/** Connections incident to a region (as source or target). */
export function connectionsForRegion(
  regionId: BrainRegionId,
  connections: readonly BrainConnection[] = BRAIN_CONNECTIONS,
): BrainConnection[] {
  return connections.filter(
    (connection) => connection.from === regionId || connection.to === regionId,
  );
}

/** Average of a region's shape centres; used as the schematic anchor for edges. */
export function regionAnchor(region: BrainRegion): readonly [number, number, number] {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const shape of region.shapes) {
    x += shape.center[0];
    y += shape.center[1];
    z += shape.center[2];
  }
  const count = Math.max(1, region.shapes.length);
  return [x / count, y / count, z / count];
}

/** Case-insensitive region search over name, group, functions, and nuance. */
export function filterBrainRegions(query: string, group: BrainRegionGroup | 'all'): BrainRegion[] {
  const needle = query.trim().toLowerCase();
  return BRAIN_REGIONS.filter((region) => {
    if (group !== 'all' && region.group !== group) return false;
    if (needle === '') return true;
    const haystack = [
      region.name,
      region.shortLabel,
      BRAIN_REGION_GROUP_LABELS[region.group],
      ...region.functions,
      ...region.nuance,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export const BRAIN_SCHEMATIC_NOTE =
  'NEUROSCAPE is a simplified educational schematic. The cerebrum is shown as a procedural folded cortical shell with labelled lobes; the cerebellum and brainstem are shaped separately; deep structures use coarse display volumes. Shapes, positions, and sizes are display parameters, not anatomically precise anatomy, stereotaxic coordinates, or measurements. This explorer is not a simulation model and must not be used for diagnosis, surgery, or any clinical decision.';
