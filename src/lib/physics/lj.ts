/**
 * Two-dimensional Lennard-Jones fluid, molecular dynamics in reduced units (sigma = epsilon = m = k_B = 1).
 *
 *   U(r) = 4 (r^-12 - r^-6) - U_LJ(r_c)   for r < r_c,   0 otherwise       (truncated and shifted)
 *
 * The shift makes the potential continuous at r_c = 2.5 (the force still has a small jump there).
 * Periodic boundaries in an L x L box with the minimum-image convention; forces by the O(N^2) pair loop;
 * integration by velocity Verlet. Everything is pure and deterministic (seeded random numbers).
 *
 * Temperature in 2D: with total momentum fixed at zero there are N_f = 2N - 2 degrees of freedom and
 *   T = sum(m v^2) / N_f.
 * Pressure from the virial in d = 2: P = (N_f T / 2 + (1/2) sum_{i<j} r_ij . f_ij) / A, written below with
 * the kinetic part as sum(m v^2) / (2A) (no tail correction for the truncated potential).
 */

export const LJ_RC = 2.5;

/** Unshifted 12-6 potential. */
export function ljRaw(r: number): number {
  const ir6 = 1 / r ** 6;
  return 4 * (ir6 * ir6 - ir6);
}

/** Truncated and shifted potential. */
export function ljPotential(r: number, rc = LJ_RC): number {
  return r < rc ? ljRaw(r) - ljRaw(rc) : 0;
}

/** Radial force F(r) = -dU/dr (positive = repulsive), zero beyond r_c. */
export function ljForce(r: number, rc = LJ_RC): number {
  if (r >= rc) return 0;
  const ir = 1 / r;
  const ir6 = ir ** 6;
  return 24 * ir * (2 * ir6 * ir6 - ir6);
}

/** Minimum-image displacement component in a periodic box of side L. */
export function minimumImage(d: number, L: number): number {
  return d - L * Math.round(d / L);
}

/** Deterministic PRNG (mulberry32), uniform in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MDState {
  n: number;
  /** Box side. */
  L: number;
  rc: number;
  /** Positions x0, y0, x1, y1, ... wrapped into [0, L). */
  pos: Float64Array;
  vel: Float64Array;
  force: Float64Array;
  /** Potential energy of the current configuration. */
  potential: number;
  /** sum_{i<j} r_ij . f_ij for the current configuration. */
  virial: number;
  step: number;
  time: number;
}

export interface InitOptions {
  n: number;
  /** Number density rho* = N / L^2. */
  density: number;
  /** Initial temperature T*. */
  temperature: number;
  seed?: number;
  rc?: number;
}

/**
 * Square lattice filling the box (ceil(sqrt N) per side), Gaussian random velocities from a seeded PRNG,
 * total momentum removed, then scaled to the requested temperature exactly.
 */
