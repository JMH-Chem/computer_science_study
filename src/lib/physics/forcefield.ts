/**
 * Classical force-field energy terms (WP-302b). Pure functions, no DOM.
 * Energies in kcal/mol, lengths in angstrom, angles in degrees at the API boundary.
 */
import { BOLTZMANN_IN_HARTREE_PER_K, HARTREE_IN_KCAL_PER_MOL } from '../units';

/** Coulomb constant k_e in kcal*angstrom/(mol*e^2). */
export const COULOMB_CONSTANT = 332.0637;

/** Gas constant R in kcal/(mol*K), derived from the CODATA values in units.ts. */
export const R_KCAL_PER_MOL_K = BOLTZMANN_IN_HARTREE_PER_K * HARTREE_IN_KCAL_PER_MOL;

const DEG = Math.PI / 180;

/** Harmonic bond stretch E = k (r - r0)^2 / 2 (k in kcal/mol/angstrom^2). */
export function harmonicBond(r: number, k: number, r0: number): number {
  const d = r - r0;
  return 0.5 * k * d * d;
}

/** Morse width parameter a = sqrt(k / (2 De)); chosen so the curvature at r0 equals the harmonic k. */
export function morseA(k: number, De: number): number {
  return Math.sqrt(k / (2 * De));
}

/** Morse bond E = De (1 - exp(-a (r - r0)))^2 with a matched to the harmonic force constant k. */
export function morseBond(r: number, k: number, r0: number, De: number): number {
  const t = 1 - Math.exp(-morseA(k, De) * (r - r0));
  return De * t * t;
}

/** Distance at which the harmonic energy reaches De (on the stretched side): r0 + sqrt(2 De / k). */
export function harmonicReachesDe(k: number, r0: number, De: number): number {
  return r0 + Math.sqrt((2 * De) / k);
}

/** Harmonic angle bend E = k_theta (theta - theta0)^2 / 2; angles in degrees, k_theta in kcal/mol/rad^2. */
export function harmonicAngle(thetaDeg: number, kTheta: number, theta0Deg: number): number {
  const d = (thetaDeg - theta0Deg) * DEG;
  return 0.5 * kTheta * d * d;
}

export interface TorsionTerm {
  /** Barrier height V_n in kcal/mol. */
  V: number;
  /** Periodicity n (1, 2, 3, ...). */
  n: number;
  /** Phase gamma_n in degrees (0 or 180 in the widget). */
  gammaDeg: number;
}

/** Torsion energy E = sum_n (V_n / 2) [1 + cos(n phi - gamma_n)]; phi in degrees. */
export function torsionEnergy(phiDeg: number, terms: readonly TorsionTerm[]): number {
  let e = 0;
  for (const t of terms) e += 0.5 * t.V * (1 + Math.cos(t.n * phiDeg * DEG - t.gammaDeg * DEG));
  return e;
}

/** Lennard-Jones E = 4 eps [(sigma/r)^12 - (sigma/r)^6]. */
export function lennardJones(r: number, epsilon: number, sigma: number): number {
  const s6 = Math.pow(sigma / r, 6);
  return 4 * epsilon * (s6 * s6 - s6);
}

/** Position of the Lennard-Jones minimum, r_min = 2^(1/6) sigma (the depth there is -epsilon). */
export function ljMinimum(sigma: number): number {
  return Math.pow(2, 1 / 6) * sigma;
}

/** Coulomb energy E = k_e q1 q2 / r (charges in e, r in angstrom). */
export function coulomb(r: number, q1: number, q2: number): number {
  return (COULOMB_CONSTANT * q1 * q2) / r;
}

/** Non-bonded pair energy: Lennard-Jones plus Coulomb. */
export function ljPlusCoulomb(r: number, epsilon: number, sigma: number, q1: number, q2: number): number {
  return lennardJones(r, epsilon, sigma) + coulomb(r, q1, q2);
}

/** Boltzmann population ratio of one state lying dE (kcal/mol) above a reference state at T kelvin: exp(-dE / RT). */
export function boltzmannRatio(dE: number, T: number): number {
  return Math.exp(-dE / (R_KCAL_PER_MOL_K * T));
}

/**
 * Fraction of the molecules in `degeneracy` equivalent higher-energy conformers (e.g. 2 gauche forms),
 * relative to one lowest-energy conformer (e.g. anti) at T kelvin: g x / (1 + g x), x = exp(-dE / RT).
 */
export function degenerateFraction(dE: number, T: number, degeneracy = 2): number {
  const x = degeneracy * boltzmannRatio(dE, T);
  return x / (1 + x);
}
