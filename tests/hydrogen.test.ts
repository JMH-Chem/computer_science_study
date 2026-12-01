import { describe, expect, it } from 'vitest';
import { trapz } from '../src/lib/numerics';
import {
  angularNodes,
  energy,
  gridFor,
  isoValueForProbability,
  meanRadius,
  mostProbableRadius,
  orbitalLabel,
  probabilityInside,
  psi,
  radialDistribution,
  radialNodePositions,
  radialNodes,
  radialR,
  realSphericalHarmonic,
  realY,
} from '../src/lib/physics/hydrogen';

const N_MAX = 4;
const R_END = 120;
const DR = 0.005;
const RS = Array.from({ length: Math.round(R_END / DR) + 1 }, (_, i) => i * DR);

function nlPairs(): [number, number][] {
  const out: [number, number][] = [];
  for (let n = 1; n <= N_MAX; n++) for (let l = 0; l < n; l++) out.push([n, l]);
  return out;
}

function lmPairs(): [number, number][] {
  const out: [number, number][] = [];
  for (let l = 0; l <= 3; l++) for (let m = -l; m <= l; m++) out.push([l, m]);
  return out;
}

describe('radial functions R_nl', () => {
  it('are normalized: integral R^2 r^2 dr = 1 for all n <= 4', () => {
    for (const [n, l] of nlPairs()) {
      const v = trapz(RS.map((r) => radialDistribution(n, l, r)), DR);
      expect(Math.abs(v - 1), `n=${n} l=${l}`).toBeLessThan(1e-4);
    }
  });

  it('are orthogonal for equal l and different n', () => {
    for (let l = 0; l < N_MAX; l++) {
      for (let n1 = l + 1; n1 <= N_MAX; n1++) {
        for (let n2 = n1 + 1; n2 <= N_MAX; n2++) {
          const v = trapz(RS.map((r) => radialR(n1, l, r) * radialR(n2, l, r) * r * r), DR);
          expect(Math.abs(v), `l=${l} n=${n1},${n2}`).toBeLessThan(1e-4);
        }
      }
    }
  });

  it('match the textbook closed forms for 1s, 2s, 2p', () => {
    for (const r of [0, 0.3, 1, 2.5, 6]) {
      expect(radialR(1, 0, r)).toBeCloseTo(2 * Math.exp(-r), 12);
      expect(radialR(2, 0, r)).toBeCloseTo((1 / (2 * Math.SQRT2)) * (2 - r) * Math.exp(-r / 2), 12);
      expect(radialR(2, 1, r)).toBeCloseTo((1 / (2 * Math.sqrt(6))) * r * Math.exp(-r / 2), 12);
    }
  });

  it('have n-l-1 sign changes (radial nodes), found at the reported positions', () => {
    for (const [n, l] of nlPairs()) {
      let changes = 0;
      let prev = radialR(n, l, 1e-3);
      for (let i = 1; i < RS.length; i++) {
        const cur = radialR(n, l, RS[i]);
        if (Math.abs(cur) < 1e-14) continue; // far-tail underflow
        if (prev * cur < 0) changes++;
        prev = cur;
      }
      expect(changes, `n=${n} l=${l}`).toBe(n - l - 1);
      expect(radialNodes(n, l)).toBe(n - l - 1);
      const nodes = radialNodePositions(n, l);
      expect(nodes.length).toBe(n - l - 1);
      for (const r0 of nodes) expect(Math.abs(radialR(n, l, r0))).toBeLessThan(1e-9);
    }
    expect(radialNodePositions(2, 0)[0]).toBeCloseTo(2, 8); // 2s node at r = 2 bohr
  });

  it('<r> from numerical integration equals (3n^2 - l(l+1))/2', () => {
    for (const [n, l] of nlPairs()) {
      const v = trapz(RS.map((r) => r * radialDistribution(n, l, r)), DR);
      expect(Math.abs(v - meanRadius(n, l)), `n=${n} l=${l}`).toBeLessThan(1e-3);
      expect(meanRadius(n, l)).toBe((3 * n * n - l * (l + 1)) / 2);
    }
  });

  it('most probable radius is n^2 for l = n-1 (1 bohr for 1s)', () => {
    for (let n = 1; n <= N_MAX; n++) expect(mostProbableRadius(n, n - 1)).toBeCloseTo(n * n, 6);
  });
});

