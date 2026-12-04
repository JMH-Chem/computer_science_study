import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { VolumeData } from '3dmol';
import VizFrame from './VizFrame';
import Chart, { type ChartSeries } from './Chart';
import { onThemeChange, readCssVar, useMolViewer } from './mol3d';
import {
  BOHR_TO_ANGSTROM,
  HARTREE_TO_EV,
  L_LETTERS,
  MAX_L,
  angularNodes,
  energy,
  fillGridPlanes,
  gridGeometry,
  isoValueForProbability,
  meanRadius,
  orbitalLabelParts,
  radialDistribution,
  radialNodePositions,
  radialNodes,
  radialR,
  radiusEnclosing,
  type OrbitalGrid,
} from '../../lib/physics/hydrogen';
import './mol3d.css';

export interface OrbitalViewerProps {
  /** Principal quantum number at start (1..maxN), default 2. */
  n?: number;
  /** Angular momentum quantum number at start (0..n-1), default 1. */
  l?: number;
  /** Real-orbital index at start (-l..l), default 0 (so the default orbital is 2p_z). */
  m?: number;
  /** Largest n offered in the selector (1..4), default 4. */
  maxN?: number;
  height?: number;
}

/** Same phase colors as MOViewer. */
const POS_COLOR = '#2f6fe0';
const NEG_COLOR = '#d96a12';
/**
 * Surface opacity. 3Dmol primes the depth buffer with every transparent surface before blending, so only the
 * frontmost translucent layer is ever drawn: nested shells (2s, 3p, ...) are revealed with the octant cutaway.
 */
const SURFACE_ALPHA = 0.75;
const CHART_POINTS = 400;
/** Show the "computing" overlay only when a recalculation takes longer than this. */
const BUSY_DELAY_MS = 100;
/** Time budget per chunk of grid work, so the page stays responsive. */
const CHUNK_MS = 12;

/** Grid points per axis: larger n means a larger box, so use more points to keep the spacing reasonable. */
function gridPoints(n: number): number {
  return n <= 2 ? 48 : n === 3 ? 56 : 64;
}

