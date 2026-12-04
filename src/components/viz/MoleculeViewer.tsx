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
  /** Extra magnification applied after the automatic fit (1 = molecule fills about 60% of the viewport). */
  zoom?: number;
}

const DEFAULT_SRC = 'xyz/benzene.xyz';

/** Fraction of the viewport's limiting dimension that the molecule should occupy after the automatic fit. */
const FIT_FRACTION = 0.6;
/** Extra margin (Å) for the atom spheres around the outermost nuclei. */
const ATOM_PAD = 1.0;

interface FitViewer {
  getModel(): unknown;
  selectedAtoms(sel: object): { x?: number; y?: number; z?: number }[];
  modelToScreen(coords: unknown): { x: number; y: number }[] | { x: number; y: number };
  zoomTo(): unknown;
  zoom(factor: number): unknown;
  render(): unknown;
}

/**
 * zoomTo() keeps a minimum scene size, so a 3-atom molecule ends up tiny in a large stage.
 * Measure the molecule's projected size and rescale it so it fills FIT_FRACTION of the viewport
 * (limited by the smaller of width and height), times the optional extra `zoom`.
 */
function fitMolecule(viewer: FitViewer, el: HTMLElement | null, extra: number) {
  viewer.zoomTo();
  const atoms = viewer.selectedAtoms({}).filter((a) => a.x !== undefined && a.y !== undefined && a.z !== undefined);
  const W = el?.clientWidth ?? 0;
  const H = el?.clientHeight ?? 0;
  if (atoms.length > 0 && W > 0 && H > 0) {
    const pts = viewer.modelToScreen(atoms.map((a) => ({ x: a.x, y: a.y, z: a.z }))) as { x: number; y: number }[];
    const o = atoms[0];
    const pair = viewer.modelToScreen([
      { x: o.x, y: o.y, z: o.z },
      { x: (o.x as number) + 1, y: o.y, z: o.z },
    ]) as { x: number; y: number }[];
    const pxPerA = Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y) || 0;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs) + ATOM_PAD * pxPerA;
    const h = Math.max(...ys) - Math.min(...ys) + ATOM_PAD * pxPerA;
    const frac = Math.max(w / W, h / H);
    if (frac > 0 && Number.isFinite(frac)) viewer.zoom(Math.min(6, Math.max(0.4, FIT_FRACTION / frac)));
  }
  if (extra !== 1) viewer.zoom(extra);
}

/** 3D molecule viewer: rotate and zoom with mouse or touch, choose a drawing style, reset the view. */
export default function MoleculeViewer({
  src,
  xyz,
  style = 'ballstick',
  height = 360,
  title = '분자 3D 뷰어',
  hint = '드래그로 회전, 휠 또는 두 손가락 벌리기로 확대·축소합니다.',
  question = '결합 길이와 각도가 평면 위에서 어떻게 배치되어 있나요?',
  zoom = 1,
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
      fitMolecule(viewer as unknown as FitViewer, containerRef.current, zoom);
      viewer.render();
      initialView.current = viewer.getView() as number[];
      setLoadError(null);
    } catch (e) {
      setLoadError(`좌표 파일을 해석하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    }
    // molStyle is applied by the effect below; omitting it here keeps the camera when the style changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, text, zoom]);

  useEffect(() => {
    if (!viewer || text === null) return;
    applyMolStyle(viewer, molStyle);
    viewer.render();
  }, [viewer, molStyle, text]);

  const resetView = useCallback(() => {
    if (!viewer) return;
    if (initialView.current) viewer.setView(initialView.current);
    else fitMolecule(viewer as unknown as FitViewer, containerRef.current, zoom);
    viewer.render();
  }, [viewer, containerRef, zoom]);

  const error = viewerError ?? loadError;
  const busy = !error && (loading || !viewer);

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="mol3d-stage" style={{ height }}>
        <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={`분자의 3차원 구조(${MOL_STYLE_LABELS[molStyle]} 표시)`} />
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
