# NEUROVERSE — Scientific References

Reference list for the **NEUROVERSE** NeuroQuest submission presentation (`NEUROVERSE_Submission_Presentation.pptx` / `.pdf`).

> **Source of truth.** Every entry below is copied verbatim from the application's single reference registry, [`src/research/referenceRegistry.ts`](../../src/research/referenceRegistry.ts). The registry holds **36 entries**. No reference was added for this deck. NEUROGUIDE and the in-app model guides read the same list, and each model cites references by stable registry ID.
>
> **Verification.** The registry only accepts entries that were checked against the publisher, PubMed, Crossref, or DOI record (`validateScientificReference` requires a DOI or URL for journal articles and rejects malformed DOIs). All 28 journal articles carry a DOI. Of the 8 books, 3 carry a DOI and 5 are identified by publisher, edition and, where recorded, ISBN.
>
> **Scope.** These works ground the scientific concepts behind the models. They are not an empirical validation of NEUROVERSE: the platform uses simplified computational representations for education and experimentation (see slide 10 and `submission/LIMITATIONS.md`).

## Where the deck cites them

| Slide | On-slide sources | Registry IDs |
|---|---|---|
| 4 — Exploring Neural Foundations | Footer: Abbott 1999 · Rumelhart et al. 1986 · Markram et al. 1997 · Bi & Poo 1998 · Hopfield 1982 · Maass 1997. Speaker notes add Gerstner et al. 2014, Caporale & Dan 2008, Hebb 1949, Destexhe et al. 1994. | `abbott-1999`, `rumelhart-hinton-williams-1986`, `markram-1997`, `bi-poo-1998`, `hopfield-1982`, `maass-1997`, `gerstner-2014`, `caporale-dan-2008`, `hebb-1949`, `destexhe-1994` |
| 5 — From Cognition to Brain Systems | Footer: Ratcliff 1978 · Ratcliff & McKoon 2008 · Albin et al. 1989 · DeLong 1990 · Gerfen & Surmeier 2011 · Kandel et al. 2021. Speaker notes add Gold & Shadlen 2007, Bogacz et al. 2006. | `ratcliff-1978`, `ratcliff-mckoon-2008`, `albin-1989`, `delong-1990`, `gerfen-surmeier-2011`, `kandel-2021`, `gold-shadlen-2007`, `bogacz-2006` |
| 6 — Signals and Neurochemistry | Footer: Cooley & Tukey 1965 · Harris 1978 · Oppenheim & Schafer 2010 · Kandel et al. 2021 · Destexhe et al. 1994. Speaker notes add Buzsáki & Draguhn 2004. | `cooley-tukey-1965`, `harris-1978`, `oppenheim-schafer-2010`, `kandel-2021`, `destexhe-1994`, `buzsaki-draguhn-2004` |
| 10 — Impact, Limitations and What's Next | Selected references panel: Kandel et al. 2021 · Dayan & Abbott 2001 · Gerstner et al. 2014 · Hopfield 1982 · Ratcliff 1978. | `kandel-2021`, `dayan-abbott-2001`, `gerstner-2014`, `hopfield-1982`, `ratcliff-1978` |

23 of the 36 registry entries are cited in the deck (slides 4, 5, 6 and 10, including speaker notes). The remaining 13 entries are part of the registry and reachable through NEUROGUIDE and the in-app model guides; they are marked “not cited on slides” below.

## Full reference registry (36 entries, registry order)

1. Hodgkin, A. L., & Huxley, A. F. (1952). A quantitative description of membrane current and its application to conduction and excitation in nerve. *The Journal of Physiology*, *117*(4), 500–544. https://doi.org/10.1113/jphysiol.1952.sp004764  
   <sub>Registry ID `hodgkin-huxley-1952` · journal-article · Laboratories: NEUROGENESIS · Deck: not cited on slides (available in NEUROGUIDE)</sub>

2. Abbott, L. F. (1999). Lapicque's introduction of the integrate-and-fire model neuron (1907). *Brain Research Bulletin*, *50*(5–6), 303–304. https://doi.org/10.1016/S0361-9230(99)00161-6  
   <sub>Registry ID `abbott-1999` · journal-article · Laboratories: NEUROGENESIS · Deck: [4]</sub>
   <sub>Registry note: Historical source for the integrate-and-fire model.</sub>

