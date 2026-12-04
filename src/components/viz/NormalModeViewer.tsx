import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import VizFrame from './VizFrame';
import { fetchDataText, onThemeChange, readCssVar, useMolViewer } from './mol3d';
import './mol3d.css';
import { ATOM_RADIUS, chemistryView, clearHandles, fitToRadius, drawBallStick, prefersReducedMotion, type DrawHandles } from './SymmetryViewer';
import {
  classifyTriatomicMode,
  displacedAtoms,
  quantumKcalPerMol,
  zeroPointEnergyKcalPerMol,
  type Atom,
  type TriatomicModeKind,
  type Vec3,
} from '../../lib/physics/symmetry';
import { autoBonds } from '../../lib/physics/molecules-sym';
import { formatSig } from '../../lib/units';

/** Data contract (docs/work-orders.md §8, M3): public/data/h2o_normal_modes.json. */
export interface NormalModeData {
  meta: { method?: string; basis?: string; program?: string; [k: string]: unknown };
  atoms: Atom[];
  modes: { index: number; frequency: number; label: string; displacements: Vec3[]; symmetry?: string }[];
}

function parseModes(text: string): NormalModeData {
  const d = JSON.parse(text) as NormalModeData;
  if (!d || !Array.isArray(d.atoms) || !Array.isArray(d.modes) || d.modes.length === 0) throw new Error('atoms 또는 modes 항목이 없습니다.');
  for (const a of d.atoms)
    if (typeof a.el !== 'string' || ![a.x, a.y, a.z].every(Number.isFinite)) throw new Error('atoms 형식이 계약과 다릅니다.');
  for (const m of d.modes) {
    if (!Number.isFinite(m.frequency) || !Array.isArray(m.displacements) || m.displacements.length !== d.atoms.length)
      throw new Error(`모드 ${m.index}의 형식이 계약과 다릅니다.`);
  }
  return d;
}

const KIND_TEXT: Record<TriatomicModeKind, string> = {
  bend: '굽힘: 두 결합 길이는 거의 그대로이고 결합각이 벌어졌다 오므라듭니다.',
  'sym-stretch': '대칭 신축: 두 결합이 같은 위상으로 함께 늘어났다 줄어듭니다.',
  'asym-stretch': '비대칭 신축: 한 결합이 늘어날 때 다른 결합은 줄어듭니다.',
};
const KIND_SHORT: Record<TriatomicModeKind, string> = { bend: '굽힘', 'sym-stretch': '대칭 신축', 'asym-stretch': '비대칭 신축' };

export interface NormalModeViewerProps {
  /** JSON path relative to public/data (contract format). */
  src?: string;
  /** Initially selected mode (array position, 0-based). */
  initialMode?: number;
  /** Initial amplitude in Å for the largest atomic displacement. */
  amplitude?: number;
  height?: number;
  title?: string;
  hint?: string;
  question?: string;
}

