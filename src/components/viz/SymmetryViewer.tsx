import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GLShape, GLViewer, Label } from '3dmol';
import VizFrame from './VizFrame';
import { onThemeChange, readCssVar, useMolViewer } from './mol3d';
import './mol3d.css';
import {
  applyOp,
  atomPermutation,
  classifyPointGroup,
  elementOperations,
  interpolateOp,
  opIdentity,
  siteOccupancy,
  type Atom,
  type SymElement,
  type SymOp,
  type Vec3,
} from '../../lib/physics/symmetry';
import { SYM_MOLECULES, getSymMolecule, type SymMolecule } from '../../lib/physics/molecules-sym';

// ---------------------------------------------------------------- shared ball-and-stick drawing (also used by NormalModeViewer)

/** Element colours passed to 3Dmol (fixed hex values). Chosen to keep at least 3:1 contrast against both the light and the dark viewer background. */
export const ATOM_COLORS: Record<string, string> = {
  H: '#8c929e',
  B: '#d27575',
  C: '#6b7380',
  N: '#3a5bd9',
  O: '#e0301e',
  F: '#3f9f3f',
  S: '#b09000',
  Cl: '#21a043',
};
export const ATOM_RADIUS: Record<string, number> = { H: 0.22, B: 0.34, C: 0.34, N: 0.34, O: 0.34, F: 0.32, S: 0.42, Cl: 0.4 };

export interface DrawHandles {
  shapes: GLShape[];
  labels: Label[];
}

export function clearHandles(viewer: GLViewer, h: DrawHandles): void {
  for (const s of h.shapes) viewer.removeShape(s);
  for (const l of h.labels) viewer.removeLabel(l);
  h.shapes = [];
  h.labels = [];
}

/** Draw atoms as spheres and bonds as two-coloured sticks; optional text label on every atom. */
export function drawBallStick(
  viewer: GLViewer,
  atoms: readonly Atom[],
  bonds: readonly [number, number][],
  labels?: { text: string[]; color: string; background: string },
  /** Opacity of atoms and bonds (1 = solid). Used to keep displacement arrows visible inside bonds. */
  alpha = 1,
): DrawHandles {
  const h: DrawHandles = { shapes: [], labels: [] };
  const p = (a: Atom) => ({ x: a.x, y: a.y, z: a.z });
  for (const [i, j] of bonds) {
    const a = atoms[i];
    const b = atoms[j];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    h.shapes.push(viewer.addCylinder({ start: p(a), end: mid, radius: 0.09, color: ATOM_COLORS[a.el] ?? '#888888', fromCap: 1, toCap: 0, alpha }));
    h.shapes.push(viewer.addCylinder({ start: mid, end: p(b), radius: 0.09, color: ATOM_COLORS[b.el] ?? '#888888', fromCap: 0, toCap: 1, alpha }));
  }
  atoms.forEach((a) => {
    h.shapes.push(viewer.addSphere({ center: p(a), radius: ATOM_RADIUS[a.el] ?? 0.34, color: ATOM_COLORS[a.el] ?? '#888888', alpha }));
  });
  if (labels) {
    atoms.forEach((a, i) => {
      h.labels.push(
        viewer.addLabel(labels.text[i], {
          position: p(a),
          fontColor: labels.color,
          backgroundColor: labels.background,
          backgroundOpacity: 0.8,
          fontSize: 14,
          inFront: true,
          alignment: 'center',
        }),
      );
    });
  }
  return h;
}

/**
 * Camera looking at the origin from azimuth phi (from +x toward +y) and elevation theta above the xy plane,
 * with +z pointing up on screen. The model rotation is R = Rx(theta - 90°) Rz(-90° - phi), written as a
 * quaternion into the view (3Dmol view = [x, y, z, distance, qx, qy, qz, qw]); position and zoom are kept.
 */
export function chemistryView(viewer: GLViewer, elevationDeg = 25, azimuthDeg = 30): void {
  const a = ((-90 - azimuthDeg) * Math.PI) / 180;
  const b = ((elevationDeg - 90) * Math.PI) / 180;
  const sx = Math.sin(b / 2);
  const cx = Math.cos(b / 2);
  const sz = Math.sin(a / 2);
  const cz = Math.cos(a / 2);
  const v = viewer.getView() as number[];
  viewer.setView([v[0], v[1], v[2], v[3], sx * cz, -sx * sz, cx * sz, cx * cz] as never);
}

