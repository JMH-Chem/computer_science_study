/**
 * Molecules for the symmetry viewer (WP-303). Coordinates are idealized display geometries generated in
 * code (Å): bond lengths and angles are round numbers chosen only so the picture looks like the molecule.
 * They are NOT literature values; only their symmetry is exact. Every molecule is placed so that all of
 * its symmetry elements pass through the origin, with the principal axis along z.
 *
 * Each molecule lists its symmetry elements explicitly (kind, direction, order and the powers of the
 * operations each element contributes) so that E plus the generated operations is the whole point group
 * with every operation exactly once (verified in tests/symmetry.test.ts).
 */
import type { Atom, SymElement, Vec3 } from './symmetry';

export interface SymClass {
  /** Class label as in a character table header, e.g. "2C₃". */
  label: string;
  /** Number of operations in the class. */
  size: number;
}

export interface SymMolecule {
  id: string;
  /** Korean display name with formula. */
  name: string;
  formula: string;
  atoms: Atom[];
  /** Pairs of atom indices to draw as bonds (0-based). */
  bonds: [number, number][];
  /** Point-group symbol, plain characters ("C2v", "D6h", "Td", "D∞h"). */
  pointGroup: string;
  /** Group order h (Infinity for linear groups). */
  order: number;
  linear?: boolean;
  elements: SymElement[];
  /** Classes in character-table order. */
  classes: SymClass[];
  /** Short note shown under the summary. */
  note?: string;
}

const deg = (d: number) => (d * Math.PI) / 180;
const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];
const inPlane = (phiDeg: number): Vec3 => [Math.cos(deg(phiDeg)), Math.sin(deg(phiDeg)), 0];
/** Normal of the vertical plane that contains z and the in-plane direction at phi. */
const vNormal = (phiDeg: number): Vec3 => [-Math.sin(deg(phiDeg)), Math.cos(deg(phiDeg)), 0];
const atom = (el: string, x: number, y: number, z: number): Atom => ({ el, x, y, z });

/** Bonds between atoms closer than `factor` times the sum of the display radii below. */
const COVALENT: Record<string, number> = { H: 0.32, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, S: 1.05, Cl: 1.02 };
export function autoBonds(atoms: readonly Atom[], factor = 1.25): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < atoms.length; i++)
    for (let j = i + 1; j < atoms.length; j++) {
      const a = atoms[i];
      const b = atoms[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < factor * ((COVALENT[a.el] ?? 0.8) + (COVALENT[b.el] ?? 0.8))) out.push([i, j]);
    }
  return out;
}

function water(): SymMolecule {
  // Molecule in the yz plane, C2 along z.
  const r = 0.96;
  const half = deg(105 / 2);
  const atoms = [
    atom('O', 0, 0, 0.12),
    atom('H', 0, r * Math.sin(half), 0.12 - r * Math.cos(half)),
    atom('H', 0, -r * Math.sin(half), 0.12 - r * Math.cos(half)),
  ];
  return {
    id: 'h2o',
    name: '물 H₂O',
    formula: 'H₂O',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'C2v',
    order: 4,
    elements: [
      { id: 'c2', kind: 'C', dir: Z, n: 2, label: 'C₂', principal: true },
      { id: 'sv-xz', kind: 'sigma', dir: Y, label: 'σ_v(xz)', sub: 'v' },
      { id: 'sv-yz', kind: 'sigma', dir: X, label: 'σ_v′(yz)', sub: 'v' },
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: 'C₂', size: 1 },
      { label: 'σ_v(xz)', size: 1 },
      { label: 'σ_v′(yz)', size: 1 },
    ],
    note: '분자면은 yz 평면입니다. 분자면 자체도 거울면(σ_v′)입니다.',
  };
}

function ammonia(): SymMolecule {
  const rh = 0.94;
  const zh = -0.36;
  const atoms = [atom('N', 0, 0, 0.12), ...[0, 120, 240].map((p) => atom('H', rh * Math.cos(deg(p)), rh * Math.sin(deg(p)), 0.12 + zh))];
  return {
    id: 'nh3',
    name: '암모니아 NH₃',
    formula: 'NH₃',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'C3v',
    order: 6,
    elements: [
      { id: 'c3', kind: 'C', dir: Z, n: 3, label: 'C₃', principal: true },
      ...[0, 120, 240].map((p, i): SymElement => ({ id: `sv${i}`, kind: 'sigma', dir: vNormal(p), label: 'σ_v', sub: 'v', tag: '' })),
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '2C₃', size: 2 },
      { label: '3σ_v', size: 3 },
    ],
  };
}

