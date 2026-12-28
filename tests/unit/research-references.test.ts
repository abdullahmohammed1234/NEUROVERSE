import { describe, expect, it } from 'vitest';
import type { ScientificReference } from '@/engine/core';
import { isLaboratoryId } from '@/laboratories/registry';
import {
  REFERENCES,
  getReference,
  listReferences,
  listReferencesByLaboratory,
  requireReference,
  validateScientificReference,
} from '@/research';
import { formatAuthorList, formatReferenceCitation, referenceUrl } from '@/utils/citation';

const baseReference: ScientificReference = {
  id: 'valid-reference-2020',
  kind: 'journal-article',
  authors: ['Author, A.'],
  year: 2020,
  title: 'A valid title',
  source: 'Journal of Tests',
  volume: '1',
  issue: '2',
  pages: '1–10',
  doi: '10.1000/test.2020',
  laboratoryIds: ['neurogenesis'],
};

describe('research reference registry', () => {
  it('has a non-empty set of references with unique IDs', () => {
    expect(REFERENCES.length).toBeGreaterThanOrEqual(15);
    const ids = REFERENCES.map((reference) => reference.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it('passes metadata validation for every registered reference', () => {
    for (const reference of REFERENCES) {
      const result = validateScientificReference(reference);
      expect(result.issues, `issues for ${reference.id}`).toEqual([]);
      expect(result.valid).toBe(true);
    }
  });

  it('links every reference to real laboratories', () => {
    for (const reference of REFERENCES) {
      expect(reference.laboratoryIds.length).toBeGreaterThan(0);
      for (const laboratoryId of reference.laboratoryIds) {
        expect(isLaboratoryId(laboratoryId), `${reference.id} → ${laboratoryId}`).toBe(true);
      }
    }
  });

  it('gives journal articles a DOI or URL', () => {
    const articles = REFERENCES.filter((reference) => reference.kind === 'journal-article');
    expect(articles.length).toBeGreaterThan(10);
    for (const article of articles) {
      expect(Boolean(article.doi || article.url), article.id).toBe(true);
    }
  });

  it('includes verified landmark references with correct details', () => {
    const hodgkinHuxley = requireReference('hodgkin-huxley-1952');
    expect(hodgkinHuxley.authors).toEqual(['Hodgkin, A. L.', 'Huxley, A. F.']);
    expect(hodgkinHuxley.source).toBe('The Journal of Physiology');
    expect(hodgkinHuxley.doi).toBe('10.1113/jphysiol.1952.sp004764');

    const blissLomo = requireReference('bliss-lomo-1973');
    expect(blissLomo.title).toContain('anaesthetized rabbit');
    expect(blissLomo.doi).toBe('10.1113/jphysiol.1973.sp010273');

    const jansenRit = requireReference('jansen-rit-1995');
    expect(jansenRit.laboratoryIds).toContain('waves');
  });

  it('includes the verified backpropagation, spiking-network, and drift-diffusion references', () => {
    const backprop = requireReference('rumelhart-hinton-williams-1986');
    expect(backprop.authors).toEqual(['Rumelhart, D. E.', 'Hinton, G. E.', 'Williams, R. J.']);
    expect(backprop.source).toBe('Nature');
    expect(backprop.volume).toBe('323');
    expect(backprop.pages).toBe('533–536');
    expect(backprop.doi).toBe('10.1038/323533a0');
    expect(backprop.laboratoryIds).toContain('neurosynth');

    const spiking = requireReference('maass-1997');
    expect(spiking.title).toContain('third generation');
    expect(spiking.source).toBe('Neural Networks');
    expect(spiking.volume).toBe('10');
    expect(spiking.issue).toBe('9');
    expect(spiking.pages).toBe('1659–1671');
    expect(spiking.doi).toBe('10.1016/S0893-6080(97)00011-7');
    expect(spiking.laboratoryIds).toEqual(['neurosynth']);

    const textbook = requireReference('dayan-abbott-2001');
    expect(textbook.kind).toBe('book');
    expect(textbook.source).toBe('MIT Press');
    expect(textbook.laboratoryIds).toEqual(expect.arrayContaining(['neurosynth', 'cognition']));

    const ratcliff = requireReference('ratcliff-1978');
    expect(ratcliff.title).toBe('A theory of memory retrieval');
    expect(ratcliff.source).toBe('Psychological Review');
    expect(ratcliff.volume).toBe('85');
    expect(ratcliff.issue).toBe('2');
    expect(ratcliff.pages).toBe('59–108');
    expect(ratcliff.doi).toBe('10.1037/0033-295X.85.2.59');

    const bogacz = requireReference('bogacz-2006');
    expect(bogacz.authors).toEqual(['Bogacz, R.', 'Brown, E.', 'Moehlis, J.', 'Holmes, P.', 'Cohen, J. D.']);
    expect(bogacz.source).toBe('Psychological Review');
    expect(bogacz.volume).toBe('113');
    expect(bogacz.issue).toBe('4');
    expect(bogacz.pages).toBe('700–765');
    expect(bogacz.doi).toBe('10.1037/0033-295X.113.4.700');

    expect(listReferencesByLaboratory('neurosynth').length).toBeGreaterThanOrEqual(8);
    expect(listReferencesByLaboratory('cognition').length).toBeGreaterThanOrEqual(5);
  });

  it('includes the verified basal ganglia, brain anatomy, and neurotransmission references', () => {
    const albin = requireReference('albin-1989');
    expect(albin.authors).toEqual(['Albin, R. L.', 'Young, A. B.', 'Penney, J. B.']);
    expect(albin.year).toBe(1989);
    expect(albin.title).toBe('The functional anatomy of basal ganglia disorders');
    expect(albin.source).toBe('Trends in Neurosciences');
    expect(albin.volume).toBe('12');
    expect(albin.issue).toBe('10');
    expect(albin.pages).toBe('366–375');
    expect(albin.doi).toBe('10.1016/0166-2236(89)90074-X');
    expect(albin.laboratoryIds).toEqual(expect.arrayContaining(['neuropath', 'neuroscape']));

    const delong = requireReference('delong-1990');
    expect(delong.authors).toEqual(['DeLong, M. R.']);
    expect(delong.year).toBe(1990);
    expect(delong.title).toBe('Primate models of movement disorders of basal ganglia origin');
    expect(delong.source).toBe('Trends in Neurosciences');
    expect(delong.volume).toBe('13');
    expect(delong.issue).toBe('7');
    expect(delong.pages).toBe('281–285');
    expect(delong.doi).toBe('10.1016/0166-2236(90)90110-V');
    expect(delong.laboratoryIds).toEqual(expect.arrayContaining(['neuropath', 'neuroscape']));

    const gerfen = requireReference('gerfen-surmeier-2011');
    expect(gerfen.authors).toEqual(['Gerfen, C. R.', 'Surmeier, D. J.']);
    expect(gerfen.year).toBe(2011);
    expect(gerfen.title).toBe('Modulation of striatal projection systems by dopamine');
    expect(gerfen.source).toBe('Annual Review of Neuroscience');
    expect(gerfen.volume).toBe('34');
    expect(gerfen.pages).toBe('441–466');
    expect(gerfen.doi).toBe('10.1146/annurev-neuro-061010-113641');
    expect(gerfen.laboratoryIds).toEqual(expect.arrayContaining(['neuropath', 'neuroscape', 'neurochem']));

    const purves = requireReference('purves-neuroscience');
    expect(purves.kind).toBe('book');
    expect(purves.year).toBe(2018);
    expect(purves.title).toBe('Neuroscience');
    expect(purves.edition).toBe('6th');
    expect(purves.source).toBe('Oxford University Press (Sinauer Associates)');
    expect(purves.note).toContain('ISBN 978-1-60535-380-7');
    expect(purves.laboratoryIds).toEqual(expect.arrayContaining(['neuroscape', 'neurochem']));

    // Existing landmark references were extended to the new laboratories.
    expect(requireReference('kandel-2021').laboratoryIds).toContain('neuropath');
    expect(requireReference('destexhe-1994').laboratoryIds).toContain('neurochem');

    expect(listReferencesByLaboratory('neuropath').length).toBeGreaterThanOrEqual(3);
    expect(listReferencesByLaboratory('neuroscape').length).toBeGreaterThanOrEqual(4);
    expect(listReferencesByLaboratory('neurochem').length).toBeGreaterThanOrEqual(4);
    expect(REFERENCES.length).toBeGreaterThanOrEqual(36);
  });

  it('looks up references by ID, laboratory, and throws on unknown IDs', () => {
    expect(getReference('abbott-1999')?.year).toBe(1999);
    expect(getReference('unknown-reference')).toBeUndefined();
    expect(() => requireReference('unknown-reference')).toThrow(/Unknown scientific reference/);

    const memoryReferences = listReferencesByLaboratory('memora');
    expect(memoryReferences.map((reference) => reference.id)).toContain('hebb-1949');
    expect(memoryReferences.map((reference) => reference.id)).toContain('bi-poo-1998');
    expect(listReferences()).toHaveLength(REFERENCES.length);
    expect(listReferences('waves').every((reference) => reference.laboratoryIds.includes('waves'))).toBe(true);
  });

  it('catches malformed reference metadata', () => {
    const check = (patch: Partial<ScientificReference>, expectedPath: string) => {
      const result = validateScientificReference({ ...baseReference, ...patch });
      expect(result.valid).toBe(false);
      expect(result.issues.map((issue) => issue.path)).toContain(expectedPath);
    };

    check({ id: 'Not Kebab' }, 'id');
    check({ title: '   ' }, 'title');
    check({ source: '' }, 'source');
    check({ authors: [] }, 'authors');
    check({ authors: ['  '] }, 'authors');
    check({ year: 1500 }, 'year');
    check({ year: 3000 }, 'year');
    check({ doi: 'not-a-doi' }, 'doi');
    check({ url: 'ftp://example.org' }, 'url');
    check({ url: 'not a url' }, 'url');
    check({ laboratoryIds: [] }, 'laboratoryIds');
    check({ laboratoryIds: ['waves', 'waves'] }, 'laboratoryIds');
    check({ kind: 'blog' as ScientificReference['kind'] }, 'kind');
    check({ volume: ' ' }, 'volume');
  });

  it('warns but does not fail when a journal article lacks a DOI or URL', () => {
    const result = validateScientificReference({ ...baseReference, doi: undefined });
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.severity).toBe('warning');
  });

  it('formats citations and links for display', () => {
    expect(formatAuthorList(['Abbott, L. F.'])).toBe('Abbott, L. F.');
    expect(formatAuthorList(['Hodgkin, A. L.', 'Huxley, A. F.'])).toBe('Hodgkin, A. L. & Huxley, A. F.');
    expect(formatAuthorList(['A, A.', 'B, B.', 'C, C.'])).toBe('A, A., B, B., & C, C.');

    const citation = formatReferenceCitation(requireReference('abbott-1999'));
    expect(citation).toContain('Abbott, L. F. (1999).');
    expect(citation).toContain('Brain Research Bulletin, 50 (5–6), 303–304.');
    expect(citation).not.toContain('https://doi.org');

    expect(referenceUrl(requireReference('abbott-1999'))).toBe('https://doi.org/10.1016/S0361-9230(99)00161-6');
    const bookWithoutDoi: ScientificReference = { ...baseReference, kind: 'book', doi: undefined, url: 'https://example.org/book' };
    expect(referenceUrl(bookWithoutDoi)).toBe('https://example.org/book');
  });
});
