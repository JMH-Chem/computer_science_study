import { useEffect, useId, useMemo, useRef, useState } from 'react';
import VizFrame from './VizFrame';
import Chart, { type ChartSeries } from './Chart';
import { applyMolStyle, useMolViewer } from './mol3d';
import './mol3d.css';
import {
  angleDistance,
  findExtrema,
  metaNumber,
  metaNumbersMatching,
  nearestIndex,
  methodLabel,
  useJsonData,
  validateTorsion,
  withSegments,
  xyzText,
  type XyzAtom,
} from '../../lib/data-json';
import { boltzmannRatio, degenerateFraction } from '../../lib/physics/forcefield';

export interface ButaneTorsionProps {
  /** File under public/data. */
  src?: string;
  /** Dihedral (degrees) shown first; the nearest scan point is used. Default 180 (anti). */
  initialDihedral?: number;
  /** Temperature for the Boltzmann populations (K). */
  temperature?: number;
}

const FRAME_MS = 130;

/**
 * Shared by the scan widgets: one 3Dmol viewer showing frame `index` of `frames`. `rotateXDeg` turns the camera once when fitting
 * (use 90 for a scan whose molecule lies in the xz plane, so it is seen face-on).
 * The camera is fitted once to the union of all frames, so the molecule does not jump while it animates.
 */
export function useFrameViewer(frames: XyzAtom[][] | null, index: number, rotateXDeg = 0) {
  const { containerRef, viewer, error } = useMolViewer();
  const fittedFor = useRef<XyzAtom[][] | null>(null);

  useEffect(() => {
    if (!viewer || !frames || frames.length === 0) return;
    try {
      if (fittedFor.current !== frames) {
        viewer.removeAllModels();
        viewer.addModel(xyzText(frames.flat(), 'all frames'), 'xyz');
        viewer.zoomTo();
        viewer.zoom(1.05);
        if (rotateXDeg) viewer.rotate(rotateXDeg, 'x');
        fittedFor.current = frames;
      }
      viewer.removeAllModels();
      viewer.addModel(xyzText(frames[Math.min(index, frames.length - 1)]), 'xyz');
      applyMolStyle(viewer, 'ballstick');
      viewer.render();
    } catch {
      /* viewer disposed during unmount */
    }
  }, [viewer, frames, index, rotateXDeg]);

  return { containerRef, ready: !!viewer, error };
}

