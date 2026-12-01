/** Variational principle for the hydrogen atom with the Gaussian trial function psi = N exp(-alpha r^2). Hartree atomic units. */
import { overlapSlaterGaussian, primitiveGaussian, slater1s } from './sto';

export const exactEnergy = -0.5;
export const HARTREE_TO_KCAL_MOL = 627.5095;

/** E(alpha) = 3 alpha / 2 - 2 sqrt(2 alpha / pi), in hartree. */
export function gaussianTrialEnergy(alpha: number): number {
  return 1.5 * alpha - 2 * Math.sqrt((2 * alpha) / Math.PI);
}

/** alpha that minimizes E(alpha): 8 / (9 pi). */
export function optimalAlpha(): number {
  return 8 / (9 * Math.PI);
}

/** Minimum of E(alpha): -4 / (3 pi) hartree. */
export function optimalEnergy(): number {
  return -4 / (3 * Math.PI);
}

/** Normalized trial function (2 alpha / pi)^(3/4) exp(-alpha r^2) (bohr^-3/2). */
export function trialRadial(alpha: number, r: number): number {
  return primitiveGaussian(alpha, r);
}

/** Exact hydrogen 1s function exp(-r) / sqrt(pi) (bohr^-3/2). */
export function exact1s(r: number): number {
  return slater1s(r, 1);
}

/** Overlap <psi_alpha | 1s> between the normalized trial and exact functions. */
export function overlapWithExact(alpha: number): number {
  return overlapSlaterGaussian(alpha, 1);
}
