/**
 * Loading and validating the precomputed JSON files under public/data (WP-302b).
 * Formats follow the "M3 data contract" in docs/work-orders.md section 8.
 * The validators and helpers are pure; only fetchJson / useJsonData touch the network.
 */
import { useCallback, useEffect, useState } from 'react';
import { withBase } from './paths';

// ---------------------------------------------------------------------------
// Types

export interface DataMeta {
  /** A name, or a list of names when one file holds several methods. */
  method: string | string[];
  basis: string;
  program: string;
  script?: string;
  units?: unknown;
  /** Any further fields (cfPoint, antiGaucheGap, ts, ...) are kept as they are. */
  [key: string]: unknown;
}

export type XyzAtom = [string, number, number, number];

export interface DissociationData {
  meta: DataMeta;
  /** Bond length in angstrom. */
  R: number[];
  /** Energies in hartree, one array per method, same length as R. */
  curves: Record<string, number[]>;
  uhfS2: number[];
  /** 2 E(H) in hartree, same basis. */
  atomLimit: number;
}

export interface TorsionPoint {
  dihedral: number;
  energy: number;
  relEnergy: number;
  xyz: XyzAtom[];
}
export interface TorsionData {
  meta: DataMeta;
  points: TorsionPoint[];
}

export interface ProfilePoint {
  angle: number;
  energy: number;
  relEnergy: number;
  xyz: XyzAtom[];
}
export interface ProfileData {
  meta: DataMeta;
  coordinate: { name: string; unit: string };
  points: ProfilePoint[];
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export const DISSOCIATION_CURVES = ['RHF', 'UHF', 'FCI', 'CASSCF(2,2)'] as const;

// ---------------------------------------------------------------------------
// Validation

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function numArray(v: unknown, where: string, errors: string[], minLen = 2): number[] | null {
  if (!Array.isArray(v)) {
    errors.push(`${where}이(가) 배열이 아닙니다.`);
    return null;
  }
  if (v.length < minLen) errors.push(`${where}의 길이가 ${v.length}입니다(최소 ${minLen} 필요).`);
  const bad = v.findIndex((x) => !isNum(x));
  if (bad >= 0) {
    errors.push(`${where}[${bad}]이(가) 유한한 숫자가 아닙니다.`);
    return null;
  }
  return v as number[];
}

function checkMeta(v: unknown, errors: string[]): DataMeta | null {
  if (!isObj(v)) {
    errors.push('meta 필드가 없습니다.');
    return null;
  }
  const nonEmpty = (x: unknown) => typeof x === 'string' && x.trim() !== '';
  if (!(nonEmpty(v.method) || (Array.isArray(v.method) && v.method.length > 0 && v.method.every(nonEmpty)))) {
    errors.push('meta.method이(가) 없거나 문자열(또는 문자열 배열)이 아닙니다.');
  }
  for (const k of ['basis', 'program'] as const) {
    if (!nonEmpty(v[k])) errors.push(`meta.${k}이(가) 없거나 문자열이 아닙니다.`);
  }
  return v as DataMeta;
}

function checkXyz(v: unknown, where: string, errors: string[]): XyzAtom[] | null {
  if (!Array.isArray(v) || v.length === 0) {
    errors.push(`${where}.xyz가 비어 있거나 배열이 아닙니다.`);
    return null;
  }
  for (let i = 0; i < v.length; i++) {
    const a = v[i];
    if (!Array.isArray(a) || a.length < 4 || typeof a[0] !== 'string' || !isNum(a[1]) || !isNum(a[2]) || !isNum(a[3])) {
      errors.push(`${where}.xyz[${i}]이(가) [원소, x, y, z] 형식이 아닙니다.`);
      return null;
    }
  }
  return v as XyzAtom[];
}

function finish<T>(errors: string[], build: () => T, label: string): ValidationResult<T> {
  if (errors.length > 0) {
    const shown = errors.slice(0, 5).join(' ');
    return { ok: false, error: `${label} 형식이 올바르지 않습니다. ${shown}${errors.length > 5 ? ` (외 ${errors.length - 5}건)` : ''}` };
  }
  return { ok: true, value: build() };
}

/** h2_dissociation.json: { meta, R, curves: {RHF, UHF, FCI, "CASSCF(2,2)"}, uhfS2, atomLimit }. */
export function validateDissociation(raw: unknown): ValidationResult<DissociationData> {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, error: 'h2_dissociation 형식이 올바르지 않습니다. 최상위가 객체가 아닙니다.' };
  checkMeta(raw.meta, errors);
  const R = numArray(raw.R, 'R', errors);
  const curves: Record<string, number[]> = {};
  if (!isObj(raw.curves)) errors.push('curves 필드가 없습니다.');
  else {
    for (const name of DISSOCIATION_CURVES) {
      const c = numArray(raw.curves[name], `curves["${name}"]`, errors);
      if (c) {
        curves[name] = c;
        if (R && c.length !== R.length) errors.push(`curves["${name}"]의 길이(${c.length})가 R의 길이(${R.length})와 다릅니다.`);
      }
    }
  }
  const s2 = numArray(raw.uhfS2, 'uhfS2', errors);
  if (s2 && R && s2.length !== R.length) errors.push(`uhfS2의 길이(${s2.length})가 R의 길이(${R.length})와 다릅니다.`);
  if (!isNum(raw.atomLimit)) errors.push('atomLimit이 숫자가 아닙니다.');
  if (R && R.some((x, i) => i > 0 && x <= R[i - 1])) errors.push('R이 증가하는 순서가 아닙니다.');
  return finish(errors, () => raw as unknown as DissociationData, 'h2_dissociation');
}