function methane(): SymMolecule {
  const a = 1.09 / Math.sqrt(3);
  const dirs: Vec3[] = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ];
  const atoms = [atom('C', 0, 0, 0), ...dirs.map((d) => atom('H', a * d[0], a * d[1], a * d[2]))];
  const axes: [string, Vec3][] = [
    ['x', X],
    ['y', Y],
    ['z', Z],
  ];
  const planes: Vec3[] = [
    [1, -1, 0],
    [1, 1, 0],
    [1, 0, -1],
    [1, 0, 1],
    [0, 1, -1],
    [0, 1, 1],
  ];
  return {
    id: 'ch4',
    name: '메테인 CH₄',
    formula: 'CH₄',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'Td',
    order: 24,
    elements: [
      ...dirs.map((d, i): SymElement => ({ id: `c3-${i}`, kind: 'C', dir: d, n: 3, label: 'C₃', tag: `(1–${i + 2})` })),
      ...axes.map(([nm, d]): SymElement => ({ id: `c2-${nm}`, kind: 'C', dir: d, n: 2, label: 'C₂', tag: `(${nm})` })),
      ...axes.map(([nm, d]): SymElement => ({ id: `s4-${nm}`, kind: 'S', dir: d, n: 4, powers: [1, 3], label: 'S₄', tag: `(${nm})` })),
      ...planes.map((d, i): SymElement => ({ id: `sd${i}`, kind: 'sigma', dir: d, label: 'σ_d', sub: 'd' })),
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '8C₃', size: 8 },
      { label: '3C₂', size: 3 },
      { label: '6S₄', size: 6 },
      { label: '6σ_d', size: 6 },
    ],
    note: '세 C₂ 축(x, y, z)은 각각 S₄ 축과 겹칩니다. C₃ 축은 C–H 결합 방향입니다(표시는 원자 번호, 예: C₃(1–2)는 원자 1–2 결합 축).',
  };
}

function benzene(): SymMolecule {
  const rc = 1.39;
  const rh = 1.39 + 1.08;
  const ang = [0, 60, 120, 180, 240, 300];
  const atoms = [
    ...ang.map((p) => atom('C', rc * Math.cos(deg(p)), rc * Math.sin(deg(p)), 0)),
    ...ang.map((p) => atom('H', rh * Math.cos(deg(p)), rh * Math.sin(deg(p)), 0)),
  ];
  return {
    id: 'benzene',
    name: '벤젠 C₆H₆',
    formula: 'C₆H₆',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'D6h',
    order: 24,
    elements: [
      { id: 'c6', kind: 'C', dir: Z, n: 6, label: 'C₆', principal: true },
      ...[0, 60, 120].map((p, i): SymElement => ({ id: `c2p${i}`, kind: 'C', dir: inPlane(p), n: 2, label: 'C₂′', tag: '′' })),
      ...[30, 90, 150].map((p, i): SymElement => ({ id: `c2pp${i}`, kind: 'C', dir: inPlane(p), n: 2, label: 'C₂″', tag: '″' })),
      { id: 'i', kind: 'i', label: 'i' },
      { id: 's3', kind: 'S', dir: Z, n: 3, powers: [1, 5], label: 'S₃' },
      { id: 's6', kind: 'S', dir: Z, n: 6, powers: [1, 5], label: 'S₆' },
      { id: 'sh', kind: 'sigma', dir: Z, label: 'σ_h', sub: 'h' },
      ...[30, 90, 150].map((p, i): SymElement => ({ id: `sd${i}`, kind: 'sigma', dir: vNormal(p), label: 'σ_d', sub: 'd' })),
      ...[0, 60, 120].map((p, i): SymElement => ({ id: `sv${i}`, kind: 'sigma', dir: vNormal(p), label: 'σ_v', sub: 'v' })),
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '2C₆', size: 2 },
      { label: '2C₃', size: 2 },
      { label: 'C₂', size: 1 },
      { label: '3C₂′', size: 3 },
      { label: '3C₂″', size: 3 },
      { label: 'i', size: 1 },
      { label: '2S₃', size: 2 },
      { label: '2S₆', size: 2 },
      { label: 'σ_h', size: 1 },
      { label: '3σ_d', size: 3 },
      { label: '3σ_v', size: 3 },
    ],
    note: 'C₆ 축 하나가 C₆, C₃(=C₆²), C₂(=C₆³), C₃², C₆⁵ 다섯 조작을 만듭니다. C₂′은 원자를, C₂″은 결합 중점을 지납니다.',
  };
}

