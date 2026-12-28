import {
  validationIssue,
  validationResult,
  type ReferenceKind,
  type ScientificReference,
  type ValidationIssue,
  type ValidationResult,
} from '@/engine/core';

/**
 * Research reference registry.
 *
 * Every entry was checked against the publisher, PubMed, Crossref, or DOI
 * record. Add references only after checking them. Models cite references by
 * ID, so IDs must stay stable once published.
 */

const REFERENCE_KINDS: readonly ReferenceKind[] = [
  'journal-article',
  'book',
  'book-chapter',
  'preprint',
  'report',
  'software',
  'web',
];

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/;

export const REFERENCES: readonly ScientificReference[] = [
  {
    id: 'hodgkin-huxley-1952',
    kind: 'journal-article',
    authors: ['Hodgkin, A. L.', 'Huxley, A. F.'],
    year: 1952,
    title:
      'A quantitative description of membrane current and its application to conduction and excitation in nerve',
    source: 'The Journal of Physiology',
    volume: '117',
    issue: '4',
    pages: '500–544',
    doi: '10.1113/jphysiol.1952.sp004764',
    laboratoryIds: ['neurogenesis'],
  },
  {
    id: 'abbott-1999',
    kind: 'journal-article',
    authors: ['Abbott, L. F.'],
    year: 1999,
    title: "Lapicque's introduction of the integrate-and-fire model neuron (1907)",
    source: 'Brain Research Bulletin',
    volume: '50',
    issue: '5–6',
    pages: '303–304',
    doi: '10.1016/S0361-9230(99)00161-6',
    laboratoryIds: ['neurogenesis'],
    note: 'Historical source for the integrate-and-fire model.',
  },
  {
    id: 'gerstner-2014',
    kind: 'book',
    authors: ['Gerstner, W.', 'Kistler, W. M.', 'Naud, R.', 'Paninski, L.'],
    year: 2014,
    title: 'Neuronal Dynamics: From Single Neurons to Networks and Models of Cognition',
    source: 'Cambridge University Press',
    doi: '10.1017/CBO9781107447615',
    laboratoryIds: ['neurogenesis', 'neurosynth', 'cognition', 'neuroguide'],
    note: 'Open textbook covering integrate-and-fire models, plasticity, and population dynamics.',
  },
  {
    id: 'hebb-1949',
    kind: 'book',
    authors: ['Hebb, D. O.'],
    year: 1949,
    title: 'The Organization of Behavior: A Neuropsychological Theory',
    source: 'Wiley',
    laboratoryIds: ['memora', 'neurosynth'],
    note: 'Source of the activity-dependent plasticity principle often called Hebbian learning.',
  },
  {
    id: 'bliss-lomo-1973',
    kind: 'journal-article',
    authors: ['Bliss, T. V. P.', 'Lømo, T.'],
    year: 1973,
    title:
      'Long-lasting potentiation of synaptic transmission in the dentate area of the anaesthetized rabbit following stimulation of the perforant path',
    source: 'The Journal of Physiology',
    volume: '232',
    issue: '2',
    pages: '331–356',
    doi: '10.1113/jphysiol.1973.sp010273',
    laboratoryIds: ['memora'],
    note: 'First detailed description of long-term potentiation.',
  },
  {
    id: 'markram-1997',
    kind: 'journal-article',
    authors: ['Markram, H.', 'Lübke, J.', 'Frotscher, M.', 'Sakmann, B.'],
    year: 1997,
    title: 'Regulation of synaptic efficacy by coincidence of postsynaptic APs and EPSPs',
    source: 'Science',
    volume: '275',
    issue: '5297',
    pages: '213–215',
    doi: '10.1126/science.275.5297.213',
    laboratoryIds: ['memora'],
  },
  {
    id: 'bi-poo-1998',
    kind: 'journal-article',
    authors: ['Bi, G.-Q.', 'Poo, M.-M.'],
    year: 1998,
    title:
      'Synaptic modifications in cultured hippocampal neurons: dependence on spike timing, synaptic strength, and postsynaptic cell type',
    source: 'The Journal of Neuroscience',
    volume: '18',
    issue: '24',
    pages: '10464–10472',
    doi: '10.1523/JNEUROSCI.18-24-10464.1998',
    laboratoryIds: ['memora'],
  },
  {
    id: 'hopfield-1982',
    kind: 'journal-article',
    authors: ['Hopfield, J. J.'],
    year: 1982,
    title: 'Neural networks and physical systems with emergent collective computational abilities',
    source: 'Proceedings of the National Academy of Sciences',
    volume: '79',
    issue: '8',
    pages: '2554–2558',
    doi: '10.1073/pnas.79.8.2554',
    laboratoryIds: ['memora', 'neurosynth'],
  },
  {
    id: 'mcculloch-pitts-1943',
    kind: 'journal-article',
    authors: ['McCulloch, W. S.', 'Pitts, W.'],
    year: 1943,
    title: 'A logical calculus of the ideas immanent in nervous activity',
    source: 'Bulletin of Mathematical Biophysics',
    volume: '5',
    issue: '4',
    pages: '115–133',
    doi: '10.1007/BF02478259',
    laboratoryIds: ['neurosynth'],
  },
  {
    id: 'rosenblatt-1958',
    kind: 'journal-article',
    authors: ['Rosenblatt, F.'],
    year: 1958,
    title:
      'The perceptron: a probabilistic model for information storage and organization in the brain',
    source: 'Psychological Review',
    volume: '65',
    issue: '6',
    pages: '386–408',
    doi: '10.1037/h0042519',
    laboratoryIds: ['neurosynth'],
  },
  {
    id: 'gold-shadlen-2007',
    kind: 'journal-article',
    authors: ['Gold, J. I.', 'Shadlen, M. N.'],
    year: 2007,
    title: 'The neural basis of decision making',
    source: 'Annual Review of Neuroscience',
    volume: '30',
    pages: '535–574',
    doi: '10.1146/annurev.neuro.29.051605.113038',
    laboratoryIds: ['cognition'],
  },
  {
    id: 'ratcliff-mckoon-2008',
    kind: 'journal-article',
    authors: ['Ratcliff, R.', 'McKoon, G.'],
    year: 2008,
    title: 'The diffusion decision model: theory and data for two-choice decision tasks',
    source: 'Neural Computation',
    volume: '20',
    issue: '4',
    pages: '873–922',
    doi: '10.1162/neco.2008.12-06-420',
    laboratoryIds: ['cognition'],
  },
  {
    id: 'desimone-duncan-1995',
    kind: 'journal-article',
    authors: ['Desimone, R.', 'Duncan, J.'],
    year: 1995,
    title: 'Neural mechanisms of selective visual attention',
    source: 'Annual Review of Neuroscience',
    volume: '18',
    pages: '193–222',
    doi: '10.1146/annurev.ne.18.030195.001205',
    laboratoryIds: ['cognition'],
  },
  {
    id: 'jansen-rit-1995',
    kind: 'journal-article',
    authors: ['Jansen, B. H.', 'Rit, V. G.'],
    year: 1995,
    title:
      'Electroencephalogram and visual evoked potential generation in a mathematical model of coupled cortical columns',
    source: 'Biological Cybernetics',
    volume: '73',
    issue: '4',
    pages: '357–366',
    doi: '10.1007/BF00199471',
    laboratoryIds: ['waves'],
  },
  {
    id: 'nunez-srinivasan-2006',
    kind: 'book',
    authors: ['Nunez, P. L.', 'Srinivasan, R.'],
    year: 2006,
    title: 'Electric Fields of the Brain: The Neurophysics of EEG',
    source: 'Oxford University Press',
    edition: '2nd',
    doi: '10.1093/acprof:oso/9780195050387.001.0001',
    laboratoryIds: ['waves'],
  },
  {
    id: 'destexhe-1994',
    kind: 'journal-article',
    authors: ['Destexhe, A.', 'Mainen, Z. F.', 'Sejnowski, T. J.'],
    year: 1994,
    title:
      'Synthesis of models for excitable membranes, synaptic transmission and neuromodulation using a common kinetic formalism',
    source: 'Journal of Computational Neuroscience',
    volume: '1',
    issue: '3',
    pages: '195–230',
    doi: '10.1007/BF00961734',
    laboratoryIds: ['neurogenesis', 'neurochem', 'neurosynth'],
  },
  {
    id: 'kandel-2021',
    kind: 'book',
    authors: ['Kandel, E. R.', 'Koester, J. D.', 'Mack, S. H.', 'Siegelbaum, S. A.'],
    year: 2021,
    title: 'Principles of Neural Science',
    source: 'McGraw Hill',
    edition: '6th',
    laboratoryIds: ['neurogenesis', 'neuroscape', 'neurochem', 'neurosynth', 'neuropath'],
    note: 'General reference textbook for cellular, systems, and clinical neuroscience.',
  },
  {
    id: 'palop-mucke-2010',
    kind: 'journal-article',
    authors: ['Palop, J. J.', 'Mucke, L.'],
    year: 2010,
    title:
      "Amyloid-β–induced neuronal dysfunction in Alzheimer's disease: from synapses toward neural networks",
    source: 'Nature Neuroscience',
    volume: '13',
    issue: '7',
    pages: '812–818',
    doi: '10.1038/nn.2583',
    laboratoryIds: ['neuropath'],
    note: 'Review of network-level dysfunction in Alzheimer\'s disease models.',
  },
  {
    id: 'rubin-terman-2004',
    kind: 'journal-article',
    authors: ['Rubin, J. E.', 'Terman, D.'],
    year: 2004,
    title:
      'High frequency stimulation of the subthalamic nucleus eliminates pathological thalamic rhythmicity in a computational model',
    source: 'Journal of Computational Neuroscience',
    volume: '16',
    issue: '3',
    pages: '211–235',
    doi: '10.1023/B:JCNS.0000025686.47117.67',
    laboratoryIds: ['neuropath'],
  },
  {
    id: 'song-abbott-2000',
    kind: 'journal-article',
    authors: ['Song, S.', 'Miller, K. D.', 'Abbott, L. F.'],
    year: 2000,
    title: 'Competitive Hebbian learning through spike-timing-dependent synaptic plasticity',
    source: 'Nature Neuroscience',
    volume: '3',
    issue: '9',
    pages: '919–926',
    doi: '10.1038/78829',
    laboratoryIds: ['memora'],
  },
  {
    id: 'caporale-dan-2008',
    kind: 'journal-article',
    authors: ['Caporale, N.', 'Dan, Y.'],
    year: 2008,
    title: 'Spike timing-dependent plasticity: a Hebbian learning rule',
    source: 'Annual Review of Neuroscience',
    volume: '31',
    pages: '25–46',
    doi: '10.1146/annurev.neuro.31.060407.125639',
    laboratoryIds: ['memora'],
  },
  {
    id: 'amit-gutfreund-sompolinsky-1985',
    kind: 'journal-article',
    authors: ['Amit, D. J.', 'Gutfreund, H.', 'Sompolinsky, H.'],
    year: 1985,
    title: 'Storing infinite numbers of patterns in a spin-glass model of neural networks',
    source: 'Physical Review Letters',
    volume: '55',
    issue: '14',
    pages: '1530–1533',
    doi: '10.1103/PhysRevLett.55.1530',
    laboratoryIds: ['memora'],
    note: 'Reports the 0.138·N storage capacity of the Hopfield model.',
  },
  {
    id: 'hertz-krogh-palmer-1991',
    kind: 'book',
    authors: ['Hertz, J. A.', 'Krogh, A. S.', 'Palmer, R. G.'],
    year: 1991,
    title: 'Introduction to the Theory of Neural Computation',
    source: 'Addison-Wesley',
    doi: '10.1201/9780429499661',
    laboratoryIds: ['memora', 'neurosynth'],
    note: 'Textbook treatment of Hopfield networks, energy functions, and capacity; DOI resolves to the later CRC Press reissue of the 1991 Addison-Wesley edition.',
  },
  {
    id: 'cooley-tukey-1965',
    kind: 'journal-article',
    authors: ['Cooley, J. W.', 'Tukey, J. W.'],
    year: 1965,
    title: 'An algorithm for the machine calculation of complex Fourier series',
    source: 'Mathematics of Computation',
    volume: '19',
    issue: '90',
    pages: '297–301',
    doi: '10.1090/S0025-5718-1965-0178586-1',
    laboratoryIds: ['waves'],
  },
  {
    id: 'harris-1978',
    kind: 'journal-article',
    authors: ['Harris, F. J.'],
    year: 1978,
    title: 'On the use of windows for harmonic analysis with the discrete Fourier transform',
    source: 'Proceedings of the IEEE',
    volume: '66',
    issue: '1',
    pages: '51–83',
    doi: '10.1109/PROC.1978.10837',
    laboratoryIds: ['waves'],
  },
  {
    id: 'oppenheim-schafer-2010',
    kind: 'book',
    authors: ['Oppenheim, A. V.', 'Schafer, R. W.'],
    year: 2010,
    title: 'Discrete-Time Signal Processing',
    source: 'Pearson',
    edition: '3rd',
    laboratoryIds: ['waves'],
  },
  {
    id: 'buzsaki-draguhn-2004',
    kind: 'journal-article',
    authors: ['Buzsáki, G.', 'Draguhn, A.'],
    year: 2004,
    title: 'Neuronal oscillations in cortical networks',
    source: 'Science',
    volume: '304',
    issue: '5679',
    pages: '1926–1929',
    doi: '10.1126/science.1099745',
    laboratoryIds: ['waves', 'neurosynth'],
  },
  {
    id: 'rumelhart-hinton-williams-1986',
    kind: 'journal-article',
    authors: ['Rumelhart, D. E.', 'Hinton, G. E.', 'Williams, R. J.'],
    year: 1986,
    title: 'Learning representations by back-propagating errors',
    source: 'Nature',
    volume: '323',
    issue: '6088',
    pages: '533–536',
    doi: '10.1038/323533a0',
    laboratoryIds: ['neurosynth'],
    note: 'Backpropagation for multi-layer networks: learning internal representations by gradient descent on the error.',
  },
  {
    id: 'maass-1997',
    kind: 'journal-article',
    authors: ['Maass, W.'],
    year: 1997,
    title: 'Networks of spiking neurons: The third generation of neural network models',
    source: 'Neural Networks',
    volume: '10',
    issue: '9',
    pages: '1659–1671',
    doi: '10.1016/S0893-6080(97)00011-7',
    laboratoryIds: ['neurosynth'],
    note: 'Compares the computational power of spiking neuron networks with threshold-gate and sigmoid networks.',
  },
  {
    id: 'dayan-abbott-2001',
    kind: 'book',
    authors: ['Dayan, P.', 'Abbott, L. F.'],
    year: 2001,
    title: 'Theoretical Neuroscience: Computational and Mathematical Modeling of Neural Systems',
    source: 'MIT Press',
    laboratoryIds: ['neurosynth', 'cognition'],
    note: 'Textbook coverage of neural coding, synaptic models, and decision-making models. ISBN 0-262-04199-5.',
  },
  {
    id: 'ratcliff-1978',
    kind: 'journal-article',
    authors: ['Ratcliff, R.'],
    year: 1978,
    title: 'A theory of memory retrieval',
    source: 'Psychological Review',
    volume: '85',
    issue: '2',
    pages: '59–108',
    doi: '10.1037/0033-295X.85.2.59',
    laboratoryIds: ['cognition'],
    note: 'Original sequential-sampling diffusion account of two-choice decisions and reaction-time distributions.',
  },
  {
    id: 'bogacz-2006',
    kind: 'journal-article',
    authors: ['Bogacz, R.', 'Brown, E.', 'Moehlis, J.', 'Holmes, P.', 'Cohen, J. D.'],
    year: 2006,
    title:
      'The physics of optimal decision making: A formal analysis of models of performance in two-alternative forced-choice tasks',
    source: 'Psychological Review',
    volume: '113',
    issue: '4',
    pages: '700–765',
    doi: '10.1037/0033-295X.113.4.700',
    laboratoryIds: ['cognition'],
    note: 'Formal analysis showing how several two-choice decision models reduce to drift diffusion and how drift, noise, and boundaries trade off speed and accuracy.',
  },
  {
    id: 'albin-1989',
    kind: 'journal-article',
    authors: ['Albin, R. L.', 'Young, A. B.', 'Penney, J. B.'],
    year: 1989,
    title: 'The functional anatomy of basal ganglia disorders',
    source: 'Trends in Neurosciences',
    volume: '12',
    issue: '10',
    pages: '366–375',
    doi: '10.1016/0166-2236(89)90074-X',
    laboratoryIds: ['neuropath', 'neuroscape'],
    note: 'Classical account of direct and indirect pathway organisation and their proposed balance in hypokinetic and hyperkinetic movement disorders.',
  },
  {
    id: 'delong-1990',
    kind: 'journal-article',
    authors: ['DeLong, M. R.'],
    year: 1990,
    title: 'Primate models of movement disorders of basal ganglia origin',
    source: 'Trends in Neurosciences',
    volume: '13',
    issue: '7',
    pages: '281–285',
    doi: '10.1016/0166-2236(90)90110-V',
    laboratoryIds: ['neuropath', 'neuroscape'],
    note: 'Primate electrophysiology linking altered basal ganglia output and thalamocortical activity to movement disorder signs; a foundation of the classic rate model.',
  },
  {
    id: 'gerfen-surmeier-2011',
    kind: 'journal-article',
    authors: ['Gerfen, C. R.', 'Surmeier, D. J.'],
    year: 2011,
    title: 'Modulation of striatal projection systems by dopamine',
    source: 'Annual Review of Neuroscience',
    volume: '34',
    pages: '441–466',
    doi: '10.1146/annurev-neuro-061010-113641',
    laboratoryIds: ['neuropath', 'neuroscape', 'neurochem'],
    note: 'Review of direct and indirect striatal projection systems and their cell-type-specific, pathway-dependent modulation by dopamine.',
  },
  {
    id: 'purves-neuroscience',
    kind: 'book',
    authors: ['Purves, D.', 'Augustine, G. J.', 'Fitzpatrick, D.', 'Hall, W. C.', 'LaMantia, A.-S.', 'Mooney, R. D.', 'Platt, M. L.', 'White, L. E.'],
    year: 2018,
    title: 'Neuroscience',
    source: 'Oxford University Press (Sinauer Associates)',
    edition: '6th',
    laboratoryIds: ['neuroscape', 'neurochem'],
    note: 'Neuroscience textbook covering neuroanatomy, synaptic transmission, and neurotransmitter systems. ISBN 978-1-60535-380-7.',
  },
];

