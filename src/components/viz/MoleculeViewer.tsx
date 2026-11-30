import { useCallback, useEffect, useId, useRef, useState } from 'react';
import VizFrame from './VizFrame';
import { MOL_STYLE_LABELS, applyMolStyle, fetchDataText, useMolViewer, type MolStyle } from './mol3d';
import './mol3d.css';

export interface MoleculeViewerProps {
  /** xyz path relative to public/data, e.g. "xyz/h2o.xyz". */
  src?: string;
  /** Inline xyz text (takes precedence over `src`). */
  xyz?: string;
  style?: MolStyle;
  height?: number;
  title?: string;
  hint?: string;
  question?: string;
}

const DEFAULT_SRC = 'xyz/benzene.xyz';

/** 3D molecule viewer: rotate and zoom with mouse or touch, choose a drawing style, reset the view. */
export default function MoleculeViewer({
  src,
  xyz,
  style = 'ballstick',
  height = 360,
  title = '분자 3D 뷰어',
  hint = '드래그로 회전, 휠 또는 두 손가락 벌리기로 확대·축소합니다.',
  question = '결합 길이와 각도가 평면 위에서 어떻게 배치되어 있나요?',
}: MoleculeViewerProps) {
  const styleId = useId();
  const { containerRef, viewer, error: viewerError } = useMolViewer();
  const [molStyle, setMolStyle] = useState<MolStyle>(style);
  const [text, setText] = useState<string | null>(xyz ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(xyz === undefined);
  const [reloadKey, setReloadKey] = useState(0);
  const initialView = useRef<number[] | null>(null);
  const resolvedSrc = src ?? (xyz === undefined ? DEFAULT_SRC : undefined);

  useEffect(() => setMolStyle(style), [style]);

  // Resolve the xyz text (inline, or fetched).
  useEffect(() => {
    if (xyz !== undefined) {
      setText(xyz);
      setLoadError(null);
      setLoading(false);
      return;
    }
    if (!resolvedSrc) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    fetchDataText(resolvedSrc)
      .then((t) => {
        if (cancelled) return;
        setText(t);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setText(null);
        setLoadError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [xyz, resolvedSrc, reloadKey]);

  // Put the model into the viewer.
  useEffect(() => {
    if (!viewer) return;
    viewer.removeAllModels();
    if (text === null) {
      viewer.render();
      return;
    }
    try {
      viewer.addModel(text, 'xyz');
      applyMolStyle(viewer, molStyle);
      viewer.zoomTo();
      viewer.zoom(1.25);
      viewer.render();
      initialView.current = viewer.getView() as number[];
      setLoadError(null);
    } catch (e) {
      setLoadError(`좌표 파일을 해석하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    }
    // molStyle is applied by the effect below; omitting it here keeps the camera when the style changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, text]);

  useEffect(() => {
    if (!viewer || text === null) return;
    applyMolStyle(viewer, molStyle);
    viewer.render();
  }, [viewer, molStyle, text]);

  const resetView = useCallback(() => {
    if (!viewer) return;
    if (initialView.current) viewer.setView(initialView.current);
    else viewer.zoomTo();
    viewer.render();
  }, [viewer]);

  const error = viewerError ?? loadError;
  const busy = !error && (loading || !viewer);

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="mol3d-stage" style={{ height }}>
        <div ref={containerRef} className="mol3d-canvas" role="img" aria-label="분자의 3차원 구조" />
        {busy && (
          <div className="mol3d-overlay" role="status">
            불러오는 중…
          </div>
        )}
        {error && (
          <div className="mol3d-overlay is-error" role="alert">
            <div>
              {viewerError ? '3D 뷰어를 시작하지 못했습니다.' : '분자 구조를 불러오지 못했습니다.'}
              <br />
              <code>{error}</code>
            </div>
            {!viewerError && (
              <button type="button" className="mol3d-btn" onClick={() => setReloadKey((k) => k + 1)}>
                다시 시도
              </button>
            )}
          </div>
        )}
      </div>
      <div className="mol3d-controls">
        <div className="mol3d-field">
          <label htmlFor={styleId}>표시 방식</label>
          <select id={styleId} value={molStyle} onChange={(e) => setMolStyle(e.target.value as MolStyle)}>
            {(Object.keys(MOL_STYLE_LABELS) as MolStyle[]).map((s) => (
              <option key={s} value={s}>
                {MOL_STYLE_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="mol3d-btn" onClick={resetView} disabled={!viewer || text === null}>
          시점 초기화
        </button>
      </div>
    </VizFrame>
  );
}
