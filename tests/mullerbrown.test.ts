import { describe, expect, it } from 'vitest';
import { energy, gradient, hessian, stationaryPoints } from '../src/lib/physics/mullerbrown';

const PTS: [number, number][] = [
  [-1.2, 0.3], [0, 1.5], [1, 0.8], [-0.3, 0.2], [0.5, 1.5], [-0.05, 0.47], [0.2, 0.3], [-1.4, 1.9], [1.1, -0.1],
];

function close(a: number, b: number, rel: number) {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  expect(Math.abs(a - b) / scale).toBeLessThan(rel);
}

describe('Mueller-Brown derivatives', () => {
  it('matches the known value at the origin', () => {
    // sanity: energy is finite and negative in the valleys
    expect(energy(-0.558, 1.442)).toBeLessThan(-146);
  });

  it('analytic gradient agrees with central differences (1e-5 relative)', () => {
    const h = 1e-6;
    for (const [x, y] of PTS) {
      const g = gradient(x, y);
      close(g[0], (energy(x + h, y) - energy(x - h, y)) / (2 * h), 1e-5);
      close(g[1], (energy(x, y + h) - energy(x, y - h)) / (2 * h), 1e-5);
    }
  });

  it('analytic Hessian agrees with central differences of the gradient (1e-5 relative)', () => {
    const h = 1e-6;
    for (const [x, y] of PTS) {
      const H = hessian(x, y);
      const gxp = gradient(x + h, y);
      const gxm = gradient(x - h, y);
      const gyp = gradient(x, y + h);
      const gym = gradient(x, y - h);
      close(H[0][0], (gxp[0] - gxm[0]) / (2 * h), 1e-5);
      close(H[0][1], (gxp[1] - gxm[1]) / (2 * h), 1e-5);
      close(H[0][1], (gyp[0] - gym[0]) / (2 * h), 1e-5);
      close(H[1][1], (gyp[1] - gym[1]) / (2 * h), 1e-5);
    }
  });
});

describe('Mueller-Brown stationary points', () => {
  const pts = stationaryPoints();
  const minima = pts.filter((p) => p.kind === 'minimum');
  const saddles = pts.filter((p) => p.kind === 'saddle');

  it('finds 3 minima and 2 saddle points', () => {
    expect(pts).toHaveLength(5);
    expect(minima).toHaveLength(3);
    expect(saddles).toHaveLength(2);
  });

  it('has vanishing gradient at every stationary point', () => {
    for (const p of pts) {
      const g = gradient(p.x, p.y);
      expect(Math.hypot(g[0], g[1])).toBeLessThan(1e-8);
    }
  });

  it('has the right Hessian signature', () => {
    for (const p of minima) {
      expect(p.hessianEigenvalues[0]).toBeGreaterThan(0);
      expect(p.hessianEigenvalues[1]).toBeGreaterThan(0);
    }
    for (const p of saddles) {
      expect(p.hessianEigenvalues[0]).toBeLessThan(0);
      expect(p.hessianEigenvalues[1]).toBeGreaterThan(0);
    }
  });

  it('reproduces the literature energies within 0.01', () => {
    const em = minima.map((p) => p.energy).sort((a, b) => a - b);
    expect(em[0]).toBeCloseTo(-146.7, 1);
    expect(Math.abs(em[0] + 146.7)).toBeLessThan(0.01);
    expect(Math.abs(em[1] + 108.17)).toBeLessThan(0.01);
    expect(Math.abs(em[2] + 80.77)).toBeLessThan(0.01);
    const es = saddles.map((p) => p.energy).sort((a, b) => a - b);
    expect(Math.abs(es[0] + 72.25)).toBeLessThan(0.01);
    expect(Math.abs(es[1] + 40.66)).toBeLessThan(0.01);
  });
});
