import { describe, expect, it } from 'vitest';
import { linspace, trapz } from '../src/lib/numerics';
import { BOHR_TO_ANGSTROM, HARTREE_TO_EV, pibEnergy, pibWavefunction } from '../src/lib/physics/pib';

describe('particle in a box', () => {
  it('E_n / E_1 = n^2', () => {
    const e1 = pibEnergy(1, 10);
    for (let n = 1; n <= 8; n++) expect(pibEnergy(n, 10) / e1).toBeCloseTo(n * n, 10);
  });
  it('E_1 for L = 10 bohr, m = 1 equals pi^2/200 Ha', () => {
    expect(pibEnergy(1, 10)).toBeCloseTo(Math.PI ** 2 / 200, 12);
  });
  it('scales as 1/L^2 and 1/m', () => {
    expect(pibEnergy(2, 5) / pibEnergy(2, 10)).toBeCloseTo(4, 10);
    expect(pibEnergy(2, 5, 2) / pibEnergy(2, 5, 1)).toBeCloseTo(0.5, 10);
  });
  it('exposes conversion constants', () => {
    expect(BOHR_TO_ANGSTROM).toBeCloseTo(0.529177, 6);
    expect(HARTREE_TO_EV).toBeCloseTo(27.2114, 4);
  });
  it('psi_n is normalized and mutually orthogonal', () => {
    const L = 7;
    const xs = linspace(0, L, 4001);
    const dx = xs[1] - xs[0];
    for (let n = 1; n <= 8; n++) {
      for (let m = n; m <= 8; m++) {
        const integral = trapz(xs.map((x) => pibWavefunction(n, L, x) * pibWavefunction(m, L, x)), dx);
        expect(Math.abs(integral - (n === m ? 1 : 0))).toBeLessThan(1e-3);
      }
    }
  });
  it('vanishes outside and at the walls', () => {
    expect(pibWavefunction(3, 5, -0.1)).toBe(0);
    expect(pibWavefunction(3, 5, 5.1)).toBe(0);
    expect(Math.abs(pibWavefunction(3, 5, 5))).toBeLessThan(1e-12);
  });
});