3. Gerstner, W., Kistler, W. M., Naud, R., & Paninski, L. (2014). Neuronal Dynamics: From Single Neurons to Networks and Models of Cognition. *Cambridge University Press*. https://doi.org/10.1017/CBO9781107447615  
   <sub>Registry ID `gerstner-2014` · book · Laboratories: NEUROGENESIS, NEUROSYNTH, COGNITION, NEUROGUIDE · Deck: [4, 10]</sub>
   <sub>Registry note: Open textbook covering integrate-and-fire models, plasticity, and population dynamics.</sub>

4. Hebb, D. O. (1949). The Organization of Behavior: A Neuropsychological Theory. *Wiley*.  
   <sub>Registry ID `hebb-1949` · book · Laboratories: MEMORA, NEUROSYNTH · Deck: [4]</sub>
   <sub>Registry note: Source of the activity-dependent plasticity principle often called Hebbian learning.</sub>

5. Bliss, T. V. P., & Lømo, T. (1973). Long-lasting potentiation of synaptic transmission in the dentate area of the anaesthetized rabbit following stimulation of the perforant path. *The Journal of Physiology*, *232*(2), 331–356. https://doi.org/10.1113/jphysiol.1973.sp010273  
   <sub>Registry ID `bliss-lomo-1973` · journal-article · Laboratories: MEMORA · Deck: not cited on slides (available in NEUROGUIDE)</sub>
   <sub>Registry note: First detailed description of long-term potentiation.</sub>

6. Markram, H., Lübke, J., Frotscher, M., & Sakmann, B. (1997). Regulation of synaptic efficacy by coincidence of postsynaptic APs and EPSPs. *Science*, *275*(5297), 213–215. https://doi.org/10.1126/science.275.5297.213  
   <sub>Registry ID `markram-1997` · journal-article · Laboratories: MEMORA · Deck: [4]</sub>

7. Bi, G.-Q., & Poo, M.-M. (1998). Synaptic modifications in cultured hippocampal neurons: dependence on spike timing, synaptic strength, and postsynaptic cell type. *The Journal of Neuroscience*, *18*(24), 10464–10472. https://doi.org/10.1523/JNEUROSCI.18-24-10464.1998  
   <sub>Registry ID `bi-poo-1998` · journal-article · Laboratories: MEMORA · Deck: [4]</sub>

8. Hopfield, J. J. (1982). Neural networks and physical systems with emergent collective computational abilities. *Proceedings of the National Academy of Sciences*, *79*(8), 2554–2558. https://doi.org/10.1073/pnas.79.8.2554  
   <sub>Registry ID `hopfield-1982` · journal-article · Laboratories: MEMORA, NEUROSYNTH · Deck: [4, 10]</sub>

9. McCulloch, W. S., & Pitts, W. (1943). A logical calculus of the ideas immanent in nervous activity. *Bulletin of Mathematical Biophysics*, *5*(4), 115–133. https://doi.org/10.1007/BF02478259  
   <sub>Registry ID `mcculloch-pitts-1943` · journal-article · Laboratories: NEUROSYNTH · Deck: not cited on slides (available in NEUROGUIDE)</sub>

10. Rosenblatt, F. (1958). The perceptron: a probabilistic model for information storage and organization in the brain. *Psychological Review*, *65*(6), 386–408. https://doi.org/10.1037/h0042519  
   <sub>Registry ID `rosenblatt-1958` · journal-article · Laboratories: NEUROSYNTH · Deck: not cited on slides (available in NEUROGUIDE)</sub>

11. Gold, J. I., & Shadlen, M. N. (2007). The neural basis of decision making. *Annual Review of Neuroscience*, *30*, 535–574. https://doi.org/10.1146/annurev.neuro.29.051605.113038  
   <sub>Registry ID `gold-shadlen-2007` · journal-article · Laboratories: COGNITION · Deck: [5]</sub>