function validatePoints<P extends { xyz: XyzAtom[] }>(
  raw: unknown,
  coordKey: string,
  errors: string[],
): P[] | null {
  if (!Array.isArray(raw) || raw.length < 2) {
    errors.push(`points가 배열이 아니거나 길이가 2 미만입니다.`);
    return null;
  }
  let nAtoms = -1;
  raw.forEach((p, i) => {
    if (!isObj(p)) {
      errors.push(`points[${i}]이(가) 객체가 아닙니다.`);
      return;
    }
    for (const k of [coordKey, 'energy', 'relEnergy']) {
      if (!isNum(p[k])) errors.push(`points[${i}].${k}이(가) 숫자가 아닙니다.`);
    }
    const xyz = checkXyz(p.xyz, `points[${i}]`, errors);
    if (xyz) {
      if (nAtoms < 0) nAtoms = xyz.length;
      else if (xyz.length !== nAtoms) errors.push(`points[${i}].xyz의 원자 수(${xyz.length})가 첫 점(${nAtoms})과 다릅니다.`);
    }
  });
  return raw as P[];
}

/** butane_torsion.json: { meta, points: [{ dihedral, energy, relEnergy, xyz }] }. */
export function validateTorsion(raw: unknown): ValidationResult<TorsionData> {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, error: 'butane_torsion 형식이 올바르지 않습니다. 최상위가 객체가 아닙니다.' };
  checkMeta(raw.meta, errors);
  validatePoints<TorsionPoint>(raw.points, 'dihedral', errors);
  return finish(errors, () => raw as unknown as TorsionData, 'butane_torsion');
}

/** hcn_isomerization.json (and any file of the same shape): { meta, coordinate, points: [{ angle, energy, relEnergy, xyz }] }. */
export function validateProfile(raw: unknown): ValidationResult<ProfileData> {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, error: '반응 프로필 형식이 올바르지 않습니다. 최상위가 객체가 아닙니다.' };
  checkMeta(raw.meta, errors);
  if (!isObj(raw.coordinate) || typeof raw.coordinate.name !== 'string' || typeof raw.coordinate.unit !== 'string') {
    errors.push('coordinate가 { name, unit } 형식이 아닙니다.');
  }
  validatePoints<ProfilePoint>(raw.points, 'angle', errors);
  return finish(errors, () => raw as unknown as ProfileData, '반응 프로필');
}

