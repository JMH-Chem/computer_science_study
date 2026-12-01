import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { linspace } from '../../lib/numerics';
import {
  classicalTurningPoint,
  hoEnergy,
  hoNodes,
  hoWavefunction,
  morseBoundStateCount,
  morseEnergy,
  morsePotential,
} from '../../lib/physics/ho';

const V_MAX = 8;
const X_MAX = 5.5;
const POINTS = 1100;
const Y_RANGE: [number, number] = [-0.5, 10];
const X_RANGE: [number, number] = [-X_MAX, X_MAX];

export interface HarmonicOscillatorProps {
  /** Initially selected vibrational quantum number (0-8). */
  initialV?: number;
  /** Start with the Morse comparison switched on. */
  initialMorse?: boolean;
  /** Initial Morse well depth D in units of hbar*omega (5-30). */
  initialD?: number;
}

type Col = (number | null)[];

export default function HarmonicOscillator({ initialV = 2, initialMorse = false, initialD = 10 }: HarmonicOscillatorProps) {
  const uid = useId();
  const [v, setV] = useState(Math.min(V_MAX, Math.max(0, Math.round(initialV))));
  const [mode, setMode] = useState<'psi' | 'psi2'>('psi');
  const [morse, setMorse] = useState(initialMorse);
  const [D, setD] = useState(initialD);

  const xs = useMemo(() => linspace(-X_MAX, X_MAX, POINTS), []);
  const vHo = useMemo(() => xs.map((x) => 0.5 * x * x), [xs]);
  const levelsHo = useMemo(
    () => Array.from({ length: V_MAX + 1 }, (_, k) => xs.map((_x, i): number | null => (vHo[i] <= hoEnergy(k) ? hoEnergy(k) : null))),
    [xs, vHo],
  );
  const vMorse = useMemo(() => xs.map((x) => morsePotential(x, D)), [xs, D]);
  const nBound = morseBoundStateCount(D);
  const levelsMorse = useMemo(
    () =>
      Array.from({ length: V_MAX + 1 }, (_, k) =>
        xs.map((_x, i): number | null => {
          if (!morse || k >= nBound) return null;
          const e = morseEnergy(k, D);
          return vMorse[i] <= e ? e : null;
        }),
      ),
    [xs, vMorse, morse, D, nBound],
  );
  const psi = useMemo(() => {
    const e = hoEnergy(v);
    const scale = mode === 'psi' ? 1 : 1.5;
    return xs.map((x) => {
      const p = hoWavefunction(v, x);
      return e + scale * (mode === 'psi' ? p : p * p);
    });
  }, [xs, v, mode]);

  const data = useMemo(() => {
    const nulls: Col = xs.map(() => null);
    const selected: Col = levelsHo[v];
    return [
      xs,
      vHo,
      ...levelsHo,
      selected,
      morse ? vMorse : nulls,
      ...levelsMorse,
      psi,
    ] as unknown as number[][];
  }, [xs, vHo, levelsHo, v, morse, vMorse, levelsMorse, psi]);

  const series = useMemo(
    () => [
      { label: 'V(x) = x²/2', color: '--text', width: 2 },
      ...Array.from({ length: V_MAX + 1 }, (_, k) => ({ label: `E${k}`, color: '--text-muted', width: 1 })),
      { label: '선택한 준위', color: '--accent', width: 4 },
      { label: 'Morse V(x)', color: '--track-simulation', width: 2 },
      ...Array.from({ length: V_MAX + 1 }, (_, k) => ({ label: `Morse E${k}`, color: '--track-simulation', width: 1 })),
      { label: mode === 'psi' ? 'ψ' : '|ψ|²', color: '--track-physical-chemistry', width: 2 },
    ],
    [mode],
  );

  const xt = classicalTurningPoint(v);
  const e = hoEnergy(v);
  const eM = morseEnergy(v, D);
  const gapM = v + 1 < nBound ? morseEnergy(v + 1, D) - eM : null;

  return (
    <VizFrame
      title="조화 진동자 (Harmonic oscillator)"
      hint="슬라이더는 Tab으로 이동하고 좌우 화살표 키로 값을 바꿉니다. 단위: ħ = m = ω = 1 (x는 √(ħ/mω), 에너지는 ħω)."
      question="v가 커질수록 마디(node)는 몇 개가 되나요? 파동함수가 전환점 밖으로 새어 나가나요? Morse 퍼텐셜에서는 준위 간격이 어떻게 변하나요?"
    >
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-v`}>
            진동 양자수 v = <span className="viz-value">{v}</span>
          </label>
          <input id={`${uid}-v`} type="range" min={0} max={V_MAX} step={1} value={v} onChange={(e2) => setV(Number(e2.target.value))} />
        </div>
        <fieldset className="viz-toggle">
          <legend>그래프 종류</legend>
          <label>
            <input type="radio" name={`${uid}-mode`} checked={mode === 'psi'} onChange={() => setMode('psi')} />ψ
          </label>
          <label>
            <input type="radio" name={`${uid}-mode`} checked={mode === 'psi2'} onChange={() => setMode('psi2')} />|ψ|²
          </label>
        </fieldset>
        <div className="viz-control">
          <label className="viz-check">
            <input type="checkbox" checked={morse} onChange={(e2) => setMorse(e2.target.checked)} />
            Morse 퍼텐셜과 비교
          </label>
        </div>
        {morse && (
          <div className="viz-control">
            <label htmlFor={`${uid}-D`}>
              우물 깊이 D = <span className="viz-value">{D.toFixed(1)} ħω</span>
            </label>
            <input id={`${uid}-D`} type="range" min={5} max={30} step={0.5} value={D} onChange={(e2) => setD(Number(e2.target.value))} />
          </div>
        )}
      </div>

      <Chart
        data={data}
        series={series}
        xLabel="x (√(ħ/mω) 단위)"
        yLabel="E (ħω 단위)"
        xRange={X_RANGE}
        yRange={Y_RANGE}
        height={340}
        ariaLabel={`조화 진동자 v=${v}의 에너지 ${e} ħω와 ${mode === 'psi' ? '파동함수' : '확률밀도'}. 고전적 전환점 ±${xt.toFixed(2)}${morse ? `. Morse 퍼텐셜 D=${D} ħω와 비교` : ''}`}
      />
      <ul className="viz-legend" aria-label="범례">
        <li><span className="viz-swatch" style={{ background: 'var(--text)' }} />조화 퍼텐셜 V = x²/2</li>
        <li><span className="viz-swatch" style={{ background: 'var(--text-muted)' }} />준위 E<sub>v</sub> (전환점 사이의 선분)</li>
        <li><span className="viz-swatch" style={{ background: 'var(--accent)', height: '0.3rem' }} />선택한 준위 (양 끝 = 고전적 전환점)</li>
        <li><span className="viz-swatch" style={{ background: 'var(--track-physical-chemistry)' }} />{mode === 'psi' ? 'ψ' : '|ψ|²'}<sub>v</sub> (준위 높이 기준선)</li>
        {morse && <li><span className="viz-swatch" style={{ background: 'var(--track-simulation)' }} />Morse 퍼텐셜과 준위</li>}
      </ul>
      <p className="viz-caption">
        선택한 준위 선분의 양 끝이 고전적 전환점입니다. 그 바깥에서도 ψ가 0이 아닌 값을 가지는 것이 터널링(tunneling)입니다. ψ와 |ψ|²의 세로 크기는 보기 좋게 조정한 임의 단위입니다.
      </p>

      <dl className="viz-readout">
        <div><dt>현재 v</dt><dd>{v}</dd></div>
        <div><dt>E<sub>v</sub></dt><dd>{e.toFixed(1)} ħω</dd></div>
        <div><dt>마디 수</dt><dd>{hoNodes(v)}</dd></div>
        <div><dt>전환점 ±x<sub>t</sub></dt><dd>±{xt.toFixed(3)}</dd></div>
        <div><dt>조화 준위 간격</dt><dd>1.000 ħω</dd></div>
        {morse && (
          <>
            <div><dt>Morse E<sub>v</sub></dt><dd>{eM.toFixed(3)} ħω</dd></div>
            <div><dt>Morse 간격 E<sub>v+1</sub>−E<sub>v</sub></dt><dd>{gapM === null ? '— (결합 상태 없음)' : `${gapM.toFixed(3)} ħω`}</dd></div>
            <div><dt>결합 상태 수</dt><dd>{nBound}</dd></div>
          </>
        )}
      </dl>
    </VizFrame>
  );
}