function ethylene(): SymMolecule {
  // C=C along z, molecule in the yz plane.
  const atoms = [
    atom('C', 0, 0, 0.67),
    atom('C', 0, 0, -0.67),
    atom('H', 0, 0.92, 1.24),
    atom('H', 0, -0.92, 1.24),
    atom('H', 0, 0.92, -1.24),
    atom('H', 0, -0.92, -1.24),
  ];
  return {
    id: 'ethylene',
    name: '에틸렌 C₂H₄',
    formula: 'C₂H₄',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'D2h',
    order: 8,
    elements: [
      { id: 'c2z', kind: 'C', dir: Z, n: 2, label: 'C₂(z)', principal: true },
      { id: 'c2y', kind: 'C', dir: Y, n: 2, label: 'C₂(y)', tag: '(y)' },
      { id: 'c2x', kind: 'C', dir: X, n: 2, label: 'C₂(x)', tag: '(x)' },
      { id: 'i', kind: 'i', label: 'i' },
      { id: 'sxy', kind: 'sigma', dir: Z, label: 'σ(xy)', sub: 'h' },
      { id: 'sxz', kind: 'sigma', dir: Y, label: 'σ(xz)', sub: 'v' },
      { id: 'syz', kind: 'sigma', dir: X, label: 'σ(yz)', sub: 'v' },
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: 'C₂(z)', size: 1 },
      { label: 'C₂(y)', size: 1 },
      { label: 'C₂(x)', size: 1 },
      { label: 'i', size: 1 },
      { label: 'σ(xy)', size: 1 },
      { label: 'σ(xz)', size: 1 },
      { label: 'σ(yz)', size: 1 },
    ],
    note: 'C=C 결합이 z축, 분자면이 yz 평면입니다. 세 C₂ 축의 차수가 같으므로 z축을 주축으로 정했습니다(관례).',
  };
}

function bf3(): SymMolecule {
  const r = 1.31;
  const atoms = [atom('B', 0, 0, 0), ...[0, 120, 240].map((p) => atom('F', r * Math.cos(deg(p)), r * Math.sin(deg(p)), 0))];
  return {
    id: 'bf3',
    name: '삼플루오린화 붕소 BF₃',
    formula: 'BF₃',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'D3h',
    order: 12,
    elements: [
      { id: 'c3', kind: 'C', dir: Z, n: 3, label: 'C₃', principal: true },
      ...[0, 120, 240].map((p, i): SymElement => ({ id: `c2-${i}`, kind: 'C', dir: inPlane(p), n: 2, label: 'C₂', tag: '' })),
      { id: 'sh', kind: 'sigma', dir: Z, label: 'σ_h', sub: 'h' },
      { id: 's3', kind: 'S', dir: Z, n: 3, powers: [1, 5], label: 'S₃' },
      ...[0, 120, 240].map((p, i): SymElement => ({ id: `sv${i}`, kind: 'sigma', dir: vNormal(p), label: 'σ_v', sub: 'v' })),
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '2C₃', size: 2 },
      { label: '3C₂', size: 3 },
      { label: 'σ_h', size: 1 },
      { label: '2S₃', size: 2 },
      { label: '3σ_v', size: 3 },
    ],
  };
}

function co2(): SymMolecule {
  const atoms = [atom('C', 0, 0, 0), atom('O', 0, 0, 1.16), atom('O', 0, 0, -1.16)];
  return {
    id: 'co2',
    name: '이산화 탄소 CO₂',
    formula: 'CO₂',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'D∞h',
    order: Infinity,
    linear: true,
    elements: [
      { id: 'cinf', kind: 'C', dir: Z, label: 'C∞', principal: true, representativeAngleDeg: 90 },
      { id: 'sv', kind: 'sigma', dir: X, label: 'σ_v', sub: 'v' },
      { id: 'c2', kind: 'C', dir: X, n: 2, label: 'C₂', tag: '' },
      { id: 'i', kind: 'i', label: 'i' },
      { id: 'sh', kind: 'sigma', dir: Z, label: 'σ_h', sub: 'h' },
      { id: 'sinf', kind: 'S', dir: Z, label: 'S∞', representativeAngleDeg: 90 },
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '2C∞^φ', size: 2 },
      { label: '∞σ_v', size: Infinity },
      { label: 'i', size: 1 },
      { label: '2S∞^φ', size: 2 },
      { label: '∞C₂', size: Infinity },
    ],
    note: '무한군이라 대표 요소만 표시합니다: 임의 각 회전 C∞(여기서는 90°), 분자축을 포함하는 무수히 많은 σ_v와 축에 수직인 무수히 많은 C₂ 중 하나씩.',
  };
}

