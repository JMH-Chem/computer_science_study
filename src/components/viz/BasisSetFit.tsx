import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { linspace } from '../../lib/numerics';
import {
  STO_NG,
  bestGaussianAlpha,
  contracted,
  overlapSlaterContracted,
  overlapSlaterGaussian,
  primitiveGaussian,
  radialDensity,
  slater1s,
} from '../../lib/physics/sto';

type N = 1 | 2 | 3;
const N_LIST: N[] = [1, 2, 3];
const POINTS = 401;

export interface BasisSetFitProps {
  /** Initial mode: 'sto' (STO-nG tabulated fits) or 'fit' (adjust one Gaussian exponent). */
  initialMode?: 'sto' | 'fit';
  /** Initial n for STO-nG (1-3). */
  initialN?: 1 | 2 | 3;
  /** Initial exponent for the direct-fit mode, bohr^-2. */
  initialAlpha?: number;
}

export default function BasisSetFit({ initialMode = 'sto', initialN = 3, initialAlpha = 0.5 }: BasisSetFitProps) {
  const uid = useId();
  const [mode, setMode] = useState<'sto' | 'fit'>(initialMode);
  const [n, setN] = useState<N>(initialN);
  const [alpha, setAlpha] = useState(initialAlpha);
  const [zoom, setZoom] = useState(false);
  const [plotB, setPlotB] = useState<'radial' | 'diff'>('radial');

  const overlaps = useMemo(() => N_LIST.map((k) => overlapSlaterContracted(k)), []);
  const alphaBest = useMemo(() => bestGaussianAlpha(), []);
  const overlapBest = useMemo(() => overlapSlaterGaussian(alphaBest), [alphaBest]);

  const approx = (r: number): number => (mode === 'sto' ? contracted(n, r) : primitiveGaussian(alpha, r));
  const rMax = zoom ? 0.5 : 5;
  const rs = useMemo(() => linspace(0, rMax, POINTS), [rMax]);

  const dataA = useMemo(
    () => [rs, rs.map((r) => slater1s(r)), rs.map(approx)],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rs, mode, n, alpha],
  );
  const dataB = useMemo(() => {
    const full = linspace(0, 5, POINTS);
    if (plotB === 'radial') {
      return [full, full.map((r) => radialDensity(slater1s(r), r)), full.map((r) => radialDensity(approx(r), r))];
    }
    return [full, full.map((r) => approx(r) - slater1s(r))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plotB, mode, n, alpha]);

  const overlapNow = mode === 'sto' ? overlaps[n - 1] : overlapSlaterGaussian(alpha);
  const labelApprox = mode === 'sto' ? `STO-${n}G` : `가우스 1개 (α=${alpha.toFixed(3)})`;
  const f0 = approx(0);
  const s0 = slater1s(0);

  return (
    <VizFrame
      title="기저 함수 근사: 슬레이터 1s를 가우스로 맞추기"
      hint="슬라이더·선택 상자는 Tab으로 이동하고 화살표 키로 값을 바꿉니다. 원자 단위(bohr), ζ = 1.0입니다."
      question="가우스 개수가 늘수록 핵 근처(r→0) 모양은 어떻게 달라지나요? 가우스 1개의 겹침이 가장 큰 α는 STO-1G의 0.271 근처인가요?"
    >
      <div className="viz-controls">
        <fieldset className="viz-toggle">
          <legend>모드</legend>
          <label>
            <input type="radio" name={`${uid}-mode`} checked={mode === 'sto'} onChange={() => setMode('sto')} />A. STO-nG
          </label>
          <label>
            <input type="radio" name={`${uid}-mode`} checked={mode === 'fit'} onChange={() => setMode('fit')} />B. 직접 맞추기
          </label>
        </fieldset>
        {mode === 'sto' ? (
          <div className="viz-control">
            <label htmlFor={`${uid}-n`}>가우스 개수 n</label>
            <select id={`${uid}-n`} value={n} onChange={(e) => setN(Number(e.target.value) as N)}>
              {N_LIST.map((k) => (
                <option key={k} value={k}>STO-{k}G (가우스 {k}개)</option>
              ))}
            </select>
          </div>
        ) : (
          <div className="viz-control">
            <label htmlFor={`${uid}-a`}>
              지수 α = <span className="viz-value">{alpha.toFixed(3)} bohr⁻²</span>
            </label>
            <input id={`${uid}-a`} type="range" min={0.05} max={1} step={0.005} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} />
            <button type="button" className="viz-button" onClick={() => setAlpha(alphaBest)}>
              겹침이 최대인 α로 ({alphaBest.toFixed(3)})
            </button>
          </div>
        )}
        <div className="viz-control">
          <label className="viz-check">
            <input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} />
            왼쪽 그래프를 핵 근처로 확대 (r 0–0.5)
          </label>
        </div>
        <fieldset className="viz-toggle">
          <legend>오른쪽 그래프</legend>
          <label>
            <input type="radio" name={`${uid}-b`} checked={plotB === 'radial'} onChange={() => setPlotB('radial')} />방사 분포 4πr²ψ²
          </label>
          <label>
            <input type="radio" name={`${uid}-b`} checked={plotB === 'diff'} onChange={() => setPlotB('diff')} />차이 ψ<sub>근사</sub>−ψ<sub>STO</sub>
          </label>
        </fieldset>
      </div>

      <div className="viz-grid-eq">
        <div>
          <Chart
            data={dataA}
            series={[
              { label: '슬레이터 1s', color: '--text-muted', width: 3 },
              { label: labelApprox, color: '--track-simulation', width: 2 },
            ]}
            xLabel="핵과의 거리 r (bohr)"
            yLabel="ψ(r) (bohr^-3/2)"
            xRange={[0, rMax]}
            yRange={zoom ? [0, 0.7] : undefined}
            height={280}
            ariaLabel={`슬레이터 1s 함수와 ${labelApprox}의 함수값 비교, r 0에서 ${rMax} bohr`}
          />
          <ul className="viz-legend" aria-label="왼쪽 그래프 범례">
            <li><span className="viz-swatch" style={{ background: 'var(--text-muted)', height: '0.3rem' }} />슬레이터 1s e<sup>−r</sup>/√π</li>
            <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />{labelApprox}</li>
          </ul>
        </div>
        <div>
          <Chart
            data={dataB}
            series={
              plotB === 'radial'
                ? [
                    { label: '슬레이터 1s', color: '--text-muted', width: 3 },
                    { label: labelApprox, color: '--track-simulation', width: 2 },
                  ]
                : [{ label: '차이', color: '--track-simulation', width: 2 }]
            }
            xLabel="핵과의 거리 r (bohr)"
            yLabel={plotB === 'radial' ? '4πr²ψ² (bohr⁻¹)' : 'ψ근사 − ψSTO (bohr^-3/2)'}
            xRange={[0, 5]}
            height={280}
            ariaLabel={`${labelApprox}와 슬레이터 1s의 ${plotB === 'radial' ? '방사 분포' : '함수값 차이'} 그래프`}
          />
          <ul className="viz-legend" aria-label="오른쪽 그래프 범례">
            {plotB === 'radial' && <li><span className="viz-swatch" style={{ background: 'var(--text-muted)', height: '0.3rem' }} />슬레이터 1s</li>}
            <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />{plotB === 'radial' ? labelApprox : `${labelApprox} − 슬레이터`}</li>
          </ul>
        </div>
      </div>
      <p className="viz-caption">
        핵(r = 0)에서 슬레이터 함수는 뾰족한 cusp를 가지지만 가우스 함수는 평평합니다. 겹침 적분 S = ⟨슬레이터 1s|근사⟩는 1에 가까울수록 좋은 근사입니다.
      </p>

      <dl className="viz-readout">
        <div><dt>S(현재: {labelApprox})</dt><dd>{overlapNow.toFixed(5)}</dd></div>
        {N_LIST.map((k) => (
          <div key={k}><dt>S(STO-{k}G)</dt><dd>{overlaps[k - 1].toFixed(5)}</dd></div>
        ))}
        <div><dt>ψ(0) 슬레이터</dt><dd>{s0.toFixed(4)} bohr^-3/2</dd></div>
        <div><dt>ψ(0) 근사</dt><dd>{f0.toFixed(4)} bohr^-3/2 ({((f0 / s0) * 100).toFixed(0)} %)</dd></div>
        {mode === 'fit' && (
          <>
            <div><dt>겹침 최대 α</dt><dd>{alphaBest.toFixed(4)} bohr⁻² (S = {overlapBest.toFixed(5)})</dd></div>
            <div><dt>STO-1G의 α</dt><dd>{STO_NG[1].alpha[0].toFixed(6)} bohr⁻²</dd></div>
          </>
        )}
      </dl>
    </VizFrame>
  );
}
