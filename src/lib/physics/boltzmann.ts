/**
 * Boltzmann populations (WP-302a). Pure module (no DOM access).
 * Energies are in cm^-1 unless a name says otherwise; temperatures in K.
 */
import {
  BOLTZMANN_IN_HARTREE_PER_K,
  HARTREE_IN_KCAL_PER_MOL,
  HARTREE_IN_WAVENUMBER,
} from '../units';

/** k_B T in cm^-1. */
export function kTWavenumber(T: number): number {
  return BOLTZMANN_IN_HARTREE_PER_K * HARTREE_IN_WAVENUMBER * T;
}

/** k_B T = R T in kcal/mol. */
export function kTKcalPerMol(T: number): number {
  return BOLTZMANN_IN_HARTREE_PER_K * HARTREE_IN_KCAL_PER_MOL * T;
}

/** Convert cm^-1 to kcal/mol. */
export function wavenumberToKcal(w: number): number {
  return (w / HARTREE_IN_WAVENUMBER) * HARTREE_IN_KCAL_PER_MOL;
}

export interface PopulationResult {
  /** Fraction of the whole ensemble found in each LEVEL (degeneracy included). */
  fractions: number[];
  /** Fraction in a single state of each level (fractions / g). */
  perState: number[];
  /** Partition function q = sum g exp(-(E-E_min)/kT), lowest level as zero. */
  q: number;
  /** Mean energy above the lowest level, cm^-1. */
  meanEnergy: number;
}

/** Boltzmann populations of levels with the given energies (cm^-1) and degeneracies at temperature T (K). */
export function populations(energies: number[], degeneracies: number[], T: number): PopulationResult {
  if (energies.length !== degeneracies.length || energies.length === 0) throw new Error('length mismatch');
  if (!(T > 0)) throw new RangeError('T must be positive');
  const kT = kTWavenumber(T);
  const e0 = Math.min(...energies);
  const w = energies.map((e, i) => degeneracies[i] * Math.exp(-(e - e0) / kT));
  const q = w.reduce((a, b) => a + b, 0);
  const fractions = w.map((x) => x / q);
  return {
    fractions,
    perState: fractions.map((f, i) => f / degeneracies[i]),
    q,
    meanEnergy: fractions.reduce((s, f, i) => s + f * (energies[i] - e0), 0),
  };
}

export function partitionFunction(energies: number[], degeneracies: number[], T: number): number {
  return populations(energies, degeneracies, T).q;
}

/** Analytic harmonic-oscillator q = 1/(1 - exp(-x)), x = spacing/kT, ground level at zero. */
export function harmonicQ(spacing: number, T: number): number {
  const x = spacing / kTWavenumber(T);
  return 1 / (1 - Math.exp(-x));
}

/** Number of levels needed so that the neglected tail is below ~1e-15 relative. */
export function harmonicLevelCount(spacing: number, T: number): number {
  const x = spacing / kTWavenumber(T);
  return Math.ceil(40 / x) + 2;
}

/** Equally spaced levels E_v = v*spacing, v = 0..count-1. */
export function harmonicLevels(spacing: number, count: number): { energies: number[]; degeneracies: number[] } {
  return {
    energies: Array.from({ length: count }, (_, v) => v * spacing),
    degeneracies: Array.from({ length: count }, () => 1),
  };
}

/** Numerically summed harmonic q (enough levels for convergence). */
export function harmonicQNumeric(spacing: number, T: number): number {
  const { energies, degeneracies } = harmonicLevels(spacing, harmonicLevelCount(spacing, T));
  return partitionFunction(energies, degeneracies, T);
}

/** Rigid-rotor levels E_J = B J(J+1), g_J = 2J+1, J = 0..jMax. */
export function rotorLevels(B: number, jMax: number): { energies: number[]; degeneracies: number[] } {
  return {
    energies: Array.from({ length: jMax + 1 }, (_, J) => B * J * (J + 1)),
    degeneracies: Array.from({ length: jMax + 1 }, (_, J) => 2 * J + 1),
  };
}

/** Highest J worth including: Boltzmann weight of the last level negligible (kT-based bound). */
export function rotorJMax(B: number, T: number): number {
  const kT = kTWavenumber(T);
  // g exp(-E/kT) < 1e-12 well past the maximum; sqrt(kT/B) scale with generous margin.
  return Math.max(8, Math.ceil(Math.sqrt(30 * kT / B)) + 4);
}

export interface RotorResult extends PopulationResult {
  jMax: number;
  mostProbableJ: number;
}

export function rotorPopulations(B: number, T: number): RotorResult {
  const jMax = rotorJMax(B, T);
  const { energies, degeneracies } = rotorLevels(B, jMax);
  const pop = populations(energies, degeneracies, T);
  let best = 0;
  pop.fractions.forEach((f, J) => {
    if (f > pop.fractions[best]) best = J;
  });
  return { ...pop, jMax, mostProbableJ: best };
}

/** N2/N1 = exp(-dE/RT) for two non-degenerate states, dE in kcal/mol. */
export function twoStateRatio(dEKcal: number, T: number): number {
  return Math.exp(-dEKcal / kTKcalPerMol(T));
}

/** Fraction in the upper state, r/(1+r). */
export function twoStateUpperFraction(dEKcal: number, T: number): number {
  const r = twoStateRatio(dEKcal, T);
  return r / (1 + r);
}
