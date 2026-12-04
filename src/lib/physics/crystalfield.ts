/**
 * Crystal field splitting of d orbitals (WP-302a). Pure module (no DOM access).
 *
 * Energies are measured from the barycenter (the free-ion d level, set to 0):
 *   O_h : t2g -0.4 Delta_o (x3), eg +0.6 Delta_o (x2)
 *   T_d : e  -0.6 Delta_t (x2), t2 +0.4 Delta_t (x3)
 *   D4h : textbook values in units of Delta_o (square planar): -0.514, -0.428, +0.228, +1.228
 */

export type Geometry = 'Oh' | 'Td' | 'D4h';

export interface CFLevel {
  /** ASCII key, e.g. 't2g', 'eg', 'e', 't2', 'a1g', 'b2g', 'b1g'. */
  id: string;
  /** Orbital names in this level, e.g. ['dxy', 'dxz', 'dyz']. */
  orbitals: string[];
  degeneracy: number;
  /** Energy relative to the barycenter, in the same units as delta. */
  energy: number;
}

export const GEOMETRY_NAMES: Record<Geometry, string> = {
  Oh: '팔면체 (Oh)',
  Td: '사면체 (Td)',
  D4h: '평면 사각형 (D4h)',
};

/** Textbook D4h (square planar) level energies in units of Delta_o. */
export const D4H_COEFFS = {
  eg: -0.514, // dxz, dyz
  a1g: -0.428, // dz2
  b2g: 0.228, // dxy
  b1g: 1.228, // dx2-y2
} as const;

/** Levels in ascending energy order. delta = Delta_o (O_h, D4h) or Delta_t (T_d). */
export function splitting(geometry: Geometry, delta = 1): CFLevel[] {
  switch (geometry) {
    case 'Oh':
      return [
        { id: 't2g', orbitals: ['dxy', 'dxz', 'dyz'], degeneracy: 3, energy: -0.4 * delta },
        { id: 'eg', orbitals: ['dz²', 'dx²−y²'], degeneracy: 2, energy: 0.6 * delta },
      ];
    case 'Td':
      return [
        { id: 'e', orbitals: ['dz²', 'dx²−y²'], degeneracy: 2, energy: -0.6 * delta },
        { id: 't2', orbitals: ['dxy', 'dxz', 'dyz'], degeneracy: 3, energy: 0.4 * delta },
      ];
    case 'D4h':
      return [
        { id: 'eg', orbitals: ['dxz', 'dyz'], degeneracy: 2, energy: D4H_COEFFS.eg * delta },
        { id: 'a1g', orbitals: ['dz²'], degeneracy: 1, energy: D4H_COEFFS.a1g * delta },
        { id: 'b2g', orbitals: ['dxy'], degeneracy: 1, energy: D4H_COEFFS.b2g * delta },
        { id: 'b1g', orbitals: ['dx²−y²'], degeneracy: 1, energy: D4H_COEFFS.b1g * delta },
      ];
  }
}

/** Sum of degeneracy x energy (barycenter rule: must be 0). */
export function barycenter(levels: CFLevel[]): number {
  return levels.reduce((s, l) => s + l.degeneracy * l.energy, 0);
}

/** Delta_t = (4/9) Delta_o for the same metal and ligands (point-charge model). */
export const TD_OVER_OH = 4 / 9;

export type SpinState = 'high' | 'low' | 'none';

export interface FilledLevel extends CFLevel {
  /** Electron count of each orbital of the level (0, 1 or 2); singly occupied = spin up. */
  occupancy: number[];
}

export interface FillResult {
  geometry: Geometry;
  n: number;
  levels: FilledLevel[];
  /** 'high' / 'low' when the choice matters; 'none' when HS and LS configurations coincide. */
  spin: SpinState;
  unpaired: number;
  /** ASCII configuration, e.g. "t2g^4 eg^2". */
  config: string;
  /** Structured configuration (levels with at least one electron). */
  configParts: { id: string; count: number }[];
  /** Ligand-field part of the CFSE in units of delta (positive = stabilisation). */
  cfseDelta: number;
  /** Total number of paired electron pairs. */
  pairs: number;
  /** Pairs beyond the free-ion (spherical, Hund) reference max(0, n-5). */
  extraPairs: number;
  /** extraPairs x P. */
  pairingCost: number;
  /** cfseDelta*delta - pairingCost (positive = net stabilisation vs the free-ion reference), in delta/P units. */
  netStabilisation: number;
}

interface Slot {
  level: number;
  index: number;
  energy: number;
}