describe('real spherical harmonics (l <= 3)', () => {
  it('are orthonormal on the sphere', () => {
    const NT = 240;
    const NP = 480;
    const dt = Math.PI / NT;
    const dp = (2 * Math.PI) / NP;
    const pairs = lmPairs();
    const table = pairs.map(([l, m]) => {
      const vals = new Float64Array(NT * NP);
      for (let i = 0; i < NT; i++) {
        const t = (i + 0.5) * dt;
        for (let j = 0; j < NP; j++) vals[i * NP + j] = realSphericalHarmonic(l, m, t, (j + 0.5) * dp);
      }
      return vals;
    });
    const w = Array.from({ length: NT }, (_, i) => Math.sin((i + 0.5) * dt) * dt * dp);
    for (let a = 0; a < pairs.length; a++) {
      for (let b = a; b < pairs.length; b++) {
        let s = 0;
        for (let i = 0; i < NT; i++) {
          let row = 0;
          for (let j = 0; j < NP; j++) row += table[a][i * NP + j] * table[b][i * NP + j];
          s += row * w[i];
        }
        expect(Math.abs(s - (a === b ? 1 : 0)), `Y${pairs[a]} . Y${pairs[b]}`).toBeLessThan(1e-3);
      }
    }
  });

  it('p_x, p_y, p_z peak on their own axis and vanish on the perpendicular plane', () => {
    const axes: Record<number, [number, number, number]> = { 1: [1, 0, 0], [-1]: [0, 1, 0], 0: [0, 0, 1] };
    const ymax = Math.sqrt(3 / (4 * Math.PI));
    for (const m of [1, -1, 0]) {
      const [ax, ay, az] = axes[m];
      expect(realY(1, m, ax, ay, az)).toBeCloseTo(ymax, 12);
      expect(realY(1, m, -ax, -ay, -az)).toBeCloseTo(-ymax, 12);
      // global maximum over random directions is not larger
      for (let k = 0; k < 200; k++) {
        const t = Math.acos(2 * ((k * 0.618034) % 1) - 1);
        const p = k * 2.399963;
        expect(realSphericalHarmonic(1, m, t, p)).toBeLessThanOrEqual(ymax + 1e-12);
      }
      // perpendicular plane: directions orthogonal to the axis
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * 2 * Math.PI;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const v: [number, number, number] = m === 1 ? [0, c, s] : m === -1 ? [c, 0, s] : [c, s, 0];
        expect(Math.abs(realY(1, m, ...v))).toBeLessThan(1e-12);
        expect(Math.abs(psi(2, 1, m, 3 * v[0], 3 * v[1], 3 * v[2]))).toBeLessThan(1e-12);
      }
    }
  });

  it('d_z2 is positive on the z axis and negative in the xy plane', () => {
    expect(realY(2, 0, 0, 0, 1)).toBeGreaterThan(0);
    expect(realY(2, 0, 0, 0, -1)).toBeGreaterThan(0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI;
      expect(realY(2, 0, Math.cos(a), Math.sin(a), 0)).toBeLessThan(0);
      expect(psi(3, 2, 0, 4 * Math.cos(a), 4 * Math.sin(a), 0)).toBeLessThan(0);
    }
    expect(psi(3, 2, 0, 0, 0, 4)).toBeGreaterThan(0);
  });

  it('labels follow the chemistry convention', () => {
    expect(orbitalLabel(1, 0, 0)).toBe('1s');
    expect(orbitalLabel(2, 1, 1)).toBe('2p_x');
    expect(orbitalLabel(2, 1, -1)).toBe('2p_y');
    expect(orbitalLabel(2, 1, 0)).toBe('2p_z');
    expect(orbitalLabel(3, 2, 0)).toBe('3d_z²');
    expect(orbitalLabel(3, 2, 2)).toBe('3d_x²−y²');
    expect(orbitalLabel(3, 2, -2)).toBe('3d_xy');
    expect(orbitalLabel(4, 3, -2)).toBe('4f_xyz');
    // the label names the function's shape: d_xy ∝ xy, d_x2-y2 ∝ x^2 - y^2, f_xyz ∝ xyz
    expect(realY(2, -2, 1, 1, 0)).toBeGreaterThan(0);
    expect(realY(2, -2, 1, -1, 0)).toBeLessThan(0);
    expect(realY(2, 2, 1, 1, 0)).toBeCloseTo(0, 12);
    expect(realY(3, -2, 1, 1, 1)).toBeGreaterThan(0);
    expect(realY(3, 3, 1, 0, 0)).toBeGreaterThan(0);
    expect(realY(3, -3, 0, 1, 0)).toBeLessThan(0); // y(3x^2 - y^2) at +y is -y^3
  });
});

