import { describe, expect, it } from 'vitest';
import {
  barycenter,
  fillElectrons,
  spinOnlyMoment,
  splitting,
  TD_OVER_OH,
  type Geometry,
} from '../src/lib/physics/crystalfield';

const GEOMS: Geometry[] = ['Oh', 'Td', 'D4h'];

describe('crystal field splitting', () => {
  it('barycenter is zero for every geometry (+-0.01) and for any delta', () => {
    for (const g of GEOMS) for (const d of [1, 2.5, 0.3]) expect(Math.abs(barycenter(splitting(g, d)))).toBeLessThan(0.01);
  });
  it('O_h and T_d coefficients', () => {
    const o = splitting('Oh', 10);
    expect(o[0]).toMatchObject({ id: 't2g', degeneracy: 3, energy: -4 });
    expect(o[1]).toMatchObject({ id: 'eg', degeneracy: 2, energy: 6 });
    const t = splitting('Td', 10);
    expect(t[0]).toMatchObject({ id: 'e', degeneracy: 2, energy: -6 });
    expect(t[1]).toMatchObject({ id: 't2', degeneracy: 3, energy: 4 });
    expect(TD_OVER_OH).toBeCloseTo(4 / 9, 12);
  });
  it('D4h textbook order and values', () => {
    const l = splitting('D4h');
    expect(l.map((x) => x.energy)).toEqual([-0.514, -0.428, 0.228, 1.228]);
    expect(l.map((x) => x.orbitals.join(','))).toEqual(['dxz,dyz', 'dz²', 'dxy', 'dx²−y²']);
  });
});

describe('electron filling', () => {
  it('O_h d6: strong field -> t2g^6, 0 unpaired; weak field -> t2g^4 eg^2, 4 unpaired', () => {
    const ls = fillElectrons('Oh', 6, 2, 1);
    expect(ls.spin).toBe('low');
    expect(ls.config).toBe('t2g^6');
    expect(ls.unpaired).toBe(0);
    expect(ls.cfseDelta).toBeCloseTo(2.4, 9);
    expect(ls.extraPairs).toBe(2);
    const hs = fillElectrons('Oh', 6, 1, 2);
    expect(hs.spin).toBe('high');
    expect(hs.config).toBe('t2g^4 eg^2');
    expect(hs.unpaired).toBe(4);
    expect(hs.cfseDelta).toBeCloseTo(0.4, 9);
    expect(hs.extraPairs).toBe(0);
  });
  it('O_h d5: high spin 5 unpaired CFSE 0; low spin 1 unpaired', () => {
    const hs = fillElectrons('Oh', 5, 1, 2);
    expect(hs.unpaired).toBe(5);
    expect(hs.cfseDelta).toBeCloseTo(0, 9);
    const ls = fillElectrons('Oh', 5, 2, 1);
    expect(ls.unpaired).toBe(1);
    expect(ls.config).toBe('t2g^5');
    expect(ls.extraPairs).toBe(2);
  });
  it('O_h d4 and d7 follow Delta vs P', () => {
    expect(fillElectrons('Oh', 4, 2, 1).config).toBe('t2g^4');
    expect(fillElectrons('Oh', 4, 1, 2).config).toBe('t2g^3 eg^1');
    expect(fillElectrons('Oh', 7, 2, 1).config).toBe('t2g^6 eg^1');
    expect(fillElectrons('Oh', 7, 1, 2).config).toBe('t2g^5 eg^2');
  });
  it('d1-d3 and d8-d10 do not depend on Delta/P in O_h', () => {
    for (const n of [1, 2, 3, 8, 9, 10]) {
      const a = fillElectrons('Oh', n, 3, 0.2);
      const b = fillElectrons('Oh', n, 0.2, 3);
      expect(a.config).toBe(b.config);
      expect(a.unpaired).toBe(b.unpaired);
      expect(a.spin).toBe('none');
    }
    expect(fillElectrons('Oh', 3, 1, 1).config).toBe('t2g^3');
    expect(fillElectrons('Oh', 3, 1, 1).cfseDelta).toBeCloseTo(1.2, 9);
    expect(fillElectrons('Oh', 8, 1, 1).config).toBe('t2g^6 eg^2');
    expect(fillElectrons('Oh', 8, 1, 1).unpaired).toBe(2);
    expect(fillElectrons('Oh', 8, 1, 1).cfseDelta).toBeCloseTo(1.2, 9);
    expect(fillElectrons('Oh', 9, 1, 1).unpaired).toBe(1);
    expect(fillElectrons('Oh', 10, 1, 1).unpaired).toBe(0);
  });
  it('Delta = P is high spin (tie)', () => {
    expect(fillElectrons('Oh', 6, 1.5, 1.5).spin).toBe('high');
  });
  it('T_d is always high spin: d7 = e^4 t2^3, 3 unpaired', () => {
    for (const [d, p] of [[5, 0.1], [0.1, 5]]) {
      const r = fillElectrons('Td', 7, d, p);
      expect(r.config).toBe('e^4 t2^3');
      expect(r.unpaired).toBe(3);
    }
    expect(fillElectrons('Td', 4, 1, 1).config).toBe('e^2 t2^2');
    expect(fillElectrons('Td', 6, 1, 1).config).toBe('e^3 t2^3');
  });
  it('D4h is low spin: d8 diamagnetic, d9 one unpaired', () => {
    const r = fillElectrons('D4h', 8, 1, 1);
    expect(r.unpaired).toBe(0);
    expect(r.config).toBe('eg^4 a1g^2 b2g^2');
    expect(fillElectrons('D4h', 9, 1, 1).unpaired).toBe(1);
    expect(fillElectrons('D4h', 10, 1, 1).unpaired).toBe(0);
  });
  it('electron count is conserved everywhere', () => {
    for (const g of GEOMS) for (let n = 0; n <= 10; n++) {
      const r = fillElectrons(g, n, 1.3, 0.9);
      expect(r.levels.flatMap((l) => l.occupancy).reduce((a, b) => a + b, 0)).toBe(n);
    }
  });
  it('spin-only moment', () => {
    expect(spinOnlyMoment(5)).toBeCloseTo(5.916, 3);
    expect(spinOnlyMoment(0)).toBe(0);
    expect(spinOnlyMoment(1)).toBeCloseTo(Math.sqrt(3), 12);
    expect(spinOnlyMoment(4)).toBeCloseTo(4.899, 3);
  });
  it('net stabilisation = CFSE x delta - extra pairs x P', () => {
    const r = fillElectrons('Oh', 6, 2, 1);
    expect(r.netStabilisation).toBeCloseTo(2.4 * 2 - 2 * 1, 9);
  });
});
