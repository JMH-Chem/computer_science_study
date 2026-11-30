import { jacobiEigen } from '../numerics';

/** Simple Hueckel pi-electron theory. Energies are E = alpha + x*beta (beta < 0, so larger x is more stable). */

export interface HuckelMolecule {
  id: string;
  name: string;
  /** 2D drawing coordinates (bond length ~ 1). y grows downward in the drawing. */
  atoms: { x: number; y: number }[];
  bonds: [number, number][];
  /** pi electron count for the neutral species. */
  defaultElectrons: number;
  /** Selectable electron counts with labels (e.g. allyl cation/radical/anion). */
  electronOptions?: { electrons: number; label: string }[];
}

export interface HuckelOrbital {
  /** 0 = most stable orbital. */
  index: number;
  /** E = alpha + x*beta. */
  x: number;
  coeffs: number[];
  /** 0, 1 or 2 electrons. */
  occupation: number;
}

export interface HuckelResult {
  electrons: number;
  orbitals: HuckelOrbital[];
  /** Total pi energy = (electrons)*alpha + piEnergyX*beta. */
  piEnergyX: number;
  /** Energy of the localized reference (isolated ethylene units, plus bare p orbitals), in units of beta. */
  referenceX: number;
  /** Delocalization energy in units of beta (positive = stabilization of that many |beta|). */
  delocalizationX: number;
}

const DEG_TOL = 1e-6;

export function adjacencyMatrix(mol: HuckelMolecule): number[][] {
  const n = mol.atoms.length;
  const m = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const [i, j] of mol.bonds) {
    m[i][j] = 1;
    m[j][i] = 1;
  }
  return m;
}

/** Fill `electrons` into energy-sorted x values (descending), Hund's rule within degenerate groups. */
export function fillElectrons(xs: number[], electrons: number): number[] {
  const occ = new Array<number>(xs.length).fill(0);
  let left = electrons;
  let i = 0;
  while (i < xs.length && left > 0) {
    let j = i;
    while (j + 1 < xs.length && Math.abs(xs[j + 1] - xs[i]) < DEG_TOL) j++;
    const k = j - i + 1;
    const m = Math.min(left, 2 * k);
    const base = Math.floor(m / k);
    const extra = m - base * k;
    for (let q = 0; q < k; q++) occ[i + q] = base + (q < extra ? 1 : 0);
    left -= m;
    i = j + 1;
  }
  return occ;
}

/** Localized reference: floor(N/2) ethylene pi bonds (x=+1, -1) and bare p orbitals (x=0), filled by aufbau. */
function referenceEnergyX(nAtoms: number, electrons: number): number {
  const pairs = Math.floor(nAtoms / 2);
  const bare = nAtoms - 2 * pairs;
  const levels: number[] = [...Array(pairs).fill(1), ...Array(bare).fill(0), ...Array(pairs).fill(-1)];
  let left = electrons;
  let e = 0;
  for (const x of levels) {
    const put = Math.min(2, left);
    e += put * x;
    left -= put;
    if (left <= 0) break;
  }
  return e;
}

export function solveHuckel(mol: HuckelMolecule, electrons: number = mol.defaultElectrons): HuckelResult {
  const { values, vectors } = jacobiEigen(adjacencyMatrix(mol));
  const n = values.length;
  // Ascending eigenvalues of the adjacency matrix = ascending x; most stable orbital has the largest x.
  const order = Array.from({ length: n }, (_, k) => n - 1 - k);
  const xs = order.map((k) => values[k]);
  const occ = fillElectrons(xs, electrons);
  const orbitals: HuckelOrbital[] = order.map((k, idx) => ({
    index: idx,
    x: xs[idx],
    coeffs: vectors[k],
    occupation: occ[idx],
  }));
  const piEnergyX = orbitals.reduce((s, o) => s + o.occupation * o.x, 0);
  const referenceX = referenceEnergyX(n, electrons);
  return { electrons, orbitals, piEnergyX, referenceX, delocalizationX: piEnergyX - referenceX };
}

/** Group indices of orbitals whose x agree within tolerance (degenerate levels). */
export function degenerateGroups(orbitals: HuckelOrbital[]): number[][] {
  const groups: number[][] = [];
  for (const o of orbitals) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(orbitals[g[0]].x - o.x) < DEG_TOL) g.push(o.index);
    else groups.push([o.index]);
  }
  return groups;
}

const zigzag = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ x: i * Math.cos(Math.PI / 6), y: i % 2 === 0 ? 0.5 : 0 }));
const chain = (n: number): [number, number][] => Array.from({ length: n - 1 }, (_, i) => [i, i + 1]);
const ring = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
const polygon = (n: number, rotate: number) => {
  const r = 1 / (2 * Math.sin(Math.PI / n));
  return Array.from({ length: n }, (_, i) => ({
    x: r * Math.cos(rotate + (2 * Math.PI * i) / n),
    y: r * Math.sin(rotate + (2 * Math.PI * i) / n),
  }));
};

export const HUCKEL_MOLECULES: HuckelMolecule[] = [
  { id: 'ethylene', name: '에틸렌 (ethylene)', atoms: [{ x: 0, y: 0 }, { x: 1, y: 0 }], bonds: [[0, 1]], defaultElectrons: 2 },
  {
    id: 'allyl',
    name: '알릴 (allyl)',
    atoms: zigzag(3),
    bonds: chain(3),
    defaultElectrons: 3,
    electronOptions: [
      { electrons: 2, label: '2개 (양이온)' },
      { electrons: 3, label: '3개 (라디칼)' },
      { electrons: 4, label: '4개 (음이온)' },
    ],
  },
  { id: 'butadiene', name: '부타디엔 (butadiene)', atoms: zigzag(4), bonds: chain(4), defaultElectrons: 4 },
  { id: 'cyclobutadiene', name: '사이클로부타디엔 (cyclobutadiene)', atoms: polygon(4, Math.PI / 4), bonds: ring(4), defaultElectrons: 4 },
  { id: 'benzene', name: '벤젠 (benzene)', atoms: polygon(6, 0), bonds: ring(6), defaultElectrons: 6 },
  { id: 'hexatriene', name: '헥사트리엔 (hexatriene)', atoms: zigzag(6), bonds: chain(6), defaultElectrons: 6 },
];

export function getMolecule(id: string): HuckelMolecule {
  return HUCKEL_MOLECULES.find((m) => m.id === id) ?? HUCKEL_MOLECULES[0];
}
