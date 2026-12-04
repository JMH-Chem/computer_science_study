import { describe, expect, it } from 'vitest';
import {
  binomial,
  determinantCount,
  formatBig,
  log10Big,
  scalingFactor,
  spinSplit,
  SCALING_METHODS,
} from '../src/lib/physics/scaling';

describe('scaling', () => {
  it('doubling the system multiplies the cost by 16 / 32 / 64 / 128', () => {
    expect(scalingFactor('HF', 2)).toBe(16);
    expect(scalingFactor('DFT', 2)).toBe(16);
    expect(scalingFactor('MP2', 2)).toBe(32);
    expect(scalingFactor('CCSD', 2)).toBe(64);
    expect(scalingFactor('CCSDT', 2)).toBe(128);
  });
  it('ratio 1 gives 1 and 10x CCSD(T) gives 1e7', () => {
    for (const m of SCALING_METHODS) expect(scalingFactor(m.id, 1)).toBe(1);
    expect(scalingFactor('CCSDT', 10)).toBeCloseTo(1e7, 0);
  });
  it('determinant counts', () => {
    expect(determinantCount(4, 1, 1)).toBe(16n);
    expect(determinantCount(10, 5, 5)).toBe(63504n);
    expect(determinantCount(4, 5, 1)).toBe(0n);
  });
  it('large counts are exact BigInt and formatted in scientific notation', () => {
    expect(binomial(100, 50)).toBe(100891344545564193334812497256n);
    const big = determinantCount(100, 50, 50);
    expect(big > 10n ** 58n).toBe(true);
    expect(log10Big(big)).toBeCloseTo(2 * Math.log10(1.00891344545564e29), 6);
    expect(formatBig(63504n)).toBe('63504');
    expect(formatBig(big)).toMatch(/^1\.01×10⁵⁸$|^1\.0\d×10⁵⁸$/);
  });
  it('spin split', () => {
    expect(spinSplit(10)).toEqual({ nAlpha: 5, nBeta: 5 });
    expect(spinSplit(7)).toEqual({ nAlpha: 4, nBeta: 3 });
  });
});
