import { describe, expect, it } from 'vitest';
import { linspace, trapz } from '../src/lib/numerics';
import {
  classicalTurningPoint,
  hoEnergy,
  hoNodes,
  hoWavefunction,
  morseBoundStateCount,
  morseEnergy,
  morsePotential,
} from '../src/lib/physics/ho';

describe('harmonic oscillator', () => {
  it('level spacing is uniformly 1 and E_0 = 1/2', () => {
    expect(hoEnergy(0)).toBe(0.5);
    for (let v = 0; v < 8; v++) expect(hoEnergy(v + 1) - hoEnergy(v)).toBeCloseTo(1, 12);
  });
  it('psi_v are normalized and mutually orthogonal (v = 0..8)', () => {
    const xs = linspace(-12, 12, 4801);
    const dx = xs[1] - xs[0];
    for (let n = 0; n <= 8; n++) {
      for (let m = n; m <= 8; m++) {
        const s = trapz(xs.map((x) => hoWavefunction(n, x) * hoWavefunction(m, x)), dx);
        expect(Math.abs(s - (n === m ? 1 : 0))).toBeLessThan(1e-4);
      }
    }
  });
  it('psi_v has v nodes', () => {
    const xs = linspace(-10, 10, 20000);
    for (let v = 0; v <= 8; v++) {
      const ys = xs.map((x) => hoWavefunction(v, x));
      let crossings = 0;
      for (let i = 1; i < ys.length; i++) if (ys[i - 1] * ys[i] < 0) crossings++;
      expect(crossings).toBe(v);
      expect(hoNodes(v)).toBe(v);
    }
  });
  it('classical turning point is sqrt(2v+1) and V(x_t) = E_v', () => {
    for (let v = 0; v <= 8; v++) {
      const xt = classicalTurningPoint(v);
      expect(xt).toBeCloseTo(Math.sqrt(2 * v + 1), 12);
      expect(0.5 * xt * xt).toBeCloseTo(hoEnergy(v), 12);
    }
  });
  it('wavefunction leaks beyond the turning point (tunneling)', () => {
    expect(Math.abs(hoWavefunction(0, classicalTurningPoint(0) + 0.5))).toBeGreaterThan(1e-3);
  });
});

describe('Morse oscillator', () => {
  it('has the same curvature as x^2/2 at the minimum and tends to D', () => {
    for (const D of [5, 12, 30]) {
      const h = 1e-3;
      const curv = (morsePotential(h, D) + morsePotential(-h, D) - 2 * morsePotential(0, D)) / (h * h);
      expect(curv).toBeCloseTo(1, 4);
      expect(morsePotential(0, D)).toBe(0);
      expect(morsePotential(1e3, D)).toBeCloseTo(D, 8);
    }
  });
  it('level spacing decreases monotonically with v and approaches the harmonic spacing as D grows', () => {
    for (const D of [5, 10, 30]) {
      const n = morseBoundStateCount(D);
      let prev = Infinity;
      for (let v = 0; v + 1 < n; v++) {
        const gap = morseEnergy(v + 1, D) - morseEnergy(v, D);
        expect(gap).toBeLessThan(prev);
        expect(gap).toBeGreaterThan(0);
        prev = gap;
      }
    }
    expect(morseEnergy(1, 1e6) - morseEnergy(0, 1e6)).toBeCloseTo(1, 5);
  });
  it('lies below the harmonic ladder and matches V = E via its minimum at v = -1/2 + small', () => {
    for (let v = 0; v <= 8; v++) expect(morseEnergy(v, 10)).toBeLessThan(hoEnergy(v));
    expect(morseEnergy(0, 10)).toBeCloseTo(0.5 - 0.25 / 40, 12);
  });
  it('counts bound states v < 2D - 1/2', () => {
    expect(morseBoundStateCount(5)).toBe(10); // v = 0..9
    expect(morseBoundStateCount(30)).toBe(60);
    expect(morseBoundStateCount(5.25)).toBe(10); // 2D - 1/2 = 10 exactly, v < 10
    expect(morseBoundStateCount(0.25)).toBe(0);
    // Level energies increase up to the last bound state and stay below D.
    for (const D of [5, 12.5, 30]) {
      const n = morseBoundStateCount(D);
      expect(morseEnergy(n - 1, D)).toBeLessThan(D);
      expect(morseEnergy(n - 1, D)).toBeGreaterThan(morseEnergy(n - 2, D));
    }
  });
});