describe('energies and counts', () => {
  it('E_n = -1/(2n^2) Ha and node counts', () => {
    expect(energy(1)).toBe(-0.5);
    expect(energy(2)).toBe(-0.125);
    expect(energy(3)).toBeCloseTo(-1 / 18, 15);
    expect(energy(1, 2)).toBe(-2);
    expect(angularNodes(2)).toBe(2);
    expect(radialNodes(3, 0)).toBe(2);
  });

  it('psi_1s(0) = 1/sqrt(pi)', () => {
    expect(psi(1, 0, 0, 0, 0, 0)).toBeCloseTo(1 / Math.sqrt(Math.PI), 12);
  });

  it('rejects invalid quantum numbers', () => {
    expect(() => radialR(2, 2, 1)).toThrow(RangeError);
    expect(() => realY(1, 2, 0, 0, 1)).toThrow(RangeError);
    expect(() => orbitalLabel(0, 0, 0)).toThrow(RangeError);
  });
});

describe('3D grids', () => {
  const cases: [number, number, number][] = [
    [1, 0, 0],
    [2, 1, 0],
    [3, 2, 0],
  ];
  for (const [n, l, m] of cases) {
    it(`integral |psi|^2 dV ~ 1 on the grid for ${orbitalLabel(n, l, m)}`, () => {
      const g = gridFor(n, l, m, 64);
      let s = 0;
      for (const v of g.values) s += v * v;
      expect(Math.abs(s * g.dV - 1)).toBeLessThan(2e-2);
    });
  }

  it('grid order is x slowest, z fastest', () => {
    const g = gridFor(2, 1, 0, 8); // p_z
    const N = g.N;
    const idx = (ix: number, iy: number, iz: number) => (ix * N + iy) * N + iz;
    expect(g.values[idx(3, 3, N - 2)]).toBeGreaterThan(0); // +z side
    expect(g.values[idx(3, 3, 1)]).toBeLessThan(0);
    const gx = gridFor(2, 1, 1, 8); // p_x
    expect(gx.values[idx(N - 2, 3, 3)]).toBeGreaterThan(0);
    expect(gx.values[idx(1, 3, 3)]).toBeLessThan(0);
  });

  for (const [n, l, m] of [[1, 0, 0], [2, 0, 0], [2, 1, 0], [3, 2, 0], [4, 3, 1]] as [number, number, number][]) {
    it(`isoValueForProbability encloses the requested probability for ${orbitalLabel(n, l, m)}`, () => {
      const g = gridFor(n, l, m, 48);
      for (const p of [0.5, 0.7, 0.9, 0.95]) {
        const iso = isoValueForProbability(g.values, g.dV, p);
        expect(iso).toBeGreaterThan(0);
        expect(Math.abs(probabilityInside(g.values, g.dV, iso) - p), `p=${p}`).toBeLessThan(0.02);
      }
    });
  }
});
