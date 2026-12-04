import { useId, useState } from 'react';
import VizFrame from './VizFrame';
import { DISPERSION_CORRECTION, LADDER_CAUTION, LADDER_RUNGS } from '../../data/jacobs-ladder';

export interface JacobsLadderProps {
  /** Initially selected rung (1-5). */
  initialRung?: number;
}

export default function JacobsLadder({ initialRung = 4 }: JacobsLadderProps) {
  const uid = useId();
  const [sel, setSel] = useState(Math.min(5, Math.max(1, Math.round(initialRung))));
  const rung = LADDER_RUNGS.find((r) => r.rung === sel) ?? LADDER_RUNGS[3];
  // Top rung first (the ladder climbs upward).
  const ordered = [...LADDER_RUNGS].sort((a, b) => b.rung - a.rung);

  return (
    <VizFrame
      kind="html"
      title="범함수의 야곱의 사다리 (Jacob's ladder of DFT functionals)"
      hint="단계를 클릭하거나 Tab으로 사다리에 들어가 위·아래 화살표 키로 단계를 바꾸면 오른쪽(좁은 화면에서는 아래) 패널에 설명이 나옵니다."
      question="위 단계로 올라갈 때마다 범함수의 입력에 무엇이 추가되나요? 분산 보정은 왜 사다리의 단계가 아니라 덧붙이는 보정인가요?"
    >
      <div className="jl-layout">
        <div>
          <fieldset className="jl-ladder">
            <legend>교환–상관 범함수의 단계 (아래 = 단순·저렴, 위 = 입력 정보 많음·고비용)</legend>
            {ordered.map((r) => (
              <label key={r.rung} className="jl-rung">
                <input type="radio" name={`${uid}-rung`} checked={sel === r.rung} onChange={() => setSel(r.rung)} aria-label={`${r.rung}단계 ${r.name}`} />
                <span className="jl-rung-head">
                  <span className="jl-rung-num">{r.rung}</span>
                  <span>{r.name} ({r.abbr})</span>
                </span>
                <span className="jl-rung-in">입력: {r.ingredientShort}</span>
                <br />
                <span className="jl-rung-ex">
                  {r.examples.join(', ')}
                  {r.variants ? ` (+ ${r.variants.join(', ')})` : ''}
                </span>
              </label>
            ))}
          </fieldset>
          <p className="jl-addon">
            <strong>덧붙이는 보정:</strong> {DISPERSION_CORRECTION.name}({DISPERSION_CORRECTION.examples.join(', ')}) — 어느 단계에나 더할 수 있는 별도 항입니다.
          </p>
        </div>

        <div className="jl-panel" aria-live="polite">
          <h4>
            {rung.rung}단계 · {rung.name} <span className="viz-muted" style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({rung.nameEn})</span>
          </h4>
          <dl>
            <dt>입력</dt>
            <dd>{rung.ingredient}</dd>
            <dt>대표 범함수</dt>
            <dd>
              {rung.examples.join(', ')}
              {rung.variants && (
                <>
                  <br />
                  {rung.variantLabel}: {rung.variants.join(', ')}
                </>
              )}
            </dd>
            <dt>장점</dt>
            <dd>{rung.strengths}</dd>
            <dt>한계</dt>
            <dd>{rung.weaknesses}</dd>
            <dt>비용</dt>
            <dd>{rung.costNote}</dd>
          </dl>
        </div>
      </div>

      <p className="jl-caution">
        <strong>주의:</strong> {LADDER_CAUTION}
      </p>
      <p className="viz-caption">
        {DISPERSION_CORRECTION.description} 범위 분리 혼성 범함수는 4단계의 변형으로 분류합니다.
      </p>
    </VizFrame>
  );
}