12. Ratcliff, R., & McKoon, G. (2008). The diffusion decision model: theory and data for two-choice decision tasks. *Neural Computation*, *20*(4), 873–922. https://doi.org/10.1162/neco.2008.12-06-420  
   <sub>Registry ID `ratcliff-mckoon-2008` · journal-article · Laboratories: COGNITION · Deck: [5]</sub>

13. Desimone, R., & Duncan, J. (1995). Neural mechanisms of selective visual attention. *Annual Review of Neuroscience*, *18*, 193–222. https://doi.org/10.1146/annurev.ne.18.030195.001205  
   <sub>Registry ID `desimone-duncan-1995` · journal-article · Laboratories: COGNITION · Deck: not cited on slides (available in NEUROGUIDE)</sub>

14. Jansen, B. H., & Rit, V. G. (1995). Electroencephalogram and visual evoked potential generation in a mathematical model of coupled cortical columns. *Biological Cybernetics*, *73*(4), 357–366. https://doi.org/10.1007/BF00199471  
   <sub>Registry ID `jansen-rit-1995` · journal-article · Laboratories: WAVES · Deck: not cited on slides (available in NEUROGUIDE)</sub>

15. Nunez, P. L., & Srinivasan, R. (2006). Electric Fields of the Brain: The Neurophysics of EEG. *Oxford University Press* (2nd ed.). https://doi.org/10.1093/acprof:oso/9780195050387.001.0001  
   <sub>Registry ID `nunez-srinivasan-2006` · book · Laboratories: WAVES · Deck: not cited on slides (available in NEUROGUIDE)</sub>

16. Destexhe, A., Mainen, Z. F., & Sejnowski, T. J. (1994). Synthesis of models for excitable membranes, synaptic transmission and neuromodulation using a common kinetic formalism. *Journal of Computational Neuroscience*, *1*(3), 195–230. https://doi.org/10.1007/BF00961734  
   <sub>Registry ID `destexhe-1994` · journal-article · Laboratories: NEUROGENESIS, NEUROCHEM, NEUROSYNTH · Deck: [4, 6]</sub>

17. Kandel, E. R., Koester, J. D., Mack, S. H., & Siegelbaum, S. A. (2021). Principles of Neural Science. *McGraw Hill* (6th ed.).  
   <sub>Registry ID `kandel-2021` · book · Laboratories: NEUROGENESIS, NEUROSCAPE, NEUROCHEM, NEUROSYNTH, NEUROPATH · Deck: [5, 6, 10]</sub>
   <sub>Registry note: General reference textbook for cellular, systems, and clinical neuroscience.</sub>

18. Palop, J. J., & Mucke, L. (2010). Amyloid-β–induced neuronal dysfunction in Alzheimer's disease: from synapses toward neural networks. *Nature Neuroscience*, *13*(7), 812–818. https://doi.org/10.1038/nn.2583  
   <sub>Registry ID `palop-mucke-2010` · journal-article · Laboratories: NEUROPATH · Deck: not cited on slides (available in NEUROGUIDE)</sub>
   <sub>Registry note: Review of network-level dysfunction in Alzheimer's disease models.</sub>

19. Rubin, J. E., & Terman, D. (2004). High frequency stimulation of the subthalamic nucleus eliminates pathological thalamic rhythmicity in a computational model. *Journal of Computational Neuroscience*, *16*(3), 211–235. https://doi.org/10.1023/B:JCNS.0000025686.47117.67  
   <sub>Registry ID `rubin-terman-2004` · journal-article · Laboratories: NEUROPATH · Deck: not cited on slides (available in NEUROGUIDE)</sub>

20. Song, S., Miller, K. D., & Abbott, L. F. (2000). Competitive Hebbian learning through spike-timing-dependent synaptic plasticity. *Nature Neuroscience*, *3*(9), 919–926. https://doi.org/10.1038/78829  
   <sub>Registry ID `song-abbott-2000` · journal-article · Laboratories: MEMORA · Deck: not cited on slides (available in NEUROGUIDE)</sub>

21. Caporale, N., & Dan, Y. (2008). Spike timing-dependent plasticity: a Hebbian learning rule. *Annual Review of Neuroscience*, *31*, 25–46. https://doi.org/10.1146/annurev.neuro.31.060407.125639  
   <sub>Registry ID `caporale-dan-2008` · journal-article · Laboratories: MEMORA · Deck: [4]</sub>

