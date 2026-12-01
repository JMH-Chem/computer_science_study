import { describe, expect, it } from 'vitest';
import {
  BOHR_IN_ANGSTROM,
  BOLTZMANN_IN_HARTREE_PER_K,
  ENERGY_UNITS,
  EV_IN_KCAL_PER_MOL,
  EV_IN_KJ_PER_MOL,
  HARTREE_IN_EV,
  HARTREE_IN_KCAL_PER_MOL,
  HARTREE_IN_KJ_PER_MOL,
  HARTREE_IN_WAVENUMBER,
  LENGTH_UNITS,
  convertEnergy,
  convertLength,
  formatSig,
  parseNumber,
} from '../src/lib/units';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('CODATA 2018 constants', () => {
  it('uses the specified values exactly', () => {
    expect(HARTREE_IN_EV).toBe(27.211386245988);
    expect(HARTREE_IN_KCAL_PER_MOL).toBe(627.5094740631);
    expect(HARTREE_IN_KJ_PER_MOL).toBe(2625.4996394799);
    expect(HARTREE_IN_WAVENUMBER).toBe(219474.6313632);
    expect(BOLTZMANN_IN_HARTREE_PER_K).toBe(3.166811563e-6);
    expect(BOHR_IN_ANGSTROM).toBe(0.529177210903);
    expect(EV_IN_KJ_PER_MOL).toBe(96.48533212);
    expect(EV_IN_KCAL_PER_MOL).toBe(23.060547831);
  });
});

describe('convertEnergy', () => {
  it('converts 1 Ha to every unit', () => {
    expect(convertEnergy(1, 'Ha', 'eV')).toBe(27.211386245988);
    expect(convertEnergy(1, 'Ha', 'kcal/mol')).toBe(627.5094740631);
    expect(convertEnergy(1, 'Ha', 'kJ/mol')).toBe(2625.4996394799);
    expect(convertEnergy(1, 'Ha', 'cm-1')).toBe(219474.6313632);
    expect(convertEnergy(1, 'Ha', 'K')).toBeCloseTo(1 / 3.166811563e-6, 6);
    expect(convertEnergy(3.166811563e-6, 'Ha', 'K')).toBeCloseTo(1, 12);
  });

  it('round-trips between every pair of units', () => {
    for (const a of ENERGY_UNITS) {
      for (const b of ENERGY_UNITS) {
        for (const v of [1, -0.0371, 1234.5]) {
          expect(rel(convertEnergy(convertEnergy(v, a, b), b, a), v)).toBeLessThan(1e-14);
        }
      }
    }
  });

  it('is transitive (a→b→c equals a→c)', () => {
    for (const a of ENERGY_UNITS)
      for (const b of ENERGY_UNITS)
        for (const c of ENERGY_UNITS)
          expect(rel(convertEnergy(convertEnergy(2.5, a, b), b, c), convertEnergy(2.5, a, c))).toBeLessThan(1e-14);
  });

  it('Ha→kcal/mol ÷ Ha→kJ/mol = 1/4.184', () => {
    const ratio = convertEnergy(1, 'Ha', 'kcal/mol') / convertEnergy(1, 'Ha', 'kJ/mol');
    expect(rel(ratio, 1 / 4.184)).toBeLessThan(1e-12);
    expect(rel(convertEnergy(1, 'kcal/mol', 'kJ/mol'), 4.184)).toBeLessThan(1e-12);
  });

  it('eV-based constants agree with the hartree-based conversion', () => {
    expect(rel(convertEnergy(1, 'eV', 'kJ/mol'), EV_IN_KJ_PER_MOL)).toBeLessThan(1e-9);
    expect(rel(convertEnergy(1, 'eV', 'kcal/mol'), EV_IN_KCAL_PER_MOL)).toBeLessThan(1e-9);
  });

  it('is linear and keeps the sign', () => {
    expect(convertEnergy(-2, 'Ha', 'eV')).toBe(-2 * 27.211386245988);
    expect(convertEnergy(0, 'kJ/mol', 'cm-1')).toBe(0);
  });

  it('rejects unknown units', () => {
    // @ts-expect-error deliberate bad unit
    expect(() => convertEnergy(1, 'Ha', 'Ry')).toThrow();
  });
});

describe('convertLength', () => {
  it('converts 1 bohr', () => {
    expect(convertLength(1, 'bohr', 'Å')).toBe(0.529177210903);
    expect(rel(convertLength(1, 'bohr', 'pm'), 52.9177210903)).toBeLessThan(1e-15);
    expect(rel(convertLength(1, 'bohr', 'nm'), 0.0529177210903)).toBeLessThan(1e-15);
  });
  it('round-trips and is consistent across units', () => {
    for (const a of LENGTH_UNITS)
      for (const b of LENGTH_UNITS) expect(rel(convertLength(convertLength(1.4, a, b), b, a), 1.4)).toBeLessThan(1e-14);
    expect(rel(convertLength(1, 'Å', 'pm'), 100)).toBeLessThan(1e-14);
    expect(rel(convertLength(1, 'nm', 'Å'), 10)).toBeLessThan(1e-14);
  });
});

describe('formatSig', () => {
  it('uses 6 significant digits', () => {
    expect(formatSig(627.5094740631)).toBe('627.509');
    expect(formatSig(1)).toBe('1.00000');
    expect(formatSig(219474.6313632)).toBe('219475');
    expect(formatSig(0.6275094740631)).toBe('0.627509');
    expect(formatSig(0.0529177210903)).toBe('0.0529177');
  });
  it('switches to ×10ⁿ outside 10⁻³ ≤ |x| < 10⁶ and uses U+2212', () => {
    expect(formatSig(3.166811563e-6)).toBe('3.16681×10⁻⁶');
    expect(formatSig(1234567)).toBe('1.23457×10⁶');
    expect(formatSig(-0.5)).toBe('−0.500000');
    expect(formatSig(999999.7)).toBe('1.00000×10⁶');
    expect(formatSig(0)).toBe('0');
    expect(formatSig(Number.NaN)).toBe('—');
  });
});

describe('parseNumber', () => {
  it('accepts plain, exponent, comma and Unicode minus', () => {
    expect(parseNumber('1')).toBe(1);
    expect(parseNumber(' 1.5 ')).toBe(1.5);
    expect(parseNumber('1e-3')).toBe(0.001);
    expect(parseNumber('−2')).toBe(-2);
    expect(parseNumber('0,5')).toBe(0.5);
  });
  it('rejects garbage', () => {
    expect(parseNumber('')).toBeNaN();
    expect(parseNumber('abc')).toBeNaN();
    expect(parseNumber('1..2')).toBeNaN();
  });
});
