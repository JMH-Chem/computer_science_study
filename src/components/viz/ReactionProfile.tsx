import { useEffect, useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart, { type ChartSeries } from './Chart';
import { metaNumber, methodLabel, nearestIndex, useJsonData, validateProfile, withSegments } from '../../lib/data-json';
import { useFrameViewer } from './ButaneTorsion';
import './mol3d.css';

export interface ReactionProfileProps {
  /** File under public/data (same format as hcn_isomerization.json). */
  src?: string;
  /** Widget title. */
  title?: string;
  /** Coordinate value shown first (nearest scan point). Default: the first point (reactant). */
  initialAngle?: number;
}

const FRAME_MS = 140;

export default function ReactionProfile({
  src = 'hcn_isomerization.json',
  title = '반응 경로 프로필 (Reaction profile)',
  initialAngle,
}: ReactionProfileProps) {
  const uid = useId();
  const { data, error: loadError, loading, reload } = useJsonData(src, validateProfile);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const pts = data?.points ?? null;
  const n = pts?.length ?? 0;
  const frames = useMemo(() => (pts ? pts.map((p) => p.xyz) : null), [pts]);
  const coord = useMemo(() => (pts ? pts.map((p) => p.angle) : []), [pts]);

  useEffect(() => {
    if (coord.length) setIdx(initialAngle === undefined ? 0 : nearestIndex(coord, initialAngle));
  }, [coord, initialAngle]);

  useEffect(() => {
    if (!playing || n < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % n), FRAME_MS);
    return () => clearInterval(t);
  }, [playing, n]);

  const { containerRef, ready, error: viewerError } = useFrameViewer(frames, idx, 90);

  const stats = useMemo(() => {
    if (!pts) return null;
    const ref = pts[0].relEnergy;
    const rel = pts.map((p) => p.relEnergy - ref);
    let iMax = 0;
    rel.forEach((e, i) => {
      if (e > rel[iMax]) iMax = i;
    });
    const iProd = n - 1;
    const meta = data!.meta;
    const tsObj = meta.ts;
    const tsRel = metaNumber(tsObj, ['relEnergy', 'rel']);
    const tsBarrier =
      tsObj !== null && typeof tsObj === 'object' && !Array.isArray(tsObj) && typeof (tsObj as Record<string, unknown>).barrier === 'number'
        ? ((tsObj as Record<string, unknown>).barrier as number)
        : tsRel !== null
          ? tsRel - ref
          : null;
    const tsAngle = metaNumber(tsObj !== null && typeof tsObj === 'object' ? (tsObj as Record<string, unknown>).angle : null);
    const nameOf = (o: unknown, fallback: string) =>
      o !== null && typeof o === 'object' && typeof (o as Record<string, unknown>).name === 'string' ? ((o as Record<string, unknown>).name as string) : fallback;
    const imag = metaNumber(tsObj !== null && typeof tsObj === 'object' ? (tsObj as Record<string, unknown>).imaginaryFrequency : null);
    return {
      rel, iMax, iProd, barrier: rel[iMax], reaction: rel[iProd], tsBarrier, tsAngle, imag,
      reactantName: nameOf(meta.reactant, '반응물'),
      productName: nameOf(meta.product, '생성물'),
    };
  }, [pts, n, data]);

  const chart = useMemo(() => {
    if (!pts || !stats) return null;
    const order = coord.map((_c, i) => i).sort((a, b) => coord[a] - coord[b]);
    const xs = order.map((i) => coord[i]);
    const ys = order.map((i) => stats.rel[i]);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = (hi - lo) * 0.08 || 1;
    const yRange: [number, number] = [lo - pad, hi + pad];
    const i = Math.min(idx, n - 1);
    const mk = (hi - lo) * 0.015;
    const data = withSegments(xs, [ys], [
      { x: coord[0], y0: yRange[0], y1: yRange[1] },
      { x: coord[stats.iProd], y0: yRange[0], y1: yRange[1] },
      { x: coord[stats.iMax], y0: yRange[0], y1: yRange[1] },
      { x: coord[i], y0: yRange[0], y1: stats.rel[i] },
      { x: coord[i], y0: stats.rel[i] - mk, y1: stats.rel[i] + mk },
    ]);
    const series: ChartSeries[] = [
      { label: '상대 에너지', color: '--accent', width: 3 },
      { label: stats.reactantName, color: '--track-organic', width: 2 },
      { label: stats.productName, color: '--track-quantum-basics', width: 2 },
      { label: '스캔 최대점', color: '--track-simulation', width: 2 },
      { label: '현재 위치', color: '--text-muted', width: 1 },
      { label: '현재 점', color: '--track-math', width: 9 },
    ];
    return { data, series, yRange, xRange: [xs[0], xs[xs.length - 1]] as [number, number] };
  }, [pts, stats, coord, idx, n]);

  const error = loadError ?? viewerError;
  const cur = pts && stats && idx < n ? pts[idx] : null;
  const unit = data?.coordinate.unit ?? '';
  const fmt = (v: number) => `${v.toFixed(1)}${unit === 'deg' || unit === '°' ? '°' : ` ${unit}`}`;

  return (
    <VizFrame
      title={title}
      hint="슬라이더(←→ 키)로 반응 좌표를 옮기면 3D 구조와 곡선 위의 점이 함께 움직입니다. 재생 버튼은 반응물에서 생성물까지 차례로 보여 줍니다. 구조는 드래그로 돌려 볼 수 있습니다."
      question="에너지가 가장 높은 점에서 구조는 반응물·생성물과 어떻게 다른가요? 장벽과 반응 에너지 중 어느 쪽이 더 큰가요?"
    >
      {data && (
        <p className="viz-caption viz-level">
          계산 수준: {methodLabel(data.meta)} / {data.meta.basis} ({data.meta.program}). 반응 좌표: {data.coordinate.name} ({data.coordinate.unit}).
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

      {data && !loadError && chart && cur && stats && (
        <div className="viz-controls">
          <div className="viz-control">
            <label htmlFor={`${uid}-x`}>
              {data.coordinate.name} = <span className="viz-value">{fmt(cur.angle)}</span>
            </label>
            <input
              id={`${uid}-x`}
              type="range"
              min={0}
              max={n - 1}
              step={1}
              value={idx}
              aria-valuetext={`${fmt(cur.angle)}, ${stats.reactantName} 기준 ${stats.rel[idx].toFixed(1)} kcal/mol`}
              onChange={(e) => {
                setPlaying(false);
                setIdx(Number(e.target.value));
              }}
            />
          </div>
          <div className="viz-control">
            <span className="viz-label">애니메이션</span>
            <button type="button" className="viz-button" onClick={() => setPlaying((p) => !p)}>
              {playing ? '정지' : '재생'}
            </button>
          </div>
        </div>
      )}

      {/* The 3D stage stays mounted while data loads: the viewer hook needs its container at mount time. */}
      <div className="viz-grid-2" style={loadError ? { display: 'none' } : undefined}>
        <div>
          {chart && cur && stats && !loadError && data && (
            <>
              <Chart
                data={chart.data}
                series={chart.series}
                xLabel={`${data.coordinate.name} (${data.coordinate.unit})`}
                yLabel="E − E(반응물) (kcal/mol)"
                xRange={chart.xRange}
                yRange={chart.yRange}
                height={300}
                ariaLabel={`반응 프로필. 장벽 ${stats.barrier.toFixed(1)} kcal/mol, 반응 에너지 ${stats.reaction.toFixed(1)} kcal/mol. 현재 ${fmt(cur.angle)}에서 ${stats.rel[idx].toFixed(1)} kcal/mol`}
              />
              <ul className="viz-legend" aria-label="범례">
                <li><span className="viz-swatch" style={{ background: 'var(--track-organic)' }} />{stats.reactantName} ({fmt(coord[0])})</li>
                <li><span className="viz-swatch" style={{ background: 'var(--track-quantum-basics)' }} />{stats.productName} ({fmt(coord[stats.iProd])})</li>
                <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />스캔 최대점 ({fmt(coord[stats.iMax])})</li>
              </ul>
            </>
          )}
        </div>
        <div>
          <div className="mol3d-stage" style={{ height: 300 }}>
            <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={cur ? `반응 좌표 ${fmt(cur.angle)}에서의 3차원 구조` : '반응 구조'} />
            {!ready && !error && <div className="mol3d-overlay" role="status">불러오는 중…</div>}
          </div>
        </div>
      </div>

      {data && !loadError && chart && cur && stats && (
        <>
          <dl className="viz-readout">
            <div><dt>현재 위치</dt><dd>{fmt(cur.angle)}</dd></div>
            <div><dt>현재 상대 에너지</dt><dd>{stats.rel[idx].toFixed(2)} kcal/mol</dd></div>
            <div><dt>장벽 (스캔 최대점 − {stats.reactantName})</dt><dd>{stats.barrier.toFixed(2)} kcal/mol</dd></div>
            <div><dt>반응 에너지 ({stats.productName} − {stats.reactantName})</dt><dd>{stats.reaction.toFixed(2)} kcal/mol</dd></div>
            {stats.tsBarrier !== null && <div><dt>전이상태 최적화로 구한 장벽</dt><dd>{stats.tsBarrier.toFixed(2)} kcal/mol</dd></div>}
            {stats.tsAngle !== null && <div><dt>전이상태의 각도</dt><dd>{fmt(stats.tsAngle)}</dd></div>}
            {stats.imag !== null && <div><dt>전이상태의 허수 진동수</dt><dd>{stats.imag.toFixed(0)}i cm⁻¹</dd></div>}
          </dl>
          <p className="viz-caption">
            주의: 스캔의 최대점은 전이상태(transition state)의 근사일 뿐입니다. 한 좌표만 고정하고 나머지를 맞춘 경로의 최대값이므로 진짜 전이상태(안장점)와 위치·에너지가 다를 수 있습니다.
            {stats.tsBarrier !== null ? ' 위의 전이상태 값은 안장점을 따로 최적화해 찾은 결과입니다.' : ''}
          </p>
        </>
      )}
    </VizFrame>
  );
}
