import { describe, expect, it } from 'vitest';
import {
  NEUROCHEM_PROFILE_CAUTION,
  NEUROTRANSMITTER_BY_ID,
  NEUROTRANSMITTER_IDS,
  NEUROTRANSMITTER_PROFILES,
  RECEPTOR_MODE_GUIDE,
} from '@/research/neurotransmitterProfiles';
import { requireReference } from '@/research/referenceRegistry';

describe('NEUROCHEM neurotransmitter profiles', () => {
  it('registers exactly the six required profiles in priority order with complete sections', () => {
    expect(NEUROTRANSMITTER_PROFILES).toHaveLength(6);
    expect(NEUROTRANSMITTER_IDS).toEqual([
      'dopamine',
      'serotonin',
      'acetylcholine',
      'gaba',
      'glutamate',
      'norepinephrine',
    ]);
    for (const profile of NEUROTRANSMITTER_PROFILES) {
      expect(profile.name.trim().length, profile.id).toBeGreaterThan(3);
      expect(profile.abbreviation.trim().length, profile.id).toBeGreaterThan(1);
      expect(profile.chemicalClass.trim().length, profile.id).toBeGreaterThan(5);
      expect(profile.synthesis.length, profile.id).toBeGreaterThan(40);
      expect(profile.clearance.length, profile.id).toBeGreaterThan(40);
      expect(profile.roles.length, profile.id).toBeGreaterThanOrEqual(3);
      expect(profile.receptorFamilies.length, profile.id).toBeGreaterThanOrEqual(2);
      expect(profile.circuitAssociations.length, profile.id).toBeGreaterThanOrEqual(2);
      expect(profile.nuance.length, profile.id).toBeGreaterThanOrEqual(3);
      for (const note of profile.nuance) expect(note.length, profile.id).toBeGreaterThan(40);
      expect(profile.references.length, profile.id).toBeGreaterThanOrEqual(2);
      for (const referenceId of profile.references) {
        const reference = requireReference(referenceId);
        expect(reference.laboratoryIds, `${profile.id} → ${referenceId}`).toContain('neurochem');
      }
      for (const family of profile.receptorFamilies) {
        expect(family.name.trim().length, profile.id).toBeGreaterThan(2);
        expect(['ionotropic', 'metabotropic'], `${profile.id} → ${family.name}`).toContain(family.mode);
        expect(family.signalling.length, family.name).toBeGreaterThan(12);
        expect(family.notes.length, family.name).toBeGreaterThan(20);
      }
    }
    expect(NEUROTRANSMITTER_BY_ID.gaba.name).toBe('GABA');
    expect(NEUROTRANSMITTER_BY_ID.norepinephrine.abbreviation).toBe('NE');
  });

  it('assigns receptor modes accurately across the six profiles', () => {
    // Dopamine receptors are all metabotropic (D1-like and D2-like GPCRs).
    expect(NEUROTRANSMITTER_BY_ID.dopamine.receptorFamilies.every((family) => family.mode === 'metabotropic')).toBe(true);
    // Serotonin has exactly one ionotropic receptor family: 5-HT3.
    const serotoninIonotropic = NEUROTRANSMITTER_BY_ID.serotonin.receptorFamilies.filter((family) => family.mode === 'ionotropic');
    expect(serotoninIonotropic).toHaveLength(1);
    expect(serotoninIonotropic[0]?.name).toBe('5-HT3');
    expect(NEUROTRANSMITTER_BY_ID.serotonin.receptorFamilies.some((family) => family.mode === 'metabotropic')).toBe(true);
    // Acetylcholine has nicotinic (ionotropic) and muscarinic (metabotropic) families.
    const achModes = new Set(NEUROTRANSMITTER_BY_ID.acetylcholine.receptorFamilies.map((family) => family.mode));
    expect(achModes).toEqual(new Set(['ionotropic', 'metabotropic']));
    expect(NEUROTRANSMITTER_BY_ID.acetylcholine.receptorFamilies.some((family) => /nicotinic/i.test(family.name) && family.mode === 'ionotropic')).toBe(true);
    expect(NEUROTRANSMITTER_BY_ID.acetylcholine.receptorFamilies.some((family) => /muscarinic/i.test(family.name) && family.mode === 'metabotropic')).toBe(true);
    // GABA has ionotropic GABAA and metabotropic GABAB families.
    expect(NEUROTRANSMITTER_BY_ID.gaba.receptorFamilies.some((family) => /GABAA/.test(family.name) && family.mode === 'ionotropic')).toBe(true);
    expect(NEUROTRANSMITTER_BY_ID.gaba.receptorFamilies.some((family) => /GABAB/.test(family.name) && family.mode === 'metabotropic')).toBe(true);
    // Glutamate has ionotropic AMPA, kainate, NMDA and metabotropic mGlu families.
    const gluIonotropicNames = NEUROTRANSMITTER_BY_ID.glutamate.receptorFamilies
      .filter((family) => family.mode === 'ionotropic')
      .map((family) => family.name)
      .join(' ');
    expect(gluIonotropicNames).toMatch(/AMPA/);
    expect(gluIonotropicNames).toMatch(/Kainate/);
    expect(gluIonotropicNames).toMatch(/NMDA/);
    expect(NEUROTRANSMITTER_BY_ID.glutamate.receptorFamilies.some((family) => family.mode === 'metabotropic')).toBe(true);
    // All adrenergic receptors are metabotropic GPCRs.
    expect(NEUROTRANSMITTER_BY_ID.norepinephrine.receptorFamilies.every((family) => family.mode === 'metabotropic')).toBe(true);
    expect(NEUROTRANSMITTER_BY_ID.norepinephrine.receptorFamilies.length).toBeGreaterThanOrEqual(3);
    expect(NEUROTRANSMITTER_BY_ID.norepinephrine.nuance.join(' ')).toMatch(/no ionotropic norepinephrine receptors/i);
  });

  it('rejects simplistic single-purpose claims and states the scientific nuance', () => {
    const dopamine = NEUROTRANSMITTER_BY_ID.dopamine.nuance.join(' ');
    expect(dopamine).toMatch(/not simply a "pleasure chemical"/i);
    expect(dopamine).toMatch(/reward prediction error/i);
    expect(dopamine).toMatch(/D1-like and D2-like receptors differ/i);

    const serotonin = NEUROTRANSMITTER_BY_ID.serotonin.nuance.join(' ');
    expect(serotonin).toMatch(/not simply a "happiness chemical"/i);
    expect(serotonin).toMatch(/SSRIs/i);

    const acetylcholine = NEUROTRANSMITTER_BY_ID.acetylcholine.nuance.join(' ');
    expect(acetylcholine).toMatch(/not only a "memory chemical"/i);
    expect(acetylcholine).toMatch(/ionotropic.*nicotinic.*metabotropic.*muscarinic|both ionotropic/i);

    const gaba = NEUROTRANSMITTER_BY_ID.gaba.nuance.join(' ');
    expect(gaba).toMatch(/depolarise/i);
    expect(gaba).toMatch(/developing/i);
    expect(gaba).toMatch(/disinhibition/i);

    const glutamate = NEUROTRANSMITTER_BY_ID.glutamate.nuance.join(' ');
    expect(glutamate).toMatch(/not inherently harmful/i);
    expect(glutamate).toMatch(/excitotoxicity/i);

    const norepinephrine = NEUROTRANSMITTER_BY_ID.norepinephrine.nuance.join(' ');
    expect(norepinephrine).toMatch(/not simply the "fight-or-flight chemical"/i);
    expect(norepinephrine).toMatch(/both a neurotransmitter/i);

    // No profile asserts a direct concentration-to-mood/behaviour mapping.
    for (const profile of NEUROTRANSMITTER_PROFILES) {
      const text = [...profile.roles, ...profile.nuance].join(' ');
      expect(text, profile.id).not.toMatch(/directly determines (a person's )?(mood|behaviour|behavior)/i);
      expect(text, profile.id).not.toMatch(/is the (pleasure|happiness) chemical/i);
    }
    expect(NEUROCHEM_PROFILE_CAUTION).toMatch(/depends on receptor subtype/i);
    expect(NEUROCHEM_PROFILE_CAUTION).toMatch(/nothing here is medical advice/i);
    expect(NEUROCHEM_PROFILE_CAUTION).toMatch(/teaching summaries/i);
  });

  it('explains ionotropic and metabotropic receptor modes concisely without inventing a cascade', () => {
    expect(RECEPTOR_MODE_GUIDE).toHaveLength(2);
    expect(RECEPTOR_MODE_GUIDE.map((entry) => entry.mode)).toEqual(['ionotropic', 'metabotropic']);
    const ionotropic = RECEPTOR_MODE_GUIDE[0]!;
    const metabotropic = RECEPTOR_MODE_GUIDE[1]!;
    expect(ionotropic.label).toBe('Ionotropic receptors');
    expect(ionotropic.description).toMatch(/ligand-gated ion channel/i);
    expect(ionotropic.description).toMatch(/milliseconds/i);
    expect(ionotropic.examples.join(' ')).toMatch(/Nicotinic/);
    expect(ionotropic.examples.join(' ')).toMatch(/GABAA/);
    expect(ionotropic.examples.join(' ')).toMatch(/AMPA/);
    expect(ionotropic.examples.join(' ')).toMatch(/5-HT3/);
    expect(ionotropic.caution).toMatch(/GABAA receptors are ionotropic/i);
    expect(metabotropic.label).toBe('Metabotropic receptors');
    expect(metabotropic.description).toMatch(/G-protein-coupled receptor/i);
    expect(metabotropic.description).toMatch(/G-protein-coupled receptor/i);
    expect(metabotropic.timescale).toMatch(/slower|second|minute|longer/i);
    expect(ionotropic.timescale).toMatch(/millisecond/i);
    expect(metabotropic.examples.join(' ')).toMatch(/Dopamine/);
    expect(metabotropic.examples.join(' ')).toMatch(/adrenergic/);
    expect(metabotropic.caution).toMatch(/not simulated here|many steps/i);
    for (const entry of RECEPTOR_MODE_GUIDE) {
      expect(entry.timescale.length).toBeGreaterThan(5);
      expect(entry.examples.length).toBeGreaterThanOrEqual(3);
      expect(entry.caution.length).toBeGreaterThan(40);
    }
  });
});