22. Amit, D. J., Gutfreund, H., & Sompolinsky, H. (1985). Storing infinite numbers of patterns in a spin-glass model of neural networks. *Physical Review Letters*, *55*(14), 1530–1533. https://doi.org/10.1103/PhysRevLett.55.1530  
   <sub>Registry ID `amit-gutfreund-sompolinsky-1985` · journal-article · Laboratories: MEMORA · Deck: not cited on slides (available in NEUROGUIDE)</sub>
   <sub>Registry note: Reports the 0.138·N storage capacity of the Hopfield model.</sub>

23. Hertz, J. A., Krogh, A. S., & Palmer, R. G. (1991). Introduction to the Theory of Neural Computation. *Addison-Wesley*. https://doi.org/10.1201/9780429499661  
   <sub>Registry ID `hertz-krogh-palmer-1991` · book · Laboratories: MEMORA, NEUROSYNTH · Deck: not cited on slides (available in NEUROGUIDE)</sub>
   <sub>Registry note: Textbook treatment of Hopfield networks, energy functions, and capacity; DOI resolves to the later CRC Press reissue of the 1991 Addison-Wesley edition.</sub>

24. Cooley, J. W., & Tukey, J. W. (1965). An algorithm for the machine calculation of complex Fourier series. *Mathematics of Computation*, *19*(90), 297–301. https://doi.org/10.1090/S0025-5718-1965-0178586-1  
   <sub>Registry ID `cooley-tukey-1965` · journal-article · Laboratories: WAVES · Deck: [6]</sub>

25. Harris, F. J. (1978). On the use of windows for harmonic analysis with the discrete Fourier transform. *Proceedings of the IEEE*, *66*(1), 51–83. https://doi.org/10.1109/PROC.1978.10837  
   <sub>Registry ID `harris-1978` · journal-article · Laboratories: WAVES · Deck: [6]</sub>

26. Oppenheim, A. V., & Schafer, R. W. (2010). Discrete-Time Signal Processing. *Pearson* (3rd ed.).  
   <sub>Registry ID `oppenheim-schafer-2010` · book · Laboratories: WAVES · Deck: [6]</sub>

27. Buzsáki, G., & Draguhn, A. (2004). Neuronal oscillations in cortical networks. *Science*, *304*(5679), 1926–1929. https://doi.org/10.1126/science.1099745  
   <sub>Registry ID `buzsaki-draguhn-2004` · journal-article · Laboratories: WAVES, NEUROSYNTH · Deck: [6]</sub>

28. Rumelhart, D. E., Hinton, G. E., & Williams, R. J. (1986). Learning representations by back-propagating errors. *Nature*, *323*(6088), 533–536. https://doi.org/10.1038/323533a0  
   <sub>Registry ID `rumelhart-hinton-williams-1986` · journal-article · Laboratories: NEUROSYNTH · Deck: [4]</sub>
   <sub>Registry note: Backpropagation for multi-layer networks: learning internal representations by gradient descent on the error.</sub>

29. Maass, W. (1997). Networks of spiking neurons: The third generation of neural network models. *Neural Networks*, *10*(9), 1659–1671. https://doi.org/10.1016/S0893-6080(97)00011-7  
   <sub>Registry ID `maass-1997` · journal-article · Laboratories: NEUROSYNTH · Deck: [4]</sub>
   <sub>Registry note: Compares the computational power of spiking neuron networks with threshold-gate and sigmoid networks.</sub>

30. Dayan, P., & Abbott, L. F. (2001). Theoretical Neuroscience: Computational and Mathematical Modeling of Neural Systems. *MIT Press*.  
   <sub>Registry ID `dayan-abbott-2001` · book · Laboratories: NEUROSYNTH, COGNITION · Deck: [10]</sub>
   <sub>Registry note: Textbook coverage of neural coding, synaptic models, and decision-making models. ISBN 0-262-04199-5.</sub>

