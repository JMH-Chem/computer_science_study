/**
 * Molecular point-group symmetry (WP-303): symmetry operations as 3x3 matrices acting on Cartesian
 * coordinates (all elements pass through the origin), tests of whether an operation maps a molecule onto
 * itself, group closure / conjugacy classes, the textbook point-group decision tree, and an interpolation
 * used to animate an operation.
 *
 * Conventions: matrices are row-major `number[9]`; a column vector r is mapped to M r.
 *   C_n^k  : proper rotation by 2*pi*k/n about the axis (right-hand rule).
 *   sigma  : reflection through the plane with the given normal, M = 1 - 2 n n^T.
 *   i      : inversion, M = -1.
 *   S_n^k  : (sigma_h)^k C_n^k, sigma_h being the plane perpendicular to the axis.
 * A small section at the end ("vibrational modes") holds helpers used by the normal-mode viewer to describe
 * a displacement pattern in terms of bond-stretch and angle-bend internal coordinates.
 */
import { convertEnergy } from '../units';

export type Vec3 = [number, number, number];
/** Row-major 3x3 matrix. */
export type Mat3 = number[];

export interface Atom {
  el: string;
  x: number;
  y: number;
  z: number;
}

export type SymOpKind = 'E' | 'C' | 'sigma' | 'i' | 'S';

export interface SymOp {
  kind: SymOpKind;
  /** Rotation axis (C, S) or plane normal (sigma), unit length. Absent for E and i. */
  axis?: Vec3;
  /** Order n of C_n / S_n. */
  n?: number;
  /** Power k of C_n^k / S_n^k. */
  k?: number;
  /** Display label, e.g. "C₆⁵", "σ_v(xz)". */
  label: string;
  matrix: Mat3;
}

// ---------------------------------------------------------------- vector / matrix helpers

