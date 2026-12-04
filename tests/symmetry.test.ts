import { describe, expect, it } from 'vitest';
import {
  allDistinct,
  applyOp,
  atomPermutation,
  classifyPointGroup,
  classifyTriatomicMode,
  conjugacyClasses,
  det3,
  displacedAtoms,
  quantumKcalPerMol,
  zeroPointEnergyKcalPerMol,
  elementOperations,
  groupOperations,
  interpolateOp,
  isClosedUnderProduct,
  isOrthogonal,
  isSymmetryOp,
  opImproper,
  opInversion,
  opReflection,
  opRotation,
  rotationMatrix,
  siteOccupancy,
  triatomicInternal,
  type Atom,
  type Vec3,
} from '../src/lib/physics/symmetry';
import { SYM_MOLECULES, getSymMolecule } from '../src/lib/physics/molecules-sym';

const EXPECTED: Record<string, [string, number]> = {
  h2o: ['C2v', 4],
  nh3: ['C3v', 6],
  ch4: ['Td', 24],
  benzene: ['D6h', 24],
  ethylene: ['D2h', 8],
  bf3: ['D3h', 12],
  'trans-dce': ['C2h', 4],
  sf6: ['Oh', 48],
};

const mol = (id: string) => {
  const m = getSymMolecule(id);
  if (!m) throw new Error(id);
  return m;
};

describe('operation matrices', () => {
  const axes: Vec3[] = [
    [0, 0, 1],
    [1, 2, 3],
    [-0.3, 0.7, 0.1],
  ];
  it('are orthogonal with det +1 (proper) or -1 (improper)', () => {
    for (const a of axes) {
      for (const n of [2, 3, 4, 5, 6]) {
        for (let k = 1; k < n; k++) {
          const c = opRotation(a, n, k);
          expect(isOrthogonal(c.matrix)).toBe(true);
          expect(det3(c.matrix)).toBeCloseTo(1, 12);
          const s = opImproper(a, n, k);
          expect(isOrthogonal(s.matrix)).toBe(true);
          expect(det3(s.matrix)).toBeCloseTo(k % 2 ? -1 : 1, 12);
        }
      }
      const sg = opReflection(a);
      expect(isOrthogonal(sg.matrix)).toBe(true);
      expect(det3(sg.matrix)).toBeCloseTo(-1, 12);
    }
    expect(det3(opInversion().matrix)).toBe(-1);
  });
  it('special cases: S1 = sigma_h, S2 = i, C_n^n = E', () => {
    const z: Vec3 = [0, 0, 1];
    const s1 = opImproper(z, 1, 1).matrix;
    opReflection(z).matrix.forEach((v, i) => expect(s1[i]).toBeCloseTo(v, 12));
    const s2 = opImproper(z, 2, 1).matrix;
    opInversion().matrix.forEach((v, i) => expect(s2[i]).toBeCloseTo(v, 12));
    const c = opRotation(z, 5, 5).matrix;
    [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => expect(c[i]).toBeCloseTo(v, 12));
  });
  it('every operation matrix of every molecule is orthogonal with det ±1', () => {
    for (const m of SYM_MOLECULES) for (const op of groupOperations(m.elements)) expect(isOrthogonal(op.matrix, 1e-10)).toBe(true);
  });
});

describe.each(Object.entries(EXPECTED))('%s', (id, [group, h]) => {
  const m = mol(id);
  const ops = groupOperations(m.elements);
  it(`point group is ${group}, h = ${h}`, () => {
    expect(m.pointGroup).toBe(group);
    expect(m.order).toBe(h);
  });
  it('every listed operation maps the molecule onto itself', () => {
    for (const op of ops) expect(isSymmetryOp(op, m.atoms), op.label).toBe(true);
  });
  it(`E + listed operations: ${h} distinct operations closed under multiplication`, () => {
    expect(ops.length).toBe(h);
    expect(allDistinct(ops)).toBe(true);
    expect(isClosedUnderProduct(ops)).toBe(true);
  });
  it('conjugacy class sizes match the declared classes', () => {
    const sizes = conjugacyClasses(ops)
      .map((c) => c.length)
      .sort((a, b) => a - b);
    const declared = m.classes.map((c) => c.size).sort((a, b) => a - b);
    expect(sizes).toEqual(declared);
    expect(declared.reduce((a, b) => a + b, 0)).toBe(h);
  });
  it('the decision tree on the listed elements gives the point group', () => {
    expect(classifyPointGroup(m.elements, m.linear).group).toBe(group);
  });
  it('principal axis (if one is marked) is along z', () => {
    const p = m.elements.find((e) => e.principal);
    if (group === 'Td') expect(p).toBeUndefined();
    else expect(p?.dir).toEqual([0, 0, 1]);
  });
});