type XYZ = { x: number; y: number; z: number };
interface Mesh {
  vertexArr: XYZ[];
  normalArr: XYZ[];
  faceArr: number[];
}

/**
 * Double-sided disc of radius R through the origin with unit normal n (a mirror plane) and a point just
 * outside its rim for the label.
 */
function discMesh(n: Vec3, R: number, segments = 72): { mesh: Mesh; labelAt: XYZ } {
  // in-plane orthonormal basis (b points "up" where possible)
  let b: Vec3 = [-n[0] * n[2], -n[1] * n[2], 1 - n[2] * n[2]];
  let bl = Math.hypot(...b);
  if (bl < 1e-6) {
    b = [1, 0, 0];
    bl = 1;
  }
  b = [b[0] / bl, b[1] / bl, b[2] / bl];
  const a: Vec3 = [b[1] * n[2] - b[2] * n[1], b[2] * n[0] - b[0] * n[2], b[0] * n[1] - b[1] * n[0]];
  const at = (r: number, t: number): XYZ => ({
    x: r * (Math.cos(t) * a[0] + Math.sin(t) * b[0]),
    y: r * (Math.cos(t) * a[1] + Math.sin(t) * b[1]),
    z: r * (Math.cos(t) * a[2] + Math.sin(t) * b[2]),
  });
  const up = { x: n[0], y: n[1], z: n[2] };
  const down = { x: -n[0], y: -n[1], z: -n[2] };
  const mesh: Mesh = { vertexArr: [], normalArr: [], faceArr: [] };
  for (const [normal, flip] of [
    [up, false],
    [down, true],
  ] as const) {
    const base = mesh.vertexArr.length;
    mesh.vertexArr.push({ x: 0, y: 0, z: 0 });
    mesh.normalArr.push(normal);
    for (let k = 0; k < segments; k++) {
      mesh.vertexArr.push(at(R, (2 * Math.PI * k) / segments));
      mesh.normalArr.push(normal);
    }
    for (let k = 0; k < segments; k++) {
      const i1 = base + 1 + k;
      const i2 = base + 1 + ((k + 1) % segments);
      mesh.faceArr.push(...(flip ? [base, i2, i1] : [base, i1, i2]));
    }
  }
  return { mesh, labelAt: at(R * 1.08, Math.PI / 6) };
}

/**
 * Zoom so that a sphere of radius R around the origin fills the view. 3Dmol's zoomTo() only measures
 * models, so an invisible model with six points at ±R on the axes is used as the bounding box.
 */
export function fitToRadius(viewer: GLViewer, R: number): void {
  viewer.removeAllModels();
  const pts = [
    [R, 0, 0],
    [-R, 0, 0],
    [0, R, 0],
    [0, -R, 0],
    [0, 0, R],
    [0, 0, -R],
  ];
  viewer.addModel(`6\nbox\n${pts.map((p) => `He ${p.join(' ')}`).join('\n')}\n`, 'xyz');
  viewer.setStyle({}, {});
  viewer.zoomTo();
  // zoomTo fits the box diagonal (2*sqrt(3)*R); a sphere of radius R only needs about 1/sqrt(3) of that.
  viewer.zoom(1.25);
}

/** Respect the user's reduced-motion preference (browser only). */
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- text helpers

/** "C2v" → C<sub>2v</sub>, "Td" → T<sub>d</sub>, "D∞h" → D<sub>∞h</sub>. */
function PointGroupName({ name }: { name: string }) {
  return (
    <>
      {name[0]}
      <sub>{name.slice(1)}</sub>
    </>
  );
}