export function normalize(v: Vec3): Vec3 {
  const r = Math.hypot(v[0], v[1], v[2]);
  if (r === 0) throw new RangeError('zero vector');
  return [v[0] / r, v[1] / r, v[2] / r];
}
export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function identityMatrix(): Mat3 {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

export function matMul(a: Mat3, b: Mat3): Mat3 {
  const out = new Array<number>(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) out[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
  return out;
}

export function transpose(a: Mat3): Mat3 {
  return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
}

export function det3(a: Mat3): number {
  return a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
}

export function matVec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

export function matricesEqual(a: Mat3, b: Mat3, tol = 1e-9): boolean {
  for (let i = 0; i < 9; i++) if (Math.abs(a[i] - b[i]) > tol) return false;
  return true;
}

/** Rotation by `angle` (rad) about the unit axis `u` (Rodrigues formula). */
export function rotationMatrix(axis: Vec3, angle: number): Mat3 {
  const [x, y, z] = normalize(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

/** Reflection through the plane (containing the origin) with unit normal `normal`. */
export function reflectionMatrix(normal: Vec3): Mat3 {
  const [x, y, z] = normalize(normal);
  return [1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * x * y, 1 - 2 * y * y, -2 * y * z, -2 * x * z, -2 * y * z, 1 - 2 * z * z];
}

// ---------------------------------------------------------------- operation constructors

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const sup = (k: number) => String(k).split('').map((c) => SUP[c] ?? c).join('');
const sub = (k: number) => String(k).split('').map((c) => SUB[c] ?? c).join('');

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function opIdentity(): SymOp {
  return { kind: 'E', label: 'E', matrix: identityMatrix() };
}

export function opInversion(): SymOp {
  return { kind: 'i', label: 'i', matrix: [-1, 0, 0, 0, -1, 0, 0, 0, -1] };
}

/** C_n^k about `axis`. `tag` is appended to the label (e.g. "′", "(z)"). */
export function opRotation(axis: Vec3, n: number, k = 1, tag = ''): SymOp {
  if (!Number.isInteger(n) || n < 2) throw new RangeError(`rotation order must be an integer >= 2, got ${n}`);
  const u = normalize(axis);
  return {
    kind: 'C',
    axis: u,
    n,
    k,
    label: `C${sub(n)}${k === 1 ? '' : sup(k)}${tag}`,
    matrix: rotationMatrix(u, (2 * Math.PI * k) / n),
  };
}

/** Reflection through the plane with normal `normal`; `label` like "σ_v(xz)". */
export function opReflection(normal: Vec3, label = 'σ'): SymOp {
  const u = normalize(normal);
  return { kind: 'sigma', axis: u, label, matrix: reflectionMatrix(u) };
}

/** Improper rotation S_n^k = (sigma_h)^k C_n^k about `axis`. */
export function opImproper(axis: Vec3, n: number, k = 1, tag = ''): SymOp {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`S_n order must be a positive integer, got ${n}`);
  const u = normalize(axis);
  let m = rotationMatrix(u, (2 * Math.PI * k) / n);
  if (k % 2 !== 0) m = matMul(reflectionMatrix(u), m);
  return { kind: 'S', axis: u, n, k, label: `S${sub(n)}${k === 1 ? '' : sup(k)}${tag}`, matrix: m };
}

// ---------------------------------------------------------------- acting on molecules

export function applyMatrix(m: Mat3, atoms: readonly Atom[]): Atom[] {
  return atoms.map((a) => {
    const [x, y, z] = matVec(m, [a.x, a.y, a.z]);
    return { el: a.el, x, y, z };
  });
}

export function applyOp(op: SymOp, atoms: readonly Atom[]): Atom[] {
  return applyMatrix(op.matrix, atoms);
}

/**
 * Where each atom goes: perm[i] = j means op maps atom i onto the position of atom j (same element, within
 * `tol` Å). Returns null if some image matches no atom or the matching is not one-to-one.
 */
export function atomPermutation(op: SymOp | Mat3, atoms: readonly Atom[], tol = 1e-6): number[] | null {
  const m = Array.isArray(op) ? op : op.matrix;
  const moved = applyMatrix(m, atoms);
  const used = new Array<boolean>(atoms.length).fill(false);
  const perm: number[] = [];
  for (const a of moved) {
    let best = -1;
    let bestD = tol;
    atoms.forEach((b, j) => {
      if (used[j] || b.el !== a.el) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d <= bestD) {
        bestD = d;
        best = j;
      }
    });
    if (best < 0) return null;
    used[best] = true;
    perm.push(best);
  }
  return perm;
}

/**
 * For each site of the reference structure, the index of the atom in `current` that occupies it
 * (same element, within `tol`), or -1 if the site is empty.
 */
export function siteOccupancy(current: readonly Atom[], sites: readonly Atom[], tol = 1e-6): number[] {
  return sites.map((s) =>
    current.findIndex((p) => p.el === s.el && Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) <= tol),
  );
}

/** True when the operation maps the set of atoms (element by element) onto itself. */
export function isSymmetryOp(op: SymOp | Mat3, atoms: readonly Atom[], tol = 1e-6): boolean {
  return atomPermutation(op, atoms, tol) !== null;
}

/** True when M is orthogonal (M^T M = 1) with det = +1 (proper) or -1 (improper). */
export function isOrthogonal(m: Mat3, tol = 1e-12): boolean {
  return matricesEqual(matMul(transpose(m), m), identityMatrix(), tol) && Math.abs(Math.abs(det3(m)) - 1) < tol;
}

// ---------------------------------------------------------------- group structure

/** Index of the matrix in `ops` equal to `m`, or -1. */
export function findOp(ops: readonly SymOp[], m: Mat3, tol = 1e-9): number {
  return ops.findIndex((o) => matricesEqual(o.matrix, m, tol));
}

/** True when every pairwise product lies in the set (finite set of invertible matrices closed under products is a group). */
export function isClosedUnderProduct(ops: readonly SymOp[], tol = 1e-9): boolean {
  for (const a of ops) for (const b of ops) if (findOp(ops, matMul(a.matrix, b.matrix), tol) < 0) return false;
  return true;
}

/** True when no two operations have the same matrix. */
export function allDistinct(ops: readonly SymOp[], tol = 1e-9): boolean {
  for (let i = 0; i < ops.length; i++)
    for (let j = i + 1; j < ops.length; j++) if (matricesEqual(ops[i].matrix, ops[j].matrix, tol)) return false;
  return true;
}

/** Conjugacy classes {g x g^-1}; returns lists of indices into `ops`. Assumes `ops` is a group. */
export function conjugacyClasses(ops: readonly SymOp[], tol = 1e-9): number[][] {
  const seen = new Array<boolean>(ops.length).fill(false);
  const classes: number[][] = [];
  for (let i = 0; i < ops.length; i++) {
    if (seen[i]) continue;
    const cls = new Set<number>();
    for (const g of ops) {
      const conj = matMul(matMul(g.matrix, ops[i].matrix), transpose(g.matrix)); // g^-1 = g^T for orthogonal g
      const j = findOp(ops, conj, tol);
      if (j >= 0) cls.add(j);
    }
    for (const j of cls) seen[j] = true;
    classes.push([...cls].sort((a, b) => a - b));
  }
  return classes;
}

// ---------------------------------------------------------------- symmetry elements

export type ElementKind = 'C' | 'S' | 'sigma' | 'i';

/**
 * A symmetry element as listed in a textbook: an axis, plane or centre plus the operations it generates.
 * Operations are listed explicitly (`powers`) so that every operation of the group appears exactly once.
 */
export interface SymElement {
  id: string;
  kind: ElementKind;
  /** Axis direction (C, S) or plane normal (sigma). */
  dir?: Vec3;
  /** Order for C_n / S_n. */
  n?: number;
  /** Powers k of the generated operations C_n^k or S_n^k. Default for C: 1..n-1; for S: [1]. */
  powers?: number[];
  /** Label of the element, e.g. "C₆", "σ_v", "C₂′". */
  label: string;
  /** Sub-type used in the summary: "h", "v", "d" for planes; "′"/"″" for secondary C2 axes. */
  sub?: string;
  /** Marks the principal axis. */
  principal?: boolean;
  /** A label suffix for each generated operation (e.g. "(z)", "(xz)"). */
  tag?: string;
  /** Representative operation only (infinite groups): the rotation angle in degrees used for C∞ / S∞. */
  representativeAngleDeg?: number;
}

export function elementOperations(el: SymElement): SymOp[] {
  const tag = el.tag ?? '';
  switch (el.kind) {
    case 'i':
      return [opInversion()];
    case 'sigma':
      return [opReflection(el.dir as Vec3, el.label + tag)];
    case 'C': {
      if (el.representativeAngleDeg !== undefined) {
        const u = normalize(el.dir as Vec3);
        return [
          {
            kind: 'C',
            axis: u,
            label: `C∞(${el.representativeAngleDeg}°)`,
            matrix: rotationMatrix(u, (el.representativeAngleDeg * Math.PI) / 180),
          },
        ];
      }
      const n = el.n as number;
      const ks = el.powers ?? Array.from({ length: n - 1 }, (_, i) => i + 1);
      return ks.map((k) => {
        const op = opRotation(el.dir as Vec3, n, k, tag);
        const g = gcd(n, k);
        if (g > 1) op.label += ` (=C${sub(n / g)}${k / g === 1 ? '' : sup(k / g)})`;
        return op;
      });
    }
    case 'S': {
      if (el.representativeAngleDeg !== undefined) {
        const u = normalize(el.dir as Vec3);
        return [
          {
            kind: 'S',
            axis: u,
            label: `S∞(${el.representativeAngleDeg}°)`,
            matrix: matMul(reflectionMatrix(u), rotationMatrix(u, (el.representativeAngleDeg * Math.PI) / 180)),
          },
        ];
      }
      const ks = el.powers ?? [1];
      return ks.map((k) => opImproper(el.dir as Vec3, el.n as number, k, tag));
    }
  }
}

/** E followed by every operation generated by the elements, in list order. */
export function groupOperations(elements: readonly SymElement[]): SymOp[] {
  return [opIdentity(), ...elements.flatMap(elementOperations)];
}

// ---------------------------------------------------------------- point-group decision tree

export interface DecisionStep {
  question: string;
  answer: boolean;
  note?: string;
}

export interface Classification {
  group: string;
  steps: DecisionStep[];
}

const parallel = (a: Vec3, b: Vec3) => Math.abs(Math.abs(dot(normalize(a), normalize(b))) - 1) < 1e-6;
const perpendicular = (a: Vec3, b: Vec3) => Math.abs(dot(normalize(a), normalize(b))) < 1e-6;

/**
 * Follow the standard flow chart (linear? → several high-order axes? → C_n? → n C2 ⟂ C_n? → σ_h? → n σ_v/σ_d?
 * → S_2n?) using only the listed symmetry elements. Group names are written with plain characters
 * ("D6h", "C3v", "Td", "D∞h").
 */
export function classifyPointGroup(elements: readonly SymElement[], linear = false): Classification {
  const steps: DecisionStep[] = [];
  const hasI = elements.some((e) => e.kind === 'i');
  steps.push({ question: '선형 분자인가?', answer: linear });
  if (linear) {
    steps.push({ question: '반전 중심 i가 있는가?', answer: hasI });
    return { group: hasI ? 'D∞h' : 'C∞v', steps };
  }
  const rot = elements.filter((e) => e.kind === 'C' && e.n !== undefined);
  const highAxes = rot.filter((e) => (e.n as number) >= 3);
  const multipleHigh = highAxes.length >= 2;
  steps.push({ question: '차수 3 이상의 회전축이 둘 이상 있는가(고대칭)?', answer: multipleHigh });
  if (multipleHigh) {
    const maxN = Math.max(...highAxes.map((e) => e.n as number));
    if (maxN >= 5) return { group: hasI ? 'Ih' : 'I', steps: [...steps, { question: 'C₅ 축이 있는가?', answer: true }] };
    steps.push({ question: 'C₅ 축이 있는가?', answer: false });
    const hasC4 = maxN === 4;
    steps.push({ question: 'C₄ 축이 있는가?', answer: hasC4 });
    if (hasC4) {
      steps.push({ question: '반전 중심 i가 있는가?', answer: hasI });
      return { group: hasI ? 'Oh' : 'O', steps };
    }
    steps.push({ question: '반전 중심 i가 있는가?', answer: hasI });
    if (hasI) return { group: 'Th', steps };
    const hasSigma = elements.some((e) => e.kind === 'sigma');
    steps.push({ question: '거울면(σ_d)이 있는가?', answer: hasSigma });
    return { group: hasSigma ? 'Td' : 'T', steps };
  }
  steps.push({ question: '회전축 Cₙ(n ≥ 2)이 있는가?', answer: rot.length > 0 });
  if (rot.length === 0) {
    const hasSigma = elements.some((e) => e.kind === 'sigma');
    steps.push({ question: '거울면 σ가 있는가?', answer: hasSigma });
    if (hasSigma) return { group: 'Cs', steps };
    steps.push({ question: '반전 중심 i가 있는가?', answer: hasI });
    return { group: hasI ? 'Ci' : 'C1', steps };
  }
  const principal = rot.find((e) => e.principal) ?? rot.reduce((a, b) => ((b.n as number) > (a.n as number) ? b : a));
  const n = principal.n as number;
  const pd = principal.dir as Vec3;
  const perpC2 = rot.filter((e) => e.n === 2 && e !== principal && perpendicular(e.dir as Vec3, pd)).length;
  const sigmaH = elements.some((e) => e.kind === 'sigma' && parallel(e.dir as Vec3, pd));
  const sigmaV = elements.filter((e) => e.kind === 'sigma' && perpendicular(e.dir as Vec3, pd)).length;
  const s2n = elements.some((e) => e.kind === 'S' && e.n === 2 * n && parallel(e.dir as Vec3, pd));
  const nStr = String(n);
  steps.push({ question: `주축 C${sub(n)}에 수직인 C₂ 축이 ${n}개 있는가?`, answer: perpC2 === n });
  steps.push({ question: '주축에 수직인 거울면 σ_h가 있는가?', answer: sigmaH });
  if (perpC2 === n) {
    if (sigmaH) return { group: `D${nStr}h`, steps };
    steps.push({ question: `주축을 포함하는 거울면 σ_d가 ${n}개 있는가?`, answer: sigmaV === n });
    return { group: sigmaV === n ? `D${nStr}d` : `D${nStr}`, steps };
  }
  if (sigmaH) return { group: `C${nStr}h`, steps };
  steps.push({ question: `주축을 포함하는 거울면 σ_v가 ${n}개 있는가?`, answer: sigmaV === n });
  if (sigmaV === n) return { group: `C${nStr}v`, steps };
  steps.push({ question: `주축과 같은 방향의 S${sub(2 * n)} 축이 있는가?`, answer: s2n });
  return { group: s2n ? `S${2 * n}` : `C${nStr}`, steps };
}

// ---------------------------------------------------------------- animation

/**
 * Positions part-way through an operation, t in [0, 1]. Rotations turn continuously by t * angle (atoms
 * keep their distance from the axis); reflections and inversion move each atom on a straight line to its
 * image; S_n first rotates (t in [0, 1/2]) and then reflects (t in [1/2, 1]). t = 0 gives the input,
 * t = 1 gives applyOp(op, atoms).
 */
export function interpolateOp(op: SymOp, atoms: readonly Atom[], t: number): Atom[] {
  const s = Math.min(1, Math.max(0, t));
  const lerp = (target: Mat3, f: number) =>
    atoms.map((a) => {
      const [x, y, z] = matVec(target, [a.x, a.y, a.z]);
      return { el: a.el, x: a.x + f * (x - a.x), y: a.y + f * (y - a.y), z: a.z + f * (z - a.z) };
    });
  if (op.kind === 'E') return atoms.map((a) => ({ ...a }));
  if (op.kind === 'sigma' || op.kind === 'i') return lerp(op.matrix, s);
  const axis = op.axis as Vec3;
  const angle = rotationAngle(op);
  if (op.kind === 'C') return applyMatrix(rotationMatrix(axis, s * angle), atoms);
  // S: rotate, then reflect (only if the power is odd; even powers are pure rotations).
  const reflects = det3(op.matrix) < 0;
  if (!reflects) return applyMatrix(rotationMatrix(axis, s * angle), atoms);
  if (s <= 0.5) return applyMatrix(rotationMatrix(axis, 2 * s * angle), atoms);
  const rotated = applyMatrix(rotationMatrix(axis, angle), atoms);
  return interpolateOp(opReflection(axis), rotated, 2 * s - 1);
}

/** Rotation angle (rad) used to animate a C or S operation. */
export function rotationAngle(op: SymOp): number {
  if (op.n !== undefined && op.k !== undefined) return (2 * Math.PI * op.k) / op.n;
  // Representative C∞ / S∞: recover the angle from the trace of the proper part.
  const proper = det3(op.matrix) < 0 ? matMul(reflectionMatrix(op.axis as Vec3), op.matrix) : op.matrix;
  return Math.acos(Math.max(-1, Math.min(1, (proper[0] + proper[4] + proper[8] - 1) / 2)));
}

// ---------------------------------------------------------------- vibrational modes

export type TriatomicModeKind = 'bend' | 'sym-stretch' | 'asym-stretch';

export interface TriatomicInternal {
  /** Central atom index and the two terminal atom indices. */
  center: number;
  ends: [number, number];
  /** First-order changes of the two bond lengths (Å per unit displacement amplitude). */
  dr: [number, number];
  /** First-order change of the bond angle (rad per unit displacement amplitude). */
  dtheta: number;
}

/**
 * Project a Cartesian displacement pattern of a bent/linear triatomic onto the internal coordinates
 * (r1, r2, theta) to first order. The central atom is the one closest to the other two (sum of distances).
 */
export function triatomicInternal(atoms: readonly Atom[], disp: readonly Vec3[]): TriatomicInternal | null {
  if (atoms.length !== 3 || disp.length !== 3) return null;
  const p = atoms.map((a): Vec3 => [a.x, a.y, a.z]);
  const dist = (i: number, j: number) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]);
  let center = 0;
  let best = Infinity;
  for (let c = 0; c < 3; c++) {
    const others = [0, 1, 2].filter((j) => j !== c);
    const s = dist(c, others[0]) + dist(c, others[1]);
    if (s < best) {
      best = s;
      center = c;
    }
  }
  const [a, b] = [0, 1, 2].filter((j) => j !== center) as [number, number];
  const unit = (i: number): Vec3 => normalize([p[i][0] - p[center][0], p[i][1] - p[center][1], p[i][2] - p[center][2]]);
  const ea = unit(a);
  const eb = unit(b);
  const rel = (i: number): Vec3 => [disp[i][0] - disp[center][0], disp[i][1] - disp[center][1], disp[i][2] - disp[center][2]];
  const ua = rel(a);
  const ub = rel(b);
  const dra = dot(ua, ea);
  const drb = dot(ub, eb);
  // d(theta) = -(1/sin theta) d(cos theta); d(cos theta) = (u_a.e_b - (e_a.e_b) u_a.e_a)/r_a + (same for b)
  const cosT = dot(ea, eb);
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const dcos = (dot(ua, eb) - cosT * dra) / dist(center, a) + (dot(ub, ea) - cosT * drb) / dist(center, b);
  const dtheta = sinT > 1e-8 ? -dcos / sinT : 0;
  return { center, ends: [a, b], dr: [dra, drb], dtheta };
}