const referencesById = new Map<string, ScientificReference>(REFERENCES.map((reference) => [reference.id, reference]));

/** Metadata check for a single reference. Returns errors and warnings. */
export function validateScientificReference(reference: ScientificReference): ValidationResult {
  const issues: ValidationIssue[] = [];
  const currentYear = new Date().getFullYear();

  if (!ID_PATTERN.test(reference.id)) {
    issues.push(validationIssue('id', 'Reference ID must be kebab-case, for example "abbott-1999".'));
  }
  if (!REFERENCE_KINDS.includes(reference.kind)) {
    issues.push(validationIssue('kind', `Unknown reference kind "${String(reference.kind)}".`));
  }
  if (!Array.isArray(reference.authors) || reference.authors.length === 0) {
    issues.push(validationIssue('authors', 'At least one author is required.'));
  } else if (reference.authors.some((author) => author.trim() === '')) {
    issues.push(validationIssue('authors', 'Author names must not be empty.'));
  }
  if (!Number.isInteger(reference.year) || reference.year < 1800 || reference.year > currentYear + 1) {
    issues.push(validationIssue('year', `Year must be an integer between 1800 and ${currentYear + 1}.`));
  }
  if (reference.title.trim() === '') {
    issues.push(validationIssue('title', 'Title is required.'));
  }
  if (reference.source.trim() === '') {
    issues.push(validationIssue('source', 'Source (journal or publisher) is required.'));
  }
  if (reference.doi !== undefined && !DOI_PATTERN.test(reference.doi)) {
    issues.push(validationIssue('doi', 'DOI must look like "10.1000/xyz123".'));
  }
  if (reference.url !== undefined) {
    try {
      const parsed = new URL(reference.url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        issues.push(validationIssue('url', 'URL must use http or https.'));
      }
    } catch {
      issues.push(validationIssue('url', 'URL must be a valid absolute URL.'));
    }
  }
  if (reference.kind === 'journal-article' && reference.doi === undefined && reference.url === undefined) {
    issues.push(
      validationIssue('doi', 'Journal articles need a DOI or URL so readers can find the source.', 'warning'),
    );
  }
  if (!Array.isArray(reference.laboratoryIds) || reference.laboratoryIds.length === 0) {
    issues.push(validationIssue('laboratoryIds', 'Tag at least one laboratory.'));
  } else if (new Set(reference.laboratoryIds).size !== reference.laboratoryIds.length) {
    issues.push(validationIssue('laboratoryIds', 'Laboratory tags must be unique.'));
  }
  for (const optionalField of ['volume', 'issue', 'pages', 'edition', 'note'] as const) {
    const value = reference[optionalField];
    if (value !== undefined && value.trim() === '') {
      issues.push(validationIssue(optionalField, 'Optional text fields must not be empty when present.'));
    }
  }

  return validationResult(issues);
}

export function listReferences(laboratoryId?: string): readonly ScientificReference[] {
  if (laboratoryId === undefined) return REFERENCES;
  return REFERENCES.filter((reference) => reference.laboratoryIds.includes(laboratoryId));
}

export function listReferencesByLaboratory(laboratoryId: string): readonly ScientificReference[] {
  return listReferences(laboratoryId);
}

export function getReference(id: string): ScientificReference | undefined {
  return referencesById.get(id);
}

/** Throws when a model cites an ID that is not in the registry. */
export function requireReference(id: string): ScientificReference {
  const reference = referencesById.get(id);
  if (!reference) throw new Error(`Unknown scientific reference "${id}".`);
  return reference;
}