/** Render "σ_v′(yz)" with each run of letters after "_" as a subscript. */
function SymText({ text }: { text: string }): ReactNode {
  const parts = text.split(/_([a-z]+)/);
  if (parts.length === 1) return text;
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <sub key={i}>{p}</sub> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

/**
 * Label for text that cannot hold markup (3D labels, aria-label): "σ_v" → "σᵥ", "σ_h" → "σₕ".
 * Unicode has no subscript d, so "σ_d" stays "σd" there; on the page every label goes through SymText (<sub>).
 */
const UNI_SUB: Record<string, string> = { v: 'ᵥ', h: 'ₕ' };
const plain = (s: string) => s.replace(/_([a-z]+)/g, (_m, t: string) => [...t].map((c) => UNI_SUB[c] ?? c).join(''));

// ---------------------------------------------------------------- element groups

interface ElementGroup {
  key: string;
  label: string;
  members: SymElement[];
  principal: boolean;
}

function groupElements(elements: readonly SymElement[]): ElementGroup[] {
  const out: ElementGroup[] = [];
  for (const e of elements) {
    const key = `${e.kind}:${e.label}`;
    let g = out.find((x) => x.key === key);
    if (!g) {
      g = { key, label: e.label, members: [], principal: false };
      out.push(g);
    }
    g.members.push(e);
    if (e.principal) g.principal = true;
  }
  return out;
}

function defaultVisible(m: SymMolecule): Set<string> {
  const groups = groupElements(m.elements);
  if (m.elements.length <= 4) return new Set(groups.map((g) => g.key));
  return new Set(groups.filter((g) => g.principal).map((g) => g.key));
}

interface OpEntry {
  op: SymOp;
  element: SymElement | null;
}

function operationList(m: SymMolecule): OpEntry[] {
  return [{ op: opIdentity(), element: null }, ...m.elements.flatMap((e) => elementOperations(e).map((op) => ({ op, element: e })))];
}

// ---------------------------------------------------------------- component

export interface SymmetryViewerProps {
  /** Initial molecule id: h2o, nh3, ch4, benzene, ethylene, bf3, trans-dce, sf6, co2. */
  molecule?: string;
  /** Restrict the molecule menu to these ids (default: all). */
  molecules?: string[];
  height?: number;
  title?: string;
  hint?: string;
  question?: string;
}

const ANIM_MS = 1600;

export default function SymmetryViewer({
  molecule = 'h2o',
  molecules,
  height = 380,
  title = '분자 대칭 요소와 대칭 조작',
  hint = '분자와 대칭 조작을 고르고 "조작 실행"을 누르세요. 3D 그림은 드래그로 회전합니다.',
  question = '조작이 끝난 뒤 원자들이 차지한 자리는 처음과 같은데, 번호는 어떻게 바뀌었나요?',
}: SymmetryViewerProps) {
  const uid = useId();
  const { containerRef, viewer, error } = useMolViewer();
  const list = useMemo(() => (molecules ? SYM_MOLECULES.filter((m) => molecules.includes(m.id)) : SYM_MOLECULES), [molecules]);
  const [molId, setMolId] = useState(() => (getSymMolecule(molecule) ? molecule : 'h2o'));
  const mol = getSymMolecule(molId) ?? SYM_MOLECULES[0];
  const ops = useMemo(() => operationList(mol), [mol]);
  const groups = useMemo(() => groupElements(mol.elements), [mol]);
  const classification = useMemo(() => classifyPointGroup(mol.elements, mol.linear), [mol]);

  const [visible, setVisible] = useState<Set<string>>(() => defaultVisible(mol));
  const [opIndex, setOpIndex] = useState(1);
  // positions[i] = where atom number i+1 is now (always a permutation of the original sites)
  const [positions, setPositions] = useState<Atom[]>(mol.atoms);
  const [animating, setAnimating] = useState(false);
  const [lastOp, setLastOp] = useState<string | null>(null);
  const [themeTick, setThemeTick] = useState(0);
  const atomHandles = useRef<DrawHandles>({ shapes: [], labels: [] });
  const elementHandles = useRef<DrawHandles>({ shapes: [], labels: [] });
  const raf = useRef<number | null>(null);
  const viewSet = useRef<string | null>(null);

  useEffect(() => onThemeChange(() => setThemeTick((t) => t + 1)), []);

  const stopAnimation = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    setAnimating(false);
  }, []);
  useEffect(() => stopAnimation, [stopAnimation]);

  const selectMolecule = (id: string) => {
    const m = getSymMolecule(id);
    if (!m) return;
    stopAnimation();
    setMolId(id);
    setVisible(defaultVisible(m));
    setOpIndex(1);
    setPositions(m.atoms);
    setLastOp(null);
  };

  const selected = ops[Math.min(opIndex, ops.length - 1)];

  // Symmetry elements (axes, planes, centre).
  useEffect(() => {
    if (!viewer) return;
    clearHandles(viewer, elementHandles.current);
    const R = Math.max(...mol.atoms.map((a) => Math.hypot(a.x, a.y, a.z))) + 0.9;
    const bg = readCssVar('--bg', '#ffffff');
    const colPrincipal = readCssVar('--accent', '#1a4fc4');
    const colAxis = readCssVar('--text-muted', '#565e6b');
    const colS = readCssVar('--track-simulation', '#c2570c');
    const colH = readCssVar('--track-electronic-structure', '#0d5fb8');
    const colV = readCssVar('--track-organic', '#2f7d32');
    const colD = readCssVar('--track-inorganic', '#8a6a00');
    const colI = readCssVar('--track-math', '#b4232a');
    const h = elementHandles.current;
    const shown = new Set<SymElement>();
    for (const g of groups) if (visible.has(g.key)) g.members.forEach((e) => shown.add(e));
    if (selected.element) shown.add(selected.element);
    for (const e of shown) {
      const isSel = e === selected.element;
      if (e.kind === 'C' || e.kind === 'S') {
        const u = e.dir as Vec3;
        const len = Math.hypot(...u);
        const d = [u[0] / len, u[1] / len, u[2] / len];
        const L = e.kind === 'S' ? R * 0.85 : R;
        const color = e.kind === 'S' ? colS : e.principal ? colPrincipal : colAxis;
        h.shapes.push(
          viewer.addCylinder({
            start: { x: -L * d[0], y: -L * d[1], z: -L * d[2] },
            end: { x: L * d[0], y: L * d[1], z: L * d[2] },
            radius: (e.principal ? 0.07 : 0.045) * (isSel ? 1.8 : 1) * (e.kind === 'S' ? 1.6 : 1),
            color,
            dashed: e.kind === 'S',
            dashLength: 0.25,
            gapLength: 0.18,
            fromCap: 1,
            toCap: 1,
          }),
        );
        h.labels.push(
          viewer.addLabel(plain(e.label), {
            position: { x: (L + 0.25) * d[0], y: (L + 0.25) * d[1], z: (L + 0.25) * d[2] },
            fontColor: color,
            backgroundColor: bg,
            backgroundOpacity: 0.6,
            fontSize: 13,
            inFront: true,
            alignment: 'center',
          }),
        );
      } else if (e.kind === 'sigma') {
        const u = e.dir as Vec3;
        const len = Math.hypot(...u);
        const d = [u[0] / len, u[1] / len, u[2] / len];
        const color = e.sub === 'h' ? colH : e.sub === 'd' ? colD : colV;
        const disc = discMesh(d as Vec3, R * 0.95);
        h.shapes.push(viewer.addCustom({ ...disc.mesh, color, alpha: isSel ? 0.55 : 0.32 }));
        h.labels.push(
          viewer.addLabel(plain(e.label), {
            position: disc.labelAt,
            fontColor: color,
            backgroundColor: bg,
            backgroundOpacity: 0.6,
            fontSize: 12,
            inFront: true,
            alignment: 'center',
          }),
        );
      } else if (e.kind === 'i') {
        h.shapes.push(viewer.addSphere({ center: { x: 0, y: 0, z: 0 }, radius: isSel ? 0.2 : 0.14, color: colI }));
        h.labels.push(
          viewer.addLabel('i', {
            position: { x: 0, y: 0, z: 0 },
            screenOffset: { x: 14, y: -14 } as never,
            fontColor: colI,
            backgroundColor: bg,
            backgroundOpacity: 0.6,
            fontSize: 13,
            inFront: true,
          }),
        );
      }
    }
    viewer.render();
  }, [viewer, mol, groups, visible, selected, themeTick]);

  // Atoms with number labels.
  const drawAtoms = useCallback(
    (atoms: readonly Atom[]) => {
      if (!viewer) return;
      clearHandles(viewer, atomHandles.current);
      atomHandles.current = drawBallStick(viewer, atoms, mol.bonds, {
        text: atoms.map((_, i) => String(i + 1)),
        color: readCssVar('--text', '#1a1d23'),
        background: readCssVar('--bg', '#ffffff'),
      });
      viewer.render();
    },
    [viewer, mol],
  );

  useEffect(() => {
    if (!viewer || animating) return;
    drawAtoms(positions);
    if (viewSet.current !== mol.id) {
      chemistryView(viewer, 25, 40);
      fitToRadius(viewer, Math.max(...mol.atoms.map((a) => Math.hypot(a.x, a.y, a.z))) + 1.4);
      viewer.render();
      viewSet.current = mol.id;
    }
  }, [viewer, positions, drawAtoms, animating, mol.id, themeTick]);

  const runOp = () => {
    if (!viewer || animating) return;
    const op = selected.op;
    const start = positions;
    const end = applyOp(op, start);
    setLastOp(op.label);
    if (prefersReducedMotion()) {
      setPositions(end);
      return;
    }
    setAnimating(true);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ANIM_MS);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      drawAtoms(interpolateOp(op, start, eased));
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else {
        raf.current = null;
        setAnimating(false);
        setPositions(end);
      }
    };
    raf.current = requestAnimationFrame(tick);
  };

  const reset = () => {
    stopAnimation();
    setPositions(mol.atoms);
    setLastOp(null);
  };

  // Which numbered atom sits on each original site now.
  const siteMap = useMemo(() => siteOccupancy(positions, mol.atoms), [positions, mol]);
  const moved = siteMap.some((k, j) => k !== j);
  const selectedPerm = useMemo(() => atomPermutation(selected.op, mol.atoms), [selected, mol]);

  const toggleGroup = (key: string, on: boolean) =>
    setVisible((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const opGroups = useMemo(() => {
    const out: { label: string; items: { idx: number; op: SymOp }[] }[] = [];
    ops.forEach((o, idx) => {
      const lab = o.element ? groups.find((g) => g.members.includes(o.element as SymElement))?.label ?? '' : '항등';
      let g = out.find((x) => x.label === lab);
      if (!g) {
        g = { label: lab, items: [] };
        out.push(g);
      }
      g.items.push({ idx, op: o.op });
    });
    return out;
  }, [ops, groups]);

  const hText = Number.isFinite(mol.order) ? String(mol.order) : '∞';

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="mol3d-controls sym-top">
        <div className="mol3d-field">
          <label htmlFor={`${uid}-mol`}>분자</label>
          <select id={`${uid}-mol`} value={molId} onChange={(e) => selectMolecule(e.target.value)} disabled={animating}>
            {list.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="mol3d-btn sym-run" onClick={runOp} disabled={!viewer || animating}>
          조작 실행
        </button>
        <button type="button" className="mol3d-btn" onClick={reset} disabled={!viewer || (!moved && !animating)}>
          처음 번호로
        </button>
      </div>
      <fieldset className="viz-toggle sym-ops" disabled={animating}>
        <legend>대칭 조작 (고른 뒤 "조작 실행")</legend>
        {opGroups.map((g) => (
          <span className="sym-op-group" key={g.label}>
            {g.items.map(({ idx, op }) => (
              <label key={idx}>
                <input type="radio" name={`${uid}-op`} checked={opIndex === idx} onChange={() => setOpIndex(idx)} />
                <span>
                  <SymText text={op.label} />
                </span>
              </label>
            ))}
          </span>
        ))}
      </fieldset>

      <div className="mol3d-stage" style={{ height }}>
        <div
          ref={containerRef}
          className="mol3d-canvas"
          role="img"
          aria-label={`${mol.name}의 3차원 구조와 대칭 요소(점군 ${mol.pointGroup}). 원자마다 번호가 붙어 있습니다. 선택한 조작: ${plain(selected.op.label)}${lastOp ? `, 마지막으로 실행한 조작: ${plain(lastOp)}` : ''}. 자리별 원자 번호: ${siteMap.map((k) => k + 1).join(', ')}.`}
        />
        {!viewer && !error && (
          <div className="mol3d-overlay" role="status">
            불러오는 중…
          </div>
        )}
        {error && (
          <div className="mol3d-overlay is-error" role="alert">
            3D 뷰어를 시작하지 못했습니다.
            <code>{error}</code>
          </div>
        )}
      </div>

      <fieldset className="viz-toggle sym-elements">
        <legend>표시할 대칭 요소</legend>
        {groups.map((g) => (
          <label key={g.key}>
            <input type="checkbox" checked={visible.has(g.key)} onChange={(e) => toggleGroup(g.key, e.target.checked)} />
            <span>
              <SymText text={g.label} />
              {g.members.length > 1 ? ` ×${g.members.length}` : ''}
              {g.principal ? ' (주축)' : ''}
            </span>
          </label>
        ))}
        <button type="button" className="viz-button" onClick={() => setVisible(new Set(groups.map((g) => g.key)))}>
          모두 표시
        </button>
        <button type="button" className="viz-button" onClick={() => setVisible(new Set())}>
          모두 숨기기
        </button>
      </fieldset>
      <p className="viz-caption">
        회전축은 막대(주축은 강조색), S<sub>n</sub> 회전반사축은 점선, 거울면은 반투명 원판(σ<sub>h</sub>·σ<sub>v</sub>·σ<sub>d</sub>는 색으로 구분), 반전 중심은
        점입니다. 좌표는 표시용 이상화 구조이며 결합 길이·각은 문헌값이 아닙니다.
      </p>

      <div className="mol3d-readout sym-readout" aria-live="polite">
        <div>
          점군 <strong className="sym-pg"><PointGroupName name={mol.pointGroup} /></strong>, 차수 h = <span className="mono">{hText}</span>
        </div>
        <div>
          대칭 조작(켤레류별):{' '}
          {mol.classes.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 ? ', ' : ''}
              <SymText text={c.label} />
            </Fragment>
          ))}
        </div>
        {mol.note && (
          <div className="viz-caption">
            <SymText text={mol.note} />
          </div>
        )}
        <div>
          선택한 조작 <strong><SymText text={selected.op.label} /></strong>
          {selectedPerm && (
            <>
              : 원자 번호의 이동{' '}
              <span className="mono">
                {selectedPerm.map((j, i) => `${i + 1}→${j + 1}`).join(', ')}
              </span>
            </>
          )}
        </div>
        <div data-sites={siteMap.map((k) => k + 1).join(',')} className="sym-sites">
          {lastOp ? (
            <>
              &quot;<SymText text={lastOp} />&quot; 실행 후{' '}
            </>
          ) : null}
          자리별 원자 번호(처음 배치의 1, 2, 3, … 자리 순):{' '}
          <span className="mono">{siteMap.map((k) => k + 1).join(', ')}</span>
          {moved ? ' — 같은 자리에 다른 번호가 있습니다.' : ' — 처음 배치와 같습니다.'}
        </div>
      </div>

      <details className="sym-flow" open>
        <summary>점군 판정 흐름도에서 이 분자가 지나는 길</summary>
        <ol>
          {classification.steps.map((s, i) => (
            <li key={i} className={s.answer ? 'sym-yes' : 'sym-no'}>
              <SymText text={s.question} /> <strong>{s.answer ? '예' : '아니오'}</strong>
            </li>
          ))}
          <li className="sym-result">
            결론: <strong><PointGroupName name={classification.group} /></strong>
          </li>
        </ol>
        <p className="viz-caption">
          전체 흐름: 선형인가? → 고차 회전축이 여럿인가(T<sub>d</sub>, O<sub>h</sub>, I<sub>h</sub>)? → 회전축 C<sub>n</sub>이 있는가? → 주축에 수직인 C₂가 n개인가(D
          계열)? → σ<sub>h</sub>가 있는가? → 주축을 포함하는 거울면이 n개인가? → S<sub>2n</sub>이 있는가?
        </p>
      </details>
    </VizFrame>
  );
}

