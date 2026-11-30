import { useId, useState, type FormEvent } from 'react';
import './quiz.css';

export interface QuizProps {
  question: string;
  options: string[];
  /** Index of the correct option (0-based). */
  answer: number;
  explanation: string;
}

/**
 * One multiple-choice question, graded in the browser.
 * Usage in MDX: <Quiz client:visible question="…" options={['…', '…']} answer={1} explanation="…" />
 * Right/wrong is always stated in text (never by color alone); the explanation is shown after "확인".
 */
export default function Quiz({ question, options, answer, explanation }: QuizProps) {
  const uid = useId();
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [needChoice, setNeedChoice] = useState(false);

  const correct = checked && choice === answer;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (choice === null) {
      setNeedChoice(true);
      return;
    }
    setNeedChoice(false);
    setChecked(true);
  };

  const onPick = (i: number) => {
    setChoice(i);
    setChecked(false);
    setNeedChoice(false);
  };

  const reset = () => {
    setChoice(null);
    setChecked(false);
    setNeedChoice(false);
  };

  return (
    <section className="quiz" aria-labelledby={`${uid}-q`}>
      <form onSubmit={onSubmit} noValidate>
        <fieldset className="quiz__fieldset">
          <legend className="quiz__question" id={`${uid}-q`}>
            <span className="quiz__label">확인 문제</span>
            {question}
          </legend>
          <ol className="quiz__options">
            {options.map((opt, i) => {
              const state = !checked ? undefined : i === answer ? 'correct' : i === choice ? 'wrong' : undefined;
              return (
                <li key={i} className="quiz__option" data-state={state}>
                  <label>
                    <input
                      type="radio"
                      name={`${uid}-opt`}
                      value={i}
                      checked={choice === i}
                      onChange={() => onPick(i)}
                    />
                    <span className="quiz__num" aria-hidden="true">{i + 1}.</span>
                    <span className="quiz__text">{opt}</span>
                    {state === 'correct' && <span className="quiz__mark">정답</span>}
                    {state === 'wrong' && <span className="quiz__mark">선택한 오답</span>}
                  </label>
                </li>
              );
            })}
          </ol>
        </fieldset>
        <div className="quiz__bar">
          <button type="submit" className="quiz__btn quiz__btn--check">확인</button>
          {(checked || choice !== null) && (
            <button type="button" className="quiz__btn" onClick={reset}>
              다시 풀기
            </button>
          )}
        </div>
      </form>
      <div className="quiz__feedback" role="status" aria-live="polite">
        {needChoice && <p className="quiz__hint">답을 하나 고른 뒤 "확인"을 눌러 주세요.</p>}
        {checked && (
          <div className="quiz__result" data-result={correct ? 'correct' : 'wrong'}>
            <p className="quiz__verdict">
              <strong>{correct ? '정답입니다.' : '오답입니다.'}</strong>
              {!correct && ` 정답은 ${answer + 1}번입니다.`}
            </p>
            <p className="quiz__explanation">{explanation}</p>
          </div>
        )}
      </div>
    </section>
  );
}
