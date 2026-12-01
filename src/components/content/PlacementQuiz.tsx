import { useEffect, useId, useRef, useState } from 'react';
import { withBase } from '../../lib/paths';
import {
  DONT_KNOW,
  PLACEMENT_LEVELS,
  isCorrect,
  passes,
  recommendConcepts,
  scorePlacement,
  type PlacementAnswer,
  type PlacementConcept,
  type PlacementQuestion,
} from '../../lib/placement';
import './placement.css';

export interface PlacementLevelInfo {
  level: number;
  name: string;
  audience: string;
  outcome: string;
}

export interface PlacementQuizProps {
  questions: PlacementQuestion[];
  levels: PlacementLevelInfo[];
  /** Starting concepts per level (computed at build time with pickStartConcepts). */
  startByLevel: Record<string, PlacementConcept[]>;
  /** Concept info for every id the quiz may link to. */
  concepts: Record<string, PlacementConcept>;
}

const LEVEL_KEY = 'cca:level';
const STATUS_LABEL: Record<PlacementConcept['status'], string> = {
  planned: '준비 중',
  draft: '초안',
  published: '검토 전',
};

function ConceptCardLink({ c, levelName }: { c: PlacementConcept; levelName?: string }) {
  return (
    <a className="ccard" href={withBase(`/concepts/${c.id}/`)} data-status={c.status}>
      <span className="ccard-badges">
        <span className="level-badge" data-level={c.level}>
          L{c.level}
          {levelName ? ` ${levelName}` : ''}
        </span>
        <span className="status-badge" data-status={c.status}>
          {STATUS_LABEL[c.status]}
        </span>
      </span>
      <span className="ccard-title">{c.title}</span>
      <span className="ccard-en">{c.titleEn}</span>
      <span className="ccard-summary">{c.summary}</span>
    </a>
  );
}

/**
 * Level placement quiz: one question at a time, graded entirely in the browser (nothing is sent anywhere).
 * Usage: <PlacementQuiz client:load questions={…} levels={…} startByLevel={…} concepts={…} />
 */
