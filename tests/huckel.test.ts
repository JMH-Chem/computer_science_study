import { describe, expect, it } from 'vitest';
import { degenerateGroups, getMolecule, HUCKEL_MOLECULES, solveHuckel } from '../src/lib/physics/huckel';

const xsOf = (id: string, e?: number) => solveHuckel(getMolecule(id), e).orbitals.map((o) => o.x);
const close = (a: number[], b: number[], tol = 1e-6) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol));
};

describe('Hueckel solver', () => {
  it('benzene x = {2, 1, 1, -1, -1, -2}', () => close(xsOf('benzene'), [2, 1, 1, -1, -1, -2]));
  it('butadiene x = +-1.618034, +-0.618034', () => close(xsOf('butadiene'), [1.618034, 0.618034, -0.618034, -1.618034]));
  it('cyclobutadiene x = {2, 0, 0, -2}', () => close(xsOf('cyclobutadiene'), [2, 0, 0, -2]));
  it('ethylene x = +-1, allyl x = +-sqrt2, 0', () => {
    close(xsOf('ethylene'), [1, -1]);
    close(xsOf('allyl'), [Math.SQRT2, 0, -Math.SQRT2]);
  });
  it('delocalization energies', () => {
    expect(solveHuckel(getMolecule('benzene')).delocalizationX).toBeCloseTo(2, 6);
    expect(solveHuckel(getMolecule('butadiene')).delocalizationX).toBeCloseTo(0.472136, 5);
    expect(solveHuckel(getMolecule('cyclobutadiene')).delocalizationX).toBeCloseTo(0, 6);
    expect(solveHuckel(getMolecule('ethylene')).delocalizationX).toBeCloseTo(0, 6);
    expect(solveHuckel(getMolecule('hexatriene')).delocalizationX).toBeCloseTo(0.988, 3);
  });
  it('allyl electron counts', () => {
    for (const e of [2, 3, 4]) {
      const r = solveHuckel(getMolecule('allyl'), e);
      expect(r.orbitals.reduce((s, o) => s + o.occupation, 0)).toBe(e);
      expect(r.delocalizationX).toBeCloseTo(2 * Math.SQRT2 - 2, 6);
    }
  });
  it('cyclobutadiene is a triplet (Hund): degenerate orbitals singly occupied', () => {
    const r = solveHuckel(getMolecule('cyclobutadiene'));
    expect(r.orbitals.map((o) => o.occupation)).toEqual([2, 1, 1, 0]);
  });
  it('coefficients are normalized and total electrons match', () => {
    for (const mol of HUCKEL_MOLECULES) {
      const r = solveHuckel(mol);
      expect(r.orbitals.reduce((s, o) => s + o.occupation, 0)).toBe(mol.defaultElectrons);
      for (const o of r.orbitals) expect(o.coeffs.reduce((s, c) => s + c * c, 0)).toBeCloseTo(1, 9);
    }
  });
  it('groups degenerate levels', () => {
    expect(degenerateGroups(solveHuckel(getMolecule('benzene')).orbitals).map((g) => g.length)).toEqual([1, 2, 2, 1]);
  });
});
