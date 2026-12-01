import { describe, expect, it } from 'vitest';
import { linspace, trapz } from '../src/lib/numerics';
import {
  STO_NG,
  bestGaussianAlpha,
  contracted,
  overlapSlaterContracted,
  overlapSlaterGaussian,
  primitiveGaussian,
  selfOverlapContracted,
  slater1s,
} from '../src/lib/physics/sto';

describe('STO-nG', () => {
  it('slater and primitive Gaussian are normalized', () => {
    const rs = linspace(0, 40, 40001);
    const dr = rs[1] - rs[0];
    expect(trapz(rs.map((r) => 4 * Math.PI * r * r * slater1s(r) ** 2), dr)).toBeCloseTo(1, 6);
    expect(trapz(rs.map((r) => 4 * Math.PI * r * r * primitiveGaussian(0.4, r) ** 2), dr)).toBeCloseTo(1, 6);
  });
  it('contracted functions have self-overlap 1 within 1e-3', () => {
    for (const n of [1, 2, 3] as const) expect(Math.abs(selfOverlapContracted(n) - 1)).toBeLessThan(1e-3);
  });
  it('self-overlap agrees with numerical integration of the contracted function', () => {
    const rs = linspace(0, 30, 30001);
    const dr = rs[1] - rs[0];
    for (const n of [1, 2, 3] as const) {
      const s = trapz(rs.map((r) => 4 * Math.PI * r * r * contracted(n, r) ** 2), dr);
      expect(s).toBeCloseTo(selfOverlapContracted(n), 6);
    }
  });
  it('overlap with the Slater function increases 1G < 2G < 3G < 1', () => {
    const s = ([1, 2, 3] as const).map(overlapSlaterContracted);
    expect(s[0]).toBeLessThan(s[1]);
    expect(s[1]).toBeLessThan(s[2]);
    expect(s[2]).toBeLessThan(1);
    expect(s[0]).toBeGreaterThan(0.9);
  });
  it('numerical overlap matches a fine trapezoid integral', () => {
    const rs = linspace(0, 40, 80001);
    const dr = rs[1] - rs[0];
    const direct = trapz(rs.map((r) => 4 * Math.PI * r * r * slater1s(r) * primitiveGaussian(0.27095, r)), dr);
    expect(overlapSlaterGaussian(0.27095)).toBeCloseTo(direct, 8);
  });
  it('maximum-overlap single Gaussian exponent is near 0.27 (STO-1G)', () => {
    const a = bestGaussianAlpha();
    expect(Math.abs(a - 0.27)).toBeLessThan(0.01);
    expect(Math.abs(a - STO_NG[1].alpha[0])).toBeLessThan(1e-3);
    expect(overlapSlaterGaussian(a)).toBeGreaterThanOrEqual(overlapSlaterGaussian(a + 0.01));
    expect(overlapSlaterGaussian(a)).toBeGreaterThanOrEqual(overlapSlaterGaussian(a - 0.01));
  });
  it('Gaussians are flat at the nucleus while the Slater function has a cusp', () => {
    const h = 1e-3;
    const slope = (slater1s(h) - slater1s(0)) / h;
    expect(slope).toBeCloseTo(-slater1s(0), 2); // cusp: psi'(0) = -zeta psi(0)
    expect(Math.abs((contracted(3, h) - contracted(3, 0)) / h)).toBeLessThan(0.01);
    expect(contracted(3, 0)).toBeLessThan(slater1s(0));
  });
});
