import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { withBase } from '../../lib/paths';
import {
  answersFromParams,
  answersToQuery,
  defaultAnswers,
  recommend,
  type GuideAnswers,
  type GuideRecommendation,
  type MethodGuide as MethodGuideData,
} from '../../lib/method-guide';
import './method-guide.css';

/** Concept info the guide links to (computed at build time from the site graph). */
export interface GuideConceptInfo {
  title: string;
  status: 'published' | 'draft' | 'planned';
}

export interface RecommendationCardProps {
  rec: GuideRecommendation;
  concepts: Record<string, GuideConceptInfo>;
  /** Heading level of the card title (sub-sections use level + 1). Default 3. */
  headingLevel?: 2 | 3 | 4;
  /** Small label above the title, e.g. "주 추천". */
  kicker?: string;
  /** Hide the title (when a surrounding <summary> already shows it). */
  hideTitle?: boolean;
  variant?: 'primary' | 'secondary' | 'static';
}

const STATUS_LABEL: Record<GuideConceptInfo['status'], string> = {
  published: '본문 있음',
  draft: '초안',
  planned: '준비 중',
};

/** One recommendation: method, examples, basis, workflow, rationale, limits, checks, concept links. */
export function RecommendationCard({
  rec,
  concepts,
  headingLevel = 3,
  kicker,
  hideTitle = false,
  variant = 'secondary',
}: RecommendationCardProps) {
  const H = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const Sub = `h${headingLevel + 1}` as 'h3' | 'h4' | 'h5';
  return (
    <article className="mg-card" data-variant={variant}>
      {kicker && <p className="mg-card__kicker">{kicker}</p>}
      {!hideTitle && <H className="mg-card__title">{rec.title}</H>}
      <dl className="mg-card__facts">
        <dt>방법</dt>
        <dd className="mg-card__method">{rec.method}</dd>
        <dt>예</dt>
        <dd>
          <ul className="mg-card__examples">
            {rec.examples.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </dd>
        <dt>기저 집합</dt>
        <dd>{rec.basis}</dd>
      </dl>

      <Sub className="mg-card__sub">권장 절차</Sub>
      <ol className="mg-card__steps">
        {rec.workflow.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>

      <Sub className="mg-card__sub">왜 이렇게 고르나</Sub>
      <p className="mg-card__why">{rec.rationale}</p>

      <div className="mg-card__limits">
        <Sub className="mg-card__sub">한계와 주의</Sub>
        <ul>
          {rec.limits.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>

      <Sub className="mg-card__sub">결과를 믿기 전에 확인할 것</Sub>
      <ul className="mg-card__checks">
        {rec.checks.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <Sub className="mg-card__sub">근거 개념</Sub>
      <ul className="mg-card__concepts">
        {rec.concepts.map((id) => {
          const c = concepts[id];
          const status = c?.status ?? 'planned';
          return (
            <li key={id}>
              <a href={withBase(`/concepts/${id}/`)} data-status={status}>
                {c?.title ?? id}
              </a>{' '}
              <span className="status-badge" data-status={status}>
                {STATUS_LABEL[status]}
              </span>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export interface MethodGuideProps {
  guide: MethodGuideData;
  concepts: Record<string, GuideConceptInfo>;
}

function sameAnswers(a: GuideAnswers, b: GuideAnswers): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
}

/**
 * Interactive method selection guide. Answers live in the URL query (?system=…&goal=…) so a
 * selection can be shared; the server render shows the default answers.
 * Usage: <MethodGuide client:load guide={guide} concepts={concepts} />
 */
export default function MethodGuide({ guide, concepts }: MethodGuideProps) {
  const uid = useId();
  const defaults = useMemo(() => defaultAnswers(guide), [guide]);
  const [answers, setAnswers] = useState<GuideAnswers>(defaults);
  const [ready, setReady] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  // Restore answers from the URL after hydration (SSR always renders the defaults).
  useEffect(() => {
    try {
      setAnswers(answersFromParams(guide, new URLSearchParams(window.location.search), defaults));
    } catch {
      /* keep defaults */
    }
    setReady(true);
  }, [guide, defaults]);

  // Mirror answers into the URL without adding history entries.
  useEffect(() => {
    if (!ready) return;
    try {
      const url = new URL(window.location.href);
      url.search = sameAnswers(answers, defaults) ? '' : answersToQuery(guide, answers);
      window.history.replaceState(window.history.state, '', url);
    } catch {
      /* URL sync is a convenience only */
    }
  }, [answers, ready, guide, defaults]);

  const matches = recommend(guide, answers);
  const [primary, ...others] = matches;

  const choose = (qid: string, oid: string) => setAnswers((prev) => ({ ...prev, [qid]: oid }));
  const reset = () => {
    setAnswers(defaults);
    firstFieldRef.current?.focus();
  };

  const summary = guide.questions
    .map((q) => q.options.find((o) => o.id === answers[q.id])?.label)
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mg" data-ready={ready || undefined}>
      <form className="mg-form" onSubmit={(e) => e.preventDefault()} aria-label="계산 조건 선택">
        {guide.questions.map((q, qi) => (
          <fieldset key={q.id} className="mg-q">
            <legend className="mg-q__legend">
              <span className="mg-q__num">{qi + 1}.</span> {q.title}
            </legend>
            <div className="mg-q__options">
              {q.options.map((o, oi) => {
                const checked = answers[q.id] === o.id;
                const labelId = `${uid}-${q.id}-${o.id}-label`;
                const hintId = o.hint ? `${uid}-${q.id}-${o.id}-hint` : undefined;
                return (
                  <label key={o.id} className="mg-opt" data-checked={checked || undefined}>
                    <input
                      ref={qi === 0 && oi === 0 ? firstFieldRef : undefined}
                      type="radio"
                      name={`${uid}-${q.id}`}
                      value={o.id}
                      checked={checked}
                      onChange={() => choose(q.id, o.id)}
                      aria-labelledby={labelId}
                      aria-describedby={hintId}
                    />
                    <span className="mg-opt__text">
                      <span id={labelId} className="mg-opt__label">
                        {o.label}
                      </span>
                      {o.hint && (
                        <span id={hintId} className="mg-opt__hint">
                          {o.hint}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div className="mg-bar">
          <button type="button" className="mg-btn" onClick={reset}>
            처음부터 다시
          </button>
          <span className="mg-bar__note">선택한 조건은 주소(URL)에 저장되어 링크로 공유할 수 있습니다.</span>
        </div>
      </form>

      <section className="mg-result" aria-labelledby={`${uid}-result`}>
        <h2 id={`${uid}-result`} className="mg-result__heading">
          추천
        </h2>
        <p className="mg-result__summary">
          <span className="mg-result__summary-label">선택한 조건</span> {summary}
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {primary ? `주 추천: ${primary.rec.title}` : ''}
        </p>
        {primary && <RecommendationCard rec={primary.rec} concepts={concepts} headingLevel={3} kicker="주 추천" variant="primary" />}
        {others.length > 0 && (
          <details className="mg-also">
            <summary>
              함께 고려할 추천 {others.length}개: {others.map((o) => o.rec.title).join(', ')}
            </summary>
            {others.map((o) => (
              <RecommendationCard key={o.rec.id} rec={o.rec} concepts={concepts} headingLevel={3} kicker="함께 고려" />
            ))}
          </details>
        )}
        <p className="mg-result__note">{guide.examplesNote}</p>
      </section>
    </div>
  );
}
