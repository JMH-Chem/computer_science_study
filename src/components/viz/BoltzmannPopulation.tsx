import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import {
  harmonicLevelCount,
  harmonicLevels,
  harmonicQ,
  kTKcalPerMol,
  kTWavenumber,
  populations,
  rotorLevels,
  rotorPopulations,
  twoStateRatio,
  wavenumberToKcal,
  type PopulationResult,
} from '../../lib/physics/boltzmann';

type Mode = 'harm' | 'two' | 'rot';
const PRESETS = [200, 1000, 3000];
const COVER = 0.9995;

const pct = (f: number) => {
  const p = f * 100;
  if (p === 0) return '0 %';
  if (p < 0.01) return '< 0.01 %';
  return `${p < 10 ? p.toFixed(2) : p.toFixed(1)} %`;
};
const sci = (v: number) => (v >= 1e5 || (v > 0 && v < 1e-3) ? v.toExponential(2) : v.toFixed(v < 10 ? 4 : 2));

export interface BoltzmannPopulationProps {
  /** 'harm' (equally spaced), 'two' (two states) or 'rot' (rigid rotor). */
  initialMode?: Mode;
  /** Initial temperature in K (50-2000). */
  initialT?: number;
  /** Initial level spacing in cm-1 (harmonic mode). */
  initialSpacing?: number;
  /** Initial energy difference in kcal/mol (two-state mode). */
  initialDE?: number;
  /** Initial rotational constant B in cm-1 (rotor mode). */
  initialB?: number;
}

interface Bars {
  labels: string[];
  fractions: number[];
  perState?: number[];
  result: PopulationResult;
  axisLabel: string;
  extra: { dt: string; dd: string }[];
}

