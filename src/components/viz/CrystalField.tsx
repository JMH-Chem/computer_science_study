import { useId, useMemo, useState, type ReactNode } from 'react';
import VizFrame from './VizFrame';
import {
  fillElectrons,
  GEOMETRY_NAMES,
  spinOnlyMoment,
  TD_OVER_OH,
  type FillResult,
  type Geometry,
} from '../../lib/physics/crystalfield';

const GEOMETRIES: Geometry[] = ['Oh', 'Td', 'D4h'];
const SUPER = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '¹⁰'];
const signed = (v: number, d = 3) => (Math.abs(v) < 5e-4 ? (0).toFixed(d) : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(d));
const deltaSub = (g: Geometry) => (g === 'Td' ? 't' : 'o');

/** HTML symbol: first letter + subscript rest (t2g -> t<sub>2g</sub>). */
function Sym({ id }: { id: string }) {
  return (
    <>
      {id[0]}
      {id.length > 1 && <sub>{id.slice(1)}</sub>}
    </>
  );
}

/**
 * SVG tspans for a symbol label ("t2g" -> t with a subscript 2g). The subscript is lowered with an explicit dy
 * (baseline-shift is not applied consistently); whatever follows must start with dy={-SUB_DY} to return to the baseline.
 */
const SUB_DY = 3;
function SvgSym({ id }: { id: string }) {
  return (
    <>
      {id[0]}
      {id.length > 1 && (
        <tspan dy={SUB_DY} fontSize="0.75em">
          {id.slice(1)}
        </tspan>
      )}
    </>
  );
}

function SvgDelta({ geometry }: { geometry: Geometry }) {
  return (
    <>
      Δ
      <tspan dy={SUB_DY} fontSize="0.75em">
        {deltaSub(geometry)}
      </tspan>
    </>
  );
}

const W = 330;
const H = 320;
const AXIS_X = 32;
const TOP = 34;
const BOTTOM = H - 20;
const MIN_GAP = 40;
const SEG_W = 30;
const SEG_GAP = 6;

/** Push displayed positions apart (display only) so that arrows and labels do not collide. */
function layoutY(energies: number[], yMin: number, yMax: number): { yOf: (e: number) => number; y: number[] } {
  const build = (scale: number) => {
    const ys: number[] = [];
    energies.forEach((e, i) => {
      const raw = BOTTOM - (e - yMin) * scale;
      ys.push(i === 0 ? raw : Math.min(raw, ys[i - 1] - MIN_GAP));
    });
    return ys;
  };
  const full = (BOTTOM - TOP) / (yMax - yMin);
  let lo = 0;
  let hi = full;
  let ys = build(full);
  if (ys[ys.length - 1] < TOP) {
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      const t = build(mid);
      if (t[t.length - 1] < TOP) hi = mid;
      else lo = mid;
    }
    ys = build(lo);
    return { y: ys, yOf: (e) => BOTTOM - (e - yMin) * lo };
  }
  return { y: ys, yOf: (e) => BOTTOM - (e - yMin) * full };
}

interface DiagramProps {
  fill: FillResult;
  delta: number;
  yMin: number;
  yMax: number;
  title: string;
}