export default function PlacementQuiz({ questions, levels, startByLevel, concepts }: PlacementQuizProps) {
  const uid = useId();
  const n = questions.length;
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<PlacementAnswer[]>(() => questions.map(() => null));
  const [done, setDone] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [hint, setHint] = useState('');
  const questionRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Move focus to the new question / result heading after navigation (not on first render).
  useEffect(() => {
    if (!moved.current) return;
    (done ? resultRef.current : questionRef.current)?.focus();
  }, [idx, done]);

  const q = questions[idx];
  const current = answers[idx];
  const answered = current !== null && current !== undefined;
  const isLast = idx === n - 1;

  const pick = (value: number) => {
    setAnswers((prev) => prev.map((a, i) => (i === idx ? value : a)));
    setHint('');
  };

  const go = (next: number) => {
    moved.current = true;
    setHint('');
    setIdx(next);
  };

  const onSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (!answered) {
      setHint('답을 하나 고르거나 "모르겠음"을 선택해 주세요.');
      return;
    }
    if (!isLast) {
      go(idx + 1);
      return;
    }
    const firstOpen = answers.findIndex((a) => a === null || a === undefined);
    if (firstOpen >= 0) {
      go(firstOpen);
      setHint(`${firstOpen + 1}번 문항에 답하지 않았습니다.`);
      return;
    }
    moved.current = true;
    setDone(true);
  };

  const restart = () => {
    moved.current = true;
    setAnswers(questions.map(() => null));
    setSaveMsg('');
    setHint('');
    setDone(false);
    setIdx(0);
  };

  if (done) {
    const result = scorePlacement(questions, answers);
    const lv = levels.find((l) => l.level === result.level);
    const levelName = (l: number) => levels.find((x) => x.level === l)?.name ?? '';
    const start = startByLevel[String(result.level)] ?? [];
    const rec = recommendConcepts(questions, answers, start);
    const review = rec.review.map((id) => concepts[id]).filter((c): c is PlacementConcept => Boolean(c));
    const wrong = questions.map((qq, i) => ({ q: qq, i, a: answers[i] })).filter(({ q: qq, a }) => !isCorrect(qq, a));

    const saveLevel = () => {
      try {
        localStorage.setItem(LEVEL_KEY, String(result.level));
        window.dispatchEvent(new CustomEvent('cca:level', { detail: { level: result.level } }));
        setSaveMsg(`L${result.level}을 내 레벨로 설정했습니다. 개념 페이지의 깊이 보기 블록이 이 레벨에 맞춰 펼쳐집니다.`);
      } catch {
        setSaveMsg('브라우저 저장소를 쓸 수 없어 레벨을 저장하지 못했습니다(사생활 보호 모드 등). 결과는 이 화면에서 계속 볼 수 있습니다.');
      }
    };

    return (
      <section className="pq" aria-labelledby={`${uid}-result`}>
        <h2 id={`${uid}-result`} ref={resultRef} tabIndex={-1} className="pq__heading">
          진단 결과
        </h2>
        <div className="pq__level" style={{ ['--lc' as string]: `var(--level-${result.level})` }}>
          <p className="pq__level-label">추천 시작 레벨</p>
          <p className="pq__level-name">
            L{result.level} {lv?.name}
          </p>
          {lv && (
            <dl className="pq__level-meta">
              <dt>대상</dt>
              <dd>{lv.audience}</dd>
              <dt>도달 목표</dt>
              <dd>{lv.outcome}</dd>
            </dl>
          )}
          <p className="pq__rationale">{result.rationale}</p>
        </div>

        <div className="pq__bar">
          <button type="button" className="pq__btn pq__btn--primary" onClick={saveLevel}>
            이 레벨을 내 레벨로 설정
          </button>
          <a className="pq__btn" href={withBase(`/levels/${result.level}/`)}>
            L{result.level} 개념 전체 보기
          </a>
          <button type="button" className="pq__btn" onClick={restart}>
            다시 풀기
          </button>
        </div>
        <p className="pq__status" role="status" aria-live="polite">
          {saveMsg}
        </p>

        <h3>레벨별 정답 현황</h3>
        <table className="pq__table">
          <caption className="sr-only">레벨별로 맞힌 문항 수와 통과 여부</caption>
          <thead>
            <tr>
              <th scope="col">레벨</th>
              <th scope="col">맞힌 문항</th>
              <th scope="col">판정(절반 이상이면 통과)</th>
            </tr>
          </thead>
          <tbody>
            {PLACEMENT_LEVELS.map((l) => {
              const t = result.correctByLevel[l];
              if (t.total === 0) return null;
              return (
                <tr key={l}>
                  <th scope="row">
                    L{l} {levelName(l)}
                  </th>
                  <td>
                    {t.correct} / {t.total}
                  </td>
                  <td>{passes(t) ? '통과' : '미달'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {start.length > 0 && (
          <>
            <h3>여기서 시작해 보세요</h3>
            <p className="pq__note">
              L{result.level}의 개념 가운데 본문이 있는 것을 먼저, 그다음 선수 개념이 적은 것을 골랐습니다.
            </p>
            <ul className="card-grid">
              {start.map((c) => (
                <li key={c.id}>
                  <ConceptCardLink c={c} levelName={levelName(c.level)} />
                </li>
              ))}
            </ul>
          </>
        )}

        {review.length > 0 && (
          <>
            <h3>틀린 문항과 관련된 개념</h3>
            <ul className="card-grid">
              {review.map((c) => (
                <li key={c.id}>
                  <ConceptCardLink c={c} levelName={levelName(c.level)} />
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>문항별 해설</h3>
        {wrong.length === 0 ? (
          <p>모든 문항을 맞혔습니다.</p>
        ) : (
          <>
            <p className="pq__note">틀리거나 "모르겠음"을 고른 문항 {wrong.length}개의 해설입니다.</p>
            <ol className="pq__review">
              {wrong.map(({ q: qq, i, a }) => (
                <li key={qq.id} className="pq__review-item">
                  <p className="pq__review-q">
                    <span className="pq__review-num">
                      {i + 1}번 · L{qq.level} · {qq.topic}
                    </span>
                    {qq.question}
                  </p>
                  <p className="pq__review-a">
                    고른 답: {a === DONT_KNOW || a === null || a === undefined ? '모르겠음' : `${a + 1}. ${qq.options[a]}`}
                    <br />
                    정답: {qq.answer + 1}. {qq.options[qq.answer]}
                  </p>
                  <p className="pq__review-exp">{qq.explanation}</p>
                  <p className="pq__review-links">
                    관련 개념:{' '}
                    {qq.relatedConcepts.map((id, k) => (
                      <span key={id}>
                        {k > 0 && ', '}
                        <a href={withBase(`/concepts/${id}/`)}>{concepts[id]?.title ?? id}</a>
                      </span>
                    ))}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    );
  }

  const groupName = `${uid}-opt`;
  return (
    <section className="pq" aria-labelledby={`${uid}-q`}>
      <div className="pq__progress">
        <span id={`${uid}-progress`}>
          문항 {idx + 1} / {n}
        </span>
        <progress max={n} value={idx + 1} aria-labelledby={`${uid}-progress`} />
      </div>
      <form onSubmit={onSubmit} noValidate>
        <fieldset className="pq__fieldset">
          <legend className="pq__legend">
            <h2 id={`${uid}-q`} ref={questionRef} tabIndex={-1} className="pq__question">
              <span className="pq__qnum">{idx + 1}.</span> {q.question}
            </h2>
          </legend>
          <div className="pq__options">
            {q.options.map((opt, i) => (
              <label key={i} className="pq__option" data-checked={current === i || undefined}>
                <input type="radio" name={groupName} value={i} checked={current === i} onChange={() => pick(i)} />
                <span className="pq__num" aria-hidden="true">
                  {i + 1}.
                </span>
                <span className="pq__text">{opt}</span>
              </label>
            ))}
            <label className="pq__option pq__option--dk" data-checked={current === DONT_KNOW || undefined}>
              <input
                type="radio"
                name={groupName}
                value={DONT_KNOW}
                checked={current === DONT_KNOW}
                onChange={() => pick(DONT_KNOW)}
              />
              <span className="pq__text">모르겠음</span>
            </label>
          </div>
        </fieldset>
        <div className="pq__bar">
          <button type="button" className="pq__btn" onClick={() => go(idx - 1)} disabled={idx === 0}>
            이전
          </button>
          <button type="submit" className="pq__btn pq__btn--primary" aria-describedby={`${uid}-hint`}>
            {isLast ? '결과 보기' : '다음'}
          </button>
        </div>
      </form>
      <p id={`${uid}-hint`} className="pq__status" role="status" aria-live="polite">
        {hint}
      </p>
    </section>
  );
}
