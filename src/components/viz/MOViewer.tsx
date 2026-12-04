import { useEffect, useId, useMemo, useState } from 'react';
import type { VolumeData } from '3dmol';
import VizFrame from './VizFrame';
import { HARTREE_TO_EV, applyMolStyle, fetchDataText, useMolViewer } from './mol3d';
import { withBase } from '../../lib/paths';
import './mol3d.css';

interface Orbital {
  index: number;
  label: string;
  role?: string | null;
  energy: number;
  occupation: number;
  isPi: boolean;
  file: string;
}
interface Molecule {
  id: string;
  name: string;
  nameEn: string;
  formula: string;
  xyz: string;
  totalEnergy: number;
  orbitals: Orbital[];
}
interface MoIndex {
  meta: { method: string; basis: string; program: string };
  molecules: Molecule[];
}

export interface MOViewerProps {
  /** Molecule id, default "h2o". */
  molecule?: string;
  /** Orbital label (e.g. "π1") or frontier role ("HOMO", "LUMO"). */
  orbital?: string;
  /** Restrict the molecule list to these ids. */
  molecules?: string[];
  height?: number;
  title?: string;
  hint?: string;
  question?: string;
}

const POS_COLOR = '#2f6fe0';
const NEG_COLOR = '#d96a12';

