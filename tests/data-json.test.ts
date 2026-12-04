import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  angleDistance,
  fetchValidated,
  findExtrema,
  interpAt,
  metaNumber,
  metaNumbersMatching,
  nearestIndex,
  validateDissociation,
  validateProfile,
  validateTorsion,
  withSegments,
  xyzText,
} from '../src/lib/data-json';

const meta = { method: 'RHF', basis: 'cc-pVDZ', program: 'PySCF 2.x', script: 'scripts/x.py', units: { energy: 'Ha' } };
const diss = () => ({
  meta: { ...meta },
  R: [0.5, 0.7, 1.0],
  curves: { RHF: [-1, -1.1, -1.05], UHF: [-1, -1.1, -1.08], FCI: [-1.01, -1.15, -1.1], 'CASSCF(2,2)': [-1, -1.12, -1.09] },
  uhfS2: [0, 0, 0.5],
  atomLimit: -0.98,
});
const xyz = [['C', 0, 0, 0], ['H', 0, 0, 1.09]];
const tors = () => ({
  meta,
  points: [
    { dihedral: -180, energy: -1, relEnergy: 0, xyz },
    { dihedral: -60, energy: -0.99, relEnergy: 0.7, xyz },
    { dihedral: 0, energy: -0.98, relEnergy: 5, xyz },
  ],
});
const prof = () => ({
  meta,
  coordinate: { name: 'H-C-N angle', unit: 'deg' },
  points: [
    { angle: 0, energy: -92.9, relEnergy: 0, xyz },
    { angle: 60, energy: -92.85, relEnergy: 30, xyz },
    { angle: 120, energy: -92.89, relEnergy: 5, xyz },
  ],
});

describe('validateDissociation', () => {
  it('accepts a contract-shaped object', () => {
    const r = validateDissociation(diss());
    expect(r.ok).toBe(true);
  });
  it('rejects missing fields and mismatched lengths', () => {
    const noMeta: Record<string, unknown> = diss();
    delete noMeta.meta;
    expect(validateDissociation(noMeta)).toMatchObject({ ok: false });
    const noFci = diss();
    delete (noFci.curves as Record<string, unknown>).FCI;
    const r1 = validateDissociation(noFci);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toContain('FCI');
    const short = diss();
    short.curves.UHF = [-1, -1.1];
    const r2 = validateDissociation(short);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toContain('길이');
    const s2 = diss();
    s2.uhfS2 = [0];
    expect(validateDissociation(s2).ok).toBe(false);
    const noLimit: Record<string, unknown> = diss();
    delete noLimit.atomLimit;
    expect(validateDissociation(noLimit).ok).toBe(false);
    const nan = diss();
    nan.R[1] = Number.NaN;
    expect(validateDissociation(nan).ok).toBe(false);
    expect(validateDissociation(null).ok).toBe(false);
    expect(validateDissociation([]).ok).toBe(false);
  });
  it('rejects meta without method', () => {
    const d = diss();
    (d.meta as Record<string, unknown>).method = '';
    expect(validateDissociation(d).ok).toBe(false);
  });
});

describe('meta.method as a list', () => {
  it('accepts an array of method names', () => {
    const d = diss();
    (d.meta as Record<string, unknown>).method = ['RHF', 'UHF', 'FCI', 'CASSCF(2,2)'];
    expect(validateDissociation(d).ok).toBe(true);
    (d.meta as Record<string, unknown>).method = [];
    expect(validateDissociation(d).ok).toBe(false);
  });
});

describe('validateTorsion / validateProfile', () => {
  it('accept contract-shaped objects', () => {
    expect(validateTorsion(tors()).ok).toBe(true);
    expect(validateProfile(prof()).ok).toBe(true);
  });
  it('reject missing or malformed fields', () => {
    const t = tors() as { points: Record<string, unknown>[] };
    delete t.points[1].relEnergy;
    const r = validateTorsion(t);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('points[1].relEnergy');
    const t2 = tors();
    t2.points[2].xyz = [['C', 0, 0, 0]];
    expect(validateTorsion(t2).ok).toBe(false); // atom count differs
    const t3 = tors();
    (t3.points[0] as { xyz: unknown }).xyz = [['C', 0, 'x', 0], ['H', 0, 0, 1]];
    expect(validateTorsion(t3).ok).toBe(false);
    expect(validateTorsion({ meta }).ok).toBe(false);
    const p = prof() as Record<string, unknown>;
    delete p.coordinate;
    expect(validateProfile(p).ok).toBe(false);
    const p2 = prof();
    delete (p2.points[0] as Record<string, unknown>).angle;
    expect(validateProfile(p2).ok).toBe(false);
    expect(validateProfile('nope').ok).toBe(false);
  });
});

