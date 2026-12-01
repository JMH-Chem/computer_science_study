import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { linspace } from '../../lib/numerics';
import {
  HARTREE_TO_KCAL_MOL,
  exact1s,
  exactEnergy,
  gaussianTrialEnergy,
  optimalAlpha,
  optimalEnergy,
  overlapWithExact,
  trialRadial,
} from '../../lib/physics/variational';

const A_MIN = 0.02;
const A_MAX = 1;
const A_STEP = 0.001;
const A_POINTS = Math.round((A_MAX - A_MIN) / A_STEP) + 1;
const R_MAX = 5;

export interface VariationalDemoProps {
  /** Initial Gaussian exponent alpha in bohr^-2 (0.02-1.0). */
  initialAlpha?: number;
}

export default function VariationalDemo({ initialAlpha = 0.6 }: VariationalDemoProps) {
  const uid = useId();
  const [alpha, setAlpha] = useState(Math.min(A_MAX, Math.max(A_MIN, initialAlpha)));

  const left = useMemo(() => {
    const as = linspace(A_MIN, A_MAX, A_POINTS);
    const e = as.map(gaussianTrialEnergy);
    const exact = as.map(() => exactEnergy);
    return { as, e, exact };
  }, []);
  const leftData = useMemo(() => {
    // Highlight a short stretch of the curve around the current alpha (thick segment acts as the marker).
    const k = Math.round((alpha - A_MIN) / A_STEP);
    const mark = left.as.map((_, i): number | null => (Math.abs(i - k) <= 6 ? left.e[i] : null));
    return [left.as, left.e, left.exact, mark] as unknown as number[][];
  }, [left, alpha]);

  const rs = useMemo(() => linspace(0, R_MAX, 501), []);
  const exactCurve = useMemo(() => rs.map(exact1s), [rs]);
  const rightData = useMemo(() => [rs, exactCurve, rs.map((r) => trialRadial(alpha, r))], [rs, exactCurve, alpha]);

  const energy = gaussianTrialEnergy(alpha);
  const diff = energy - exactEnergy;
  const overlap = overlapWithExact(alpha);

  return (
    <VizFrame
      title="변분 원리 실험: 수소 원자와 가우스 시도함수"
      hint="α 슬라이더는 Tab으로 이동하고 좌우 화살표 키로 값을 바꿉니다. 원자 단위(Ha, bohr)를 씁니다."
      question="α를 어떻게 바꿔도 E(α)가 −0.5 Ha 아래로 내려가지 않는 것이 보이나요? 에너지가 가장 낮은 α에서 시도함수는 정확한 1s와 어디가 다른가요?"
    >
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-a`}>
            지수 α = <span className="viz-value">{alpha.toFixed(3)} bohr⁻²</span>
          </label>
          <input id={`${uid}-a`} type="range" min={A_MIN} max={A_MAX} step={A_STEP} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <button type="button" className="viz-button" onClick={() => setAlpha(optimalAlpha())}>
            최적값으로 (α = 8/9π = {optimalAlpha().toFixed(4)})
          </button>
        </div>
      </div>

      <div className="viz-grid-eq">
        <div>
          <Chart
            data={leftData}
            series={[
              { label: 'E(α)', color: '--accent', width: 2 },
              { label: '정확한 값 −0.5 Ha', color: '--text-muted', width: 2 },
              { label: '현재 α', color: '--track-simulation', width: 7 },
            ]}
            xLabel="지수 α (bohr⁻²)"
            yLabel="E(α) (Ha)"
            xRange={[A_MIN, A_MAX]}
            yRange={[-0.55, 0.05]}
            height={280}
            ariaLabel={`가우스 시도함수의 에너지 E(α) 곡선. 현재 α=${alpha.toFixed(3)}에서 E=${energy.toFixed(4)} Ha. 정확한 값 −0.5 Ha보다 항상 위에 있음`}
          />
          <ul className="viz-legend" aria-label="왼쪽 그래프 범례">
            <li><span className="viz-swatch" style={{ background: 'var(--accent)' }} />E(α)</li>
            <li><span className="viz-swatch" style={{ background: 'var(--text-muted)' }} />정확한 값 −0.5 Ha</li>
            <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)', height: '0.4rem' }} />현재 α</li>
          </ul>
        </div>
        <div>
          <Chart
            data={rightData}
            series={[
              { label: '정확한 1s', color: '--text-muted', width: 2 },
              { label: '가우스 시도함수', color: '--track-simulation', width: 2 },
            ]}
            xLabel="핵과의 거리 r (bohr)"
            yLabel="ψ(r) (bohr^-3/2)"
            xRange={[0, R_MAX]}
            height={280}
            ariaLabel={`정확한 수소 1s 함수와 α=${alpha.toFixed(3)} 가우스 시도함수의 방사 방향 비교`}
          />
          <ul className="viz-legend" aria-label="오른쪽 그래프 범례">
            <li><span className="viz-swatch" style={{ background: 'var(--text-muted)' }} />정확한 1s: e<sup>−r</sup>/√π</li>
            <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />정규화한 시도함수 exp(−αr²)</li>
          </ul>
        </div>
      </div>

      <p className="viz-caption">
        변분 원리(variational principle)에 따라 어떤 시도함수로 계산한 에너지도 정확한 바닥상태 에너지 이상입니다. 가우스 함수는 핵에서 평평하고(cusp 없음) 멀리서 너무 빨리 줄어듭니다.
      </p>

      <dl className="viz-readout">
        <div><dt>α</dt><dd>{alpha.toFixed(3)} bohr⁻²</dd></div>
        <div><dt>E(α)</dt><dd>{energy.toFixed(5)} Ha</dd></div>
        <div><dt>E − E<sub>정확</sub></dt><dd>{diff.toFixed(5)} Ha = {(diff * HARTREE_TO_KCAL_MOL).toFixed(2)} kcal/mol</dd></div>
        <div><dt>겹침 S(α) = ⟨ψ<sub>α</sub>|1s⟩</dt><dd>{overlap.toFixed(5)}</dd></div>
        <div><dt>최적 E<sub>min</sub></dt><dd>{optimalEnergy().toFixed(6)} Ha</dd></div>
      </dl>
    </VizFrame>
  );
}