export function initSystem({ n, density, temperature, seed = 1, rc = LJ_RC }: InitOptions): MDState {
  if (!(n >= 2) || !Number.isInteger(n)) throw new RangeError('n must be an integer >= 2');
  if (!(density > 0)) throw new RangeError('density must be positive');
  const L = Math.sqrt(n / density);
  const side = Math.ceil(Math.sqrt(n));
  const a = L / side;
  const pos = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    pos[2 * i] = (0.5 + (i % side)) * a;
    pos[2 * i + 1] = (0.5 + Math.floor(i / side)) * a;
  }
  const rng = createRng(seed);
  const vel = new Float64Array(2 * n);
  for (let i = 0; i < 2 * n; i += 2) {
    // Box-Muller
    const u1 = Math.max(rng(), 1e-300);
    const u2 = rng();
    const r = Math.sqrt(-2 * Math.log(u1));
    vel[i] = r * Math.cos(2 * Math.PI * u2);
    vel[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  const s: MDState = {
    n,
    L,
    rc: Math.min(rc, L / 2),
    pos,
    vel,
    force: new Float64Array(2 * n),
    potential: 0,
    virial: 0,
    step: 0,
    time: 0,
  };
  removeDrift(s);
  rescaleToTemperature(s, temperature);
  computeForces(s);
  return s;
}

export function cloneState(s: MDState): MDState {
  return { ...s, pos: s.pos.slice(), vel: s.vel.slice(), force: s.force.slice() };
}

/** Subtract the centre-of-mass velocity (total momentum becomes 0). */
export function removeDrift(s: MDState): void {
  let px = 0;
  let py = 0;
  for (let i = 0; i < s.n; i++) {
    px += s.vel[2 * i];
    py += s.vel[2 * i + 1];
  }
  px /= s.n;
  py /= s.n;
  for (let i = 0; i < s.n; i++) {
    s.vel[2 * i] -= px;
    s.vel[2 * i + 1] -= py;
  }
}

/** Recompute forces, potential energy and virial for the current positions. */
export function computeForces(s: MDState): void {
  const { n, L, pos, force, rc } = s;
  const rc2 = rc * rc;
  const shift = ljRaw(rc);
  force.fill(0);
  let pot = 0;
  let vir = 0;
  for (let i = 0; i < n - 1; i++) {
    const xi = pos[2 * i];
    const yi = pos[2 * i + 1];
    let fxi = 0;
    let fyi = 0;
    for (let j = i + 1; j < n; j++) {
      const dx = minimumImage(xi - pos[2 * j], L);
      const dy = minimumImage(yi - pos[2 * j + 1], L);
      const r2 = dx * dx + dy * dy;
      if (r2 >= rc2) continue;
      const ir2 = 1 / r2;
      const ir6 = ir2 * ir2 * ir2;
      pot += 4 * (ir6 * ir6 - ir6) - shift;
      const fOverR = 24 * ir2 * (2 * ir6 * ir6 - ir6);
      const fx = fOverR * dx;
      const fy = fOverR * dy;
      fxi += fx;
      fyi += fy;
      force[2 * j] -= fx;
      force[2 * j + 1] -= fy;
      vir += fOverR * r2;
    }
    force[2 * i] += fxi;
    force[2 * i + 1] += fyi;
  }
  s.potential = pot;
  s.virial = vir;
}

/** One velocity-Verlet step (m = 1): half kick, drift (wrapped into the box), new forces, half kick. */
export function velocityVerletStep(s: MDState, dt: number): void {
  const { n, L, pos, vel, force } = s;
  const h = 0.5 * dt;
  for (let k = 0; k < 2 * n; k++) {
    vel[k] += h * force[k];
    let x = pos[k] + dt * vel[k];
    x -= L * Math.floor(x / L);
    pos[k] = x;
  }
  computeForces(s);
  for (let k = 0; k < 2 * n; k++) vel[k] += h * force[k];
  s.step += 1;
  s.time += dt;
}

/** Run `steps` velocity-Verlet steps, optionally with a thermostat applied after each step. */
export function run(s: MDState, dt: number, steps: number, thermostat?: { target: number; tau: number }): void {
  for (let k = 0; k < steps; k++) {
    velocityVerletStep(s, dt);
    if (thermostat) berendsenRescale(s, thermostat.target, dt, thermostat.tau);
  }
}

export function kineticEnergy(s: MDState): number {
  let k = 0;
  for (let i = 0; i < 2 * s.n; i++) k += s.vel[i] * s.vel[i];
  return 0.5 * k;
}

/** Degrees of freedom with the total momentum fixed: N_f = 2N - 2. */
export function degreesOfFreedom(n: number): number {
  return 2 * n - 2;
}

/** Instantaneous temperature T = sum(m v^2) / (2N - 2). */
export function temperature(s: MDState): number {
  return (2 * kineticEnergy(s)) / degreesOfFreedom(s.n);
}

export function totalEnergy(s: MDState): number {
  return kineticEnergy(s) + s.potential;
}

export function totalMomentum(s: MDState): [number, number] {
  let px = 0;
  let py = 0;
  for (let i = 0; i < s.n; i++) {
    px += s.vel[2 * i];
    py += s.vel[2 * i + 1];
  }
  return [px, py];
}

/** Virial pressure in 2D: P = (sum m v^2 / 2 + (1/2) sum r.f) / L^2 (no long-range tail correction). */
export function pressure(s: MDState): number {
  return (kineticEnergy(s) + 0.5 * s.virial) / (s.L * s.L);
}

export function rescaleToTemperature(s: MDState, target: number): void {
  const t = temperature(s);
  if (!(t > 0)) return;
  const lam = Math.sqrt(target / t);
  for (let k = 0; k < 2 * s.n; k++) s.vel[k] *= lam;
}

/**
 * Berendsen weak-coupling thermostat: multiply all velocities by
 *   lambda = sqrt(1 + (dt / tau) (T0 / T - 1)),
 * so T relaxes toward T0 with time constant tau. It does not sample the canonical ensemble exactly
 * (kinetic-energy fluctuations are suppressed).
 */
export function berendsenRescale(s: MDState, target: number, dt: number, tau: number): void {
  const t = temperature(s);
  if (!(t > 0)) return;
  const lam = Math.sqrt(Math.max(0, 1 + (dt / tau) * (target / t - 1)));
  for (let k = 0; k < 2 * s.n; k++) s.vel[k] *= lam;
}

/**
 * Relative total-energy drift (E - E0) / E_ref with E_ref = max(|E0|, K0). Dividing by |E0| alone is
 * meaningless when the total energy happens to be close to zero (kinetic and potential nearly cancel), so
 * the kinetic energy at the reference time sets a floor for the scale.
 */
export function relativeEnergyDrift(e: number, e0: number, k0: number): number {
  const ref = Math.max(Math.abs(e0), Math.abs(k0));
  return ref > 0 ? (e - e0) / ref : 0;
}

/** True when every coordinate and velocity is finite. */
export function isFiniteState(s: MDState): boolean {
  for (let k = 0; k < 2 * s.n; k++) if (!Number.isFinite(s.pos[k]) || !Number.isFinite(s.vel[k])) return false;
  return Number.isFinite(s.potential);
}

// ---------------------------------------------------------------- radial distribution function

export interface Rdf {
  rMax: number;
  dr: number;
  counts: Float64Array;
  samples: number;
  /** Sum over samples of (N - 1) N / (2 A), the expected number of pairs per unit area for an ideal gas. */
  pairDensitySum: number;
}

/** Histogram for g(r) up to rMax (at most L/2, where the minimum image is unambiguous in every direction). */
export function createRdf(L: number, bins = 60, rMax = L / 2): Rdf {
  const r = Math.min(rMax, L / 2);
  return { rMax: r, dr: r / bins, counts: new Float64Array(bins), samples: 0, pairDensitySum: 0 };
}

export function accumulateRdf(rdf: Rdf, s: MDState): void {
  const { n, L, pos } = s;
  const bins = rdf.counts.length;
  for (let i = 0; i < n - 1; i++)
    for (let j = i + 1; j < n; j++) {
      const dx = minimumImage(pos[2 * i] - pos[2 * j], L);
      const dy = minimumImage(pos[2 * i + 1] - pos[2 * j + 1], L);
      const r = Math.sqrt(dx * dx + dy * dy);
      const b = Math.floor(r / rdf.dr);
      if (b < bins) rdf.counts[b] += 1;
    }
  rdf.samples += 1;
  rdf.pairDensitySum += (n * (n - 1)) / (2 * L * L);
}

/**
 * g(r) at bin centres: pair count in the shell divided by the count an ideal gas of the same N in the same
 * box would give, (N(N-1)/2A) * pi ((r+dr)^2 - r^2). With this normalization an ideal gas gives g = 1.
 */
export function rdfCurve(rdf: Rdf): { r: number[]; g: number[] } {
  const r: number[] = [];
  const g: number[] = [];
  for (let b = 0; b < rdf.counts.length; b++) {
    const r0 = b * rdf.dr;
    const r1 = r0 + rdf.dr;
    const shell = Math.PI * (r1 * r1 - r0 * r0);
    r.push(r0 + 0.5 * rdf.dr);
    g.push(rdf.pairDensitySum > 0 ? rdf.counts[b] / (rdf.pairDensitySum * shell) : 0);
  }
  return { r, g };
}