function LevelDiagram({ fill, delta, yMin, yMax, title }: DiagramProps) {
  const { geometry, levels } = fill;
  const { y, yOf } = layoutY(
    levels.map((l) => l.energy),
    yMin,
    yMax,
  );
  const y0 = yOf(0);
  const groupW = (deg: number) => deg * SEG_W + (deg - 1) * SEG_GAP;
  const gx = 100;
  const label = `${title}: 전자 배치 ${fill.config.replace(/\^/g, '')}, 홀전자 ${fill.unpaired}개`;
  return (
    <svg className="viz-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <text x={W / 2} y={14} fontSize={13} fontWeight={700} textAnchor="middle">
        {title}
      </text>
      <line x1={AXIS_X} x2={AXIS_X} y1={TOP - 8} y2={BOTTOM + 8} stroke="var(--text-muted)" strokeWidth={1.5} />
      <text x={AXIS_X + 6} y={TOP - 4} fontSize={12.5} className="viz-muted">
        에너지 ↑
      </text>
      {/* free ion level (barycenter) */}
      <line x1={AXIS_X + 8} x2={AXIS_X + 52} y1={y0} y2={y0} stroke="var(--text-muted)" strokeWidth={2.5} strokeDasharray="5 3" />
      <text x={AXIS_X + 38} y={y0 - 8} fontSize={12.5} textAnchor="middle" className="viz-muted">
        자유 이온 d
      </text>
      <text x={AXIS_X + 38} y={y0 + 18} fontSize={12.5} textAnchor="middle" className="viz-muted">
        (기준 0)
      </text>
      {levels.map((l, i) => {
        const w = groupW(l.degeneracy);
        const x0 = gx;
        const yy = y[i];
        return (
          <g key={l.id}>
            <line x1={AXIS_X + 52} y1={y0} x2={x0 - 4} y2={yy} stroke="var(--border)" strokeWidth={1.2} strokeDasharray="2 3" />
            {l.occupancy.map((o, k) => {
              const sx = x0 + k * (SEG_W + SEG_GAP);
              const cx = sx + SEG_W / 2;
              return (
                <g key={k}>
                  <line x1={sx} x2={sx + SEG_W} y1={yy} y2={yy} stroke="var(--text)" strokeWidth={2.5} strokeLinecap="round" />
                  {o >= 1 && (
                    <text x={cx - (o === 2 ? 6 : 0)} y={yy - 4} fontSize={16} textAnchor="middle" fontWeight={700} fill="var(--accent)" style={{ fill: 'var(--accent)' }}>
                      ↑
                    </text>
                  )}
                  {o === 2 && (
                    <text x={cx + 6} y={yy - 4} fontSize={16} textAnchor="middle" fontWeight={700} style={{ fill: 'var(--track-simulation)' }}>
                      ↓
                    </text>
                  )}
                </g>
              );
            })}
            <text x={x0 + w + 8} y={yy - 1} fontSize={14.5} fontWeight={700}>
              <SvgSym id={l.id} />
              <tspan className="viz-mono" fontWeight={400} fontSize={13} dy={l.id.length > 1 ? -SUB_DY : 0}>
                {'  '}
                {signed(l.energy / delta)}
                <SvgDelta geometry={geometry} />
              </tspan>
            </text>
            <text x={x0 + w + 8} y={yy + 16} fontSize={12.5} className="viz-muted">
              {l.orbitals.join(' · ')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Config({ fill }: { fill: FillResult }) {
  if (fill.configParts.length === 0) return <>—</>;
  return (
    <>
      {fill.configParts.map((p) => (
        <span key={p.id}>
          <Sym id={p.id} />
          <sup>{p.count}</sup>
        </span>
      ))}
    </>
  );
}

const SPIN_TEXT = { high: '고스핀', low: '저스핀', none: '해당 없음 (배치가 한 가지)' } as const;

export interface CrystalFieldProps {
  /** Initial coordination geometry: 'Oh' | 'Td' | 'D4h'. */
  initialGeometry?: Geometry;
  /** Initial d-electron count (1-10). */
  initialN?: number;
  /** Initial splitting energy Delta (arbitrary units, 0.2-4). */
  initialDelta?: number;
  /** Initial pairing energy P (arbitrary units, 0.2-4). */
  initialP?: number;
}

export default function CrystalField({ initialGeometry = 'Oh', initialN = 6, initialDelta = 2, initialP = 1.2 }: CrystalFieldProps) {
  const uid = useId();
  const [geometry, setGeometry] = useState<Geometry>(GEOMETRIES.includes(initialGeometry) ? initialGeometry : 'Oh');
  const [n, setN] = useState(Math.min(10, Math.max(1, Math.round(initialN))));
  const [delta, setDelta] = useState(initialDelta);
  const [P, setP] = useState(initialP);
  const [compare, setCompare] = useState(false);

  const fill = useMemo(() => fillElectrons(geometry, n, delta, P), [geometry, n, delta, P]);
  // Same metal and ligands: Delta_o = (9/4) Delta_t, shown as a second diagram on the same energy scale.
  const deltaO = delta / TD_OVER_OH;
  const fillOh = useMemo(() => fillElectrons('Oh', n, deltaO, P), [n, deltaO, P]);
  const showCompare = compare && geometry === 'Td';

  const all = [...fill.levels.map((l) => l.energy), 0, ...(showCompare ? fillOh.levels.map((l) => l.energy) : [])];
  const pad = 0.12 * (Math.max(...all) - Math.min(...all));
  const yMin = Math.min(...all) - pad;
  const yMax = Math.max(...all) + pad;

  const mu = spinOnlyMoment(fill.unpaired);
  const dSym = deltaSub(geometry);
  const ratio = delta / P;
  const net = fill.netStabilisation;

  let note: ReactNode;
  if (geometry === 'Oh') {
    note =
      n >= 4 && n <= 7 ? (
        <>
          d<sup>{n}</sup>은 Δ<sub>o</sub>와 P의 크기에 따라 배치가 갈립니다. 지금은 Δ/P = {ratio.toFixed(2)}이므로{' '}
          <strong>{ratio > 1 ? 'Δ가 더 커서 저스핀(낮은 준위를 먼저 채움)' : 'P가 더 크거나 같아 고스핀(홀전자를 최대로)'}</strong>입니다.
        </>
      ) : (
        <>d<sup>{n}</sup>은 팔면체장에서 Δ와 P의 비에 관계없이 배치가 한 가지뿐이라 고스핀·저스핀 구분이 없습니다.</>
      );
  } else if (geometry === 'Td') {
    note = (
      <>
        사면체장의 Δ<sub>t</sub>는 같은 금속·리간드의 Δ<sub>o</sub>보다 작아(약 4/9) 보통 P보다 작으므로 <strong>항상 고스핀</strong>으로 채웁니다.
        {n >= 1 && n <= 10 && fill.spin === 'none' ? ' 이 d 전자 수에서는 어차피 배치가 한 가지입니다.' : ''}
      </>
    );
  } else {
    note = (
      <>
        평면 사각형(D<sub>4h</sub>)은 d<sub>x²−y²</sub> 준위가 매우 높이 올라가 있어(+1.228Δ<sub>o</sub>) <strong>저스핀 채움</strong>으로 다룹니다. 아래 두 준위(d<sub>xz</sub>·d<sub>yz</sub>와 d<sub>z²</sub>)의 간격은 매우 좁아, 이 위젯에서는 낮은 준위부터 채우는 단순한 모형입니다.
      </>
    );
  }

  return (
    <VizFrame
      title="결정장 분리와 d 전자 배치 (Crystal field splitting)"
      hint="배위 구조와 d 전자 수를 고르고 슬라이더(Tab 이동, 좌우 화살표)로 Δ와 P를 바꿉니다. 에너지는 임의 단위이며 Δ/P 비가 핵심입니다."
      question="팔면체 d⁶에서 Δ를 P보다 키우면 홀전자 수가 어떻게 변하나요? 같은 d⁷에서 사면체는 왜 항상 고스핀인가요?"
    >
      <div className="viz-controls">
        <fieldset className="viz-toggle">
          <legend>배위 구조</legend>
          {GEOMETRIES.map((g) => (
            <label key={g}>
              <input type="radio" name={`${uid}-geo`} checked={geometry === g} onChange={() => setGeometry(g)} />
              {GEOMETRY_NAMES[g]}
            </label>
          ))}
        </fieldset>
        <div className="viz-control">
          <label htmlFor={`${uid}-n`}>d 전자 수</label>
          <select id={`${uid}-n`} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k}>
                d{SUPER[k]} ({k}개)
              </option>
            ))}
          </select>
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-delta`}>
            분리 에너지 Δ<sub>{dSym}</sub> = <span className="viz-value">{delta.toFixed(2)}</span> (임의 단위)
          </label>
          <input id={`${uid}-delta`} type="range" min={0.2} max={4} step={0.05} value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-p`}>
            짝지음 에너지 P = <span className="viz-value">{P.toFixed(2)}</span> (임의 단위)
          </label>
          <input id={`${uid}-p`} type="range" min={0.2} max={4} step={0.05} value={P} onChange={(e) => setP(Number(e.target.value))} />
        </div>
        {geometry === 'Td' && (
          <div className="viz-control">
            <label className="viz-check">
              <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
              <span>같은 금속·리간드의 팔면체와 크기 비교 (Δ<sub>t</sub> = 4/9 Δ<sub>o</sub>)</span>
            </label>
          </div>
        )}
      </div>

      <div className={showCompare ? 'viz-grid-eq' : 'viz-grid-2'}>
        <LevelDiagram fill={fill} delta={delta} yMin={yMin} yMax={yMax} title={`${GEOMETRY_NAMES[geometry]}, d${SUPER[n]}`} />
        {showCompare ? (
          <LevelDiagram fill={fillOh} delta={deltaO} yMin={yMin} yMax={yMax} title={`팔면체, 같은 금속·리간드 (Δo = ${deltaO.toFixed(2)})`} />
        ) : (
          <div>
            <dl className="viz-readout" style={{ flexDirection: 'column', margin: 0 }}>
              <div><dt>전자 배치</dt><dd><Config fill={fill} /></dd></div>
              <div><dt>스핀 상태</dt><dd>{SPIN_TEXT[fill.spin]}</dd></div>
              <div><dt>홀전자 수 n</dt><dd>{fill.unpaired}</dd></div>
              <div><dt>μ<sub>s</sub> = √(n(n+2))</dt><dd>{mu.toFixed(3)} μ<sub>B</sub></dd></div>
              <div><dt>CFSE (결정장 항)</dt><dd>{fill.cfseDelta.toFixed(2)} Δ<sub>{dSym}</sub> = {(fill.cfseDelta * delta).toFixed(2)}</dd></div>
              <div><dt>추가로 짝지은 쌍</dt><dd>{fill.extraPairs}개 × P = {fill.pairingCost.toFixed(2)}</dd></div>
              <div><dt>합계 (CFSE − 짝지음 항)</dt><dd>{net.toFixed(2)}</dd></div>
            </dl>
          </div>
        )}
      </div>

      {showCompare && (
        <dl className="viz-readout">
          <div><dt>사면체 배치</dt><dd><Config fill={fill} /> (홀전자 {fill.unpaired})</dd></div>
          <div><dt>팔면체 배치</dt><dd><Config fill={fillOh} /> (홀전자 {fillOh.unpaired}, {SPIN_TEXT[fillOh.spin]})</dd></div>
          <div><dt>Δ<sub>t</sub>, Δ<sub>o</sub></dt><dd>{delta.toFixed(2)}, {deltaO.toFixed(2)}</dd></div>
          <div><dt>사면체 μ<sub>s</sub></dt><dd>{mu.toFixed(3)} μ<sub>B</sub></dd></div>
          <div><dt>CFSE (사면체)</dt><dd>{fill.cfseDelta.toFixed(2)} Δ<sub>t</sub> = {(fill.cfseDelta * delta).toFixed(2)}</dd></div>
        </dl>
      )}

      <p className="viz-caption">{note}</p>
      <p className="viz-caption">
        준위의 에너지 표기는 자유 이온 d 준위(무게중심)를 0으로 한 값이고, 세로 축 배율은 자동으로 맞춥니다. 준위가 너무 가까우면 화살표와 라벨이 겹치지 않게 간격을 조금 벌려 그렸으며 수치는 그대로입니다. 위 화살표(↑)는 홀로 있는 전자의 스핀 방향을 대표해 그린 것이고, CFSE의 짝지음 항은 자유 이온(구형 장, 고스핀 배치) 대비 추가로 짝지은 쌍의 수에 P를 곱한 값입니다. 스핀 전용 모멘트는 궤도 기여를 무시한 값입니다.
      </p>
    </VizFrame>
  );
}
