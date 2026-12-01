import { useEffect, useState } from 'react';
import { isDone, onProgressChange, setDone } from '../../lib/progress';
import './progress.css';

export interface ProgressToggleProps {
  /** Concept id. */
  id: string;
  /** "header" sits under the title, "footer" at the end of the body. */
  variant?: 'header' | 'footer';
}

/**
 * "학습 완료로 표시" toggle. State lives in localStorage (see src/lib/progress.ts) and stays in sync
 * between the two instances on a page and between tabs.
 * Usage: <ProgressToggle client:load id="huckel-theory" />
 */
export default function ProgressToggle({ id, variant = 'header' }: ProgressToggleProps) {
  // Start unpressed so server and first client render match; the real state is read after mount.
  const [done, setDoneState] = useState(false);

  useEffect(() => {
    const sync = () => setDoneState(isDone(id));
    sync();
    return onProgressChange(sync);
  }, [id]);

  return (
    <button
      type="button"
      className={`ptoggle ptoggle--${variant}`}
      aria-pressed={done}
      data-done={done ? 'true' : 'false'}
      onClick={() => setDone(id, !done)}
    >
      <span className="ptoggle__box" aria-hidden="true">
        {done ? '✓' : ''}
      </span>
      <span className="ptoggle__text">{done ? '학습 완료 · 취소' : '학습 완료로 표시'}</span>
    </button>
  );
}
