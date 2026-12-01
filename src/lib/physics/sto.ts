/**
 * Slater 1s function vs Gaussian expansions (STO-nG). Atomic units (bohr); radial parts of s functions.
 * Contraction constants are the standard STO-nG values for zeta = 1 (Hehre-Stewart-Pople; Szabo & Ostlund),
 * with coefficients referring to normalized primitive Gaussians.
 */

/** Normalized Slater 1s: sqrt(zeta^3/pi) exp(-zeta r). */
export function slater1s(r: number, zeta = 1): number {
  return Math.sqrt((zeta * zeta * zeta) / Math.PI) * Math.exp(-zeta * r);
}

/** Normalized s-type primitive Gaussian: (2 alpha / pi)^(3/4) exp(-alpha r^2). */
export function primitiveGaussian(alpha: number, r: number): number {
  return (2 * alpha / Math.PI) ** 0.75 * Math.exp(-alpha * r * r);
}

export interface StoNG {
  alpha: readonly number[];
  d: readonly number[];
}

/** STO-nG exponents and contraction coefficients for zeta = 1. */
export const STO_NG: Readonly<Record<1 | 2 | 3, StoNG>> = {
  1: { alpha: [0.27095], d: [1] },
  2: { alpha: [0.151623, 0.851819], d: [0.678914, 0.430129] },
  3: { alpha: [0.109818, 0.405771, 2.22766], d: [0.444635, 0.535328, 0.154329] },
};

/** Contracted function sum_i d_i g(alpha_i, r) for STO-nG (zeta = 1). */
export function contracted(n: 1 | 2 | 3, r: number): number {
  const { alpha, d } = STO_NG[n];
  let s = 0;
  for (let i = 0; i < alpha.length; i++) s += d[i] * primitiveGaussian(alpha[i], r);
  return s;
}

/** 4 pi r^2 psi^2 for a given radial value psi(r). */
export function radialDensity(psi: number, r: number): number {
  return 4 * Math.PI * r * r * psi * psi;
}

/** Overlap of two normalized s-type primitive Gaussians: (2 sqrt(a b) / (a + b))^(3/2). */
export function gaussianOverlap(a: number, b: number): number {
  return ((2 * Math.sqrt(a * b)) / (a + b)) ** 1.5;
}

/** Self-overlap of the contracted STO-nG function; should be 1 up to the rounding of the tabulated constants. */
export function selfOverlapContracted(n: 1 | 2 | 3): number {
  const { alpha, d } = STO_NG[n];
  let s = 0;
  for (let i = 0; i < alpha.length; i++) {
    for (let j = 0; j < alpha.length; j++) s += d[i] * d[j] * gaussianOverlap(alpha[i], alpha[j]);
  }
  return s;
}

/** Composite Simpson integral of f on [0, b] with an even number of intervals. */
function simpson(f: (r: number) => number, b: number, intervals: number): number {
  const h = b / intervals;
  let s = f(0) + f(b);
  for (let i = 1; i < intervals; i++) s += f(i * h) * (i % 2 === 1 ? 4 : 2);
  return (s * h) / 3;
}

/** <Slater 1s (zeta) | normalized Gaussian (alpha)> = 4 pi * int r^2 phi_S phi_G dr (numerical, Simpson). */
export function overlapSlaterGaussian(alpha: number, zeta = 1): number {
  const rMax = 45 / zeta;
  return simpson((r) => 4 * Math.PI * r * r * slater1s(r, zeta) * primitiveGaussian(alpha, r), rMax, 6000);
}

/** <Slater 1s (zeta = 1) | STO-nG contracted function>. */
export function overlapSlaterContracted(n: 1 | 2 | 3): number {
  const { alpha, d } = STO_NG[n];
  let s = 0;
  for (let i = 0; i < alpha.length; i++) s += d[i] * overlapSlaterGaussian(alpha[i]);
  return s;
}

/** Exponent of a single normalized Gaussian that maximizes the overlap with the Slater 1s (golden-section search). */
export function bestGaussianAlpha(zeta = 1): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let lo = 0.01 * zeta * zeta;
  let hi = 2 * zeta * zeta;
  let x1 = hi - g * (hi - lo);
  let x2 = lo + g * (hi - lo);
  let f1 = overlapSlaterGaussian(x1, zeta);
  let f2 = overlapSlaterGaussian(x2, zeta);
  for (let k = 0; k < 60; k++) {
    if (f1 < f2) {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + g * (hi - lo);
      f2 = overlapSlaterGaussian(x2, zeta);
    } else {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - g * (hi - lo);
      f1 = overlapSlaterGaussian(x1, zeta);
    }
  }
  return (lo + hi) / 2;
}
