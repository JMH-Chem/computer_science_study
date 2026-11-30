import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import Chart from './Chart';
import { linspace } from '../../lib/numerics';
import { ANGSTROM_TO_BOHR, hartreeToEv, pibEnergy, pibNodes, pibWavefunction } from '../../lib/physics/pib';

const N_MAX = 8;
const POINTS = 401;

function fmtEv(e: number): string {
  return e >= 100 ? e.toFixed(0) : e >= 10 ? e.toFixed(1) : e.toFixed(2);
}

export interface ParticleInBoxProps {
  initialN?: number;
  initialL?: number;
}

export default function ParticleInBox({ initialN = 2, initialL = 10 }: ParticleInBoxProps) {
  const uid = useId();
  const [n, setN] = useState(initialN);
  const [L, setL] = useState(initialL);
  const [mode, setMode] = useState<'psi' | 'psi2'>('psi');

  const energiesEv = useMemo(
    () => Array.from({ length: N_MAX }, (_, i) => hartreeToEv(pibEnergy(i + 1, L * ANGSTROM_TO_BOHR))),
    [L],
  );
  const eN = energiesEv[n - 1];

  const data = useMemo(() => {
    const xs = linspace(0, L, POINTS);
    // L and x in angstrom: psi has units of angstrom^(-1/2).
    const ys = xs.map((x) => {
      const p = pibWavefunction(n, L, x);
      return mode === 'psi' ? p : p * p;
    });
    return [xs, ys];
  }, [n, L, mode]);

  const amp = Math.sqrt(2 / L);
  const yRange: [number, number] = mode === 'psi' ? [-amp * 1.2, amp * 1.2] : [0, (2 / L) * 1.2];

  // Energy ladder geometry (true linear energy scale).
  const W = 300;
  const H = 300;
  const top = 14;
  const bottom = H - 14;
  const yOf = (e: number) => bottom - ((bottom - top) * e) / energiesEv[N_MAX - 1];
  const labelY = (k: number) => bottom - ((bottom - top) * k) / (N_MAX - 1);

  return (
    <VizFrame
      title="상자 속 입자 (Particle in a box)"
      hint="n과 L 슬라이더는 Tab으로 이동하고 좌우 화살표 키로 값을 바꿉니다."
      question="n이 커지면 마디(node)의 수와 에너지는 어떻게 달라지나요? 상자를 좁히면(L↓) 에너지는 얼마나 커지나요?"
    >
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-n`}>
            양자수 n = <span className="viz-value">{n}</span>
          </label>
          <input id={`${uid}-n`} type="range" min={1} max={N_MAX} step={1} value={n} onChange={(e) => setN(Number(e.target.value))} />
        </div>
        <div className="viz-control">
          <label htmlFor={`${uid}-L`}>
            상자 길이 L = <span className="viz-value">{L.toFixed(1)} Å</span>
          </label>
          <input id={`${uid}-L`} type="range" min={2} max={20} step={0.5} value={L} onChange={(e) => setL(Number(e.target.value))} />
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
      </div>

      <div className="viz-grid-2">
        <div>
          <Chart
            data={data}
            series={[{ label: mode === 'psi' ? 'ψ' : '|ψ|²', color: '--accent', fill: mode === 'psi2' }]}
            xLabel="위치 x (Å)"
            yLabel={mode === 'psi' ? 'ψ (Å^-1/2)' : '|ψ|² (Å^-1)'}
            xRange={[0, L]}
            yRange={yRange}
            height={280}
            ariaLabel={`n=${n}, L=${L} Å 상자 속 입자의 ${mode === 'psi' ? '파동함수 ψ' : '확률밀도 |ψ|²'} 그래프`}
          />
          <p className="viz-caption">상자 벽(x = 0, L)에서 ψ = 0, 바깥에서는 입자가 존재하지 않습니다.</p>
        </div>
        <svg className="viz-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`에너지 준위 n=1~${N_MAX}, 현재 n=${n}`}>
          {energiesEv.map((e, i) => {
            const k = i + 1;
            const active = k === n;
            const y = yOf(e);
            const ly = labelY(i);
            return (
              <g key={k}>
                <line x1={12} x2={110} y1={y} y2={y} stroke={active ? 'var(--accent)' : 'var(--text-muted)'} strokeWidth={active ? 4 : 2} />
                <polyline
                  points={`110,${y} 135,${ly} 150,${ly}`}
                  fill="none"
                  stroke={active ? 'var(--accent)' : 'var(--border)'}
                  strokeWidth={active ? 1.5 : 1}
                />
                <text x={155} y={ly + 4} fontSize={12} fontWeight={active ? 700 : 400} className="viz-mono" style={active ? { fill: 'var(--accent)' } : undefined}>
                  n={k}: {fmtEv(e)} eV
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <dl className="viz-readout">
        <div><dt>현재 에너지 E<sub>{n}</sub></dt><dd>{fmtEv(eN)} eV</dd></div>
        <div><dt>E<sub>{n}</sub>/E<sub>1</sub></dt><dd>{(eN / energiesEv[0]).toFixed(0)} (= n²)</dd></div>
        <div><dt>마디 수</dt><dd>{pibNodes(n)}</dd></div>
      </dl>
    </VizFrame>
  );
}
