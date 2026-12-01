/**
 * Hydrogen-like atom: analytic bound-state wavefunctions in atomic units (bohr, hartree).
 *
 * psi_nlm(r, theta, phi) = R_nl(r) * Y_lm(theta, phi) with the real spherical harmonics below.
 * Formulas follow the standard textbook solution (e.g. McQuarrie, Quantum Chemistry, ch. 6):
 *   R_nl(r) = sqrt((2Z/n)^3 (n-l-1)! / (2n (n+l)!)) * exp(-rho/2) * rho^l * L_{n-l-1}^{(2l+1)}(rho),  rho = 2Zr/n
 * where L_k^(a) is the generalized Laguerre polynomial (modern convention, L_k^(a)(0) > 0),
 * so every R_nl is positive near the nucleus.
 */
import { assocLaguerre, factorial } from '../numerics';

export const HARTREE_TO_EV = 27.211386;
export const BOHR_TO_ANGSTROM = 0.529177;

export const L_LETTERS = ['s', 'p', 'd', 'f'] as const;
export const MAX_L = 3;

function checkQuantumNumbers(n: number, l: number, m?: number): void {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be a positive integer, got ${n}`);
  if (!Number.isInteger(l) || l < 0 || l >= n) throw new RangeError(`l must satisfy 0 <= l < n, got l=${l}, n=${n}`);
  if (m !== undefined && (!Number.isInteger(m) || Math.abs(m) > l))
    throw new RangeError(`m must satisfy |m| <= l, got m=${m}, l=${l}`);
}

/** Normalized radial function R_nl(r): integral of R^2 r^2 dr over [0, inf) equals 1. */
export function radialR(n: number, l: number, r: number, Z = 1): number {
  checkQuantumNumbers(n, l);
  const rho = (2 * Z * r) / n;
  const norm = Math.sqrt(((2 * Z) / n) ** 3 * (factorial(n - l - 1) / (2 * n * factorial(n + l))));
  return norm * Math.exp(-rho / 2) * rho ** l * assocLaguerre(n - l - 1, 2 * l + 1, rho);
}

/** Radial distribution function P(r) = r^2 R_nl(r)^2 (probability per unit r). */
export function radialDistribution(n: number, l: number, r: number, Z = 1): number {
  const R = radialR(n, l, r, Z);
  return r * r * R * R;
}

/**
 * Real spherical harmonic Y_lm evaluated on a unit direction (x, y, z), l <= 3.
 * m = 0: zonal; m > 0: cos(m phi) type; m < 0: sin(|m| phi) type. No Condon-Shortley phase:
 * every function is positive along the +direction its chemistry label names (p_x > 0 on +x, etc.).
 * The direction is normalized internally; for l > 0 the zero vector has no direction and returns 0.
 */
export function realY(l: number, m: number, x: number, y: number, z: number): number {
  if (!Number.isInteger(l) || l < 0 || l > MAX_L) throw new RangeError(`realY: l must be 0..${MAX_L}, got ${l}`);
  if (!Number.isInteger(m) || Math.abs(m) > l) throw new RangeError(`realY: |m| must be <= l, got m=${m}`);
  const PI = Math.PI;
  if (l === 0) return 0.5 / Math.sqrt(PI);
  const r = Math.hypot(x, y, z);
  if (r === 0) return 0;
  x /= r;
  y /= r;
  z /= r;
  if (l === 1) {
    const c = Math.sqrt(3 / (4 * PI));
    return c * (m === 0 ? z : m === 1 ? x : y);
  }
  if (l === 2) {
    switch (m) {
      case 0:
        return 0.25 * Math.sqrt(5 / PI) * (3 * z * z - 1);
      case 1:
        return 0.5 * Math.sqrt(15 / PI) * x * z;
      case -1:
        return 0.5 * Math.sqrt(15 / PI) * y * z;
      case 2:
        return 0.25 * Math.sqrt(15 / PI) * (x * x - y * y);
      default:
        return 0.5 * Math.sqrt(15 / PI) * x * y;
    }
  }
  switch (m) {
    case 0:
      return 0.25 * Math.sqrt(7 / PI) * z * (5 * z * z - 3);
    case 1:
      return 0.25 * Math.sqrt(21 / (2 * PI)) * x * (5 * z * z - 1);
    case -1:
      return 0.25 * Math.sqrt(21 / (2 * PI)) * y * (5 * z * z - 1);
    case 2:
      return 0.25 * Math.sqrt(105 / PI) * z * (x * x - y * y);
    case -2:
      return 0.5 * Math.sqrt(105 / PI) * x * y * z;
    case 3:
      return 0.25 * Math.sqrt(35 / (2 * PI)) * x * (x * x - 3 * y * y);
    default:
      return 0.25 * Math.sqrt(35 / (2 * PI)) * y * (3 * x * x - y * y);
  }
}

/** Real spherical harmonic in polar angles (theta from +z, phi from +x toward +y). */
export function realSphericalHarmonic(l: number, m: number, theta: number, phi: number): number {
  const s = Math.sin(theta);
  return realY(l, m, s * Math.cos(phi), s * Math.sin(phi), Math.cos(theta));
}

/** Subscript of the chemistry label for (l, m): "" for s, "x" for p(+1), "z²" for d(0), ... */
const SUBSCRIPTS: Record<number, Record<number, string>> = {
  0: { 0: '' },
  1: { 0: 'z', 1: 'x', [-1]: 'y' },
  2: { 0: 'z²', 1: 'xz', [-1]: 'yz', 2: 'x²−y²', [-2]: 'xy' },
  3: { 0: 'z³', 1: 'xz²', [-1]: 'yz²', 2: 'z(x²−y²)', [-2]: 'xyz', 3: 'x(x²−3y²)', [-3]: 'y(3x²−y²)' },
};

export interface OrbitalLabelParts {
  /** "2p" */
  shell: string;
  /** "x", "z²", "" for s */
  sub: string;
}

export function orbitalLabelParts(n: number, l: number, m: number): OrbitalLabelParts {
  checkQuantumNumbers(n, l, m);
  if (l > MAX_L) throw new RangeError(`orbitalLabel: l must be <= ${MAX_L}`);
  return { shell: `${n}${L_LETTERS[l]}`, sub: SUBSCRIPTS[l][m] };
}

/** Chemistry label, e.g. "1s", "2p_x", "3d_z²", "4f_xyz". */
export function orbitalLabel(n: number, l: number, m: number): string {
  const p = orbitalLabelParts(n, l, m);
  return p.sub ? `${p.shell}_${p.sub}` : p.shell;
}

/** Real hydrogen-like orbital psi_nlm at Cartesian point (x, y, z) in bohr. Units: bohr^(-3/2). */
export function psi(n: number, l: number, m: number, x: number, y: number, z: number, Z = 1): number {
  const r = Math.hypot(x, y, z);
  const R = radialR(n, l, r, Z);
  return R * realY(l, m, x, y, z);
}

/** E_n = -Z^2 / (2 n^2) hartree. */
export function energy(n: number, Z = 1): number {
  return -(Z * Z) / (2 * n * n);
}

export function radialNodes(n: number, l: number): number {
  checkQuantumNumbers(n, l);
  return n - l - 1;
}

export function angularNodes(l: number): number {
  return l;
}

/** <r> = (3n^2 - l(l+1)) / (2Z) bohr. */
export function meanRadius(n: number, l: number, Z = 1): number {
  checkQuantumNumbers(n, l);
  return (3 * n * n - l * (l + 1)) / (2 * Z);
}

/** Generous outer radius for numerical work: well past the last radial maximum. */
function radialCutoff(n: number, l: number, Z: number): number {
  return meanRadius(n, l, Z) * 4 + 12 / Z;
}

/** Radius (bohr) of the global maximum of r^2 R_nl^2, located numerically (grid + golden section). */
export function mostProbableRadius(n: number, l: number, Z = 1): number {
  const rMax = radialCutoff(n, l, Z);
  const steps = 4000;
  const h = rMax / steps;
  let best = 1;
  let bestVal = -1;
  for (let i = 1; i <= steps; i++) {
    const v = radialDistribution(n, l, i * h, Z);
    if (v > bestVal) {
      bestVal = v;
      best = i;
    }
  }
  let a = Math.max(0, (best - 1) * h);
  let b = (best + 1) * h;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 80; k++) {
    const c = b - g * (b - a);
    const d = a + g * (b - a);
    if (radialDistribution(n, l, c, Z) > radialDistribution(n, l, d, Z)) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

/** Positions (bohr) of the n-l-1 radial nodes (zeros of R_nl for r > 0), ascending. */
export function radialNodePositions(n: number, l: number, Z = 1): number[] {
  const count = radialNodes(n, l);
  if (count === 0) return [];
  const rMax = radialCutoff(n, l, Z);
  const steps = 4000;
  const h = rMax / steps;
  const f = (r: number) => assocLaguerre(n - l - 1, 2 * l + 1, (2 * Z * r) / n);
  const out: number[] = [];
  let prev = f(h * 0.5);
  for (let i = 1; i <= steps && out.length < count; i++) {
    const r = i * h;
    const cur = f(r);
    if (cur === 0) {
      out.push(r);
    } else if (prev !== 0 && prev * cur < 0) {
      // bisection on [r - h, r]; `lo` keeps the sign of prev
      let lo = r - h;
      let hi = r;
      const sLo = Math.sign(prev);
      for (let k = 0; k < 100; k++) {
        const mid = 0.5 * (lo + hi);
        const fm = f(mid);
        if (fm === 0) {
          lo = hi = mid;
          break;
        }
        if (Math.sign(fm) === sLo) lo = mid;
        else hi = mid;
      }
      out.push(0.5 * (lo + hi));
    }
    prev = cur;
  }
  return out;
}

/** Smallest radius (bohr) within which the radial probability reaches `p` (0 < p < 1). */
export function radiusEnclosing(n: number, l: number, p: number, Z = 1): number {
  const rMax = radialCutoff(n, l, Z) * 1.5;
  const steps = 20000;
  const h = rMax / steps;
  let acc = 0;
  let prev = 0;
  for (let i = 1; i <= steps; i++) {
    const cur = radialDistribution(n, l, i * h, Z);
    acc += 0.5 * h * (prev + cur);
    if (acc >= p) return i * h;
    prev = cur;
  }
  return rMax;
}

export interface OrbitalGrid {
  /** Points per axis. */
  N: number;
  /** The cube spans [-half, +half] bohr on each axis (grid points include both ends). */
  half: number;
  /** Grid spacing (bohr). */
  step: number;
  /** Volume element step^3 (bohr^3). */
  dV: number;
  /** psi values, index = (ix * N + iy) * N + iz (x slowest, z fastest: Gaussian cube order). */
  values: Float32Array;
}

/** Radial probability enclosed by the default box (the box half-width is this radius). */
export const GRID_ENCLOSED_PROBABILITY = 0.999;

/** Box geometry without the values (cheap). */
export function gridGeometry(n: number, l: number, N: number, Z = 1): Omit<OrbitalGrid, 'values'> {
  if (!Number.isInteger(N) || N < 2) throw new RangeError(`grid N must be an integer >= 2, got ${N}`);
  const half = radiusEnclosing(n, l, GRID_ENCLOSED_PROBABILITY, Z);
  const step = (2 * half) / (N - 1);
  return { N, half, step, dV: step ** 3 };
}

/**
 * Fill x-planes [ix0, ix1) of a grid with psi_nlm. Exposed so callers can split the work into chunks.
 */
export function fillGridPlanes(
  n: number,
  l: number,
  m: number,
  geom: Omit<OrbitalGrid, 'values'>,
  values: Float32Array,
  ix0: number,
  ix1: number,
  Z = 1,
): void {
  const { N, half, step } = geom;
  for (let ix = ix0; ix < ix1; ix++) {
    const x = -half + ix * step;
    for (let iy = 0; iy < N; iy++) {
      const y = -half + iy * step;
      const base = (ix * N + iy) * N;
      for (let iz = 0; iz < N; iz++) {
        values[base + iz] = psi(n, l, m, x, y, -half + iz * step, Z);
      }
    }
  }
}

/** N^3 grid of psi_nlm in a cube whose half-width encloses 99.9 % of the radial probability. */
export function gridFor(n: number, l: number, m: number, N: number, Z = 1): OrbitalGrid {
  checkQuantumNumbers(n, l, m);
  const geom = gridGeometry(n, l, N, Z);
  const values = new Float32Array(N * N * N);
  fillGridPlanes(n, l, m, geom, values, 0, N, Z);
  return { ...geom, values };
}

/**
 * Iso value c such that the region |psi| >= c holds the fraction `p` of the probability on the grid
 * (sum of psi^2 dV, which is ~1 for a box that encloses the orbital). Found by sorting |psi|.
 * Symmetric grids contain many points with exactly equal |psi|; whole tie groups are kept together,
 * the group boundary closest to the target is chosen, and c is placed halfway to the next lower value.
 */
export function isoValueForProbability(values: ArrayLike<number>, dV: number, p: number): number {
  const len = values.length;
  if (len === 0) return 0;
  const abs = new Float32Array(len);
  let total = 0;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(values[i]);
    abs[i] = a;
    total += a * a;
  }
  total *= dV;
  abs.sort(); // ascending
  const target = Math.min(Math.max(p, 0), 1) * total;
  let acc = 0;
  let i = len - 1;
  while (i >= 0) {
    // take the whole group of equal values ending at index i
    const v = abs[i];
    const before = acc;
    let j = i;
    while (j >= 0 && abs[j] === v) {
      acc += v * v * dV;
      j--;
    }
    if (acc >= target) {
      const useGroup = acc - target <= target - before || i === len - 1;
      if (useGroup) return j >= 0 ? 0.5 * (v + abs[j]) : v;
      return 0.5 * (abs[i + 1] + v); // stop before this group
    }
    i = j;
  }
  return abs[0];
}

/** Probability inside |psi| >= iso on the grid (sum of psi^2 dV over those points). */
export function probabilityInside(values: ArrayLike<number>, dV: number, iso: number): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (Math.abs(v) >= iso) s += v * v;
  }
  return s * dV;
}