// ---------------------------------------------------------------------------
// Fetching

const jsonCache = new Map<string, Promise<unknown>>();

/** Fetch a JSON file under public/data (path like "h2_dissociation.json"). Cached on success only. */
export function fetchJson(path: string): Promise<unknown> {
  const url = withBase(`/data/${path.replace(/^\/+/, '')}`);
  let p = jsonCache.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText || ''} (${url})`.trim());
      try {
        return await r.json();
      } catch {
        throw new Error(`JSON으로 읽을 수 없는 파일입니다 (${url})`);
      }
    });
    p.catch(() => jsonCache.delete(url));
    jsonCache.set(url, p);
  }
  return p;
}

/** Fetch and validate; rejects with a human-readable Error. */
export async function fetchValidated<T>(path: string, validate: (raw: unknown) => ValidationResult<T>): Promise<T> {
  const raw = await fetchJson(path);
  const res = validate(raw);
  if (!res.ok) throw new Error(`${res.error} (${path})`);
  return res.value;
}

export interface JsonState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** React hook: load + validate a data file. `validate` must be a stable (module-level) function. */
export function useJsonData<T>(path: string, validate: (raw: unknown) => ValidationResult<T>): JsonState<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState({ data: null, error: null, loading: true });
    fetchValidated(path, validate)
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((e) => !cancelled && setState({ data: null, error: e instanceof Error ? e.message : String(e), loading: false }));
    return () => {
      cancelled = true;
    };
  }, [path, validate, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

// ---------------------------------------------------------------------------
// Helpers on validated data

/** Method name(s) of a meta block as one display string. */
export function methodLabel(meta: DataMeta): string {
  return Array.isArray(meta.method) ? meta.method.join(', ') : meta.method;
}

/** One xyz frame as text for 3Dmol. */
export function xyzText(atoms: readonly XyzAtom[], comment = ''): string {
  const lines = atoms.map(([el, x, y, z]) => `${el} ${x.toFixed(6)} ${y.toFixed(6)} ${z.toFixed(6)}`);
  return `${atoms.length}\n${comment}\n${lines.join('\n')}\n`;
}

/** Read a number from a meta value that is either a number or an object holding it under one of `fields`. */
export function metaNumber(v: unknown, fields: readonly string[] = []): number | null {
  if (isNum(v)) return v;
  if (isObj(v)) for (const f of fields) if (isNum(v[f])) return v[f] as number;
  return null;
}

/** Numeric meta entries whose key contains `word` (case-insensitive), e.g. every "barrier*" value. */
export function metaNumbersMatching(meta: DataMeta, word: string): { key: string; value: number }[] {
  const w = word.toLowerCase();
  const out: { key: string; value: number }[] = [];
  for (const [key, v] of Object.entries(meta)) if (key.toLowerCase().includes(w) && isNum(v)) out.push({ key, value: v });
  return out;
}

export interface Extremum {
  index: number;
  coord: number;
  rel: number;
  kind: 'min' | 'max';
}

/**
 * Local minima and maxima of relEnergy along the scan. If the scan covers a full turn (360 degrees, the last
 * point equal to the first one modulo 360), the ends are joined periodically.
 */
export function findExtrema(coords: readonly number[], rel: readonly number[], periodic = false): Extremum[] {
  let n = coords.length;
  if (periodic && n > 2 && Math.abs(Math.abs(coords[n - 1] - coords[0]) - 360) < 1e-6) n -= 1;
  const out: Extremum[] = [];
  for (let i = 0; i < n; i++) {
    const prev = periodic ? rel[(i - 1 + n) % n] : i > 0 ? rel[i - 1] : undefined;
    const next = periodic ? rel[(i + 1) % n] : i < n - 1 ? rel[i + 1] : undefined;
    const e = rel[i];
    const lo = (prev === undefined || e < prev) && (next === undefined || e <= next);
    const hi = (prev === undefined || e > prev) && (next === undefined || e >= next);
    if (lo && !hi) out.push({ index: i, coord: coords[i], rel: e, kind: 'min' });
    else if (hi && !lo) out.push({ index: i, coord: coords[i], rel: e, kind: 'max' });
  }
  return out;
}

/** Signed angle difference to the nearest equivalent of `target` (degrees), in (-180, 180]. */
export function angleDistance(a: number, target: number): number {
  let d = (a - target) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Index of the point whose coordinate is nearest to `target` (angles compared modulo 360 when `periodic`). */
export function nearestIndex(coords: readonly number[], target: number, periodic = false): number {
  let best = 0;
  let bd = Infinity;
  coords.forEach((c, i) => {
    const d = Math.abs(periodic ? angleDistance(c, target) : c - target);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Linear interpolation of a y value at x from sorted samples (clamped to the ends). */
export function interpAt(xs: readonly number[], ys: readonly number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let hi = 1;
  while (xs[hi] < x) hi++;
  const t = (x - xs[hi - 1]) / (xs[hi] - xs[hi - 1]);
  return ys[hi - 1] + t * (ys[hi] - ys[hi - 1]);
}

export interface ChartSegment {
  x: number;
  y0: number;
  y1: number;
}

/**
 * Build uPlot data with extra vertical segments. uPlot draws only lines between consecutive points, so a vertical
 * guide or a point marker is a series that is non-null at two duplicated x values. The original columns are
 * linearly interpolated at the inserted x values, so their curves are unchanged.
 * Returns [x, ...cols, ...segmentCols].
 */
export function withSegments(xs: readonly number[], cols: readonly (readonly (number | null)[])[], segments: readonly ChartSegment[]): number[][] {
  const order = segments.map((s, i) => ({ s, i })).sort((a, b) => a.s.x - b.s.x);
  const newX: number[] = [];
  const src: { j: number; seg: number; first: boolean }[] = []; // original index (or -1) and segment slot
  let k = 0;
  const pushOriginal = (j: number) => {
    newX.push(xs[j]);
    src.push({ j, seg: -1, first: false });
  };
  for (let j = 0; j < xs.length; j++) {
    while (k < order.length && order[k].s.x <= xs[j]) {
      if (j === 0 || order[k].s.x > xs[j - 1]) {
        newX.push(order[k].s.x, order[k].s.x);
        src.push({ j: -1, seg: order[k].i, first: true }, { j: -1, seg: order[k].i, first: false });
      }
      k++;
    }
    pushOriginal(j);
  }
  while (k < order.length) {
    newX.push(order[k].s.x, order[k].s.x);
    src.push({ j: -1, seg: order[k].i, first: true }, { j: -1, seg: order[k].i, first: false });
    k++;
  }
  const lerpCol = (col: readonly (number | null)[], x: number): number | null => {
    // nearest originals around x
    let hi = 0;
    while (hi < xs.length && xs[hi] < x) hi++;
    if (hi === 0) return col[0] ?? null;
    if (hi >= xs.length) return col[xs.length - 1] ?? null;
    const a = col[hi - 1];
    const b = col[hi];
    if (a === null || b === null || a === undefined || b === undefined) return null;
    const t = (x - xs[hi - 1]) / (xs[hi] - xs[hi - 1]);
    return a + t * (b - a);
  };
  const outCols = cols.map((col) => newX.map((x, p) => (src[p].j >= 0 ? (col[src[p].j] ?? null) : lerpCol(col, x))));
  const segCols = segments.map((s, i) => newX.map((_x, p) => (src[p].seg === i ? (src[p].first ? s.y0 : s.y1) : null)));
  return [newX, ...outCols, ...segCols] as unknown as number[][];
}
