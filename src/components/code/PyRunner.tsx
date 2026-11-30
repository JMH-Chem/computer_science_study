import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { withBase } from '../../lib/paths';
import type { RunRequest, WorkerMessage } from './pyodide.worker';
import './pyrunner.css';

export interface PyRunnerProps {
  /** Teaching module(s) from python/<name>.py to make importable before running. */
  module?: string | string[];
  /** Initial (and reset) code shown in the editor. */
  code: string;
  /** Pre-computed CPython output shown as "예상 출력" until the first run. */
  expected?: string;
  title?: string;
}

type Phase = 'idle' | 'loading' | 'running' | 'done' | 'error' | 'load-failed';
type Line = { text: string; kind: 'out' | 'err' };

const LOAD_FAILED_NOTICE =
  'Python 실행 환경을 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 "실행"을 눌러 주세요. 아래 예상 출력은 미리 계산해 둔 결과입니다.';

export default function PyRunner({ module, code: initialCode, expected, title }: PyRunnerProps) {
  const modules = module === undefined ? [] : Array.isArray(module) ? module : [module];
  const [code, setCode] = useState(initialCode);
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [hasRun, setHasRun] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef(false); // Pyodide finished loading in the current worker
  const editorId = useId();
  const outputId = useId();

  useEffect(() => () => workerRef.current?.terminate(), []);

  const onMessage = useCallback((ev: MessageEvent<WorkerMessage>) => {
    const msg = ev.data;
    switch (msg.type) {
      case 'status':
        if (msg.text.startsWith('실행')) {
          readyRef.current = true;
          setPhase('running');
          setHasRun(true);
        }
        setStatus(msg.text);
        break;
      case 'stdout':
        setLines((prev) => [...prev, { text: msg.text, kind: 'out' }]);
        break;
      case 'done':
        setPhase('done');
        setStatus(`완료 (${msg.ms} ms)`);
        break;
      case 'error':
        if (msg.phase === 'load') {
          setPhase('load-failed');
          setStatus('불러오기 실패');
          // Keep the worker only if the runtime itself is ready (e.g. a module fetch failed).
          if (!readyRef.current) {
            workerRef.current?.terminate();
            workerRef.current = null;
          }
        } else {
          setPhase('error');
          setStatus('오류로 중단됨');
          setLines((prev) => [...prev, { text: msg.text, kind: 'err' }]);
        }
        break;
    }
  }, []);

  const getWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;
    const w = new Worker(new URL('./pyodide.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = onMessage;
    w.onerror = () => {
      setPhase('load-failed');
      setStatus('불러오기 실패');
      w.terminate();
      if (workerRef.current === w) workerRef.current = null;
    };
    readyRef.current = false;
    workerRef.current = w;
    return w;
  }, [onMessage]);

  const run = () => {
    const worker = getWorker();
    setLines([]);
    if (readyRef.current) {
      setPhase('running');
      setStatus('실행 중…');
    } else {
      setPhase('loading');
      setStatus('Python 환경 불러오는 중… (처음 한 번, 약 10MB)');
    }
    const baseUrl = new URL(withBase('/'), window.location.href).href;
    const req: RunRequest = { type: 'run', code, modules, baseUrl };
    worker.postMessage(req);
  };

  const stop = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    readyRef.current = false;
    setPhase('idle');
    setStatus('중지했습니다. 다시 실행하면 Python 환경을 새로 불러옵니다.');
  };

  const reset = () => {
    setCode(initialCode);
  };

  const busy = phase === 'loading' || phase === 'running';
  const showActual = hasRun && phase !== 'load-failed' && !(phase === 'loading' && lines.length === 0);

  return (
    <section className="pyrunner" aria-label={title ?? 'Python 실습'}>
      <header className="pyrunner__head">
        <span className="pyrunner__title">{title ?? 'Python 실습'}</span>
        {modules.length > 0 && <span className="pyrunner__modules">모듈: {modules.join(', ')}</span>}
      </header>

      <label className="pyrunner__label" htmlFor={editorId}>
        코드 (편집 가능)
      </label>
      <textarea
        id={editorId}
        className="pyrunner__editor"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        rows={Math.min(Math.max(code.split('\n').length, 3), 20)}
      />

      <div className="pyrunner__bar">
        {busy ? (
          <button type="button" className="pyrunner__btn pyrunner__btn--stop" onClick={stop}>
            중지
          </button>
        ) : (
          <button type="button" className="pyrunner__btn pyrunner__btn--run" onClick={run}>
            실행
          </button>
        )}
        <button type="button" className="pyrunner__btn" onClick={reset} disabled={busy || code === initialCode}>
          초기화
        </button>
        <span className="pyrunner__status" role="status" aria-live="polite">
          {status}
        </span>
      </div>

      {phase === 'load-failed' && (
        <p className="pyrunner__notice" role="alert">
          {LOAD_FAILED_NOTICE}
        </p>
      )}

      {showActual ? (
        <div className="pyrunner__out">
          <div className="pyrunner__out-label" id={outputId}>
            실행 출력
          </div>
          <pre className="pyrunner__pre" aria-labelledby={outputId} data-testid="pyrunner-output">
            {lines.map((l, i) => (
              <span key={i} className={l.kind === 'err' ? 'pyrunner__err' : undefined}>
                {l.text}
                {'\n'}
              </span>
            ))}
          </pre>
        </div>
      ) : (
        expected !== undefined && (
          <div className="pyrunner__out pyrunner__out--expected">
            <div className="pyrunner__out-label" id={outputId}>
              예상 출력
            </div>
            <pre className="pyrunner__pre" aria-labelledby={outputId} data-testid="pyrunner-expected">
              {expected}
            </pre>
          </div>
        )
      )}
    </section>
  );
}