let indexPromise: Promise<MoIndex> | null = null;
function loadIndex(): Promise<MoIndex> {
  if (!indexPromise) {
    const url = withBase('/data/mo_index.json');
    indexPromise = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText || ''} (${url})`.trim());
        return r.json() as Promise<MoIndex>;
      })
      .catch((e) => {
        indexPromise = null;
        throw e;
      });
  }
  return indexPromise;
}

function fmt(x: number, d: number): string {
  return x.toFixed(d).replace('-', '−');
}

function defaultOrbital(m: Molecule, wanted?: string): Orbital {
  const hit = wanted ? m.orbitals.find((o) => o.label === wanted || o.role === wanted) : undefined;
  return hit ?? m.orbitals.find((o) => o.role === 'HOMO') ?? m.orbitals[0]!;
}

/** Molecular orbitals from a real PySCF RHF/STO-3G calculation, drawn as positive/negative isosurfaces. */
export default function MOViewer({
  molecule = 'h2o',
  orbital,
  molecules,
  height = 380,
  title = '분자 오비탈 3D 뷰어',
  hint = '드래그로 회전, 휠 또는 두 손가락 벌리기로 확대합니다. 분자와 오비탈을 고르고 등가면 값을 조절해 보세요.',
  question = '노드(위상이 바뀌는 면)의 개수는 에너지가 높아질수록 어떻게 변하나요?',
}: MOViewerProps) {
  const uid = useId();
  const { containerRef, viewer, lib, error: viewerError } = useMolViewer();
  const [index, setIndex] = useState<MoIndex | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [molId, setMolId] = useState(molecule);
  const [orbLabel, setOrbLabel] = useState<string | undefined>(orbital);
  const [iso, setIso] = useState(0.04);
  const [opacity, setOpacity] = useState(0.85);
  const [volume, setVolume] = useState<VolumeData | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIndexError(null);
    loadIndex()
      .then((d) => !cancelled && setIndex(d))
      .catch((e) => !cancelled && setIndexError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [retry]);

  const available = useMemo(() => {
    if (!index) return [];
    return molecules ? index.molecules.filter((m) => molecules.includes(m.id)) : index.molecules;
  }, [index, molecules]);

  const mol = useMemo(() => available.find((m) => m.id === molId) ?? available[0], [available, molId]);
  const orbitals = useMemo(() => (mol ? [...mol.orbitals].sort((a, b) => a.energy - b.energy) : []), [mol]);
  const orb = useMemo(() => (mol ? defaultOrbital({ ...mol, orbitals }, orbLabel) : undefined), [mol, orbitals, orbLabel]);

  // Model: replace atoms when the molecule changes (the camera is reset only then).
  const molXyz = mol?.xyz;
  const [modelReady, setModelReady] = useState<string | null>(null);
  useEffect(() => {
    if (!viewer || !molXyz) return;
    let cancelled = false;
    setLoading(true);
    setDataError(null);
    fetchDataText(molXyz)
      .then((text) => {
        if (cancelled) return;
        viewer.removeAllShapes();
        viewer.removeAllModels();
        viewer.addModel(text, 'xyz');
        applyMolStyle(viewer, 'ballstick');
        viewer.zoomTo();
        viewer.zoom(1.3);
        viewer.rotate(-55, 'x'); // planar molecules lie in the xy plane: tilt to see both faces of the pi lobes
        viewer.render();
        setModelReady(molXyz);
      })
      .catch((e) => {
        if (cancelled) return;
        setDataError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewer, molXyz, retry]);

  // Cube: remove the previous isosurfaces immediately, then load the new volume.
  const cubeFile = orb?.file;
  useEffect(() => {
    if (!viewer || !lib || !cubeFile || modelReady !== molXyz) return;
    let cancelled = false;
    viewer.removeAllShapes();
    viewer.render();
    setVolume(null);
    setLoading(true);
    setDataError(null);
    fetchDataText(cubeFile)
      .then((text) => {
        if (cancelled) return;
        setVolume(new lib.VolumeData(text, 'cube'));
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setDataError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewer, lib, cubeFile, modelReady, molXyz, retry]);

  // Draw the two phases whenever the volume or the sliders change.
  useEffect(() => {
    if (!viewer || !volume) return;
    viewer.removeAllShapes();
    viewer.addIsosurface(volume, { isoval: iso, color: POS_COLOR, alpha: opacity, smoothness: 3 });
    viewer.addIsosurface(volume, { isoval: -iso, color: NEG_COLOR, alpha: opacity, smoothness: 3 });
    viewer.render();
  }, [viewer, volume, iso, opacity]);

  const error = viewerError ?? indexError ?? dataError;
  const busy = !error && (!viewer || !index || loading);
  const eV = orb ? orb.energy * HARTREE_TO_EV : 0;

  return (
    <VizFrame title={title} hint={hint} question={question}>
      <div className="mol3d-stage" style={{ height }}>
        <div ref={containerRef} className="mol3d-canvas" role="img" aria-label={mol && orb ? `${mol.name}의 분자 오비탈 ${orb.label}(${orb.role ?? '일반 오비탈'}, ${fmt(eV, 2)} eV)의 3차원 등가면. 양의 위상은 파랑, 음의 위상은 주황이며 등가면 값은 ${iso.toFixed(3)}입니다.` : '분자 오비탈의 3차원 등가면'} />
        {busy && (
          <div className="mol3d-overlay" role="status">
            불러오는 중…
          </div>
        )}
        {error && (
          <div className="mol3d-overlay is-error" role="alert">
            <div>
              {viewerError ? '3D 뷰어를 시작하지 못했습니다.' : '오비탈 데이터를 불러오지 못했습니다.'}
              <br />
              <code>{error}</code>
            </div>
            {!viewerError && (
              <button type="button" className="mol3d-btn" onClick={() => setRetry((k) => k + 1)}>
                다시 시도
              </button>
            )}
          </div>
        )}
      </div>

      <p className="mol3d-legend" aria-label="위상 범례">
        <span>
          <span className="mol3d-swatch" style={{ background: POS_COLOR }} />
          양(+) 위상
        </span>
        <span>
          <span className="mol3d-swatch" style={{ background: NEG_COLOR }} />
          음(−) 위상
        </span>
      </p>

      <div className="mol3d-controls">
        <div className="mol3d-field">
          <label htmlFor={`${uid}-mol`}>분자</label>
          <select
            id={`${uid}-mol`}
            value={mol?.id ?? ''}
            disabled={!mol}
            onChange={(e) => {
              setMolId(e.target.value);
              setOrbLabel(undefined);
            }}
          >
            {available.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.formula})
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field mol3d-field-wide">
          <label htmlFor={`${uid}-orb`}>오비탈 (에너지 낮은 순)</label>
          <select id={`${uid}-orb`} value={orb?.label ?? ''} disabled={!orb} onChange={(e) => setOrbLabel(e.target.value)}>
            {orbitals.map((o) => (
              <option key={o.label} value={o.label}>
                {o.label}
                {o.role && o.role !== o.label ? ` (${o.role})` : ''} · {fmt(o.energy, 4)} Ha · 점유 {o.occupation}
              </option>
            ))}
          </select>
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-iso`}>
            등가면 값 <span className="mol3d-value">{iso.toFixed(2)} a.u.</span>
          </label>
          <input
            id={`${uid}-iso`}
            type="range"
            min={0.01}
            max={0.1}
            step={0.01}
            value={iso}
            onChange={(e) => setIso(Number(e.target.value))}
          />
        </div>
        <div className="mol3d-field">
          <label htmlFor={`${uid}-op`}>
            불투명도 <span className="mol3d-value">{Math.round(opacity * 100)}%</span>
          </label>
          <input
            id={`${uid}-op`}
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </div>
      </div>

      {mol && orb && (
        <p className="mol3d-readout" aria-live="polite">
          <strong>
            {mol.name} · {orb.label}
          </strong>
          {orb.role && orb.role !== orb.label ? ` (${orb.role})` : ''}
          {orb.isPi ? ' · π 오비탈' : ''}
          <br />
          에너지 <span className="mono">{fmt(orb.energy, 6)} Ha</span> = <span className="mono">{fmt(eV, 3)} eV</span> · 점유 전자수{' '}
          <span className="mono">{orb.occupation}</span>
          <br />
          <span style={{ color: 'var(--text-muted)' }}>
            {index?.meta.method}/{index?.meta.basis}, {index?.meta.program} · 분자 전체 에너지 {fmt(mol.totalEnergy, 6)} Ha
          </span>
        </p>
      )}
    </VizFrame>
  );
}
