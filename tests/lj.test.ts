import { describe, expect, it } from 'vitest';
import {
  LJ_RC,
  accumulateRdf,
  cloneState,
  computeForces,
  createRdf,
  initSystem,
  kineticEnergy,
  ljForce,
  ljPotential,
  minimumImage,
  pressure,
  relativeEnergyDrift,
  rdfCurve,
  run,
  temperature,
  totalEnergy,
  totalMomentum,
  velocityVerletStep,
  type MDState,
} from '../src/lib/physics/lj';

/** Relative energy spread over a run: (max - min) / |E0|, and the RMS deviation from the mean. */
function energyStats(s: MDState, dt: number, steps: number) {
  const es: number[] = [totalEnergy(s)];
  for (let k = 0; k < steps; k++) {
    velocityVerletStep(s, dt);
    es.push(totalEnergy(s));
  }
  const mean = es.reduce((a, b) => a + b, 0) / es.length;
  const rms = Math.sqrt(es.reduce((a, b) => a + (b - mean) ** 2, 0) / es.length);
  return { e0: es[0], end: es[es.length - 1], rms, max: Math.max(...es), min: Math.min(...es) };
}

describe('pair potential and force', () => {
  it('force equals -dU/dr (central difference) for r in (0.9, 2.45)', () => {
    for (let r = 0.9; r < 2.45; r += 0.037) {
      const h = 1e-6;
      const fd = -(ljPotential(r + h) - ljPotential(r - h)) / (2 * h);
      expect(Math.abs(ljForce(r) - fd)).toBeLessThan(1e-6 * Math.max(1, Math.abs(fd)));
    }
  });
  it('two-particle forces from computeForces match -dU/dr along the line of centres', () => {
    for (const r of [0.95, 1.12, 1.5, 2.2]) {
      const s = initSystem({ n: 2, density: 0.05, temperature: 1 });
      s.pos.set([1, 1, 1 + r, 1]);
      computeForces(s);
      const h = 1e-6;
      const fd = -(ljPotential(r + h) - ljPotential(r - h)) / (2 * h);
      // force on particle 2 points along +x when repulsive
      expect(Math.abs(s.force[2] - fd)).toBeLessThan(1e-6 * Math.max(1, Math.abs(fd)));
      expect(s.force[0] + s.force[2]).toBeCloseTo(0, 12);
      expect(s.potential).toBeCloseTo(ljPotential(r), 12);
    }
  });
  it('minimum of the 12-6 potential is at 2^(1/6) and the shifted potential is continuous at r_c', () => {
    expect(ljForce(2 ** (1 / 6))).toBeCloseTo(0, 12);
    expect(ljPotential(LJ_RC - 1e-9)).toBeCloseTo(0, 8);
    expect(ljPotential(LJ_RC)).toBe(0);
    expect(ljPotential(LJ_RC + 0.1)).toBe(0);
  });
});

describe('drift measure', () => {
  it('uses max(|E0|, K0) as the scale', () => {
    expect(relativeEnergyDrift(-9, -10, 2)).toBeCloseTo(0.1, 12);
    expect(relativeEnergyDrift(0.5, 0.01, 2)).toBeCloseTo(0.245, 12);
    expect(relativeEnergyDrift(1, 0, 0)).toBe(0);
  });
});

describe('periodic boundaries', () => {
  it('minimum-image distance never exceeds L/sqrt(2)', () => {
    const L = 7.3;
    let maxD = 0;
    for (let i = 0; i < 2000; i++) {
      const dx = minimumImage((i * 0.731) % (3 * L) - 1.5 * L, L);
      const dy = minimumImage((i * 1.379) % (3 * L) - 1.5 * L, L);
      expect(Math.abs(dx)).toBeLessThanOrEqual(L / 2 + 1e-12);
      maxD = Math.max(maxD, Math.hypot(dx, dy));
    }
    expect(maxD).toBeLessThanOrEqual(L / Math.SQRT2 + 1e-12);
  });
});

describe('conservation laws', () => {
  it('initial state: zero total momentum, requested temperature, deterministic for a seed', () => {
    const a = initSystem({ n: 64, density: 0.5, temperature: 1.2, seed: 7 });
    const b = initSystem({ n: 64, density: 0.5, temperature: 1.2, seed: 7 });
    const c = initSystem({ n: 64, density: 0.5, temperature: 1.2, seed: 8 });
    const [px, py] = totalMomentum(a);
    expect(Math.abs(px) + Math.abs(py)).toBeLessThan(1e-12);
    expect(temperature(a)).toBeCloseTo(1.2, 12);
    expect(Array.from(a.vel)).toEqual(Array.from(b.vel));
    expect(Array.from(a.vel)).not.toEqual(Array.from(c.vel));
  });
  it("Newton's third law: total force is zero; total momentum conserved to 1e-10", () => {
    const s = initSystem({ n: 100, density: 0.6, temperature: 1, seed: 3 });
    for (let k = 0; k < 500; k++) {
      velocityVerletStep(s, 0.005);
      let fx = 0;
      let fy = 0;
      for (let i = 0; i < s.n; i++) {
        fx += s.force[2 * i];
        fy += s.force[2 * i + 1];
      }
      expect(Math.abs(fx) + Math.abs(fy)).toBeLessThan(1e-9);
    }
    const [px, py] = totalMomentum(s);
    expect(Math.abs(px)).toBeLessThan(1e-10);
    expect(Math.abs(py)).toBeLessThan(1e-10);
  });
  it('same seed and parameters give identical trajectories', () => {
    const a = initSystem({ n: 36, density: 0.4, temperature: 1, seed: 11 });
    const b = initSystem({ n: 36, density: 0.4, temperature: 1, seed: 11 });
    run(a, 0.005, 300, { target: 0.8, tau: 0.1 });
    run(b, 0.005, 300, { target: 0.8, tau: 0.1 });
    expect(Array.from(a.pos)).toEqual(Array.from(b.pos));
    expect(Array.from(a.vel)).toEqual(Array.from(b.vel));
  });
});