export default function NormalModeViewer({
  src = 'h2o_normal_modes.json',
  initialMode = 0,
  amplitude: initialAmplitude = 0.25,
  height = 340,
  title = '정상 모드 진동 보기',
  hint = '모드를 고르고 재생하세요. 진폭·속도는 슬라이더로, 3D 그림은 드래그로 회전합니다.',
  question = '대칭 신축과 비대칭 신축에서 두 H 원자의 움직임은 위상이 어떻게 다른가요?',
}: NormalModeViewerProps) {
  const uid = useId();
  const { containerRef, viewer, error: viewerError } = useMolViewer();
  const [data, setData] = useState<NormalModeData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modeIdx, setModeIdx] = useState(initialMode);
  const [amp, setAmp] = useState(initialAmplitude);
  const [speed, setSpeed] = useState(0.8);
  const [playing, setPlaying] = useState(false);
  const [arrows, setArrows] = useState(true);
  const [ghost, setGhost] = useState(true);
  const [themeTick, setThemeTick] = useState(0);
  const atomHandles = useRef<DrawHandles>({ shapes: [], labels: [] });
  const arrowHandles = useRef<DrawHandles>({ shapes: [], labels: [] });
  const phase = useRef(0);
  const raf = useRef<number | null>(null);
  const viewDone = useRef(false);

  useEffect(() => onThemeChange(() => setThemeTick((t) => t + 1)), []);
  useEffect(() => {
    if (!prefersReducedMotion()) setPlaying(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    fetchDataText(src)
      .then((t) => {
        if (cancelled) return;
        const d = parseModes(t);
        setData(d);
        setModeIdx((i) => Math.min(Math.max(0, i), d.modes.length - 1));
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [src, reloadKey]);

  const bonds = useMemo(() => (data ? autoBonds(data.atoms) : []), [data]);
  const mode = data?.modes[Math.min(modeIdx, data.modes.length - 1)] ?? null;
  const kinds = useMemo(() => (data ? data.modes.map((m) => classifyTriatomicMode(data.atoms, m.displacements)) : []), [data]);
  const kind = data ? kinds[Math.min(modeIdx, data.modes.length - 1)] : null;
  const zpe = useMemo(() => (data ? zeroPointEnergyKcalPerMol(data.modes.map((m) => m.frequency)) : null), [data]);

  const draw = useCallback(
    (ph: number) => {
      if (!viewer || !data || !mode) return;
      clearHandles(viewer, atomHandles.current);
      // Atoms and bonds are drawn semi-transparent while arrows are shown, so an arrow lying along a bond stays visible.
      const alpha = arrows && ghost ? 0.5 : 1;
      atomHandles.current = drawBallStick(viewer, displacedAtoms(data.atoms, mode.displacements, amp, ph), bonds, undefined, alpha);
      viewer.render();
    },
    [viewer, data, mode, amp, bonds, arrows, ghost],
  );

  // Arrows at the equilibrium positions, along the displacement (length proportional to |d|).
  useEffect(() => {
    if (!viewer) return;
    clearHandles(viewer, arrowHandles.current);
    if (arrows && data && mode) {
      const color = readCssVar('--accent', '#1a4fc4');
      const scale = 0.5 + 2 * amp;
      data.atoms.forEach((a, i) => {
        const d = mode.displacements[i];
        const len = Math.hypot(d[0], d[1], d[2]);
        if (len < 0.05) return;
        // Start on the atom's surface (not at its centre) so the shaft is not buried inside the sphere.
        const r0 = (ATOM_RADIUS[a.el] ?? 0.34) + 0.03;
        const u = [d[0] / len, d[1] / len, d[2] / len];
        arrowHandles.current.shapes.push(
          viewer.addArrow({
            start: { x: a.x + r0 * u[0], y: a.y + r0 * u[1], z: a.z + r0 * u[2] },
            end: { x: a.x + r0 * u[0] + scale * d[0], y: a.y + r0 * u[1] + scale * d[1], z: a.z + r0 * u[2] + scale * d[2] },
            radius: 0.055,
            radiusRatio: 2.2,
            mid: 0.75,
            color,
          }),
        );
      });
    }
    draw(phase.current);
  }, [viewer, arrows, data, mode, amp, draw, themeTick]);

  // Camera once the first structure is in.
  useEffect(() => {
    if (!viewer || !data || viewDone.current) return;
    draw(phase.current);
    // The contract geometry lies in the yz plane: look along x (slightly rotated) to see the plane nearly face-on.
    chemistryView(viewer, 15, 20);
    fitToRadius(viewer, Math.max(...data.atoms.map((a) => Math.hypot(a.x, a.y, a.z))) + 0.9);
    viewer.zoom(1.5);
    viewer.render();
    viewDone.current = true;
  }, [viewer, data, draw]);

  // Animation loop: phase advances by 2*pi*speed per second; stops on pause, mode change and unmount.
  useEffect(() => {
    if (!playing || !viewer || !data) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      phase.current = (phase.current + 2 * Math.PI * speed * dt) % (2 * Math.PI);
      draw(phase.current);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
    };
  }, [playing, viewer, data, speed, draw, modeIdx]);

  useEffect(() => {
    phase.current = 0;
  }, [modeIdx]);

  const error = viewerError ?? loadError;
  const meta = data?.meta;
  const freq = mode?.frequency ?? 0;

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="mol3d-stage" style={{ height }}>
        <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={mode ? `정상 모드 ${mode.label}(${kind ? KIND_SHORT[kind] : ''}, ${mode.frequency.toFixed(1)} cm⁻¹)의 진동 애니메이션. ${playing ? '재생 중' : '정지'}${arrows ? ', 변위 화살표 표시' : ''}.` : '정상 모드 뷰어'} />
        {!error && (!viewer || !data) && (
          <div className="mol3d-overlay" role="status">
            불러오는 중…
          </div>
        )}
        {error && (
          <div className="mol3d-overlay is-error" role="alert">
            <div>
              {viewerError ? '3D 뷰어를 시작하지 못했습니다.' : '진동 데이터를 불러오지 못했습니다.'}
              <br />
              <code>{error}</code>
            </div>
            {!viewerError && (
              <button type="button" className="mol3d-btn" onClick={() => setReloadKey((k) => k + 1)}>
                다시 시도
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mol3d-controls">
        <div className="mol3d-field mol3d-field-wide">
          <label htmlFor={`${uid}-mode`}>정상 모드</label>
          <select id={`${uid}-mode`} value={modeIdx} onChange={(e) => setModeIdx(Number(e.target.value))} disabled={!data}>
            {data?.modes.map((m, i) => (
              <option key={m.index} value={i}>
                {m.label} — {m.frequency.toFixed(1)} cm⁻¹
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-amp`}>
            진폭 <span className="mol3d-value">{amp.toFixed(2)} Å</span>
          </label>
          <input id={`${uid}-amp`} type="range" min={0.05} max={0.5} step={0.05} value={amp} onChange={(e) => setAmp(Number(e.target.value))} />
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-speed`}>
            화면 속도 <span className="mol3d-value">{speed.toFixed(1)} 회/초</span>
          </label>
          <input id={`${uid}-speed`} type="range" min={0.2} max={2} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
        </div>
        <button type="button" className="mol3d-btn nm-play" onClick={() => setPlaying((p) => !p)} disabled={!data || !viewer} aria-pressed={playing}>
          {playing ? '정지' : '재생'}
        </button>
        <label className="viz-check">
          <input type="checkbox" checked={arrows} onChange={(e) => setArrows(e.target.checked)} />
          변위 화살표
        </label>
        <label className="viz-check">
          <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} disabled={!arrows} />
          화살표가 보이게 원자·결합 반투명
        </label>
      </div>

      {data && mode && (
        <div className="mol3d-readout" aria-live="polite">
          <div>
            <strong>{mode.label}</strong>: 파수 <span className="mono">{mode.frequency.toFixed(1)} cm⁻¹</span>
            {freq > 0 && (
              <>
                , 조화 진동 양자 ħω = <span className="mono">{formatSig(quantumKcalPerMol(freq), 4)} kcal/mol</span>
              </>
            )}
            {freq <= 0 && ' (허수 진동수: 극소점이 아닌 구조)'}
          </div>
          {kind && <div className="nm-kind">{KIND_TEXT[kind]}</div>}
          <div>
            영점 에너지(조화 근사) ½Σħω = <span className="mono">{zpe !== null ? formatSig(zpe, 4) : '—'} kcal/mol</span>
          </div>
          <div className="viz-caption">
            계산 수준: {meta?.method ?? '?'}/{meta?.basis ?? '?'} ({meta?.program ?? '프로그램 정보 없음'}). 조화 근사 진동수이며 비조화 보정이나 보정
            계수가 적용되지 않았으므로 실험의 기본 진동수와 같지 않습니다. 애니메이션은 실제 진동보다 훨씬 느리게 재생하며, 진폭도 보기 쉽게 키운
            것입니다.
          </div>
        </div>
      )}

      {data && (
        <div className="nm-table-wrap">
          <table className="nm-table">
            <caption className="viz-sr-only">정상 모드 목록</caption>
            <thead>
              <tr>
                <th scope="col">모드</th>
                <th scope="col">파수 (cm⁻¹)</th>
                <th scope="col">ħω (kcal/mol)</th>
                <th scope="col">움직임</th>
              </tr>
            </thead>
            <tbody>
              {data.modes.map((m, i) => (
                <tr key={m.index} className={i === modeIdx ? 'is-current' : undefined}>
                  <th scope="row">{m.label}</th>
                  <td className="mono">{m.frequency.toFixed(1)}</td>
                  <td className="mono">{m.frequency > 0 ? formatSig(quantumKcalPerMol(m.frequency), 4) : '—'}</td>
                  <td>{kinds[i] ? KIND_SHORT[kinds[i] as TriatomicModeKind] : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </VizFrame>
  );
}
