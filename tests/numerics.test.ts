import { describe, expect, it } from 'vitest';
import { assocLaguerre, factorial, hermite, jacobiEigen, linspace, trapz } from '../src/lib/numerics';

function randomSym(n: number, seed = 1): number[][] {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296) * 2 - 1;
  const a = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) a[i][j] = a[j][i] = rnd();
  return a;
}

describe('jacobiEigen', () => {
  it('satisfies A v = lambda v and is orthonormal, ascending', () => {
    const A = randomSym(7);
    const { values, vectors } = jacobiEigen(A);
    for (let k = 0; k < 7; k++) {
      for (let i = 0; i < 7; i++) {
        const av = A[i].reduce((s, a, j) => s + a * vectors[k][j], 0);
        expect(Math.abs(av - values[k] * vectors[k][i])).toBeLessThan(1e-9);
      }
      if (k > 0) expect(values[k]).toBeGreaterThanOrEqual(values[k - 1]);
      for (let l = 0; l < 7; l++) {
        const dot = vectors[k].reduce((s, v, i) => s + v * vectors[l][i], 0);
        expect(Math.abs(dot - (k === l ? 1 : 0))).toBeLessThan(1e-9);
      }
    }
  });
  it('uses the sign convention: largest-magnitude component positive', () => {
    for (const v of jacobiEigen(randomSym(6, 7)).vectors) {
      const big = v.reduce((b, x) => (Math.abs(x) > Math.abs(b) + 1e-12 ? x : b), 0);
      expect(big).toBeGreaterThan(0);
    }
  });
  it('handles a 2x2 known case', () => {
    const { values } = jacobiEigen([[2, 1], [1, 2]]);
    expect(values[0]).toBeCloseTo(1, 12);
    expect(values[1]).toBeCloseTo(3, 12);
  });
});

describe('special functions', () => {
  it('H_3(x) = 8x^3 - 12x', () => {
    for (const x of [-1.3, 0, 0.4, 2.2]) expect(hermite(3, x)).toBeCloseTo(8 * x ** 3 - 12 * x, 10);
  });
  it('low-order Hermite and Laguerre', () => {
    expect(hermite(0, 0.7)).toBe(1);
    expect(hermite(2, 0.5)).toBeCloseTo(4 * 0.25 - 2, 12);
    expect(assocLaguerre(2, 1, 0.5)).toBeCloseTo(0.5 * (0.25 - 2 * 3 * 0.5 + 6) , 10); // (x^2 - 2(a+2)x + (a+1)(a+2))/2
    expect(assocLaguerre(1, 2, 0.5)).toBeCloseTo(2.5, 12);
  });
  it('factorial, linspace, trapz', () => {
    expect(factorial(0)).toBe(1);
    expect(factorial(5)).toBe(120);
    expect(() => factorial(-1)).toThrow();
    expect(linspace(0, 1, 5)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    const x = linspace(0, Math.PI, 2001);
    expect(trapz(x.map(Math.sin), x[1] - x[0])).toBeCloseTo(2, 5);
  });
});
