import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { withSegments } from '../../lib/data-json';
import {
  determinantCount,
  formatBig,
  formatLog10,
  log10Big,
  scalingFactor,
  SCALING_METHODS,
  spinSplit,
  type PolyMethodId,
} from '../../lib/physics/scaling';

const POINTS = 61;
const COLORS: Record<PolyMethodId, string> = {
  HF: '--text-muted',
  DFT: '--track-organic',
  MP2: '--track-physical-chemistry',
  CCSD: '--accent',
  CCSDT: '--track-quantum-basics',
};

export interface ScalingChartProps {
  /** Initial relative system size N/N0 (1-10). */
  initialRatio?: number;
  /** Initial number of spatial orbitals M for the FCI counter. */
  initialM?: number;
  /** Initial number of electrons N for the FCI counter. */
  initialElectrons?: number;
}

const fmtFactor = (v: number) => (v >= 1e6 ? formatLog10(Math.log10(v)) : v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2));

export default function ScalingChart({ initialRatio = 2, initialM = 10, initialElectrons = 10 }: ScalingChartProps) {
  const uid = useId();
  const [ratio, setRatio] = useState(Math.min(10, Math.max(1, initialRatio)));
  const [ref, setRef] = useState<PolyMethodId>('HF');
  const [M, setM] = useState(initialM);
  const [Ne, setNe] = useState(initialElectrons);

  const mm = Math.min(200, Math.max(1, Math.round(M) || 1));
  const ne = Math.min(2 * mm, Math.max(0, Math.round(Ne) || 0));
  const { nAlpha, nBeta } = spinSplit(ne);

  const fci = useMemo(() => determinantCount(mm, nAlpha, nBeta), [mm, nAlpha, nBeta]);
  // FCI when the whole system is scaled: M and N both grow by `ratio` (rounded to integers).
  const scaledM = Math.round(mm * ratio);
  const scaledNe = Math.round(ne * ratio);
  const sa = spinSplit(scaledNe);
  const fciScaled = useMemo(() => determinantCount(scaledM, sa.nAlpha, sa.nBeta), [scaledM, sa.nAlpha, sa.nBeta]);
  const fciGrowthLog = log10Big(fciScaled) - log10Big(fci);

  const base = useMemo(() => {
    const xs = Array.from({ length: POINTS }, (_, i) => i / (POINTS - 1)); // log10(ratio)
    const cols = SCALING_METHODS.map((m) => xs.map((x) => m.exponent * x));
    // FCI curve: base system scaled continuously via log-gamma.
    const lg = (z: number) => lnGamma(z);
    const lnC = (n: number, k: number) => lg(n + 1) - lg(k + 1) - lg(n - k + 1);
    const lnBase = (2 * lnC(mm, ne / 2)) / Math.LN10;
    const fciCol = xs.map((x) => {
      const r = Math.pow(10, x);
      return (2 * lnC(mm * r, (ne * r) / 2)) / Math.LN10 - lnBase;
    });
    return { xs, cols: [...cols, fciCol] };
  }, [mm, ne]);

  // Vertical guide at the current system size (log10 of the ratio), drawn as an extra two-point series.
  const data = useMemo(
    () => withSegments(base.xs, base.cols, [{ x: Math.log10(ratio), y0: 0, y1: 10 }]),
    [base, ratio],
  );

  const series = [
    ...SCALING_METHODS.map((m) => ({ label: `${m.label} N^${m.exponent}`, color: COLORS[m.id], width: m.id === 'DFT' ? 3 : 2 })),
    { label: 'FCI', color: '--track-math', width: 2 },
    { label: '현재 계 크기', color: '--text', width: 1 },
  ];

  const refExp = SCALING_METHODS.find((m) => m.id === ref)?.exponent ?? 4;

  return (
    <VizFrame
      title="계산 비용 스케일링 (Computational scaling)"
      hint="슬라이더(Tab 이동, 좌우 화살표)로 계의 크기를 바꾸고, 아래 계산기에 오비탈 수 M과 전자 수 N을 입력해 FCI 행렬식 수를 셉니다."
      question="계 크기를 2배로 하면 CCSD(T)의 비용은 HF의 몇 배 더 늘어나나요? FCI는 왜 다항식 곡선과 다른 모양인가요?"
    >
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-r`}>
            계 크기 N/N₀ = <span className="viz-value">{ratio.toFixed(1)} 배</span>
          </label>
          <input id={`${uid}-r`} type="range" min={1} max={10} step={0.1} value={ratio} onChange={(e) => setRatio(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-ref`}>기준 방법 (상대 비용 표)</label>
          <select id={`${uid}-ref`} value={ref} onChange={(e) => setRef(e.target.value as PolyMethodId)}>
            {SCALING_METHODS.map((m) => (
              <option key={m.id} value={m.id}>{m.label} (N^{m.exponent})</option>
            ))}
          </select>
        </div>
      </div>

      <Chart
        data={data}
        series={series}
        xLabel="log₁₀(N/N₀)  (0 = 1배, 1 = 10배)"
        yLabel="log₁₀(상대 비용)"
        xRange={[0, 1]}
        yRange={[0, 10]}
        height={320}
        ariaLabel={`계 크기에 따른 형식적 비용 증가를 로그-로그로 그린 그래프. 세로선은 현재 슬라이더 값 ${ratio.toFixed(1)}배의 위치입니다. HF와 DFT는 기울기 4, MP2는 5, CCSD는 6, CCSD(T)는 7의 직선이고 FCI는 위로 휘는 곡선입니다.`}
      />
      <ul className="viz-legend" aria-label="범례">
        {SCALING_METHODS.map((m) => (
          <li key={m.id}><span className="viz-swatch" style={{ background: `var(${COLORS[m.id]})` }} />{m.label} ∝ N<sup>{m.exponent}</sup></li>
        ))}
        <li><span className="viz-swatch" style={{ background: 'var(--track-math)' }} />FCI (아래 계산기의 계를 키울 때, 계승적)</li>
        <li><span className="viz-swatch" style={{ background: 'var(--text)' }} />세로선: 슬라이더의 현재 계 크기 ({ratio.toFixed(1)}배)</li>
      </ul>
      <p className="viz-caption">
        로그–로그 그래프에서 직선의 기울기가 지수입니다. HF와 DFT는 겹쳐 보입니다. FCI 곡선은 세로 축 범위를 넘어 위로 사라집니다. 비용은 N₀에서 1로 맞춘 상대값이라 앞의 상수는 무시합니다.
      </p>

      <div className="sc-table-wrap">
        <table className="sc-table">
          <caption>형식적 비용 증가 (현재 계 크기 {ratio.toFixed(1)}배)</caption>
          <thead>
            <tr>
              <th scope="col">방법</th>
              <th scope="col">비용 ∝</th>
              <th scope="col">2배 시</th>
              <th scope="col">{ratio.toFixed(1)}배 시</th>
              <th scope="col">{SCALING_METHODS.find((m) => m.id === ref)?.label} 대비</th>
            </tr>
          </thead>
          <tbody>
            {SCALING_METHODS.map((m) => (
              <tr key={m.id}>
                <th scope="row">{m.label}</th>
                <td className="viz-mono">N<sup>{m.exponent}</sup></td>
                <td className="viz-mono">×{scalingFactor(m.id, 2)}</td>
                <td className="viz-mono">×{fmtFactor(scalingFactor(m.id, ratio))}</td>
                <td className="viz-mono">×{fmtFactor(Math.pow(ratio, m.exponent - refExp))}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">FCI</th>
              <td className="viz-mono">계승적</td>
              <td className="viz-mono">×{formatLog10(log10Big(determinantCount(2 * mm, spinSplit(2 * ne).nAlpha, spinSplit(2 * ne).nBeta)) - log10Big(fci))}</td>
              <td className="viz-mono">×{formatLog10(fciGrowthLog)}</td>
              <td className="viz-mono">—</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="viz-caption">
        표의 "{SCALING_METHODS.find((m) => m.id === ref)?.label} 대비"는 같은 크기에서 N<sup>k</sup> 항만 비교한 값입니다(N = N₀에서 1). FCI 행은 아래 계산기의 계(M = {mm}, N = {ne})를 키울 때의 행렬식 수 증가 배수입니다.
      </p>

      <div className="viz-controls" style={{ marginTop: '0.9rem' }}>
        <div className="sc-calc">
          <div className="viz-control">
            <label htmlFor={`${uid}-M`}>공간 오비탈 수 M</label>
            <input id={`${uid}-M`} className="sc-num" type="number" min={1} max={200} step={1} value={M} onChange={(e) => setM(Number(e.target.value))} />
          </div>
          <div className="viz-control">
            <label htmlFor={`${uid}-N`}>전자 수 N</label>
            <input id={`${uid}-N`} className="sc-num" type="number" min={0} max={400} step={1} value={Ne} onChange={(e) => setNe(Number(e.target.value))} />
          </div>
        </div>
        <dl className="viz-readout" style={{ flexDirection: 'column', margin: 0 }}>
          <div><dt>N<sub>α</sub>, N<sub>β</sub></dt><dd>{nAlpha}, {nBeta}</dd></div>
          <div><dt>행렬식 수 C(M,N<sub>α</sub>)·C(M,N<sub>β</sub>)</dt><dd>{formatBig(fci)}</dd></div>
        </dl>
      </div>
      <p className="viz-caption">
        N<sub>α</sub> = ⌈N/2⌉, N<sub>β</sub> = ⌊N/2⌋로 둡니다. 스핀·점군 대칭을 쓰면 줄어들지만 증가가 계승적이라는 점은 같습니다. 주의: 이 값은 형식적 스케일링입니다. 선별(screening), 선형 스케일링 기법, 국소 근사(DLPNO 등)를 쓰면 실제 비용은 크게 달라지며, HF와 DFT의 N<sup>4</sup>도 실제로는 더 낮게 나오는 경우가 많습니다.
      </p>
    </VizFrame>
  );
}

/** Lanczos approximation of ln Gamma(z) for z > 0 (plot only). */
function lnGamma(z: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  const zz = z - 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (zz + i);
  const t = zz + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}
