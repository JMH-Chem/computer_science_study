import { useId, useMemo, useState } from 'react';
import VizFrame from './VizFrame';
import { degenerateGroups, getMolecule, HUCKEL_MOLECULES, solveHuckel } from '../../lib/physics/huckel';

const fmt = (v: number, d = 3) => (Math.abs(v) < 5e-4 ? (0).toFixed(d) : v.toFixed(d));
const signed = (v: number, d = 3) => (Math.abs(v) < 5e-4 ? (0).toFixed(d) : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(d));
const alphaBeta = (x: number) => {
  const r = Math.abs(x) < 5e-4 ? 0 : x;
  if (r === 0) return 'α';
  return `α ${r > 0 ? '+' : '−'} ${Math.abs(r).toFixed(3)}β`;
};

export interface HuckelSolverProps {
  initialMolecule?: string;
}

export default function HuckelSolver({ initialMolecule = 'butadiene' }: HuckelSolverProps) {
  const uid = useId();
  const [molId, setMolId] = useState(getMolecule(initialMolecule).id);
  const mol = getMolecule(molId);
  const [electrons, setElectrons] = useState(mol.defaultElectrons);
  const [sel, setSel] = useState(0);

  const result = useMemo(() => solveHuckel(mol, electrons), [mol, electrons]);
  const groups = useMemo(() => degenerateGroups(result.orbitals), [result]);
  const selected = result.orbitals[Math.min(sel, result.orbitals.length - 1)];

  const onMol = (id: string) => {
    const m = getMolecule(id);
    setMolId(m.id);
    setElectrons(m.defaultElectrons);
    setSel(0);
  };

  // ---- Level diagram geometry: energy increases upward, so large x (stable) is at the bottom.
  const W = 320;
  const H = 280;
  const axisX = 56;
  const xTop = Math.max(...result.orbitals.map((o) => Math.abs(o.x)), 1) + 0.4;
  const yTop = 18;
  const yBot = H - 18;
  const yOf = (x: number) => yTop + ((yBot - yTop) * (xTop + x)) / (2 * xTop) ;
  const ticks: number[] = [];
  for (let t = -Math.floor(xTop); t <= Math.floor(xTop); t++) ticks.push(t);
  const segW = 34;
  const gap = 8;
  const levelCx = (W + axisX) / 2 + 6;

  // ---- Molecule drawing: fit atoms into viewBox (units of bond length).
  const xsA = mol.atoms.map((a) => a.x);
  const ysA = mol.atoms.map((a) => a.y);
  const pad = 0.9;
  const minX = Math.min(...xsA) - pad;
  const minY = Math.min(...ysA) - pad;
  const vbW = Math.max(...xsA) - Math.min(...xsA) + 2 * pad;
  const vbH = Math.max(...ysA) - Math.min(...ysA) + 2 * pad;
  const rScale = 0.62;

  const energyText = `${result.electrons}α ${result.piEnergyX >= 0 ? '+' : '−'} ${Math.abs(result.piEnergyX).toFixed(3)}β`;

  return (
    <VizFrame
      title="휘켈 분자 오비탈 풀이기 (Hückel MO solver)"
      hint="분자를 고른 뒤, 'MO 선택'의 라디오 버튼을 Tab으로 이동해 화살표 키로 바꾸거나 준위도의 선을 클릭합니다."
      question="벤젠의 비편재화 에너지는 부타디엔보다 얼마나 큰가요? 사이클로부타디엔의 전자는 왜 두 비결합 준위에 하나씩 들어가나요?"
    >
      <div className="viz-controls">
        <div className="viz-control">
          <label htmlFor={`${uid}-mol`}>분자</label>
          <select id={`${uid}-mol`} value={molId} onChange={(e) => onMol(e.target.value)}>
            {HUCKEL_MOLECULES.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        {mol.electronOptions && (
          <div className="viz-control">
            <label htmlFor={`${uid}-ne`}>π 전자 수</label>
            <select id={`${uid}-ne`} value={electrons} onChange={(e) => setElectrons(Number(e.target.value))}>
              {mol.electronOptions.map((o) => (
                <option key={o.electrons} value={o.electrons}>{o.label}</option>
              ))}
            </select>
          </div>
        )}
        <fieldset className="viz-toggle" style={{ gridColumn: '1 / -1' }}>
          <legend>MO 선택 (안정한 순서)</legend>
          {result.orbitals.map((o) => (
            <label key={o.index}>
              <input type="radio" name={`${uid}-mo`} checked={selected.index === o.index} onChange={() => setSel(o.index)} />
              ψ{o.index + 1} <span className="viz-value">x = {signed(o.x)}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div className="viz-grid-2">
        <svg className="viz-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${mol.name}의 π 분자 오비탈 에너지 준위도`}>
          <line x1={axisX} x2={axisX} y1={yTop - 8} y2={yBot + 8} stroke="var(--text-muted)" strokeWidth={1.5} />
          <text x={axisX + 6} y={12} fontSize={11} className="viz-muted">에너지 ↑ (β &lt; 0)</text>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={axisX - 4} x2={axisX} y1={yOf(t)} y2={yOf(t)} stroke="var(--text-muted)" />
              <line x1={axisX} x2={W - 6} y1={yOf(t)} y2={yOf(t)} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={axisX - 7} y={yOf(t) + 4} fontSize={11} textAnchor="end" className="viz-muted">
                {t === 0 ? 'α' : `α${t > 0 ? '+' : '−'}${Math.abs(t) === 1 ? '' : Math.abs(t)}β`}
              </text>
            </g>
          ))}
          {groups.map((g) => {
            const total = g.length * segW + (g.length - 1) * gap;
            return g.map((idx, k) => {
              const o = result.orbitals[idx];
              const x0 = levelCx - total / 2 + k * (segW + gap);
              const y = yOf(o.x);
              const active = idx === selected.index;
              return (
                <g key={idx} onClick={() => setSel(idx)} style={{ cursor: 'pointer' }}>
                  <rect x={x0 - 3} y={y - 12} width={segW + 6} height={24} fill="transparent" />
                  <line x1={x0} x2={x0 + segW} y1={y} y2={y} stroke={active ? 'var(--accent)' : 'var(--text)'} strokeWidth={active ? 4 : 2.5} strokeLinecap="round" />
                  {o.occupation >= 1 && (
                    <text x={x0 + segW / 2 - (o.occupation === 2 ? 7 : 0)} y={y - 5} fontSize={15} textAnchor="middle" fontWeight={700}>↑</text>
                  )}
                  {o.occupation === 2 && (
                    <text x={x0 + segW / 2 + 7} y={y - 5} fontSize={15} textAnchor="middle" fontWeight={700}>↓</text>
                  )}
                  <text x={x0 + segW / 2} y={y + 15} fontSize={10} textAnchor="middle" className="viz-muted" style={active ? { fill: 'var(--accent)', fontWeight: 700 } : undefined}>
                    ψ{idx + 1}
                  </text>
                </g>
              );
            });
          })}
        </svg>

        <div>
          <svg className="viz-svg" viewBox={`${minX} ${minY} ${vbW} ${vbH}`} role="img" aria-label={`ψ${selected.index + 1}의 원자 계수: ${selected.coeffs.map((c) => signed(c)).join(', ')}`}>
            {mol.bonds.map(([i, j], k) => (
              <line key={k} x1={mol.atoms[i].x} y1={mol.atoms[i].y} x2={mol.atoms[j].x} y2={mol.atoms[j].y} stroke="var(--text-muted)" strokeWidth={0.05} />
            ))}
            {mol.atoms.map((a, i) => {
              const c = selected.coeffs[i];
              const pos = c >= 0;
              return (
                <circle
                  key={i}
                  cx={a.x}
                  cy={a.y}
                  r={Math.max(Math.abs(c) * rScale, 0.01)}
                  fill={pos ? 'var(--accent)' : 'var(--track-simulation)'}
                  fillOpacity={0.85}
                  stroke="var(--text)"
                  strokeWidth={0.03}
                  strokeDasharray={pos ? undefined : '0.08 0.06'}
                />
              );
            })}
          </svg>
          <p className="viz-caption">
            원 크기 ∝ |c|. 파란 실선 원 = 위상 +, 주황 점선 원 = 위상 −.
          </p>
          <ul className="viz-caption" style={{ listStyle: 'none', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '0.1rem 0.8rem', fontFamily: 'var(--font-mono)' }}>
            {selected.coeffs.map((c, i) => (
              <li key={i} style={{ margin: 0 }}>c<sub>{i + 1}</sub> = {signed(c)}</li>
            ))}
          </ul>
        </div>
      </div>

      <dl className="viz-readout">
        <div><dt>선택한 MO</dt><dd>ψ{selected.index + 1}: E = {alphaBeta(selected.x)}</dd></div>
        <div><dt>총 π 에너지</dt><dd>{energyText}</dd></div>
        <div><dt>비편재화 에너지</dt><dd>{fmt(result.delocalizationX)} |β|</dd></div>
      </dl>
      <p className="viz-caption">
        비편재화 에너지는 고립된 에틸렌 π 결합(에너지 α+β) 단위로 나눈 기준 대비 얻는 안정화이며, β &lt; 0이므로 x가 클수록 안정합니다.
      </p>
    </VizFrame>
  );
}
