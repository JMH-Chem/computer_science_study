/** Dynamic Plotly loader and theme helpers. Never import plotly.js statically: it touches `window`. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PlotlyLib = any;

let promise: Promise<PlotlyLib> | null = null;

/** Load plotly.js-dist-min exactly once. Call from inside useEffect only. */
export function loadPlotly(): Promise<PlotlyLib> {
  if (!promise) {
    promise = import('plotly.js-dist-min')
      .then((m: { default?: PlotlyLib }) => m.default ?? m)
      .catch((e: unknown) => {
        promise = null; // allow retry
        throw e;
      });
  }
  return promise;
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** Convert "#rrggbb" to "rgba(r,g,b,a)"; other color strings are returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export interface PlotlyTheme {
  bg: string;
  text: string;
  muted: string;
  grid: string;
  accent: string;
  font: string;
  dark: boolean;
}

/** Current theme colors, read from the CSS variables on :root. */
export function readPlotlyTheme(): PlotlyTheme {
  const bg = cssVar('--bg', '#ffffff');
  // A dark theme has a dark --bg; decide by luminance so it follows both data-theme and system preference.
  const m = /^#([0-9a-f]{6})$/i.exec(bg);
  let dark = false;
  if (m) {
    const n = parseInt(m[1], 16);
    dark = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
  }
  return {
    bg,
    text: cssVar('--text', '#1a1d23'),
    muted: cssVar('--text-muted', '#565e6b'),
    grid: cssVar('--border', '#cfd5de'),
    accent: cssVar('--accent', '#1a4fc4'),
    font: cssVar('--font-body', 'sans-serif'),
    dark,
  };
}

/** Plotly layout fragments (paper/plot colors, fonts) for the given theme. */
export function themeLayout(t: PlotlyTheme) {
  return {
    paper_bgcolor: t.bg,
    plot_bgcolor: t.bg,
    font: { color: t.text, family: t.font, size: 12 },
  };
}

/** Call `cb` whenever the theme may have changed (data-theme attribute or system preference). Returns a disposer. */
export function watchTheme(cb: () => void): () => void {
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
