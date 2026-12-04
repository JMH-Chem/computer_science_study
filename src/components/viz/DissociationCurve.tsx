import { useEffect, useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart, { type ChartSeries } from './Chart';
import { DISSOCIATION_CURVES, methodLabel, metaNumber, nearestIndex, useJsonData, validateDissociation, withSegments } from '../../lib/data-json';
import { HARTREE_IN_KCAL_PER_MOL } from '../../lib/units';

export interface DissociationCurveProps {
  /** File under public/data. */
  src?: string;
  /** Curves shown at start (the others stay available as checkboxes). Default: all four. */
  curves?: string[];
  /** Bond length (angstrom) selected at start; the nearest data point is used. Default: the FCI minimum. */
  initialR?: number;
  /** Vertical-axis unit at start: 'Ha' or 'kcal' (kcal/mol relative to the FCI minimum). */
  unit?: 'Ha' | 'kcal';
}

const COLORS: Record<string, string> = {
  RHF: '--track-math',
  UHF: '--track-organic',
  FCI: '--text',
  'CASSCF(2,2)': '--accent',
};
const WIDTHS: Record<string, number> = { RHF: 2, UHF: 2, FCI: 3, 'CASSCF(2,2)': 2 };

type RangeMode = 'near' | 'all';

export default function DissociationCurve({ src = 'h2_dissociation.json', curves, initialR, unit: initialUnit = 'Ha' }: DissociationCurveProps) {
  const uid = useId();
  const { data, error, loading, reload } = useJsonData(src, validateDissociation);
  const [shown, setShown] = useState<string[]>(() => (curves ?? [...DISSOCIATION_CURVES]).filter((c) => (DISSOCIATION_CURVES as readonly string[]).includes(c)));
  const [unit, setUnit] = useState<'Ha' | 'kcal'>(initialUnit);
  const [mode, setMode] = useState<RangeMode>('near');
  const [idx, setIdx] = useState(0);

  const info = useMemo(() => {
    if (!data) return null;
    const fci = data.curves.FCI;
    let iEq = 0;
    fci.forEach((e, i) => {
      if (e < fci[iEq]) iEq = i;
    });
    const Req = data.R[iEq];
    const Rmax = data.R[data.R.length - 1];
    const Rnear = Math.min(Rmax, 2 * Req);
    return { iEq, Req, Eref: fci[iEq], Rnear, Rmax };
  }, [data]);

  useEffect(() => {
    if (!data || !info) return;
    setIdx(initialR === undefined ? info.iEq : nearestIndex(data.R, initialR));
  }, [data, info, initialR]);

  const conv = (e: number) => (unit === 'Ha' || !info ? e : (e - info.Eref) * HARTREE_IN_KCAL_PER_MOL);
  const unitLabel = unit === 'Ha' ? 'Ha' : 'kcal/mol';

  const chart = useMemo(() => {
    if (!data || !info) return null;
    const f = (e: number) => (unit === 'Ha' ? e : (e - info.Eref) * HARTREE_IN_KCAL_PER_MOL);
    const xMax = mode === 'near' ? info.Rnear : info.Rmax;
    const xMin = data.R[0];
    const visible = shown.length ? shown : ['FCI'];
    let lo = Infinity;
    let hi = -Infinity;
    for (const name of visible) {
      data.curves[name].forEach((e, i) => {
        if (data.R[i] <= xMax + 1e-9) {
          lo = Math.min(lo, f(e));
          hi = Math.max(hi, f(e));
        }
      });
    }
    const lim = f(data.atomLimit);
    lo = Math.min(lo, lim);
    hi = Math.max(hi, lim);
    const pad = (hi - lo) * 0.06 || 1;
    const yRange: [number, number] = [lo - pad, hi + pad];
    const cols = DISSOCIATION_CURVES.map((name) => (shown.includes(name) ? data.curves[name].map(f) : data.R.map(() => null)));
    const limit = data.R.map(() => lim);
    const cf = metaNumber(data.meta.cfPoint, ['R', 'r', 'value']);
    const i = Math.min(idx, data.R.length - 1);
    const rCur = data.R[i];
    const mk = (yRange[1] - yRange[0]) * 0.012;
    const segs = [
      ...(cf !== null ? [{ x: cf, y0: yRange[0], y1: yRange[1] }] : []),
      { x: rCur, y0: yRange[0], y1: yRange[1] },
      ...DISSOCIATION_CURVES.filter((n) => shown.includes(n)).map((n) => {
        const y = f(data.curves[n][i]);
        return { x: rCur, y0: y - mk, y1: y + mk };
      }),
    ];
    const series: ChartSeries[] = [
      ...DISSOCIATION_CURVES.map((n) => ({ label: n, color: COLORS[n], width: WIDTHS[n] })),
      { label: '수소 원자 2개', color: '--text-muted', width: 1 },
      ...(cf !== null ? [{ label: 'UHF 분기점', color: '--track-quantum-basics', width: 1 }] : []),
      { label: '선택한 R', color: '--text-muted', width: 1 },
      ...DISSOCIATION_CURVES.filter((n) => shown.includes(n)).map((n) => ({ label: `${n} 점`, color: COLORS[n], width: 9 })),
    ];
    return { data: withSegments(data.R, [...cols, limit], segs), series, yRange, xRange: [xMin, xMax] as [number, number], cf };
  }, [data, info, shown, unit, mode, idx]);

  const toggle = (name: string) => setShown((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));

  const i = data ? Math.min(idx, data.R.length - 1) : 0;

  return (
    <VizFrame
      title="H₂ 해리 곡선 (Dissociation curve)"
      hint="체크박스로 방법을 고르고, R 슬라이더(←→ 키)로 결합 길이를 고르면 그 점에서 각 방법이 FCI와 얼마나 다른지 표로 나옵니다. 단위와 R 범위는 버튼으로 바꿉니다."
      question="R이 커지면 RHF 곡선은 두 수소 원자의 에너지(수평선)에 가까워지나요? UHF는 어디에서 RHF와 갈라지고, 그때 ⟨S²⟩는 어떻게 변하나요? CASSCF(2,2)는 FCI와 얼마나 가깝나요?"
    >
      {data && (
        <p className="viz-caption viz-level">
          계산 수준: {methodLabel(data.meta)} / {data.meta.basis} ({data.meta.program}). 모든 방법이 같은 기저 집합을 씁니다.
        </p>
      )}
      {error && (
        <div className="viz-state is-error" role="alert">
          <p>데이터를 불러오지 못했습니다.</p>
          <code>{error}</code>
          <button type="button" className="viz-button" onClick={reload}>다시 시도</button>
        </div>
      )}
      {!error && loading && <div className="viz-state" role="status">데이터를 불러오는 중…</div>}

      {data && info && chart && (
        <>
          <div className="viz-controls">
            <fieldset className="viz-toggle">
              <legend>곡선 선택</legend>
              {DISSOCIATION_CURVES.map((name) => (
                <label key={name}>
                  <input type="checkbox" checked={shown.includes(name)} onChange={() => toggle(name)} />
                  <span className="viz-swatch" style={{ background: `var(${COLORS[name]})` }} aria-hidden="true" />
                  {name}
                </label>
              ))}
            </fieldset>
            <fieldset className="viz-toggle">
              <legend>세로축 단위</legend>
              <label><input type="radio" name={`${uid}-unit`} checked={unit === 'Ha'} onChange={() => setUnit('Ha')} />Ha</label>
              <label><input type="radio" name={`${uid}-unit`} checked={unit === 'kcal'} onChange={() => setUnit('kcal')} />kcal/mol (FCI 평형 기준)</label>
            </fieldset>
            <fieldset className="viz-toggle">
              <legend>R 범위</legend>
              <label><input type="radio" name={`${uid}-mode`} checked={mode === 'near'} onChange={() => setMode('near')} />평형 근처</label>
              <label><input type="radio" name={`${uid}-mode`} checked={mode === 'all'} onChange={() => setMode('all')} />전체</label>
            </fieldset>
            <div className="viz-control">
              <label htmlFor={`${uid}-r`}>
                결합 길이 R = <span className="viz-value">{data.R[i].toFixed(3)} Å</span>
              </label>
              <input
                id={`${uid}-r`}
                type="range"
                min={0}
                max={data.R.length - 1}
                step={1}
                value={i}
                aria-valuetext={`${data.R[i].toFixed(3)} 옹스트롬`}
                onChange={(e) => setIdx(Number(e.target.value))}
              />
            </div>
          </div>

          <Chart
            data={chart.data}
            series={chart.series}
            xLabel="H–H 거리 R (Å)"
            yLabel={unit === 'Ha' ? 'E (Ha)' : 'E − E(FCI 평형) (kcal/mol)'}
            xRange={chart.xRange}
            yRange={chart.yRange}
            height={340}
            ariaLabel={`H₂ 해리 곡선. 선택한 방법: ${shown.join(', ') || '없음'}. 현재 R=${data.R[i].toFixed(3)} Å`}
          />
          <p className="viz-caption">
            수평 회색선은 수소 원자 2개의 에너지 합(같은 기저 집합){chart.cf !== null ? `이고, 보라색 세로선은 UHF가 RHF에서 갈라지는 R(meta.cfPoint = ${chart.cf.toFixed(3)} Å)입니다` : ''}. 점은 선택한 R에서 각 곡선의 값입니다.
          </p>

          <div className="pes3d-table-wrap">
            <table className="pes3d-table">
              <caption>R = {data.R[i].toFixed(3)} Å에서 (FCI 평형: R = {info.Req.toFixed(3)} Å)</caption>
              <thead>
                <tr>
                  <th scope="col">방법</th>
                  <th scope="col">E ({unitLabel})</th>
                  <th scope="col">E − E(FCI) (Ha)</th>
                  <th scope="col">E − E(FCI) (kcal/mol)</th>
                </tr>
              </thead>
              <tbody>
                {DISSOCIATION_CURVES.filter((n) => shown.includes(n) || n === 'FCI').map((n) => {
                  const e = data.curves[n][i];
                  const d = e - data.curves.FCI[i];
                  return (
                    <tr key={n}>
                      <th scope="row">{n}</th>
                      <td className="viz-mono">{unit === 'Ha' ? conv(e).toFixed(6) : conv(e).toFixed(2)}</td>
                      <td className="viz-mono">{n === 'FCI' ? '0 (기준)' : d.toFixed(6)}</td>
                      <td className="viz-mono">{n === 'FCI' ? '0 (기준)' : (d * HARTREE_IN_KCAL_PER_MOL).toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <dl className="viz-readout">
            <div><dt>UHF ⟨S²⟩</dt><dd>{data.uhfS2[i].toFixed(4)}</dd></div>
            <div><dt>수소 원자 2개 (atomLimit)</dt><dd>{unit === 'Ha' ? data.atomLimit.toFixed(6) : conv(data.atomLimit).toFixed(2)} {unitLabel}</dd></div>
            <div><dt>FCI − 원자 2개</dt><dd>{(data.curves.FCI[i] - data.atomLimit).toFixed(6)} Ha</dd></div>
          </dl>
          <p className="viz-caption">
            FCI와의 차는 그 방법이 같은 기저 집합에서 놓친 에너지입니다. 평형 근처의 RHF에서는 보통 상관 에너지(correlation energy)로 부르고, 결합이 늘어난 곳에서는 한 배치만으로 기술한 데서 오는 오차가 더해집니다. UHF의 ⟨S²⟩가 0에서 벗어나면 스핀 오염(spin contamination)이 있다는 뜻입니다.
          </p>
        </>
      )}
    </VizFrame>
  );
}