describe('velocity Verlet in NVE', () => {
  // Equilibrate with the thermostat first, then switch it off.
  const equilibrated = (() => {
    const s = initSystem({ n: 64, density: 0.6, temperature: 1.0, seed: 5 });
    run(s, 0.005, 2000, { target: 1.0, tau: 0.1 });
    return s;
  })();

  it('total energy drift over 1000 steps at dt = 0.005 is below 1% (relative)', () => {
    const s = cloneState(equilibrated);
    const st = energyStats(s, 0.005, 1000);
    const drift = Math.abs(st.end - st.e0) / Math.abs(st.e0);
    const spread = (st.max - st.min) / Math.abs(st.e0);
    expect(drift).toBeLessThan(0.01);
    expect(spread).toBeLessThan(0.01);
  });
  it('halving dt reduces the energy fluctuation by about 4 (second-order integrator)', () => {
    const s1 = cloneState(equilibrated);
    const s2 = cloneState(equilibrated);
    const a = energyStats(s1, 0.005, 400);
    const b = energyStats(s2, 0.0025, 800);
    const ratio = a.rms / b.rms;
    expect(ratio).toBeGreaterThan(4 * 0.5);
    expect(ratio).toBeLessThan(4 * 1.5);
  });
  it('time reversible: n steps forward, reverse velocities, n steps back restores positions to 1e-6', () => {
    const s = cloneState(equilibrated);
    const x0 = s.pos.slice();
    const n = 200;
    run(s, 0.005, n);
    for (let k = 0; k < s.vel.length; k++) s.vel[k] = -s.vel[k];
    run(s, 0.005, n);
    let maxErr = 0;
    for (let k = 0; k < x0.length; k++) maxErr = Math.max(maxErr, Math.abs(minimumImage(s.pos[k] - x0[k], s.L)));
    expect(maxErr).toBeLessThan(1e-6);
  });
});

describe('thermostat and observables', () => {
  it('Berendsen thermostat brings T to the target', () => {
    const s = initSystem({ n: 64, density: 0.5, temperature: 2.0, seed: 2 });
    run(s, 0.005, 2000, { target: 0.7, tau: 0.1 });
    let tSum = 0;
    for (let k = 0; k < 500; k++) {
      run(s, 0.005, 1, { target: 0.7, tau: 0.1 });
      tSum += temperature(s);
    }
    expect(Math.abs(tSum / 500 - 0.7)).toBeLessThan(0.02);
  });
  it('ideal-gas limit: pressure ≈ rho T at very low density', () => {
    const s = initSystem({ n: 100, density: 0.005, temperature: 1.5, seed: 9 });
    let p = 0;
    let t = 0;
    const m = 400;
    for (let k = 0; k < m; k++) {
      run(s, 0.005, 5);
      p += pressure(s);
      t += temperature(s);
    }
    const rho = s.n / (s.L * s.L);
    // kinetic part alone is (N-1) T / A; the virial part is tiny at this density
    expect(p / m / (rho * (t / m))).toBeGreaterThan(0.9);
    expect(p / m / (rho * (t / m))).toBeLessThan(1.1);
  });
  it('ideal-gas limit: g(r) -> 1 at large r for a dilute hot fluid', () => {
    const s = initSystem({ n: 100, density: 0.02, temperature: 2.0, seed: 4 });
    run(s, 0.005, 2000, { target: 2.0, tau: 0.1 });
    const rdf = createRdf(s.L, 40);
    for (let k = 0; k < 600; k++) {
      run(s, 0.005, 10, { target: 2.0, tau: 0.1 });
      accumulateRdf(rdf, s);
    }
    const { r, g } = rdfCurve(rdf);
    const far = g.filter((_, i) => r[i] > 3 && r[i] < rdf.rMax);
    const mean = far.reduce((a, b) => a + b, 0) / far.length;
    expect(Math.abs(mean - 1)).toBeLessThan(0.05);
    // excluded core: no pairs closer than ~0.8 sigma
    const core = g.filter((_, i) => r[i] < 0.7);
    expect(Math.max(...core)).toBeLessThan(0.05);
  });
  it('dense cold fluid has a first g(r) peak near the potential minimum, well above 1', () => {
    const s = initSystem({ n: 100, density: 0.8, temperature: 0.4, seed: 6 });
    run(s, 0.005, 2000, { target: 0.4, tau: 0.1 });
    const rdf = createRdf(s.L, 60);
    for (let k = 0; k < 200; k++) {
      run(s, 0.005, 10, { target: 0.4, tau: 0.1 });
      accumulateRdf(rdf, s);
    }
    const { r, g } = rdfCurve(rdf);
    let iMax = 0;
    g.forEach((v, i) => {
      if (v > g[iMax]) iMax = i;
    });
    expect(g[iMax]).toBeGreaterThan(2);
    expect(r[iMax]).toBeGreaterThan(0.95);
    expect(r[iMax]).toBeLessThan(1.25);
    expect(kineticEnergy(s)).toBeGreaterThan(0);
  });
});
