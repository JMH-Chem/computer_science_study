/** Particle in a 1D box (infinite well). Atomic units: hbar = m_e = 1, lengths in bohr, energies in hartree. */

export const BOHR_TO_ANGSTROM = 0.529177;
export const ANGSTROM_TO_BOHR = 1 / BOHR_TO_ANGSTROM;
export const HARTREE_TO_EV = 27.2114;

/** E_n = n^2 pi^2 hbar^2 / (2 m L^2) in hartree; `L` in bohr, `mass` in electron masses. */
export function pibEnergy(n: number, L: number, mass = 1): number {
  return (n * n * Math.PI * Math.PI) / (2 * mass * L * L);
}

/**
 * psi_n(x) = sqrt(2/L) sin(n pi x / L) for 0 <= x <= L, else 0.
 * Length-unit agnostic: with L and x in some unit u the result is in u^(-1/2).
 */
export function pibWavefunction(n: number, L: number, x: number): number {
  if (x < 0 || x > L) return 0;
  return Math.sqrt(2 / L) * Math.sin((n * Math.PI * x) / L);
}

/** Number of interior nodes of psi_n. */
export function pibNodes(n: number): number {
  return n - 1;
}

export const angstromToBohr = (a: number): number => a * ANGSTROM_TO_BOHR;
export const hartreeToEv = (e: number): number => e * HARTREE_TO_EV;
