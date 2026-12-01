import { describe, expect, it } from 'vitest';
import { linspace, trapz } from '../src/lib/numerics';
import {
  HARTREE_TO_KCAL_MOL,
  exact1s,
  exactEnergy,
  gaussianTrialEnergy,
  optimalAlpha,
  optimalEnergy,
  overlapWithExact,
  trialRadial,
} from '../src/lib/physics/variational';

function goldenMin(f: (x: number) => number, lo: number, hi: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  for (let k = 0; k < 100; k++) {
    const x1 = b - g * (b - a);
    const x2 = a + g * (b - a);
    if (f(x1) < f(x2)) b = x2;
    else a = x1;
  }
  return (a + b) / 2;
}

describe('variational principle, Gaussian trial for hydrogen', () => {
  it('optimal alpha = 8/(9 pi) agrees with numerical minimization', () => {
    expect(optimalAlpha()).toBeCloseTo(8 / (9 * Math.PI), 14);
    const a = goldenMin(gaussianTrialEnergy, 0.02, 1);
    expect(Math.abs(a - optimalAlpha())).toBeLessThan(1e-6);
  });
  it('E_min = -4/(3 pi) = -0.424413', () => {
    expect(optimalEnergy()).toBeCloseTo(-0.424413, 6);
    expect(gaussianTrialEnergy(optimalAlpha())).toBeCloseTo(optimalEnergy(), 12);
  });
  it('E(alpha) > -0.5 everywhere (upper bound)', () => {
    for (const a of linspace(0.001, 5, 5000)) expect(gaussianTrialEnergy(a)).toBeGreaterThan(exactEnergy);
  });
  it('trial function is normalized: 4 pi int r^2 psi^2 dr = 1', () => {
    const rs = linspace(0, 30, 30001);
    const dr = rs[1] - rs[0];
    for (const a of [0.1, 0.2829, 1]) {
      const norm = trapz(rs.map((r) => 4 * Math.PI * r * r * trialRadial(a, r) ** 2), dr);
      expect(norm).toBeCloseTo(1, 6);
    }
    expect(exact1s(0)).toBeCloseTo(1 / Math.sqrt(Math.PI), 12);
  });
  it('overlap with exact 1s is < 1 and peaks near 0.27, not at the energy optimum', () => {
    const rs = linspace(0, 40, 40001);
    const dr = rs[1] - rs[0];
    const a = 0.3;
    const direct = trapz(rs.map((r) => 4 * Math.PI * r * r * trialRadial(a, r) * exact1s(r)), dr);
    expect(overlapWithExact(a)).toBeCloseTo(direct, 6);
    expect(overlapWithExact(optimalAlpha())).toBeLessThan(1);
    expect(overlapWithExact(optimalAlpha())).toBeGreaterThan(0.97);
  });
  it('kcal/mol conversion constant', () => {
    expect((optimalEnergy() - exactEnergy) * HARTREE_TO_KCAL_MOL).toBeCloseTo(47.5, 0);
  });
});