describe('wrong operations are rejected', () => {
  const z: Vec3 = [0, 0, 1];
  it('H2O: no C3, no C2 about x, no inversion, no sigma_h', () => {
    const w = mol('h2o').atoms;
    expect(isSymmetryOp(opRotation(z, 3), w)).toBe(false);
    expect(isSymmetryOp(opRotation([1, 0, 0], 2), w)).toBe(false);
    expect(isSymmetryOp(opInversion(), w)).toBe(false);
    expect(isSymmetryOp(opReflection(z), w)).toBe(false);
  });
  it('NH3: no C6, no sigma_h, no C2', () => {
    const a = mol('nh3').atoms;
    expect(isSymmetryOp(opRotation(z, 6), a)).toBe(false);
    expect(isSymmetryOp(opReflection(z), a)).toBe(false);
    expect(isSymmetryOp(opRotation(z, 2), a)).toBe(false);
  });
  it('CH4: no inversion, no C4 (only S4), no sigma through coordinate planes', () => {
    const a = mol('ch4').atoms;
    expect(isSymmetryOp(opInversion(), a)).toBe(false);
    expect(isSymmetryOp(opRotation(z, 4), a)).toBe(false);
    expect(isSymmetryOp(opImproper(z, 4), a)).toBe(true);
    expect(isSymmetryOp(opReflection(z), a)).toBe(false);
  });
  it('benzene: no C12, sigma_v of wrong angle rejected', () => {
    const a = mol('benzene').atoms;
    expect(isSymmetryOp(opRotation(z, 12), a)).toBe(false);
    expect(isSymmetryOp(opReflection([-Math.sin(0.2), Math.cos(0.2), 0]), a)).toBe(false);
  });
  it('trans-dichloroethylene: the in-plane C2 axes and sigma_v are not symmetry operations', () => {
    const a = mol('trans-dce').atoms;
    expect(isSymmetryOp(opRotation([1, 0, 0], 2), a)).toBe(false);
    expect(isSymmetryOp(opReflection([1, 0, 0]), a)).toBe(false);
  });
  it('atoms of different elements are never matched', () => {
    const a: Atom[] = [
      { el: 'O', x: 0, y: 0, z: 1 },
      { el: 'S', x: 0, y: 0, z: -1 },
    ];
    expect(isSymmetryOp(opReflection(z), a)).toBe(false);
  });
});

describe('CO2 (D∞h, representative elements only)', () => {
  const m = mol('co2');
  it('representative operations are symmetry operations and the tree gives D∞h', () => {
    for (const op of groupOperations(m.elements)) expect(isSymmetryOp(op, m.atoms), op.label).toBe(true);
    expect(classifyPointGroup(m.elements, true).group).toBe('D∞h');
    // any rotation angle about the molecular axis works
    for (const a of [0.1, 1.3, 2.9]) expect(isSymmetryOp(rotationMatrix([0, 0, 1], a), m.atoms)).toBe(true);
    for (const a of [0.1, 1.3, 2.9]) expect(isSymmetryOp(opReflection([Math.cos(a), Math.sin(a), 0]), m.atoms)).toBe(true);
  });
});

describe('permutations and animation', () => {
  it('H2O C2 swaps the hydrogens and fixes O', () => {
    const m = mol('h2o');
    const c2 = elementOperations(m.elements[0])[0];
    expect(atomPermutation(c2, m.atoms)).toEqual([0, 2, 1]);
    // σ_v′(yz) contains the molecule: every atom stays
    const syz = elementOperations(m.elements[2])[0];
    expect(atomPermutation(syz, m.atoms)).toEqual([0, 1, 2]);
  });
  it('siteOccupancy after an operation: same sites, numbers permuted; applying it again (C2) restores them', () => {
    const m = mol('h2o');
    const c2 = elementOperations(m.elements[0])[0];
    const once = applyOp(c2, m.atoms);
    expect(siteOccupancy(once, m.atoms)).toEqual([0, 2, 1]);
    expect(siteOccupancy(applyOp(c2, once), m.atoms)).toEqual([0, 1, 2]);
  });
  it('benzene C6 sends each carbon to its neighbour', () => {
    const m = mol('benzene');
    const c6 = elementOperations(m.elements[0])[0];
    expect(atomPermutation(c6, m.atoms)?.slice(0, 6)).toEqual([1, 2, 3, 4, 5, 0]);
  });
  it('interpolateOp: t=0 is the start, t=1 equals applyOp, rotations keep distance from the axis', () => {
    for (const m of SYM_MOLECULES) {
      for (const op of groupOperations(m.elements)) {
        const a0 = interpolateOp(op, m.atoms, 0);
        const a1 = interpolateOp(op, m.atoms, 1);
        const ref = applyOp(op, m.atoms);
        a0.forEach((a, i) => expect(Math.hypot(a.x - m.atoms[i].x, a.y - m.atoms[i].y, a.z - m.atoms[i].z)).toBeLessThan(1e-9));
        a1.forEach((a, i) => expect(Math.hypot(a.x - ref[i].x, a.y - ref[i].y, a.z - ref[i].z), `${m.id} ${op.label}`).toBeLessThan(1e-9));
        if (op.kind === 'C' && op.axis) {
          const u = op.axis;
          const mid = interpolateOp(op, m.atoms, 0.37);
          mid.forEach((a, i) => {
            const b = m.atoms[i];
            const along = (p: Atom) => p.x * u[0] + p.y * u[1] + p.z * u[2];
            const r2 = (p: Atom) => p.x ** 2 + p.y ** 2 + p.z ** 2 - along(p) ** 2;
            expect(r2(a)).toBeCloseTo(r2(b), 9);
            expect(along(a)).toBeCloseTo(along(b), 9);
          });
        }
      }
    }
  });
});