/**
 * Describe a triatomic mode: bend when the angle change (as arc length, r̄·|Δθ|) exceeds the bond-length
 * changes; otherwise a symmetric (same sign) or antisymmetric (opposite sign) stretch.
 */
export function classifyTriatomicMode(atoms: readonly Atom[], disp: readonly Vec3[]): TriatomicModeKind | null {
  const q = triatomicInternal(atoms, disp);
  if (!q) return null;
  const p = atoms.map((a): Vec3 => [a.x, a.y, a.z]);
  const r = (i: number) =>
    Math.hypot(p[i][0] - p[q.center][0], p[i][1] - p[q.center][1], p[i][2] - p[q.center][2]);
  const rBar = (r(q.ends[0]) + r(q.ends[1])) / 2;
  const stretch = Math.abs(q.dr[0]) + Math.abs(q.dr[1]);
  const bend = rBar * Math.abs(q.dtheta);
  if (bend > stretch) return 'bend';
  return q.dr[0] * q.dr[1] > 0 ? 'sym-stretch' : 'asym-stretch';
}

/** Harmonic quantum hbar*omega of a mode given as a wavenumber (cm⁻¹), in kcal/mol (via src/lib/units.ts). */
export function quantumKcalPerMol(wavenumber: number): number {
  return convertEnergy(wavenumber, 'cm-1', 'kcal/mol');
}

/**
 * Harmonic zero-point energy (1/2) sum hbar*omega_k in kcal/mol. Imaginary modes (given as negative
 * wavenumbers) are not vibrations and are skipped.
 */
export function zeroPointEnergyKcalPerMol(wavenumbers: readonly number[]): number {
  return quantumKcalPerMol(0.5 * wavenumbers.filter((w) => w > 0).reduce((a, b) => a + b, 0));
}

/** Atoms displaced along a mode: r_i + amplitude * sin(phase) * d_i (amplitude in Å, |d|max = 1). */
export function displacedAtoms(atoms: readonly Atom[], disp: readonly Vec3[], amplitude: number, phase: number): Atom[] {
  const f = amplitude * Math.sin(phase);
  return atoms.map((a, i) => ({ el: a.el, x: a.x + f * disp[i][0], y: a.y + f * disp[i][1], z: a.z + f * disp[i][2] }));
}
