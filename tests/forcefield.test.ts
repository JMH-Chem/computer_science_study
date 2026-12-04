import { describe, expect, it } from 'vitest';
import {
  COULOMB_CONSTANT,
  R_KCAL_PER_MOL_K,
  boltzmannRatio,
  coulomb,
  degenerateFraction,
  harmonicAngle,
  harmonicBond,
  harmonicReachesDe,
  lennardJones,
  ljMinimum,
  ljPlusCoulomb,
  morseA,
  morseBond,
  torsionEnergy,
} from '../src/lib/physics/forcefield';

describe('Lennard-Jones', () => {
  it('minimum at 2^(1/6) sigma with depth -epsilon', () => {
    for (const [eps, sigma] of [[0.2, 3.4], [1, 2.5], [0.05, 4.1]]) {
      const rm = ljMinimum(sigma);
      expect(rm).toBeCloseTo(Math.pow(2, 1 / 6) * sigma, 12);
      expect(lennardJones(rm, eps, sigma)).toBeCloseTo(-eps, 9);
      expect(lennardJones(rm * (1 + 1e-4), eps, sigma)).toBeGreaterThan(-eps);
      expect(lennardJones(rm * (1 - 1e-4), eps, sigma)).toBeGreaterThan(-eps);
    }
  });
  it('is zero at r = sigma, repulsive inside, attractive outside', () => {
    expect(lennardJones(3.4, 0.2, 3.4)).toBeCloseTo(0, 12);
    expect(lennardJones(3.0, 0.2, 3.4)).toBeGreaterThan(0);
    expect(lennardJones(6, 0.2, 3.4)).toBeLessThan(0);
  });
});

describe('bond stretch', () => {
  const k = 400;
  const r0 = 1.5;
  const De = 100;
  it('harmonic and Morse agree through second order near r0', () => {
    expect(morseBond(r0, k, r0, De)).toBe(0);
    expect(harmonicBond(r0, k, r0)).toBe(0);
    // curvature: (E(r0+h) + E(r0-h) - 2E(r0)) / h^2 = k
    const h = 1e-3;
    const curv = (f: (r: number) => number) => (f(r0 + h) + f(r0 - h) - 2 * f(r0)) / (h * h);
    expect(curv((r) => harmonicBond(r, k, r0))).toBeCloseTo(k, 6);
    expect(curv((r) => morseBond(r, k, r0, De))).toBeCloseTo(k, 2);
    // small displacement: relative difference is third order
    const d = 0.01;
    expect(Math.abs(morseBond(r0 + d, k, r0, De) - harmonicBond(r0 + d, k, r0)) / harmonicBond(r0 + d, k, r0)).toBeLessThan(0.02);
  });
  it('Morse levels off at De; harmonic keeps rising', () => {
    expect(morseBond(50, k, r0, De)).toBeCloseTo(De, 9);
    expect(harmonicBond(50, k, r0)).toBeGreaterThan(10 * De);
    expect(morseA(k, De)).toBeCloseTo(Math.sqrt(k / (2 * De)), 12);
    const rr = harmonicReachesDe(k, r0, De);
    expect(harmonicBond(rr, k, r0)).toBeCloseTo(De, 9);
  });
});

describe('angle bend', () => {
  it('is zero at theta0 and symmetric', () => {
    expect(harmonicAngle(109.5, 80, 109.5)).toBe(0);
    expect(harmonicAngle(119.5, 80, 109.5)).toBeCloseTo(harmonicAngle(99.5, 80, 109.5), 12);
    // 10 degrees = 0.17453 rad -> 0.5 * 80 * 0.030462
    expect(harmonicAngle(119.5, 80, 109.5)).toBeCloseTo(0.5 * 80 * (10 * Math.PI / 180) ** 2, 12);
  });
});

describe('torsion', () => {
  it('V3 only: period 120 degrees, minima at 60, 180, 300, maxima at 0, 120, 240', () => {
    const t = [{ V: 3, n: 3, gammaDeg: 0 }];
    for (const phi of [0, 17, 60, 100, 200]) {
      expect(torsionEnergy(phi + 120, t)).toBeCloseTo(torsionEnergy(phi, t), 12);
    }
    for (const m of [60, 180, 300]) expect(torsionEnergy(m, t)).toBeCloseTo(0, 12);
    for (const M of [0, 120, 240]) expect(torsionEnergy(M, t)).toBeCloseTo(3, 12);
    let best = 0;
    let bestE = Infinity;
    for (let p = 0; p < 360; p += 0.5) {
      const e = torsionEnergy(p, t);
      if (e < bestE - 1e-12) {
        bestE = e;
        best = p;
      }
    }
    expect(best).toBeCloseTo(60, 6);
  });
  it('gamma = 180 shifts the minimum of the V1 term to phi = 0', () => {
    expect(torsionEnergy(0, [{ V: 2, n: 1, gammaDeg: 180 }])).toBeCloseTo(0, 12);
    expect(torsionEnergy(180, [{ V: 2, n: 1, gammaDeg: 180 }])).toBeCloseTo(2, 12);
    expect(torsionEnergy(0, [{ V: 2, n: 2, gammaDeg: 180 }])).toBeCloseTo(0, 12);
  });
  it('terms add', () => {
    const a = { V: 1, n: 1, gammaDeg: 0 };
    const b = { V: 2, n: 2, gammaDeg: 180 };
    expect(torsionEnergy(40, [a, b])).toBeCloseTo(torsionEnergy(40, [a]) + torsionEnergy(40, [b]), 12);
  });
});

describe('Coulomb', () => {
  it('constant is 332.0637', () => expect(COULOMB_CONSTANT).toBe(332.0637));
  it('like charges repel, opposite attract, 1/r scaling', () => {
    expect(coulomb(3, 1, 1)).toBeGreaterThan(0);
    expect(coulomb(3, 1, -1)).toBeLessThan(0);
    expect(coulomb(3, -1, -1)).toBeGreaterThan(0);
    expect(coulomb(3, 1, 1)).toBeCloseTo(332.0637 / 3, 12);
    expect(coulomb(6, 0.5, 1) * 2).toBeCloseTo(coulomb(3, 0.5, 1), 12);
  });
  it('LJ + Coulomb sums the terms', () => {
    expect(ljPlusCoulomb(4, 0.3, 3.5, 0.4, -0.4)).toBeCloseTo(lennardJones(4, 0.3, 3.5) + coulomb(4, 0.4, -0.4), 12);
  });
});

describe('Boltzmann helpers', () => {
  it('R in kcal/mol/K', () => expect(R_KCAL_PER_MOL_K).toBeCloseTo(0.0019872, 6));
  it('ratio and degenerate fraction', () => {
    expect(boltzmannRatio(0, 298.15)).toBe(1);
    const x = boltzmannRatio(0.6, 298.15);
    expect(x).toBeCloseTo(Math.exp(-0.6 / (R_KCAL_PER_MOL_K * 298.15)), 12);
    expect(degenerateFraction(0, 300, 2)).toBeCloseTo(2 / 3, 12);
    expect(degenerateFraction(0.6, 298.15, 2)).toBeCloseTo((2 * x) / (1 + 2 * x), 12);
  });
});
