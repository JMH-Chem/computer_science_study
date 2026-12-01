/**
 * 1D harmonic oscillator and Morse oscillator in dimensionless units:
 * hbar = m = omega = 1, x in units of sqrt(hbar / m omega), energy in units of hbar omega.
 */
import { factorial, hermite } from '../numerics';

/** E_v = v + 1/2. */
export function hoEnergy(v: number): number {
  return v + 0.5;
}

/** Normalized eigenfunction psi_v(x) = H_v(x) exp(-x^2/2) / sqrt(2^v v! sqrt(pi)). */
export function hoWavefunction(v: number, x: number): number {
  const norm = Math.sqrt(2 ** v * factorial(v) * Math.sqrt(Math.PI));
  return (hermite(v, x) * Math.exp((-x * x) / 2)) / norm;
}

/** Number of nodes of psi_v (equals v). */
export function hoNodes(v: number): number {
  return v;
}

/** Classical turning point x_t > 0 where V(x_t) = E_v, i.e. sqrt(2 v + 1). */
export function classicalTurningPoint(v: number): number {
  return Math.sqrt(2 * hoEnergy(v));
}

/** Morse range parameter a = 1/sqrt(2 D), chosen so that V''(0) = 2 D a^2 = 1 (same curvature as x^2/2). */
export function morseA(D: number): number {
  return 1 / Math.sqrt(2 * D);
}

/** Morse potential V(x) = D (1 - exp(-a x))^2 with well depth D (in hbar omega). */
export function morsePotential(x: number, D: number): number {
  const t = 1 - Math.exp(-morseA(D) * x);
  return D * t * t;
}

/** Morse level E_v = (v + 1/2) - (v + 1/2)^2 / (4 D); meaningful only for bound states v < 2D - 1/2. */
export function morseEnergy(v: number, D: number): number {
  const w = v + 0.5;
  return w - (w * w) / (4 * D);
}

/** Number of bound levels v = 0, 1, ... with v < 2D - 1/2. */
export function morseBoundStateCount(D: number): number {
  return Math.max(0, Math.ceil(2 * D - 0.5));
}
