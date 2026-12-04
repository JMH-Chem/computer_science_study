import { describe, expect, it } from 'vitest';
import {
  harmonicLevelCount,
  harmonicLevels,
  harmonicQ,
  harmonicQNumeric,
  kTKcalPerMol,
  kTWavenumber,
  populations,
  rotorPopulations,
  twoStateRatio,
  twoStateUpperFraction,
} from '../src/lib/physics/boltzmann';

describe('Boltzmann', () => {
  it('kT at 298.15 K: 207.2 cm-1 = 0.5925 kcal/mol', () => {
    expect(kTWavenumber(298.15)).toBeCloseTo(207.2, 1);
    expect(kTKcalPerMol(298.15)).toBeCloseTo(0.5925, 4);
  });
  it('fractions sum to 1', () => {
    for (const T of [50, 298.15, 2000]) {
      const h = harmonicLevels(500, harmonicLevelCount(500, T));
      expect(populations(h.energies, h.degeneracies, T).fractions.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      const r = rotorPopulations(2, T);
      expect(r.fractions.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
  });
  it('equally spaced populations flatten at high T (ground fraction falls)', () => {
    const g = (T: number) => {
      const h = harmonicLevels(1000, harmonicLevelCount(1000, T));
      return populations(h.energies, h.degeneracies, T).fractions[0];
    };
    expect(g(50)).toBeGreaterThan(g(300));
    expect(g(300)).toBeGreaterThan(g(1000));
    expect(g(1000)).toBeGreaterThan(g(2000));
    expect(g(50)).toBeGreaterThan(0.999);
  });
  it('harmonic analytic q equals numeric sum (1e-8)', () => {
    for (const w of [200, 1000, 3000]) for (const T of [50, 298.15, 1000, 2000]) {
      const a = harmonicQ(w, T);
      const n = harmonicQNumeric(w, T);
      expect(Math.abs(a - n) / a).toBeLessThan(1e-8);
    }
  });
  it('harmonic ground fraction = 1/q and mean energy is analytic', () => {
    const w = 1000;
    const T = 500;
    const h = harmonicLevels(w, harmonicLevelCount(w, T));
    const p = populations(h.energies, h.degeneracies, T);
    expect(p.fractions[0]).toBeCloseTo(1 / harmonicQ(w, T), 10);
    const x = w / kTWavenumber(T);
    expect(p.meanEnergy).toBeCloseTo(w / (Math.exp(x) - 1), 6);
  });
  it('two states: dE = 1 kcal/mol at 298.15 K gives 0.1849', () => {
    expect(twoStateRatio(1, 298.15)).toBeCloseTo(Math.exp(-1 / 0.592485), 3);
    expect(Math.abs(twoStateRatio(1, 298.15) - 0.1849)).toBeLessThan(1e-3);
    expect(twoStateRatio(0, 298.15)).toBe(1);
    expect(twoStateUpperFraction(0, 300)).toBeCloseTo(0.5, 12);
    expect(twoStateUpperFraction(1, 298.15)).toBeCloseTo(0.1849 / 1.1849, 3);
  });
  it('rotor: most probable J grows with T and ground level is not the most populated at high T', () => {
    const js = [50, 100, 300, 1000, 2000].map((T) => rotorPopulations(2, T).mostProbableJ);
    for (let i = 1; i < js.length; i++) expect(js[i]).toBeGreaterThanOrEqual(js[i - 1]);
    expect(js[4]).toBeGreaterThan(js[0]);
    const hi = rotorPopulations(2, 1000);
    expect(hi.fractions[hi.mostProbableJ]).toBeGreaterThan(hi.fractions[0]);
    expect(hi.perState[0]).toBeGreaterThan(hi.perState[hi.mostProbableJ]);
    // analytic estimate sqrt(kT/2B) - 1/2
    const est = Math.sqrt(kTWavenumber(1000) / (2 * 2)) - 0.5;
    expect(Math.abs(hi.mostProbableJ - est)).toBeLessThan(1.01);
  });
  it('rotor q approaches kT/B at high T', () => {
    const r = rotorPopulations(1, 2000);
    expect(r.q / (kTWavenumber(2000) / 1)).toBeGreaterThan(0.99);
    expect(r.q / (kTWavenumber(2000) / 1)).toBeLessThan(1.02);
  });
});
