import { useId, type ReactNode } from 'react';
import './viz.css';

export interface VizFrameProps {
  /** Widget title (Korean). */
  title: string;
  /** One-line instruction on how to operate the widget. */
  hint: string;
  /** One-line "observe this" question. */
  question: string;
  /** Set to "html" for a widget that is drawn with plain HTML controls only (no canvas/svg); the browser crawl then checks controls and text instead. */
  kind?: 'html';
  children?: ReactNode;
}

/** Common card used by every interactive widget: title, operation hint, body, observation question. */
export default function VizFrame({ title, hint, question, kind, children }: VizFrameProps) {
  const id = useId();
  return (
    <section className="viz-frame" aria-labelledby={`${id}-t`} data-viz-kind={kind}>
      <h3 className="viz-title" id={`${id}-t`}>{title}</h3>
      <p className="viz-hint">{hint}</p>
      <div className="viz-body">{children}</div>
      <p className="viz-question">
        <span className="viz-question-label">관찰해 보기</span>
        {question}
      </p>
    </section>
  );
}
