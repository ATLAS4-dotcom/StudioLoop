// Tests for the portfolio page's pure helpers (v0.5): slugs, the meta line, the sold count, card meta.

import { describe, expect, it } from 'vitest';
import { isPortfolioSlug, makeSlug, portfolioLinkText, portfolioMeta, portfolioSold, workMeta } from './portfolio';

describe('portfolio helpers', () => {
  it('a slug is the first name in a–z letters, a dash and 4 random characters', () => {
    const fixed = (n: number) => n - 1; // always the last character: '9'
    expect(makeSlug('Amara', fixed)).toBe('amara-9999');
    expect(makeSlug('Zoë Ann', () => 0)).toBe('zoeann-aaaa');
    expect(makeSlug('李', () => 0)).toBe('maker-aaaa');
    expect(makeSlug('Bartholomew-Alexandria', () => 0)).toBe('bartholomewalexandri-aaaa');
    expect(isPortfolioSlug(makeSlug('Amara', (n) => Math.floor(Math.random() * n)))).toBe(true);
    for (const bad of ['amara', 'Amara-7k2f', 'amara-7k2', 'amara-7k2f/x', '../etc', '']) expect(isPortfolioSlug(bad)).toBe(false);
  });

  it('the meta line: college, the first two interests, the major', () => {
    expect(portfolioMeta('BMCC', ['Crochet', 'Jewelry', 'Art'], 'Fine Arts (ART)')).toBe('BMCC · Crochet & Jewelry · Fine\u00a0Arts\u00a0major');
    expect(portfolioMeta('Baruch', [], 'Liberal Arts')).toBe('Baruch · Liberal\u00a0Arts\u00a0major');
    expect(portfolioMeta('BMCC', ['Crochet'], null)).toBe('BMCC · Crochet');
  });

  it('sold: every finished deal, plus works marked sold by hand with none', () => {
    const works = [{ id: 'hat', status: 'live' }, { id: 'lamp', status: 'sold' }, { id: 'tote', status: 'sold' }];
    expect(portfolioSold(works, [{ listing_id: 'hat' }, { listing_id: 'hat' }, { listing_id: 'lamp' }])).toBe(4);
    expect(portfolioSold([], [])).toBe(0);
  });

  it('card meta and the link text', () => {
    expect([workMeta('live', false), workMeta('live', true), workMeta('sold', true)]).toStrictEqual(['In stock', 'Made to order', 'Sold out']);
    expect(portfolioLinkText('studioloop-rouge.vercel.app', 'amara-7k2f')).toBe('studioloop-rouge.vercel.app/m/amara-7k2f');
  });
});
