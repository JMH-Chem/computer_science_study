import { describe, expect, it } from 'vitest';
import { energy, gradient, hessian, stationaryPoints } from '../src/lib/physics/mullerbrown';
import { bfgs, classifyEigenvalues, eigenvalues2x2, newtonRaphson, steepestDescent, type OptResult } from '../src/lib/physics/optimizers';

const STARTS: [number, number][] = [[-1.2, 0.3], [0, 1.5], [1, 0.8], [-0.3, 0.2], [0.5, 1.5]];
const sp = stationaryPoints();
const minima = sp.filter((p) => p.kind === 'minimum');
const saddles = sp.filter((p) => p.kind === 'saddle');

function nearest(r: OptResult, set: typeof sp) {
  const l = r.path[r.path.length - 1];
  return Math.min(...set.map((p) => Math.hypot(p.x - l[0], p.y - l[1])));
}

function monotone(r: OptResult) {
  for (let i = 1; i < r.path.length; i++) expect(r.path[i][2]).toBeLessThanOrEqual(r.path[i - 1][2] + 1e-9);
}

describe('eigenvalues2x2', () => {
  it('handles diagonal and rotated matrices', () => {
    expect(eigenvalues2x2([[3, 0], [0, 1]])).toEqual([1, 3]);
    const [lo, hi] = eigenvalues2x2([[2, 1], [1, 2]]);
    expect(lo).toBeCloseTo(1, 12);
    expect(hi).toBeCloseTo(3, 12);
    expect(classifyEigenvalues([-1, 2])).toBe('saddle');
  });
});

describe('steepest descent', () => {
  it('line search converges to a minimum from several starts, with monotone energy', () => {
    for (const s of STARTS) {
      const r = steepestDescent(energy, gradient, s, { step: 0.01, lineSearch: true, maxIter: 3000 });
      expect(r.converged).toBe(true);
      expect(nearest(r, minima)).toBeLessThan(1e-3);
      monotone(r);
    }
  });

  it('fixed small step converges and decreases energy monotonically', () => {
    for (const s of STARTS) {
      const r = steepestDescent(energy, gradient, s, { step: 0.0002, maxIter: 3000 });
      expect(r.converged).toBe(true);
      expect(nearest(r, minima)).toBeLessThan(1e-3);
      monotone(r);
    }
  });

  it('a step above the stability limit (2 / lambda_max) does not converge', () => {
    const r = steepestDescent(energy, gradient, [-1.2, 0.3], { step: 0.005, maxIter: 500 });
    expect(r.converged).toBe(false);
    const huge = steepestDescent(energy, gradient, [0, 1.5], { step: 0.05, maxIter: 500 });
    expect(huge.converged).toBe(false);
  });
});

describe('BFGS', () => {
  it('converges to a minimum from several starts, with monotone energy and fewer iterations than steepest descent', () => {
    for (const s of STARTS) {
      const r = bfgs(energy, gradient, s);
      expect(r.converged).toBe(true);
      expect(nearest(r, minima)).toBeLessThan(1e-3);
      monotone(r);
      const sd = steepestDescent(energy, gradient, s, { step: 0.01, lineSearch: true, maxIter: 3000, gtol: 1e-4 });
      expect(r.iterations).toBeLessThan(sd.iterations);
    }
  });
});

describe('Newton-Raphson', () => {
  it('converges to a saddle point from starts near it', () => {
    for (const [s, target] of [
      [[0.3, 0.4], saddles.find((p) => p.energy < -70)!],
      [[-0.7, 0.7], saddles.find((p) => p.energy > -50)!],
    ] as const) {
      const r = newtonRaphson(energy, gradient, hessian, [s[0], s[1]]);
      const l = r.path[r.path.length - 1];
      expect(r.converged).toBe(true);
      expect(Math.hypot(l[0] - target.x, l[1] - target.y)).toBeLessThan(1e-4);
      const ev = eigenvalues2x2(hessian(l[0], l[1]));
      expect(classifyEigenvalues(ev)).toBe('saddle');
    }
  });

  it('converges to a minimum when started inside its basin of convexity', () => {
    const r = newtonRaphson(energy, gradient, hessian, [-0.55, 1.4]);
    expect(r.converged).toBe(true);
    expect(nearest(r, minima)).toBeLessThan(1e-6);
  });

  it('respects the trust radius', () => {
    const r = newtonRaphson(energy, gradient, hessian, [1, 0.8], { trustRadius: 0.1 });
    for (let i = 1; i < r.path.length; i++) {
      expect(Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1])).toBeLessThanOrEqual(0.1 + 1e-12);
    }
  });
});
