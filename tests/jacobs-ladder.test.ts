import { describe, expect, it } from 'vitest';
import { DISPERSION_CORRECTION, LADDER_CAUTION, LADDER_RUNGS } from '../src/data/jacobs-ladder';

describe('Jacob\'s ladder data', () => {
  it('has five rungs numbered 1-5 in order', () => {
    expect(LADDER_RUNGS.map((r) => r.rung)).toEqual([1, 2, 3, 4, 5]);
  });
  it('every rung has the required non-empty fields', () => {
    for (const r of LADDER_RUNGS) {
      for (const k of ['name', 'nameEn', 'ingredient', 'strengths', 'weaknesses', 'costNote'] as const) {
        expect(typeof r[k]).toBe('string');
        expect(r[k].length).toBeGreaterThan(0);
      }
      expect(r.examples.length).toBeGreaterThan(0);
    }
  });
  it('lists the specified functionals', () => {
    const ex = (n: number) => LADDER_RUNGS[n - 1].examples;
    expect(ex(1)).toContain('SVWN');
    expect(ex(2)).toEqual(expect.arrayContaining(['PBE', 'BLYP']));
    expect(ex(3)).toEqual(expect.arrayContaining(['TPSS', 'SCAN']));
    expect(ex(4)).toEqual(expect.arrayContaining(['B3LYP', 'PBE0']));
    expect(LADDER_RUNGS[3].variants).toEqual(expect.arrayContaining(['ωB97X-D', 'CAM-B3LYP']));
    expect(ex(5)).toContain('B2PLYP');
  });
  it('dispersion correction is separate from the rungs', () => {
    expect(DISPERSION_CORRECTION.examples).toEqual(['D3', 'D4']);
    expect(LADDER_RUNGS.some((r) => r.examples.includes('D3'))).toBe(false);
  });
  it('contains no digits-with-units, years or benchmark numbers in prose', () => {
    for (const r of LADDER_RUNGS) {
      const prose = [r.ingredient, r.strengths, r.weaknesses, r.costNote].join(' ');
      expect(prose).not.toMatch(/\d{2,}|kcal|%/);
    }
  });
  it('cautions that higher is not always better', () => {
    expect(LADDER_CAUTION).toContain('항상');
  });
});