describe('triatomic mode description', () => {
  const w = mol('h2o').atoms; // O at index 0
  const e1: Vec3 = [w[1].x - w[0].x, w[1].y - w[0].y, w[1].z - w[0].z];
  const e2: Vec3 = [w[2].x - w[0].x, w[2].y - w[0].y, w[2].z - w[0].z];
  const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
  it('symmetric stretch: both bonds lengthen together', () => {
    const d: Vec3[] = [[0, 0, 0], scale(e1, 1), scale(e2, 1)];
    const q = triatomicInternal(w, d);
    expect(q?.dr[0]).toBeGreaterThan(0);
    expect(q?.dr[1]).toBeCloseTo(q?.dr[0] ?? 0, 12);
    expect(q?.dtheta).toBeCloseTo(0, 12);
    expect(classifyTriatomicMode(w, d)).toBe('sym-stretch');
  });
  it('antisymmetric stretch: one bond lengthens while the other shortens', () => {
    expect(classifyTriatomicMode(w, [[0, 0, 0], scale(e1, 1), scale(e2, -1)])).toBe('asym-stretch');
  });
  it('bend: H atoms move perpendicular to their bonds within the plane', () => {
    // In the yz plane, the perpendicular to bond e is (0, -e_z, e_y); open the angle on both sides.
    const p1: Vec3 = [0, -e1[2], e1[1]];
    const p2: Vec3 = [0, e2[2], -e2[1]];
    const d: Vec3[] = [[0, 0, 0], p1, p2];
    const q = triatomicInternal(w, d);
    expect(Math.abs(q?.dr[0] ?? 1)).toBeLessThan(1e-12);
    expect(Math.abs(q?.dtheta ?? 0)).toBeGreaterThan(0.5);
    expect(classifyTriatomicMode(w, d)).toBe('bend');
  });
  it('d(theta) matches a finite difference of the bond angle', () => {
    const d: Vec3[] = [
      [0.1, -0.2, 0.3],
      [0.4, 0.5, -0.1],
      [-0.3, 0.2, 0.6],
    ];
    const ang = (h: number) => {
      const p = w.map((a, i) => [a.x + h * d[i][0], a.y + h * d[i][1], a.z + h * d[i][2]]);
      const u = p[1].map((v, k) => v - p[0][k]);
      const v = p[2].map((x, k) => x - p[0][k]);
      return Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v)));
    };
    const h = 1e-6;
    expect(triatomicInternal(w, d)?.dtheta).toBeCloseTo((ang(h) - ang(-h)) / (2 * h), 6);
  });
});

describe('harmonic quanta and zero-point energy', () => {
  it('1 cm⁻¹ = 0.0028591 kcal/mol (from units.ts)', () => {
    expect(quantumKcalPerMol(1)).toBeCloseTo(0.0028591, 7);
  });
  it('ZPE is half the sum of the quanta and skips imaginary modes', () => {
    const w = [1000, 2000, 3000];
    expect(zeroPointEnergyKcalPerMol(w)).toBeCloseTo(0.5 * (quantumKcalPerMol(1000) + quantumKcalPerMol(2000) + quantumKcalPerMol(3000)), 12);
    expect(zeroPointEnergyKcalPerMol([...w, -400])).toBeCloseTo(zeroPointEnergyKcalPerMol(w), 12);
  });
  it('displacedAtoms: phase 0 is the equilibrium, phase pi/2 is the full amplitude', () => {
    const a: Atom[] = [{ el: 'H', x: 1, y: 2, z: 3 }];
    expect(displacedAtoms(a, [[1, 0, 0]], 0.3, 0)[0].x).toBe(1);
    expect(displacedAtoms(a, [[1, 0, 0]], 0.3, Math.PI / 2)[0].x).toBeCloseTo(1.3, 12);
  });
});
