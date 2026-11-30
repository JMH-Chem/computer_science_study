import { useEffect, useRef, useState, type RefObject } from 'react';
import type { GLViewer } from '3dmol';
import { withBase } from '../../lib/paths';

/** The 3Dmol module namespace (types only; the runtime import is always dynamic). */
export type Mol3D = typeof import('3dmol');

/** Hartree to electronvolt (CODATA 2018). */
export const HARTREE_TO_EV = 27.211386246;

let modulePromise: Promise<Mol3D> | null = null;

/**
 * Load 3Dmol exactly once. Call from inside useEffect only: 3Dmol touches `window` on import,
 * so it must never be imported statically.
 */
export function load3Dmol(): Promise<Mol3D> {
  if (!modulePromise) {
    modulePromise = import('3dmol')
      .then((m) => ((m as unknown as { default?: Mol3D }).default ?? m) as Mol3D)
      .catch((e) => {
        modulePromise = null; // allow retry
        throw e;
      });
  }
  return modulePromise;
}

/** Read a CSS custom property from :root (browser only). */
export function readCssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** Viewer background that follows the current light/dark theme (`--bg`). */
export function themeBackground(): string {
  return readCssVar('--bg', '#ffffff');
}

/** Call `cb` whenever the theme may have changed (data-theme attribute or system preference). */
export function onThemeChange(cb: () => void): () => void {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  let mq: MediaQueryList | null = null;
  try {
    mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', cb);
  } catch {
    mq = null;
  }
  return () => {
    obs.disconnect();
    mq?.removeEventListener('change', cb);
  };
}

const textCache = new Map<string, Promise<string>>();

/** Fetch a text file under public/data (path like "xyz/h2o.xyz"). Results are cached; failures are not. */
export function fetchDataText(path: string): Promise<string> {
  const url = withBase(`/data/${path.replace(/^\/+/, '')}`);
  let p = textCache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText || ''} (${url})`.trim());
      return r.text();
    });
    p.catch(() => textCache.delete(url));
    textCache.set(url, p);
  }
  return p;
}

export type MolStyle = 'stick' | 'ballstick' | 'sphere';

export const MOL_STYLE_LABELS: Record<MolStyle, string> = {
  stick: '막대',
  ballstick: '공-막대',
  sphere: '공간 채움',
};

export function applyMolStyle(viewer: GLViewer, style: MolStyle): void {
  const spec =
    style === 'stick'
      ? { stick: { radius: 0.16 } }
      : style === 'sphere'
        ? { sphere: { scale: 0.7 } }
        : { stick: { radius: 0.12 }, sphere: { scale: 0.26 } };
  viewer.setStyle({}, spec);
}

/** Wait one frame so layout is settled before WebGL sizing. */
function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

export interface MolViewerHandle {
  containerRef: RefObject<HTMLDivElement | null>;
  viewer: GLViewer | null;
  lib: Mol3D | null;
  /** Non-null when 3Dmol could not be loaded or WebGL is unavailable. */
  error: string | null;
}

/**
 * Create one 3Dmol viewer inside `containerRef`, keep it sized and themed, and dispose of it on unmount.
 * The container div must have no React children (3Dmol owns its contents).
 */
export function useMolViewer(): MolViewerHandle {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<{ viewer: GLViewer | null; lib: Mol3D | null }>({ viewer: null, lib: null });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let viewer: GLViewer | null = null;
    let ro: ResizeObserver | null = null;
    let offTheme: (() => void) | null = null;
    const el = containerRef.current;

    (async () => {
      try {
        const lib = await load3Dmol();
        await nextFrame();
        if (cancelled || !el) return;
        viewer = lib.createViewer(el, { backgroundColor: themeBackground(), antialias: true });
        if (!viewer) throw new Error('3D 뷰어를 만들지 못했습니다.');
        const v = viewer;
        ro = new ResizeObserver(() => {
          v.resize();
          v.render();
        });
        ro.observe(el);
        offTheme = onThemeChange(() => {
          v.setBackgroundColor(themeBackground(), 1);
          v.render();
        });
        setState({ viewer: v, lib });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
      ro?.disconnect();
      offTheme?.();
      if (viewer) {
        try {
          const canvas = viewer.getCanvas();
          viewer.clear();
          const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
          gl?.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          /* already disposed */
        }
      }
      if (el) el.replaceChildren();
    };
  }, []);

  return { containerRef, viewer: state.viewer, lib: state.lib, error };
}