export default function BoltzmannPopulation({
  initialMode = 'harm',
  initialT = 298.15,
  initialSpacing = 1000,
  initialDE = 1,
  initialB = 2,
}: BoltzmannPopulationProps) {
  const uid = useId();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [T, setT] = useState(Math.min(2000, Math.max(50, initialT)));
  const [spacing, setSpacing] = useState(initialSpacing);
  const [draft, setDraft] = useState(String(initialSpacing));
  const [dE, setDE] = useState(initialDE);
  const [B, setB] = useState(initialB);

  const kTw = kTWavenumber(T);
  const kTk = kTKcalPerMol(T);

  const bars: Bars = useMemo(() => {
    if (mode === 'harm') {
      const total = harmonicLevelCount(spacing, T);
      const { energies, degeneracies } = harmonicLevels(spacing, total);
      const res = populations(energies, degeneracies, T);
      let cum = 0;
      let count = 0;
      while (count < res.fractions.length && count < 40 && (cum < COVER || count < 6)) cum += res.fractions[count++];
      const x = spacing / kTw;
      return {
        labels: Array.from({ length: count }, (_, v) => `v=${v}`),
        fractions: res.fractions.slice(0, count),
        result: res,
        axisLabel: '진동 준위 v',
        extra: [
          { dt: 'x = ΔE/k_BT', dd: x.toFixed(3) },
          { dt: 'q 해석식 1/(1−e^−x)', dd: sci(harmonicQ(spacing, T)) },
        ],
      };
    }
    if (mode === 'two') {
      const dw = (dE / wavenumberToKcal(1)) ;
      const res = populations([0, dw], [1, 1], T);
      const r = twoStateRatio(dE, T);
      return {
        labels: ['상태 1 (낮음)', '상태 2 (높음)'],
        fractions: res.fractions,
        result: res,
        axisLabel: '상태',
        extra: [
          { dt: 'N₂/N₁ = exp(−ΔE/RT)', dd: r.toFixed(4) },
          { dt: '상태 2의 백분율', dd: `${(res.fractions[1] * 100).toFixed(2)} %` },
        ],
      };
    }
    const rot = rotorPopulations(B, T);
    let cum = 0;
    let count = 0;
    while (count < rot.fractions.length && count < 80 && (cum < COVER || count < 8)) cum += rot.fractions[count++];
    const lv = rotorLevels(B, count - 1);
    return {
      labels: Array.from({ length: count }, (_, J) => `J=${J}`),
      fractions: rot.fractions.slice(0, count),
      perState: rot.perState.slice(0, count),
      result: rot,
      axisLabel: '회전 준위 J',
      extra: [
        { dt: '최빈 J', dd: String(rot.mostProbableJ) },
        { dt: `E_J (J=${count - 1})`, dd: `${lv.energies[count - 1].toFixed(0)} cm⁻¹` },
      ],
    };
  }, [mode, T, spacing, dE, B, kTw]);

  const { fractions, perState, labels, result } = bars;
  const n = fractions.length;
  const top = Math.max(...fractions);
  const yMax = top > 0.8 ? 1 : Math.ceil((top * 1.1) * 20) / 20 || 0.05;

  // ---- SVG bar geometry
  const VW = 420;
  const VH = 240;
  const L = 60;
  const R = 10;
  const TOPM = 22;
  const BOT = 44;
  const pw = VW - L - R;
  const ph = VH - TOPM - BOT;
  const slot = pw / n;
  const bw = Math.max(slot * 0.72, 2);
  const yOf = (f: number) => TOPM + ph * (1 - f / yMax);
  const step = n > 40 ? 10 : n > 20 ? 5 : n > 12 ? 2 : 1;
  const mostIdx = fractions.indexOf(top);
  const ariaLabel = `볼츠만 분포 막대그래프: ${labels[0]}의 분율 ${pct(fractions[0])}, 가장 많은 준위 ${labels[mostIdx]} (${pct(top)}), 표시한 준위 ${n}개`;

  const onDraft = (s: string) => {
    setDraft(s);
    const v = Number(s);
    if (Number.isFinite(v) && v >= 10 && v <= 10000) setSpacing(v);
  };

  return (
    <VizFrame
      title="볼츠만 분포 (Boltzmann population)"
      hint="모드를 고르고 온도 슬라이더를 Tab으로 이동해 좌우 화살표 키로 바꿉니다. 막대의 높이는 그 준위에서 분자를 발견할 분율입니다."
      question="온도를 올리면 등간격 준위의 바닥 상태 분율은 어떻게 변하나요? 회전자에서는 왜 가장 많은 준위가 J = 0이 아닌가요?"
    >
      <div className="viz-controls">
        <fieldset className="viz-toggle" style={{ gridColumn: '1 / -1' }}>
          <legend>계의 종류</legend>
          <label><input type="radio" name={`${uid}-mode`} checked={mode === 'harm'} onChange={() => setMode('harm')} />등간격 준위 (조화 진동자)</label>
          <label><input type="radio" name={`${uid}-mode`} checked={mode === 'two'} onChange={() => setMode('two')} />두 상태 (형태 이성질체)</label>
          <label><input type="radio" name={`${uid}-mode`} checked={mode === 'rot'} onChange={() => setMode('rot')} />강체 회전자 (축퇴도 g<sub>J</sub> = 2J+1)</label>
        </fieldset>
        <div className="viz-control">
          <label htmlFor={`${uid}-T`}>
            온도 T = <span className="viz-value">{Number.isInteger(T) ? T : T.toFixed(2)} K</span>
          </label>
          <input id={`${uid}-T`} type="range" min={50} max={2000} step={1} value={T} onChange={(e) => setT(Number(e.target.value))} />
        </div>
        {mode === 'harm' && (
          <div className="viz-control">
            <label htmlFor={`${uid}-sp`}>준위 간격 ΔE (cm⁻¹)</label>
            <input
              id={`${uid}-sp`}
              type="number"
              min={10}
              max={10000}
              step={10}
              value={draft}
              onChange={(e) => onDraft(e.target.value)}
              style={{ font: 'inherit', color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.5rem', maxWidth: '10rem' }}
            />
            <span className="viz-toggle" role="group" aria-label="ΔE 프리셋">
              {PRESETS.map((p) => (
                <button key={p} type="button" className="viz-button" aria-pressed={spacing === p} onClick={() => { setSpacing(p); setDraft(String(p)); }}>
                  {p} cm⁻¹
                </button>
              ))}
            </span>
          </div>
        )}
        {mode === 'two' && (
          <div className="viz-control">
            <label htmlFor={`${uid}-dE`}>
              에너지 차 ΔE = <span className="viz-value">{dE.toFixed(1)} kcal/mol</span>
            </label>
            <input id={`${uid}-dE`} type="range" min={0} max={10} step={0.1} value={dE} onChange={(e) => setDE(Number(e.target.value))} />
          </div>
        )}
        {mode === 'rot' && (
          <div className="viz-control">
            <label htmlFor={`${uid}-B`}>
              회전 상수 B = <span className="viz-value">{B.toFixed(1)} cm⁻¹</span>
            </label>
            <input id={`${uid}-B`} type="range" min={0.5} max={20} step={0.5} value={B} onChange={(e) => setB(Number(e.target.value))} />
          </div>
        )}
      </div>

      <svg className="viz-svg" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={ariaLabel}>
        {[0, 0.5, 1].map((t) => {
          const f = t * yMax;
          return (
            <g key={t}>
              <line x1={L} x2={VW - R} y1={yOf(f)} y2={yOf(f)} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={L - 6} y={yOf(f) + 4} fontSize={11} textAnchor="end" className="viz-muted">{(f * 100).toFixed(0)} %</text>
            </g>
          );
        })}
        <line x1={L} x2={L} y1={TOPM} y2={TOPM + ph} stroke="var(--text-muted)" />
        <line x1={L} x2={VW - R} y1={TOPM + ph} y2={TOPM + ph} stroke="var(--text-muted)" />
        {fractions.map((f, i) => {
          const x = L + slot * i + (slot - bw) / 2;
          return (
            <g key={i}>
              <rect x={x} y={yOf(f)} width={bw} height={Math.max(TOPM + ph - yOf(f), 0)} fill="var(--accent)" fillOpacity={i === mostIdx ? 1 : 0.7} />
              {n <= 12 && (
                <text x={x + bw / 2} y={yOf(f) - 4} fontSize={11} textAnchor="middle" className="viz-mono">{(f * 100).toFixed(f < 0.1 ? 1 : 0)}</text>
              )}
              {i % step === 0 && (
                <text x={x + bw / 2} y={TOPM + ph + 15} fontSize={mode === 'two' ? 11 : 10} textAnchor="middle" className="viz-muted">{labels[i]}</text>
              )}
            </g>
          );
        })}
        {perState && n > 1 && (
          <polyline
            fill="none"
            stroke="var(--track-simulation)"
            strokeWidth={2}
            points={perState.map((f, i) => `${L + slot * i + slot / 2},${yOf(Math.min(f, yMax))}`).join(' ')}
          />
        )}
        <text x={L + pw / 2} y={VH - 6} fontSize={11.5} textAnchor="middle" className="viz-muted">{bars.axisLabel}</text>
        <text x={4} y={11} fontSize={11.5} className="viz-muted">분율</text>
      </svg>
      <ul className="viz-legend" aria-label="범례">
        <li><span className="viz-swatch" style={{ background: 'var(--accent)', height: '0.5rem' }} />준위별 분율 (축퇴도 포함)</li>
        {perState && <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />축퇴 상태 하나당 분율</li>}
      </ul>

      <dl className="viz-readout">
        <div><dt>분배함수 q</dt><dd>{sci(result.q)}</dd></div>
        <div><dt>바닥 상태 분율</dt><dd>{pct(result.fractions[0])}</dd></div>
        <div><dt>k<sub>B</sub>T</dt><dd>{kTw.toFixed(1)} cm⁻¹ = {kTk.toFixed(4)} kcal/mol</dd></div>
        <div><dt>평균 에너지 ⟨E⟩</dt><dd>{result.meanEnergy.toFixed(1)} cm⁻¹ = {wavenumberToKcal(result.meanEnergy).toFixed(3)} kcal/mol</dd></div>
        {bars.extra.map((e) => (
          <div key={e.dt}><dt>{e.dt}</dt><dd>{e.dd}</dd></div>
        ))}
      </dl>
      <p className="viz-caption">
        {mode === 'harm' && `막대 위 숫자는 %입니다. 분배함수 q는 바닥 준위를 에너지 0으로 둔 값입니다. 누적 분율 99.95 %까지의 준위만 막대로 그렸습니다(최대 40개). 수치로 더한 q는 해석식과 같습니다.`}
        {mode === 'two' && '두 상태의 축퇴도는 1로 둡니다. N₂/N₁ = exp(−ΔE/RT)이며 R = k_B (몰 단위)입니다. 298.15 K에서 ΔE = 1 kcal/mol이면 약 0.185입니다.'}
        {mode === 'rot' && `E_J = B·J(J+1)이고 g_J = 2J+1입니다. 누적 분율 99.95 %까지(최대 J = 80) 그렸습니다. 주황 선은 축퇴 상태 하나당 분율로, 바닥 상태가 가장 큽니다. 그런데도 J = 0 준위가 가장 많지 않은 것은 축퇴도가 J와 함께 늘기 때문입니다.`}
      </p>
    </VizFrame>
  );
}