describe('fetchValidated', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('returns validated data, and reports 404 and invalid JSON in readable form', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.endsWith('ok.json')) return new Response(JSON.stringify(tors()), { status: 200 });
      if (url.endsWith('bad.json')) return new Response(JSON.stringify({ meta }), { status: 200 });
      if (url.endsWith('html.json')) return new Response('<html>', { status: 200 });
      return new Response('', { status: 404, statusText: 'Not Found' });
    }));
    await expect(fetchValidated('ok.json', validateTorsion)).resolves.toHaveProperty('points');
    await expect(fetchValidated('bad.json', validateTorsion)).rejects.toThrow(/형식/);
    await expect(fetchValidated('html.json', validateTorsion)).rejects.toThrow(/JSON/);
    await expect(fetchValidated('missing.json', validateTorsion)).rejects.toThrow(/404/);
  });
});

describe('helpers', () => {
  it('xyzText', () => {
    const t = xyzText([['C', 0, 0, 0], ['H', 1, 2, 3]], 'c');
    expect(t.split('\n').slice(0, 4)).toEqual(['2', 'c', 'C 0.000000 0.000000 0.000000', 'H 1.000000 2.000000 3.000000']);
  });
  it('metaNumber / metaNumbersMatching', () => {
    expect(metaNumber(1.5)).toBe(1.5);
    expect(metaNumber({ R: 1.2 }, ['R'])).toBe(1.2);
    expect(metaNumber('x')).toBeNull();
    expect(metaNumbersMatching({ ...meta, barrierA: 3, barrierB: 'x', other: 2 }, 'barrier')).toEqual([{ key: 'barrierA', value: 3 }]);
  });
  it('angleDistance / nearestIndex', () => {
    expect(angleDistance(350, 0)).toBe(-10);
    expect(angleDistance(-180, 180)).toBeCloseTo(0, 12);
    expect(nearestIndex([-180, -60, 0, 60], 180, true)).toBe(0);
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
  });
  it('findExtrema on a periodic torsion scan', () => {
    const a = [-180, -120, -60, 0, 60, 120, 180];
    const e = [0, 3.5, 0.9, 5, 0.9, 3.5, 0];
    const ex = findExtrema(a, e, true);
    expect(ex.filter((x) => x.kind === 'min').map((x) => x.coord)).toEqual([-180, -60, 60]);
    expect(ex.filter((x) => x.kind === 'max').map((x) => x.coord)).toEqual([-120, 0, 120]);
    const ex2 = findExtrema([0, 1, 2, 3], [0, 2, 1, 3], false);
    expect(ex2.map((x) => `${x.kind}${x.coord}`)).toEqual(['min0', 'max1', 'min2', 'max3']);
  });
  it('interpAt', () => {
    expect(interpAt([0, 1, 2], [0, 10, 20], 1.5)).toBe(15);
    expect(interpAt([0, 1, 2], [0, 10, 20], -1)).toBe(0);
  });
  it('withSegments keeps the curve and adds vertical segments', () => {
    const xs = [0, 1, 2, 3];
    const out = withSegments(xs, [[0, 1, 4, 9]], [{ x: 1.5, y0: 0, y1: 10 }, { x: 2, y0: 3, y1: 4 }]);
    const [x, y, s1, s2] = out;
    expect(x).toEqual([0, 1, 1.5, 1.5, 2, 2, 2, 3]);
    expect(y[2]).toBeCloseTo(2.5, 12);
    expect(y[3]).toBeCloseTo(2.5, 12);
    expect(y[0]).toBe(0);
    expect(y[7]).toBe(9);
    expect(s1.filter((v) => v !== null)).toEqual([0, 10]);
    expect(s2.filter((v) => v !== null)).toEqual([3, 4]);
    expect(x.every((v, i) => i === 0 || v >= x[i - 1])).toBe(true);
  });
});

// The real files are produced by another work package; check each one that exists.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('real files in public/data (only those that exist)', () => {
  const cases: [string, (raw: unknown) => { ok: boolean; error?: string }][] = [
    ['h2_dissociation.json', validateDissociation],
    ['butane_torsion.json', validateTorsion],
    ['hcn_isomerization.json', validateProfile],
  ];
  for (const [file, validate] of cases) {
    const path = resolve(__dirname, '../public/data', file);
    it.skipIf(!existsSync(path))(`${file} satisfies the contract`, () => {
      const res = validate(JSON.parse(readFileSync(path, 'utf8')));
      expect(res.ok, res.ok ? '' : res.error).toBe(true);
    });
  }
});