/** m values in chemistry order: 0, +1, -1, +2, -2, ... */
function mValues(l: number): number[] {
  const out = [0];
  for (let k = 1; k <= l; k++) out.push(k, -k);
  return out;
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

function fmt(x: number, d: number): string {
  return x.toFixed(d).replace('-', '−');
}

function signed(m: number): string {
  return m > 0 ? `+${m}` : m < 0 ? `−${-m}` : '0';
}

function labelText(n: number, l: number, m: number): string {
  const p = orbitalLabelParts(n, l, m);
  return `${p.shell}${p.sub}`;
}

/**
 * Copy of the grid values with the octant x > 0, y > 0, z > 0 (the one facing the default camera) set to zero,
 * so the isosurfaces close along the cut planes and the nested radial shells become visible.
 */
function cutOctant(g: OrbitalGrid): Float32Array {
  const out = g.values.slice();
  const { N, half, step } = g;
  const first = Math.ceil(half / step + 1e-9); // first index with coordinate > 0
  for (let ix = first; ix < N; ix++)
    for (let iy = first; iy < N; iy++) out.fill(0, (ix * N + iy) * N + first, (ix * N + iy) * N + N);
  return out;
}

/** A Gaussian-cube header (lengths in bohr) for the grid; the values are attached directly afterwards. */
function cubeHeader(g: Omit<OrbitalGrid, 'values'>): string {
  const o = (-g.half).toFixed(6);
  const s = g.step.toFixed(8);
  return [
    'hydrogen-like orbital',
    'analytic psi_nlm, bohr',
    `    1 ${o} ${o} ${o}`,
    `${g.N} ${s} 0 0`,
    `${g.N} 0 ${s} 0`,
    `${g.N} 0 0 ${s}`,
    '    1 1.000000 0.000000 0.000000 0.000000',
    '',
  ].join('\n');
}

interface GridState extends OrbitalGrid {
  key: string;
}

/** Hydrogen atom orbitals psi_nlm computed analytically in the browser, drawn as two-phase isosurfaces. */
export default function OrbitalViewer({ n: n0 = 2, l: l0 = 1, m: m0 = 0, maxN = 4, height = 360 }: OrbitalViewerProps) {
  const uid = useId();
  const nMax = clampInt(maxN, 1, MAX_L + 1);
  const initN = clampInt(n0, 1, nMax);
  const initL = clampInt(l0, 0, initN - 1);
  const initM = clampInt(m0, -initL, initL);

  const { containerRef, viewer, lib, error: viewerError } = useMolViewer();
  const [n, setN] = useState(initN);
  const [l, setL] = useState(initL);
  const [m, setM] = useState(initM);
  const [prob, setProb] = useState(0.9);
  const [showAxes, setShowAxes] = useState(true);
  const [cutaway, setCutaway] = useState(true);
  const [plotMode, setPlotMode] = useState<'P' | 'R'>('P');
  const [grid, setGrid] = useState<GridState | null>(null);
  const [slow, setSlow] = useState(false);
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => onThemeChange(() => setThemeTick((t) => t + 1)), []);

  const changeN = (v: number) => {
    const nl = Math.min(l, v - 1);
    setN(v);
    setL(nl);
    setM((cur) => clampInt(cur, -nl, nl));
  };
  const changeL = (v: number) => {
    setL(v);
    setM((cur) => clampInt(cur, -v, v));
  };

  // Grid: computed in time-boxed chunks of x-planes so the UI never freezes.
  const key = `${n},${l},${m}`;
  useEffect(() => {
    let cancelled = false;
    const geom = gridGeometry(n, l, gridPoints(n));
    const values = new Float32Array(geom.N ** 3);
    let ix = 0;
    let timer = 0;
    const slowTimer = window.setTimeout(() => !cancelled && setSlow(true), BUSY_DELAY_MS);
    const work = () => {
      if (cancelled) return;
      const until = performance.now() + CHUNK_MS;
      while (ix < geom.N && performance.now() < until) {
        fillGridPlanes(n, l, m, geom, values, ix, ix + 1);
        ix++;
      }
      if (ix < geom.N) {
        timer = window.setTimeout(work, 0);
      } else {
        window.clearTimeout(slowTimer);
        setGrid({ ...geom, values, key: `${n},${l},${m}` });
        setSlow(false);
      }
    };
    timer = window.setTimeout(work, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(slowTimer);
    };
  }, [n, l, m]);

  const current = grid && grid.key === key ? grid : null;

  const iso = useMemo(() => (current ? isoValueForProbability(current.values, current.dV, prob) : null), [current, prob]);

  const hasShells = radialNodes(n, l) > 0;
  const cut = cutaway && hasShells;
  const volume = useMemo<VolumeData | null>(() => {
    if (!lib || !current) return null;
    const v = new lib.VolumeData(cubeHeader(current), 'cube');
    v.data = (cut ? cutOctant(current) : current.values) as Float32Array<ArrayBuffer>;
    return v;
  }, [lib, current, cut]);

  // Draw: isosurfaces, nucleus, optional axes. Rotation is kept; zoom follows only when the box size changes.
  const zoomedHalf = useRef<number | null>(null);
  useEffect(() => {
    if (!viewer) return;
    viewer.removeAllShapes();
    viewer.removeAllLabels();
    if (!volume || !current || iso === null) {
      viewer.render();
      return;
    }
    viewer.addIsosurface(volume, { isoval: iso, color: POS_COLOR, alpha: SURFACE_ALPHA, smoothness: 1 });
    viewer.addIsosurface(volume, { isoval: -iso, color: NEG_COLOR, alpha: SURFACE_ALPHA, smoothness: 1 });
    const halfA = current.half * BOHR_TO_ANGSTROM;
    const ink = readCssVar('--text', '#1a1d23');
    const muted = readCssVar('--text-muted', '#565e6b');
    viewer.addSphere({ center: { x: 0, y: 0, z: 0 }, radius: Math.max(0.06, halfA * 0.018), color: ink });
    if (showAxes) {
      const A = halfA * 0.8;
      const r = Math.max(0.015, halfA * 0.004);
      const axes: [string, { x: number; y: number; z: number }][] = [
        ['x', { x: 1, y: 0, z: 0 }],
        ['y', { x: 0, y: 1, z: 0 }],
        ['z', { x: 0, y: 0, z: 1 }],
      ];
      for (const [name, d] of axes) {
        viewer.addCylinder({
          start: { x: -A * d.x, y: -A * d.y, z: -A * d.z },
          end: { x: A * d.x, y: A * d.y, z: A * d.z },
          radius: r,
          color: muted,
          fromCap: 1,
          toCap: 1,
        });
        viewer.addArrow({
          start: { x: A * d.x, y: A * d.y, z: A * d.z },
          end: { x: A * 1.08 * d.x, y: A * 1.08 * d.y, z: A * 1.08 * d.z },
          radius: r * 2.5,
          color: muted,
        });
        viewer.addLabel(name, {
          position: { x: A * 1.16 * d.x, y: A * 1.16 * d.y, z: A * 1.16 * d.z },
          fontColor: ink,
          fontSize: 15,
          backgroundOpacity: 0,
          inFront: true,
          alignment: 'center',
        });
      }
    }
    if (zoomedHalf.current === null) {
      // First draw: chemistry view with z up, x toward the viewer's lower left, y to the right.
      // (3Dmol composes these in model coordinates, so they are listed in reverse screen order.)
      viewer.rotate(20, 'x');
      viewer.rotate(-120, 'y');
      viewer.rotate(-90, 'x');
    }
    if (zoomedHalf.current !== current.half) {
      viewer.zoomTo();
      viewer.zoom(0.9);
      zoomedHalf.current = current.half;
    }
    viewer.render();
  }, [viewer, volume, current, iso, showAxes, themeTick]);

  // Radial plot data (+ vertical marker segments at the radial nodes).
  const nodes = useMemo(() => radialNodePositions(n, l), [n, l]);
  const plot = useMemo(() => {
    const rEnd = radiusEnclosing(n, l, 0.995);
    const f = (r: number) => (plotMode === 'P' ? radialDistribution(n, l, r) : radialR(n, l, r));
    const xs: number[] = [];
    for (let i = 0; i < CHART_POINTS; i++) xs.push((rEnd * i) / (CHART_POINTS - 1));
    let lo = 0;
    let hi = 0;
    for (const r of xs) {
      const v = f(r);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const pad = 0.08 * (hi - lo);
    const yRange: [number, number] = [lo < 0 ? lo - pad : 0, hi + pad];
    // Insert each node twice (duplicate x) and give the marker series a vertical segment there.
    const allX: number[] = [];
    const curve: number[] = [];
    const marks: (number | null)[] = [];
    let k = 0;
    for (const r of xs) {
      while (k < nodes.length && nodes[k] <= r) {
        const rn = nodes[k];
        allX.push(rn, rn);
        curve.push(f(rn), f(rn));
        marks.push(yRange[0], yRange[1]);
        k++;
      }
      allX.push(r);
      curve.push(f(r));
      marks.push(null);
    }
    return { data: [allX, curve, marks] as unknown as number[][], xRange: [0, rEnd] as [number, number], yRange };
  }, [n, l, plotMode, nodes]);

  const series: ChartSeries[] = useMemo(
    () => [
      { label: plotMode === 'P' ? 'r²R²' : 'R', color: '--accent', fill: plotMode === 'P' },
      { label: '방사상 마디', color: '--text-muted', width: 1.5 },
    ],
    [plotMode],
  );

  const parts = orbitalLabelParts(n, l, m);
  const E = energy(n);
  const busy = !viewerError && (!viewer || (slow && !current));

  return (
    <VizFrame
      title="수소 원자 오비탈 3D 뷰어"
      hint="n, l, 오비탈을 고르고 등가면이 담는 확률을 조절하세요. 드래그로 회전, 휠 또는 두 손가락으로 확대합니다."
      question="n을 올리면 오비탈의 크기와 마디 수가 어떻게 변하나요? 2s와 2p의 에너지는 같나요, 다른가요?"
    >
      <div className="mol3d-stage" style={{ height }}>
        <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={`수소 원자 ${labelText(n, l, m)} 오비탈의 3차원 등가면`} />
        {busy && (
          <div className="mol3d-overlay" role="status">
            {viewer ? '계산 중…' : '불러오는 중…'}
          </div>
        )}
        {viewerError && (
          <div className="mol3d-overlay is-error" role="alert">
            <div>
              3D 뷰어를 시작하지 못했습니다.
              <br />
              <code>{viewerError}</code>
            </div>
          </div>
        )}
      </div>

      <p className="mol3d-legend" aria-label="위상 범례">
        <span>
          <span className="mol3d-swatch" style={{ background: POS_COLOR }} />
          양(+) 위상
        </span>
        <span>
          <span className="mol3d-swatch" style={{ background: NEG_COLOR }} />
          음(−) 위상
        </span>
        <span>· 가운데 점: 핵(양성자)</span>
      </p>

      <div className="mol3d-controls">
        <div className="mol3d-field">
          <label htmlFor={`${uid}-n`}>주 양자수 n</label>
          <select id={`${uid}-n`} value={n} onChange={(e) => changeN(Number(e.target.value))}>
            {Array.from({ length: nMax }, (_, i) => i + 1).map((v) => (
              <option key={v} value={v}>
                n = {v}
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-l`}>각운동량 양자수 l</label>
          <select id={`${uid}-l`} value={l} onChange={(e) => changeL(Number(e.target.value))}>
            {Array.from({ length: Math.min(n, MAX_L + 1) }, (_, i) => i).map((v) => (
              <option key={v} value={v}>
                l = {v} ({L_LETTERS[v]})
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-m`}>오비탈 (m)</label>
          <select id={`${uid}-m`} value={m} onChange={(e) => setM(Number(e.target.value))} disabled={l === 0}>
            {mValues(l).map((v) => (
              <option key={v} value={v}>
                {labelText(n, l, v)} (m = {signed(v)})
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-p`}>
            등가면이 담는 확률 <span className="mol3d-value">{Math.round(prob * 100)}%</span>
          </label>
          <input
            id={`${uid}-p`}
            type="range"
            min={0.5}
            max={0.95}
            step={0.05}
            value={prob}
            onChange={(e) => setProb(Number(e.target.value))}
          />
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-ax`} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minHeight: '2.5rem' }}>
            <input id={`${uid}-ax`} type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} />
            좌표축 (x, y, z) 표시
          </label>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-cut`} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minHeight: '2.5rem' }}>
            <input
              id={`${uid}-cut`}
              type="checkbox"
              checked={cut}
              disabled={!hasShells}
              onChange={(e) => setCutaway(e.target.checked)}
            />
            속 보기: 앞쪽 1/8 잘라내기{hasShells ? '' : ' (방사상 마디가 있을 때)'}
          </label>
        </div>
      </div>

      <p className="mol3d-readout" aria-live="polite">
        <strong>
          {parts.shell}
          {parts.sub && <sub>{parts.sub}</sub>} 오비탈
        </strong>{' '}
        (n = {n}, l = {l}, m = {signed(m)})
        <br />
        에너지 E<sub>{n}</sub> = −1/(2·{n}²) = <span className="mono">{fmt(E, 6)} Ha</span> ={' '}
        <span className="mono">{fmt(E * HARTREE_TO_EV, 3)} eV</span>
        <br />
        방사상 마디 n − l − 1 = <span className="mono">{radialNodes(n, l)}</span>개 · 각 마디 l ={' '}
        <span className="mono">{angularNodes(l)}</span>개 · 평균 반지름 ⟨r⟩ ={' '}
        <span className="mono">{fmt(meanRadius(n, l), 1)} bohr</span> (
        <span className="mono">{fmt(meanRadius(n, l) * BOHR_TO_ANGSTROM, 2)} Å</span>)
        {iso !== null && (
          <>
            <br />
            <span style={{ color: 'var(--text-muted)' }}>
              등가면 |ψ| = <span className="mono">{iso.toExponential(2)}</span> bohr<sup>−3/2</sup> (안쪽 확률{' '}
              {Math.round(prob * 100)}%), 격자 {current?.N}³, 상자 ±{fmt(current?.half ?? 0, 1)} bohr
            </span>
          </>
        )}
      </p>

      <div className="mol3d-controls" style={{ marginBottom: '0.5rem' }}>
        <fieldset className="viz-toggle">
          <legend>방사 그래프</legend>
          <label>
            <input type="radio" name={`${uid}-plot`} checked={plotMode === 'P'} onChange={() => setPlotMode('P')} />
            방사 분포 r²R²
          </label>
          <label>
            <input type="radio" name={`${uid}-plot`} checked={plotMode === 'R'} onChange={() => setPlotMode('R')} />
            방사 함수 R
          </label>
        </fieldset>
      </div>
      <Chart
        data={plot.data}
        series={series}
        xLabel="핵으로부터의 거리 r (bohr)"
        yLabel={plotMode === 'P' ? 'r²R² (bohr⁻¹)' : 'R (bohr⁻³ᐟ²)'}
        xRange={plot.xRange}
        yRange={plot.yRange}
        height={220}
        ariaLabel={`${labelText(n, l, m)}의 ${plotMode === 'P' ? '방사 분포 함수 r²R²' : '방사 함수 R'} 그래프, 방사상 마디 ${nodes.length}개`}
      />
      <p className="viz-caption">
        세로 회색 선은 방사상 마디(R = 0)입니다
        {nodes.length > 0 ? `: r = ${nodes.map((r) => r.toFixed(2)).join(', ')} bohr` : ' (이 오비탈에는 없습니다)'}.
      </p>
    </VizFrame>
  );
}
