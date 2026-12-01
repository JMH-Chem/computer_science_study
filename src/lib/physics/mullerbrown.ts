/**
 * Mueller-Brown model potential energy surface (Mueller & Brown, Theor. Chim. Acta 53, 75 (1979)).
 * V(x, y) = sum_k A_k exp[a_k (x-x0_k)^2 + b_k (x-x0_k)(y-y0_k) + c_k (y-y0_k)^2]
 * Dimensionless model units. Analytic energy, gradient and Hessian.
 */
import { classifyEigenvalues, eigenvalues2x2, type Mat2, type Vec2 } from './optimizers';

const A = [-200, -100, -170, 15];
const a = [-1, -1, -6.5, 0.7];
const b = [0, 0, 11, 0.6];
const c = [-10, -10, -6.5, 0.7];
const X0 = [1, 0, -0.5, -1];
const Y0 = [0, 0.5, 1.5, 1];

/** Plot window used by the widget. */
export const MB_X_RANGE: [number, number] = [-1.5, 1.2];
export const MB_Y_RANGE: [number, number] = [-0.2, 2.0];

export function energy(x: number, y: number): number {
  let v = 0;
  for (let k = 0; k < 4; k++) {
    const dx = x - X0[k];
    const dy = y - Y0[k];
    v += A[k] * Math.exp(a[k] * dx * dx + b[k] * dx * dy + c[k] * dy * dy);
  }
  return v;
}

export function gradient(x: number, y: number): Vec2 {
  let gx = 0;
  let gy = 0;
  for (let k = 0; k < 4; k++) {
    const dx = x - X0[k];
    const dy = y - Y0[k];
    const f = A[k] * Math.exp(a[k] * dx * dx + b[k] * dx * dy + c[k] * dy * dy);
    gx += f * (2 * a[k] * dx + b[k] * dy);
    gy += f * (b[k] * dx + 2 * c[k] * dy);
  }
  return [gx, gy];
}

export function hessian(x: number, y: number): Mat2 {
  let hxx = 0;
  let hxy = 0;
  let hyy = 0;
  for (let k = 0; k < 4; k++) {
    const dx = x - X0[k];
    const dy = y - Y0[k];
    const f = A[k] * Math.exp(a[k] * dx * dx + b[k] * dx * dy + c[k] * dy * dy);
    const gx = 2 * a[k] * dx + b[k] * dy;
    const gy = b[k] * dx + 2 * c[k] * dy;
    hxx += f * (gx * gx + 2 * a[k]);
    hxy += f * (gx * gy + b[k]);
    hyy += f * (gy * gy + 2 * c[k]);
  }
  return [[hxx, hxy], [hxy, hyy]];
}

export interface StationaryPoint {
  x: number;
  y: number;
  energy: number;
  kind: 'minimum' | 'saddle';
  hessianEigenvalues: [number, number];
}

/** Approximate neighbourhoods used only as Newton starting guesses (the results are computed, not stored). */
const GUESSES: Vec2[] = [
  [-0.558, 1.442],
  [0.623, 0.028],
  [-0.05, 0.467],
  [-0.822, 0.624],
  [0.212, 0.293],
];

let cache: StationaryPoint[] | null = null;

/** The three minima and two saddle points, found by full Newton iteration on the gradient. Sorted by energy. */
export function stationaryPoints(): StationaryPoint[] {
  if (cache) return cache;
  const out: StationaryPoint[] = [];
  for (const [sx, sy] of GUESSES) {
    let x = sx;
    let y = sy;
    for (let it = 0; it < 100; it++) {
      const g = gradient(x, y);
      if (Math.hypot(g[0], g[1]) < 1e-13) break;
      const h = hessian(x, y);
      const det = h[0][0] * h[1][1] - h[0][1] * h[0][1];
      x -= (h[1][1] * g[0] - h[0][1] * g[1]) / det;
      y -= (-h[0][1] * g[0] + h[0][0] * g[1]) / det;
    }
    const ev = eigenvalues2x2(hessian(x, y));
    const kind = classifyEigenvalues(ev);
    if (kind === 'minimum' || kind === 'saddle') {
      out.push({ x, y, energy: energy(x, y), kind, hessianEigenvalues: ev });
    }
  }
  cache = out.sort((p, q) => p.energy - q.energy);
  return cache;
}