function slotsOf(levels: CFLevel[]): Slot[] {
  const s: Slot[] = [];
  levels.forEach((l, li) => {
    for (let k = 0; k < l.degeneracy; k++) s.push({ level: li, index: k, energy: l.energy });
  });
  return s.sort((a, b) => a.energy - b.energy || a.level - b.level || a.index - b.index);
}

function emptyOcc(levels: CFLevel[]): number[][] {
  return levels.map((l) => Array.from({ length: l.degeneracy }, () => 0));
}

/** High-spin filling: every orbital singly (ascending energy), then pair up (ascending energy). */
function fillHigh(levels: CFLevel[], n: number): number[][] {
  const occ = emptyOcc(levels);
  const slots = slotsOf(levels);
  let left = n;
  for (const s of slots) {
    if (left === 0) break;
    occ[s.level][s.index] = 1;
    left--;
  }
  for (const s of slots) {
    if (left === 0) break;
    occ[s.level][s.index] = 2;
    left--;
  }
  return occ;
}

/** Low-spin filling: complete each level (Hund inside the level) before going to the next. */
function fillLow(levels: CFLevel[], n: number): number[][] {
  const occ = emptyOcc(levels);
  const order = levels.map((_, i) => i).sort((a, b) => levels[a].energy - levels[b].energy);
  let left = n;
  for (const li of order) {
    const deg = levels[li].degeneracy;
    const take = Math.min(left, 2 * deg);
    for (let k = 0; k < take; k++) occ[li][k % deg] += 1;
    left -= take;
    if (left === 0) break;
  }
  return occ;
}

const sameOcc = (a: number[][], b: number[][]) => JSON.stringify(a) === JSON.stringify(b);

function totalEnergy(levels: CFLevel[], occ: number[][], P: number): number {
  let e = 0;
  occ.forEach((row, li) =>
    row.forEach((o) => {
      e += o * levels[li].energy + (o === 2 ? P : 0);
    }),
  );
  return e;
}

/**
 * Fill n d electrons (1-10).
 * O_h: high spin if Delta <= P, low spin if Delta > P (total energy comparison, ligand-field + P x pairs).
 * T_d: always high spin (small Delta_t). D4h: low spin (strong in-plane field).
 * delta is Delta_o for O_h / D4h and Delta_t for T_d; P in the same units.
 */
export function fillElectrons(geometry: Geometry, n: number, delta: number, P: number): FillResult {
  if (!Number.isInteger(n) || n < 0 || n > 10) throw new RangeError('n must be an integer 0-10');
  const lv = splitting(geometry, delta);
  const hs = fillHigh(lv, n);
  const ls = fillLow(lv, n);
  let occ: number[][];
  let spin: SpinState;
  if (sameOcc(hs, ls)) {
    occ = hs;
    spin = 'none';
  } else if (geometry === 'Td') {
    occ = hs;
    spin = 'high';
  } else if (geometry === 'D4h') {
    occ = ls;
    spin = 'low';
  } else {
    // Ties (Delta == P) go to high spin.
    const eh = totalEnergy(lv, hs, P);
    const el = totalEnergy(lv, ls, P);
    if (el < eh - 1e-9) {
      occ = ls;
      spin = 'low';
    } else {
      occ = hs;
      spin = 'high';
    }
  }
  const levels: FilledLevel[] = lv.map((l, i) => ({ ...l, occupancy: occ[i] }));
  const unpaired = occ.flat().filter((o) => o === 1).length;
  const pairs = occ.flat().filter((o) => o === 2).length;
  const extraPairs = pairs - Math.max(0, n - 5);
  const cfseDelta = delta === 0 ? 0 : -occ.reduce((s, row, li) => s + row.reduce((t, o) => t + o * lv[li].energy, 0), 0) / delta;
  const parts = levels
    .map((l) => ({ id: l.id, count: l.occupancy.reduce((a, b) => a + b, 0) }))
    .filter((p) => p.count > 0);
  return {
    geometry,
    n,
    levels,
    spin,
    unpaired,
    config: parts.map((p) => `${p.id}^${p.count}`).join(' '),
    configParts: parts,
    cfseDelta,
    pairs,
    extraPairs,
    pairingCost: extraPairs * P,
    netStabilisation: cfseDelta * delta - extraPairs * P,
  };
}

/** Spin-only magnetic moment sqrt(n(n+2)) in Bohr magnetons for n unpaired electrons. */
export function spinOnlyMoment(unpaired: number): number {
  return Math.sqrt(unpaired * (unpaired + 2));
}