function transDichloroethylene(): SymMolecule {
  // Planar in xy, C=C along x, C2 axis along z (perpendicular to the plane).
  const cx = 0.665;
  const dir = (a: number): [number, number] => [Math.cos(deg(a)), Math.sin(deg(a))];
  const [clx, cly] = dir(60);
  const [hx, hy] = dir(-60);
  const atoms = [
    atom('C', cx, 0, 0),
    atom('C', -cx, 0, 0),
    atom('Cl', cx + 1.73 * clx, 1.73 * cly, 0),
    atom('Cl', -cx - 1.73 * clx, -1.73 * cly, 0),
    atom('H', cx + 1.08 * hx, 1.08 * hy, 0),
    atom('H', -cx - 1.08 * hx, -1.08 * hy, 0),
  ];
  return {
    id: 'trans-dce',
    name: 'trans-1,2-다이클로로에틸렌',
    formula: 'C₂H₂Cl₂',
    atoms,
    bonds: autoBonds(atoms, 1.15),
    pointGroup: 'C2h',
    order: 4,
    elements: [
      { id: 'c2', kind: 'C', dir: Z, n: 2, label: 'C₂', principal: true },
      { id: 'i', kind: 'i', label: 'i' },
      { id: 'sh', kind: 'sigma', dir: Z, label: 'σ_h', sub: 'h' },
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: 'C₂', size: 1 },
      { label: 'i', size: 1 },
      { label: 'σ_h', size: 1 },
    ],
    note: 'C₂ 축은 분자면에 수직이고 C=C 결합 중점을 지납니다. 분자면이 σ_h입니다.',
  };
}

function sf6(): SymMolecule {
  const r = 1.56;
  const atoms = [
    atom('S', 0, 0, 0),
    atom('F', r, 0, 0),
    atom('F', -r, 0, 0),
    atom('F', 0, r, 0),
    atom('F', 0, -r, 0),
    atom('F', 0, 0, r),
    atom('F', 0, 0, -r),
  ];
  const axes: [string, Vec3][] = [
    ['x', X],
    ['y', Y],
    ['z', Z],
  ];
  const diag: Vec3[] = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ];
  const face: Vec3[] = [
    [1, 1, 0],
    [1, -1, 0],
    [1, 0, 1],
    [1, 0, -1],
    [0, 1, 1],
    [0, 1, -1],
  ];
  return {
    id: 'sf6',
    name: '육플루오린화 황 SF₆',
    formula: 'SF₆',
    atoms,
    bonds: autoBonds(atoms),
    pointGroup: 'Oh',
    order: 48,
    elements: [
      ...axes.map(([nm, d]): SymElement => ({ id: `c4-${nm}`, kind: 'C', dir: d, n: 4, label: 'C₄', tag: `(${nm})`, principal: nm === 'z' })),
      ...diag.map((d, i): SymElement => ({ id: `c3-${i}`, kind: 'C', dir: d, n: 3, label: 'C₃', tag: `[${i + 1}]` })),
      ...face.map((d, i): SymElement => ({ id: `c2p-${i}`, kind: 'C', dir: d, n: 2, label: 'C₂′', tag: `′[${i + 1}]` })),
      { id: 'i', kind: 'i', label: 'i' },
      ...axes.map(([nm, d]): SymElement => ({ id: `s4-${nm}`, kind: 'S', dir: d, n: 4, powers: [1, 3], label: 'S₄', tag: `(${nm})` })),
      ...diag.map((d, i): SymElement => ({ id: `s6-${i}`, kind: 'S', dir: d, n: 6, powers: [1, 5], label: 'S₆', tag: `[${i + 1}]` })),
      ...axes.map(([nm, d]): SymElement => ({ id: `sh-${nm}`, kind: 'sigma', dir: d, label: `σ_h(⟂${nm})`, sub: 'h' })),
      ...face.map((d, i): SymElement => ({ id: `sd-${i}`, kind: 'sigma', dir: d, label: 'σ_d', sub: 'd' })),
    ],
    classes: [
      { label: 'E', size: 1 },
      { label: '8C₃', size: 8 },
      { label: '6C₂', size: 6 },
      { label: '6C₄', size: 6 },
      { label: '3C₂(=C₄²)', size: 3 },
      { label: 'i', size: 1 },
      { label: '6S₄', size: 6 },
      { label: '8S₆', size: 8 },
      { label: '3σ_h', size: 3 },
      { label: '6σ_d', size: 6 },
    ],
    note: '세 C₄ 축(S–F 결합 방향)은 동등합니다. 주축 표시는 z축으로 정했습니다.',
  };
}

export const SYM_MOLECULES: SymMolecule[] = [
  water(),
  ammonia(),
  methane(),
  benzene(),
  ethylene(),
  bf3(),
  transDichloroethylene(),
  sf6(),
  co2(),
];

export function getSymMolecule(id: string): SymMolecule | undefined {
  return SYM_MOLECULES.find((m) => m.id === id);
}