31. Ratcliff, R. (1978). A theory of memory retrieval. *Psychological Review*, *85*(2), 59–108. https://doi.org/10.1037/0033-295X.85.2.59  
   <sub>Registry ID `ratcliff-1978` · journal-article · Laboratories: COGNITION · Deck: [5, 10]</sub>
   <sub>Registry note: Original sequential-sampling diffusion account of two-choice decisions and reaction-time distributions.</sub>

32. Bogacz, R., Brown, E., Moehlis, J., Holmes, P., & Cohen, J. D. (2006). The physics of optimal decision making: A formal analysis of models of performance in two-alternative forced-choice tasks. *Psychological Review*, *113*(4), 700–765. https://doi.org/10.1037/0033-295X.113.4.700  
   <sub>Registry ID `bogacz-2006` · journal-article · Laboratories: COGNITION · Deck: [5]</sub>
   <sub>Registry note: Formal analysis showing how several two-choice decision models reduce to drift diffusion and how drift, noise, and boundaries trade off speed and accuracy.</sub>

33. Albin, R. L., Young, A. B., & Penney, J. B. (1989). The functional anatomy of basal ganglia disorders. *Trends in Neurosciences*, *12*(10), 366–375. https://doi.org/10.1016/0166-2236(89)90074-X  
   <sub>Registry ID `albin-1989` · journal-article · Laboratories: NEUROPATH, NEUROSCAPE · Deck: [5]</sub>
   <sub>Registry note: Classical account of direct and indirect pathway organisation and their proposed balance in hypokinetic and hyperkinetic movement disorders.</sub>

34. DeLong, M. R. (1990). Primate models of movement disorders of basal ganglia origin. *Trends in Neurosciences*, *13*(7), 281–285. https://doi.org/10.1016/0166-2236(90)90110-V  
   <sub>Registry ID `delong-1990` · journal-article · Laboratories: NEUROPATH, NEUROSCAPE · Deck: [5]</sub>
   <sub>Registry note: Primate electrophysiology linking altered basal ganglia output and thalamocortical activity to movement disorder signs; a foundation of the classic rate model.</sub>

35. Gerfen, C. R., & Surmeier, D. J. (2011). Modulation of striatal projection systems by dopamine. *Annual Review of Neuroscience*, *34*, 441–466. https://doi.org/10.1146/annurev-neuro-061010-113641  
   <sub>Registry ID `gerfen-surmeier-2011` · journal-article · Laboratories: NEUROPATH, NEUROSCAPE, NEUROCHEM · Deck: [5]</sub>
   <sub>Registry note: Review of direct and indirect striatal projection systems and their cell-type-specific, pathway-dependent modulation by dopamine.</sub>

36. Purves, D., Augustine, G. J., Fitzpatrick, D., Hall, W. C., LaMantia, A.-S., Mooney, R. D., Platt, M. L., & White, L. E. (2018). Neuroscience. *Oxford University Press (Sinauer Associates)* (6th ed.).  
   <sub>Registry ID `purves-neuroscience` · book · Laboratories: NEUROSCAPE, NEUROCHEM · Deck: not cited on slides (available in NEUROGUIDE)</sub>
   <sub>Registry note: Neuroscience textbook covering neuroanatomy, synaptic transmission, and neurotransmitter systems. ISBN 978-1-60535-380-7.</sub>

## Notes

- **Books without a DOI:** `hebb-1949`, `kandel-2021`, `oppenheim-schafer-2010`, `dayan-abbott-2001`, `purves-neuroscience`. These carry publisher and edition; `dayan-abbott-2001` and `purves-neuroscience` also record an ISBN in the registry note. The 3 books with a DOI (`gerstner-2014`, `nunez-srinivasan-2006`, `hertz-krogh-palmer-1991`) include it above. The DOI for `hertz-krogh-palmer-1991` resolves to the later CRC Press reissue of the 1991 Addison-Wesley edition (recorded in the registry note).
- **Do not edit entries here only.** `src/research/referenceRegistry.ts` is the single source; update it, run the repository tests, then regenerate this list.
- **Citation style:** author–date, with journal name, volume, issue and pages as recorded in the registry, plus DOI. Slide footers use short author–year form.
- **Presenter notes:** the speaker notes in the PPTX carry the same citations for slides 4, 5, 6 and 10, plus the claim-to-source framing for engineering metrics on slide 9.