function Newman({ phi }: { phi: number }) {
  const R = 46;
  const L = 78;
  const c = 90;
  const pt = (deg: number, len: number) => {
    const a = (deg * Math.PI) / 180;
    return [c + len * Math.sin(a), c - len * Math.cos(a)] as const;
  };
  const front = [0, 120, 240];
  const back = [phi, phi + 120, phi + 240];
  return (
    <svg className="viz-svg viz-newman" viewBox="-8 -8 196 196" role="img" aria-label={`뉴먼 투영: 앞쪽 탄소의 메틸과 뒤쪽 탄소의 메틸 사이의 이면각 ${phi.toFixed(0)}도`}>
      <circle cx={c} cy={c} r={R} fill="none" stroke="var(--text)" strokeWidth={2} />
      {back.map((a, i) => {
        const [x1, y1] = pt(a, R);
        const [x2, y2] = pt(a, L);
        const [tx, ty] = pt(a, L + 9);
        return (
          <g key={`b${i}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--text-muted)" strokeWidth={3} strokeLinecap="round" />
            <text x={tx} y={ty} fontSize={11} textAnchor="middle" dominantBaseline="middle" className="viz-muted">{i === 0 ? 'CH₃' : 'H'}</text>
          </g>
        );
      })}
      {front.map((a, i) => {
        const [x2, y2] = pt(a, L - 14);
        const [tx, ty] = pt(a, L - 2);
        return (
          <g key={`f${i}`}>
            <line x1={c} y1={c} x2={x2} y2={y2} stroke="var(--accent)" strokeWidth={3} strokeLinecap="round" />
            <text x={tx} y={ty} fontSize={11} textAnchor="middle" dominantBaseline="middle" style={{ fill: 'var(--accent)' }}>{i === 0 ? 'CH₃' : 'H'}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function ButaneTorsion({ src = 'butane_torsion.json', initialDihedral = 180, temperature = 298.15 }: ButaneTorsionProps) {
  const uid = useId();
  const { data, error: loadError, loading, reload } = useJsonData(src, validateTorsion);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const pts = data?.points ?? null;
  const n = pts?.length ?? 0;
  const dih = useMemo(() => (pts ? pts.map((p) => p.dihedral) : []), [pts]);
  const rel = useMemo(() => (pts ? pts.map((p) => p.relEnergy) : []), [pts]);
  const frames = useMemo(() => (pts ? pts.map((p) => p.xyz) : null), [pts]);

  useEffect(() => {
    if (dih.length) setIdx(nearestIndex(dih, initialDihedral, true));
  }, [dih, initialDihedral]);

  useEffect(() => {
    if (!playing || n < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % n), FRAME_MS);
    return () => clearInterval(t);
  }, [playing, n]);

  const { containerRef, ready, error: viewerError } = useFrameViewer(frames, idx);

  const periodic = useMemo(() => dih.length > 1 && Math.max(...dih) - Math.min(...dih) > 300, [dih]);

  const analysis = useMemo(() => {
    if (!pts) return null;
    const ex = findExtrema(dih, rel, periodic);
    const mins = ex.filter((e) => e.kind === 'min');
    const maxs = ex.filter((e) => e.kind === 'max');
    const anti = mins.length ? mins.reduce((a, b) => (Math.abs(angleDistance(a.coord, 180)) <= Math.abs(angleDistance(b.coord, 180)) ? a : b)) : null;
    const gaucheMins = mins.filter((m) => anti && m.index !== anti.index && Math.abs(angleDistance(m.coord, 180)) > 90);
    const gauche = gaucheMins.length ? gaucheMins.reduce((a, b) => (a.rel <= b.rel ? a : b)) : null;
    const scanGap = anti && gauche ? gauche.rel - anti.rel : null;
    const eclipsed = maxs.length ? maxs.reduce((a, b) => (a.rel >= b.rel ? a : b)) : null;
    return { mins, maxs, anti, gauche, scanGap, eclipsed };
  }, [pts, dih, rel, periodic]);

  const chart = useMemo(() => {
    if (!pts) return null;
    const order = dih.map((_d, i) => i).sort((a, b) => dih[a] - dih[b]);
    const xs = order.map((i) => dih[i]);
    const ys = order.map((i) => rel[i]);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = (hi - lo) * 0.08 || 1;
    const yRange: [number, number] = [Math.min(0, lo) - pad * 0.4, hi + pad];
    const dmin = xs[0];
    const dmax = xs[xs.length - 1];
    const refs: number[] = [];
    for (const a of [0, 60, -60, 180]) for (let k = -2; k <= 2; k++) {
      const v = a + 360 * k;
      if (v >= dmin - 1e-6 && v <= dmax + 1e-6 && !refs.some((r) => Math.abs(r - v) < 1e-6)) refs.push(v);
    }
    refs.sort((a, b) => a - b);
    const cur = dih[Math.min(idx, n - 1)];
    const curE = rel[Math.min(idx, n - 1)];
    const mk = (hi - lo) * 0.015;
    const data = withSegments(xs, [ys], [
      ...refs.map((x) => ({ x, y0: yRange[0], y1: yRange[1] })),
      { x: cur, y0: yRange[0], y1: curE },
      { x: cur, y0: curE - mk, y1: curE + mk },
    ]);
    const series: ChartSeries[] = [
      { label: '상대 에너지', color: '--accent', width: 3 },
      ...refs.map((x) => ({ label: `기준 ${x}`, color: '--border', width: 1 })),
      { label: '현재 이면각', color: '--text-muted', width: 1 },
      { label: '현재 점', color: '--track-math', width: 9 },
    ];
    return { data, series, yRange, xRange: [dmin, dmax] as [number, number], refs };
  }, [pts, dih, rel, idx, n]);

  const error = loadError ?? viewerError;
  const cur = pts && idx < n ? pts[idx] : null;

  const metaGap = data ? metaNumber(data.meta.antiGaucheGap) : null;
  const barrierMeta = data ? metaNumbersMatching(data.meta, 'barrier') : [];
  const dE = metaGap ?? analysis?.scanGap ?? null;
  const ratio = dE !== null ? boltzmannRatio(dE, temperature) : null;
  const gFrac = dE !== null ? degenerateFraction(dE, temperature, 2) : null;

  return (
    <VizFrame
      title="부탄의 비틀림 (Butane torsion)"
      hint="슬라이더(←→ 키)로 가운데 C–C 결합의 이면각을 바꾸면 3D 구조와 곡선 위의 점이 함께 움직입니다. 재생 버튼은 스캔 점을 차례로 보여 줍니다. 구조는 드래그로 돌려 볼 수 있습니다."
      question="anti와 gauche 중 어느 쪽이 더 낮은가요? 두 극소 사이의 장벽을 넘는 데 필요한 에너지는 anti–gauche 차이보다 얼마나 큰가요? gauche가 둘이라는 사실은 분율에 어떤 영향을 주나요?"
    >
      {data && (
        <p className="viz-caption viz-level">
          계산 수준: {methodLabel(data.meta)} / {data.meta.basis} ({data.meta.program})
        </p>
      )}
      {error && (
        <div className="viz-state is-error" role="alert">
          <p>데이터를 불러오지 못했습니다.</p>
          <code>{error}</code>
          {loadError && <button type="button" className="viz-button" onClick={reload}>다시 시도</button>}
        </div>
      )}
      {!error && loading && <div className="viz-state" role="status">데이터를 불러오는 중…</div>}

      {data && !loadError && chart && cur && (
        <div className="viz-controls">
          <div className="viz-control">
            <label htmlFor={`${uid}-phi`}>
              이면각 φ = <span className="viz-value">{cur.dihedral.toFixed(0)}°</span>
            </label>
            <input
              id={`${uid}-phi`}
              type="range"
              min={0}
              max={n - 1}
              step={1}
              value={idx}
              aria-valuetext={`${cur.dihedral.toFixed(0)}도, 상대 에너지 ${cur.relEnergy.toFixed(2)} kcal/mol`}
              onChange={(e) => {
                setPlaying(false);
                setIdx(Number(e.target.value));
              }}
            />
          </div>
          <div className="viz-control">
            <span className="viz-label">회전 애니메이션</span>
            <button type="button" className="viz-button" onClick={() => setPlaying((p) => !p)}>
              {playing ? '정지' : '재생'}
            </button>
          </div>
        </div>
      )}

      {/* The 3D stage stays mounted while data loads: the viewer hook needs its container at mount time. */}
      <div className="viz-grid-2" style={loadError ? { display: 'none' } : undefined}>
        <div>
          {chart && cur && !loadError && (
            <>
              <Chart
                data={chart.data}
                series={chart.series}
                xLabel="이면각 φ (°)"
                yLabel="상대 에너지 (kcal/mol)"
                xRange={chart.xRange}
                yRange={chart.yRange}
                height={300}
                ariaLabel={`부탄 이면각 스캔의 상대 에너지. 현재 φ=${cur.dihedral.toFixed(0)}도에서 ${cur.relEnergy.toFixed(2)} kcal/mol`}
              />
              <p className="viz-caption">
                회색 세로선은 기준 각도({chart.refs.map((r) => `${r}°`).join(', ')})입니다. 0°는 메틸이 겹친 syn, ±60° 근처는 gauche, ±180°는 anti입니다. 붉은 점이 현재 구조입니다.
              </p>
            </>
          )}
        </div>
        <div>
          <div className="mol3d-stage" style={{ height: 300 }}>
            <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={cur ? `부탄의 3차원 구조, 이면각 ${cur.dihedral.toFixed(0)}도` : '부탄의 3차원 구조'} />
            {!ready && !error && <div className="mol3d-overlay" role="status">불러오는 중…</div>}
          </div>
          {cur && !loadError && (
            <>
              <Newman phi={cur.dihedral} />
              <p className="viz-caption">뉴먼 투영: 강조색 선이 앞쪽 탄소, 회색 선이 뒤쪽 탄소의 결합입니다. 뒤쪽이 시계 방향으로 돌면 φ가 커지도록 그렸습니다.</p>
            </>
          )}
        </div>
      </div>

      {data && !loadError && chart && cur && (
        <>
          <dl className="viz-readout">
            <div><dt>현재 이면각</dt><dd>{cur.dihedral.toFixed(1)}°</dd></div>
            <div><dt>상대 에너지</dt><dd>{cur.relEnergy.toFixed(3)} kcal/mol</dd></div>
            {metaGap !== null && <div><dt>anti–gauche 차 (계산 데이터)</dt><dd>{metaGap.toFixed(3)} kcal/mol</dd></div>}
            {analysis?.scanGap != null && <div><dt>anti–gauche 차 (스캔 점에서 읽음)</dt><dd>{analysis.scanGap.toFixed(3)} kcal/mol</dd></div>}
            {analysis?.eclipsed && <div><dt>가장 높은 극대 (φ = {analysis.eclipsed.coord.toFixed(0)}°)</dt><dd>{analysis.eclipsed.rel.toFixed(2)} kcal/mol</dd></div>}
            {barrierMeta.map((b, k) => (
              <div key={b.key}><dt>장벽{barrierMeta.length > 1 ? ` ${k + 1}` : ''} (계산 데이터)</dt><dd>{b.value.toFixed(3)} kcal/mol</dd></div>
            ))}
          </dl>
          {analysis && (analysis.mins.length > 0 || analysis.maxs.length > 0) && (
            <p className="viz-caption">
              스캔에서 찾은 극소: {analysis.mins.map((m) => `${m.coord.toFixed(0)}° (${m.rel.toFixed(2)})`).join(', ')}.
              극대: {analysis.maxs.map((m) => `${m.coord.toFixed(0)}° (${m.rel.toFixed(2)})`).join(', ')} (kcal/mol).
            </p>
          )}

          {ratio !== null && gFrac !== null && dE !== null && (
            <div className="viz-boltz">
              <h4 className="viz-subtitle">볼츠만 분포 ({temperature} K)</h4>
              <dl className="viz-readout">
                <div><dt>gauche 하나 : anti = exp(−ΔE/RT)</dt><dd>{ratio.toFixed(3)} : 1</dd></div>
                <div><dt>gauche 전체 (축퇴 2)</dt><dd>{(gFrac * 100).toFixed(1)} %</dd></div>
                <div><dt>anti</dt><dd>{((1 - gFrac) * 100).toFixed(1)} %</dd></div>
              </dl>
              <p className="viz-caption">
                ΔE = {dE.toFixed(3)} kcal/mol{metaGap !== null ? ' (계산 데이터의 값)' : ' (스캔에서 읽은 값)'}. gauche 형태가 ±60° 두 개이므로 전체 분율은 2x/(1 + 2x), x = exp(−ΔE/RT)입니다. 전자 에너지 차만 쓴 값이며 진동·엔트로피 기여는 없습니다.
              </p>
            </div>
          )}
        </>
      )}
    </VizFrame>
  );
}
