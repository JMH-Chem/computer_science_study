import { useEffect, useState } from 'react';
import { loadProgress, onProgressChange } from '../../lib/progress';
import './paths.css';

export interface PathProgressStep {
  id: string;
  title: string;
  /** Final URL (already passed through withBase on the server). */
  href: string;
}

export interface PathProgressProps {
  steps: PathProgressStep[];
}

/**
 * Overall progress bar and "next step" button of a learning path.
 * Usage: <PathProgress client:load steps={[{ id, title, href }]} />
 */
export default function PathProgress({ steps }: PathProgressProps) {
  // Start at zero so the server render and the first client render match; real state is read after mount.
  const [doneIds, setDoneIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      const p = loadProgress();
      setDoneIds(steps.filter((s) => p[s.id]?.done).map((s) => s.id));
    };
    sync();
    return onProgressChange(sync);
  }, [steps]);

  const total = steps.length;
  const done = doneIds.length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const next = steps.find((s) => !doneIds.includes(s.id));

  return (
    <div className="pp" data-complete={next ? 'false' : 'true'}>
      <p className="pp-count">
        <strong>
          {done} / {total}
        </strong>{' '}
        <span className="muted">단계 완료</span>
      </p>
      <div
        className="pp-bar"
        role="progressbar"
        aria-label="경로 진도"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${total}단계 중 ${done}단계 완료`}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      {next ? (
        <p className="pp-next">
          <a className="pp-next-btn" href={next.href}>
            다음에 할 단계: {next.title}
          </a>
        </p>
      ) : (
        <p className="pp-finished">모든 단계를 마쳤습니다.</p>
      )}
    </div>
  );
}
