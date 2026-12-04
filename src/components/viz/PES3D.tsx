import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import VizFrame from './VizFrame';
import { loadPlotly, readPlotlyTheme, themeLayout, watchTheme, withAlpha, type PlotlyLib, type PlotlyTheme } from './plotly';
import { energy, gradient, hessian, MB_X_RANGE, MB_Y_RANGE, stationaryPoints } from '../../lib/physics/mullerbrown';
import {
  bfgs,
  classifyEigenvalues,
  eigenvalues2x2,
  newtonRaphson,
  steepestDescent,
  type OptResult,
  type Vec2,
} from '../../lib/physics/optimizers';

export type PesMethod = 'sd' | 'sd-ls' | 'newton' | 'bfgs';

export interface PES3DProps {
  /** Initial view: contour map (2D) or surface (3D). */
  mode?: 'surface' | 'contour';
  /** Show the optimizer controls, paths and result table. */
  showOptimizer?: boolean;
  /** Show minima and saddle points. */
  showStationary?: boolean;
  /** Initial starting point [x, y]. */
  initialStart?: [number, number];
  /** Optimizers offered in the method chooser. */
  methods?: PesMethod[];
  /** Override the one-line interaction hint of the frame. */
  hint?: string;
  /** Override the observation question of the frame. */
  question?: string;
}

const HINT_OPTIMIZER =
  "시작점은 등고선 그림을 클릭하거나 x·y 슬라이더(Tab 후 좌우 화살표 키)로 정하고, 방법을 고른 뒤 '실행' 또는 '단계별'을 누릅니다.";
const QUESTION_OPTIMIZER =
  '고정 보폭을 키우면 좁은 골짜기에서 어떤 일이 생기나요? 뉴턴법을 안장점 근처에서 시작하면 어디로 가나요? 같은 시작점에서 방법마다 도착한 곳이 다른가요?';
const HINT_TERRAIN =
  '곡면은 끌어서 돌리고 휠이나 두 손가락으로 확대할 수 있습니다. 극소·안장점 표시는 켜고 끌 수 있습니다.';
const QUESTION_TERRAIN =
  '극소는 몇 개이고 서로 어떻게 이어져 있나요? 두 극소 사이의 가장 낮은 고개(안장점)는 어디이고, 좁은 골짜기는 어느 방향으로 뻗어 있나요?';

const E_CAP = 100;
const E_MIN = -150;
const NX = 136;
const NY = 111;
const ALL_METHODS: PesMethod[] = ['sd', 'sd-ls', 'newton', 'bfgs'];

const METHOD_LABEL: Record<PesMethod, string> = {
  sd: '최급강하법 (고정 보폭)',
  'sd-ls': '최급강하법 (선탐색)',
  newton: '뉴턴법',
  bfgs: 'BFGS',
};
const METHOD_SHORT: Record<PesMethod, string> = {
  sd: '최급강하·고정',
  'sd-ls': '최급강하·선탐색',
  newton: '뉴턴',
  bfgs: 'BFGS',
};
const METHOD_DASH: Record<PesMethod, string> = { sd: 'solid', 'sd-ls': 'dash', newton: 'dot', bfgs: 'dashdot' };
const METHOD_SVG_DASH: Record<PesMethod, string> = { sd: '', 'sd-ls': '7 4', newton: '2 3', bfgs: '8 3 2 3' };
const METHOD_COLOR_LIGHT: Record<PesMethod, string> = { sd: '#b3141c', 'sd-ls': '#b45309', newton: '#6d28d9', bfgs: '#047857' };
const METHOD_COLOR_DARK: Record<PesMethod, string> = { sd: '#ff8a8a', 'sd-ls': '#ffb454', newton: '#c9adff', bfgs: '#5fe3a1' };

const COLORSCALE_LIGHT: [number, string][] = [
  [0, '#1d3f8a'], [0.2, '#3b78c2'], [0.45, '#86b6dc'], [0.7, '#cfe0ee'], [1, '#f4f7fa'],
];
const COLORSCALE_DARK: [number, string][] = [
  [0, '#0a1a3d'], [0.2, '#1d4a8a'], [0.45, '#3f7fb8'], [0.7, '#7aa7cc'], [1, '#c8d8e8'],
];

const fmt = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d).replace('-', '−') : '—');
const fmtG = (v: number) => (!Number.isFinite(v) ? '—' : v >= 1000 || (v > 0 && v < 0.01) ? v.toExponential(1).replace('-', '−') : v.toFixed(2));
const clipE = (e: number) => Math.min(e, E_CAP);

interface ClickEvent {
  points?: { x?: number; y?: number }[];
}

interface Run {
  id: number;
  method: PesMethod;
  start: Vec2;
  step: number;
  res: OptResult;
  /** Number of path points currently revealed (>= 1). */
  shown: number;
}

function runMethod(method: PesMethod, start: Vec2, step: number): OptResult {
  switch (method) {
    case 'sd':
      return steepestDescent(energy, gradient, start, { step, maxIter: 2000, gtol: 1e-3 });
    case 'sd-ls':
      return steepestDescent(energy, gradient, start, { step: 0.01, lineSearch: true, maxIter: 2000, gtol: 1e-3, maxMove: 0.1 });
    case 'newton':
      return newtonRaphson(energy, gradient, hessian, start, { maxIter: 100, gtol: 1e-6, trustRadius: 0.3 });
    case 'bfgs':
      return bfgs(energy, gradient, start, { maxIter: 500, gtol: 1e-4, maxMove: 0.1 });
  }
}

interface Outcome {
  label: string;
  tone: 'min' | 'saddle' | 'fail' | 'run';
}

function outcomeOf(run: Run): Outcome {
  if (run.shown < run.res.path.length) return { label: '진행 중', tone: 'run' };
  if (run.res.endKind === 'diverged') return { label: '발산 (미수렴)', tone: 'fail' };
  if (!run.res.converged) return { label: '미수렴', tone: 'fail' };
  const p = run.res.path[run.res.path.length - 1];
  const kind = classifyEigenvalues(eigenvalues2x2(hessian(p[0], p[1])));
  if (kind === 'minimum') return { label: '극소', tone: 'min' };
  if (kind === 'saddle') return { label: '안장점', tone: 'saddle' };
  return { label: '기타 정류점', tone: 'fail' };
}

function statusText(run: Run): string {
  const o = outcomeOf(run);
  const n = run.shown - 1;
  return `${METHOD_LABEL[run.method]}: ${n}회 반복, ${o.label}`;
}

function buildGrid() {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < NX; i++) xs.push(MB_X_RANGE[0] + ((MB_X_RANGE[1] - MB_X_RANGE[0]) * i) / (NX - 1));
  for (let j = 0; j < NY; j++) ys.push(MB_Y_RANGE[0] + ((MB_Y_RANGE[1] - MB_Y_RANGE[0]) * j) / (NY - 1));
  const z = ys.map((y) => xs.map((x) => clipE(energy(x, y))));
  return { xs, ys, z };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function buildFigure(opts: {
  view: 'contour' | 'surface';
  theme: PlotlyTheme;
  grid: ReturnType<typeof buildGrid>;
  showStat: boolean;
  showOpt: boolean;
  start: Vec2;
  runs: Run[];
}) {
  const { view, theme, grid, showStat, showOpt, start, runs } = opts;
  const is3d = view === 'surface';
  const colorscale = theme.dark ? COLORSCALE_DARK : COLORSCALE_LIGHT;
  const mcolor = theme.dark ? METHOD_COLOR_DARK : METHOD_COLOR_LIGHT;
  const stat = stationaryPoints();
  const traces: any[] = [];
  const annotations: any[] = [];
  const outline = theme.dark ? '#f0f4fa' : '#10141c';

  if (is3d) {
    traces.push({
      type: 'surface',
      x: grid.xs,
      y: grid.ys,
      z: grid.z,
      colorscale,
      cmin: E_MIN,
      cmax: E_CAP,
      showscale: false,
      hovertemplate: 'x=%{x:.2f}, y=%{y:.2f}<br>V=%{z:.1f}<extra></extra>',
      lighting: { ambient: 0.75, diffuse: 0.6, roughness: 0.7, specular: 0.1 },
      contours: { z: { show: true, usecolormap: false, color: withAlpha(theme.text, 0.35), width: 1, start: E_MIN, end: E_CAP, size: 25 } },
    });
  } else {
    traces.push({
      type: 'contour',
      x: grid.xs,
      y: grid.ys,
      z: grid.z,
      colorscale,
      zmin: E_MIN,
      zmax: E_CAP,
      contours: { coloring: 'fill', start: E_MIN, end: E_CAP, size: 10, showlines: true },
      line: { width: 0.6, color: withAlpha(theme.dark ? '#ffffff' : '#0b1a33', 0.45) },
      colorbar: {
        thickness: 9,
        len: 0.9,
        outlinewidth: 0,
        title: { text: 'V', side: 'top' },
        tickfont: { size: 10, color: theme.muted },
        tickvals: [-150, -100, -50, 0, 50, 100],
        ticktext: ['-150', '-100', '-50', '0', '50', '≥100'],
      },
      hovertemplate: 'x=%{x:.2f}, y=%{y:.2f}<br>V=%{z:.1f}<extra></extra>',
    });
  }

  const z3 = (e: number) => clipE(e) + 4;
  if (showStat) {
    for (const kind of ['minimum', 'saddle'] as const) {
      const pts = stat.filter((p) => p.kind === kind);
      const base: any = {
        mode: is3d ? 'markers+text' : 'markers',
        x: pts.map((p) => p.x),
        y: pts.map((p) => p.y),
        // In 3D the saddle labels would collide with the neighbouring minima; their values are in the hover text.
        text: pts.map((p) => (is3d && kind === 'saddle' ? '' : fmt(p.energy, 1))),
        textposition: 'top center',
        textfont: { size: 11, color: theme.text },
        hovertext: pts.map((p) => `${kind === 'minimum' ? '극소' : '안장점'} (${fmt(p.x)}, ${fmt(p.y)}) V=${fmt(p.energy, 2)}`),
        hoverinfo: 'text',
        name: kind === 'minimum' ? '극소' : '안장점',
        showlegend: false,
      };
      if (kind === 'minimum') {
        base.marker = { symbol: 'circle', size: is3d ? 5 : 10, color: theme.dark ? '#ffffff' : '#10141c', line: { color: theme.dark ? '#10141c' : '#ffffff', width: 1.5 } };
      } else {
        base.marker = { symbol: 'x', size: is3d ? 4 : 11, color: theme.dark ? '#ffffff' : '#10141c', line: { color: theme.dark ? '#ffffff' : '#10141c', width: is3d ? 2 : 3 } };
      }
      if (is3d) {
        base.type = 'scatter3d';
        // Lift the 3D markers (and their labels) clear of the surface so the surface does not hide them.
        base.z = pts.map((p) => z3(p.energy) + 10);
      } else {
        base.type = 'scatter';
      }
      traces.push(base);
    }
    if (!is3d) {
      for (const p of stat) {
        annotations.push({
          x: p.x,
          y: p.y,
          text: fmt(p.energy, 1),
          showarrow: false,
          yshift: 15,
          font: { size: 11, color: theme.text },
          bgcolor: withAlpha(theme.bg, 0.78),
          borderpad: 1,
        });
      }
    }
  }

  if (showOpt) {
    for (const run of runs) {
      const pts = run.res.path.slice(0, run.shown);
      const color = mcolor[run.method];
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const zs = pts.map((p) => z3(p[2]));
      const hover = pts.map((p, i) => `${METHOD_SHORT[run.method]} ${i}단계<br>(${fmt(p[0])}, ${fmt(p[1])}) V=${fmt(p[2], 2)}`);
      const few = pts.length <= 60;
      const common: any = is3d ? { type: 'scatter3d', z: zs } : { type: 'scatter' };
      // Halo underneath so the path stays visible on any contour color.
      traces.push({ ...common, mode: 'lines', x: xs, y: ys, line: { color: theme.bg, width: is3d ? 7 : 6 }, hoverinfo: 'skip', showlegend: false });
      traces.push({
        ...common,
        mode: few ? 'lines+markers' : 'lines',
        x: xs,
        y: ys,
        line: { color, width: is3d ? 4 : 3, dash: is3d ? 'solid' : METHOD_DASH[run.method] },
        marker: { color, size: is3d ? 3 : 5, line: { color: theme.bg, width: 1 } },
        hovertext: hover,
        hoverinfo: 'text',
        showlegend: false,
      });
      const last = pts.length - 1;
      traces.push({
        ...common,
        mode: 'markers',
        x: [xs[last]],
        y: [ys[last]],
        ...(is3d ? { z: [zs[last]] } : {}),
        marker: { symbol: 'square', color, size: is3d ? 5 : 9, line: { color: outline, width: 1.5 } },
        hovertext: [hover[last]],
        hoverinfo: 'text',
        showlegend: false,
      });
    }
    traces.push({
      type: is3d ? 'scatter3d' : 'scatter',
      mode: 'markers',
      x: [start[0]],
      y: [start[1]],
      ...(is3d ? { z: [z3(energy(start[0], start[1]))] } : {}),
      marker: { symbol: is3d ? 'diamond' : 'star', color: '#ffe14d', size: is3d ? 6 : 15, line: { color: outline, width: 1.5 } },
      hovertext: [`시작점 (${fmt(start[0], 2)}, ${fmt(start[1], 2)})`],
      hoverinfo: 'text',
      showlegend: false,
    });
  }

  const axisBase = {
    gridcolor: theme.grid,
    linecolor: theme.grid,
    zerolinecolor: theme.grid,
    tickfont: { color: theme.muted, size: 11 },
  };
  const layout: any = {
    ...themeLayout(theme),
    autosize: true,
    showlegend: false,
    hovermode: 'closest',
    annotations,
  };
  if (is3d) {
    const ax = (title: string, range: [number, number]) => ({
      ...axisBase,
      title: { text: title, font: { color: theme.text, size: 12 } },
      range,
      backgroundcolor: theme.bg,
      showbackground: true,
      color: theme.text,
    });
    layout.margin = { l: 0, r: 0, t: 0, b: 0 };
    layout.scene = {
      xaxis: ax('x', MB_X_RANGE),
      yaxis: ax('y', MB_Y_RANGE),
      zaxis: ax('V', [-160, 120]),
      aspectmode: 'manual',
      aspectratio: { x: 1.3, y: 1.1, z: 0.7 },
      camera: { eye: { x: -1.45, y: -1.65, z: 1.45 } },
      bgcolor: theme.bg,
    };
  } else {
    layout.margin = { l: 46, r: 8, t: 8, b: 42 };
    layout.dragmode = false;
    layout.xaxis = { ...axisBase, title: { text: 'x', font: { color: theme.text, size: 12 } }, range: MB_X_RANGE, fixedrange: true, tickfont: { color: theme.muted, size: 11 } };
    layout.yaxis = { ...axisBase, title: { text: 'y', font: { color: theme.text, size: 12 } }, range: MB_Y_RANGE, fixedrange: true, tickfont: { color: theme.muted, size: 11 } };
  }
  return { traces, layout };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export default function PES3D({
  mode = 'contour',
  showOptimizer = true,
  showStationary = true,
  initialStart = [-0.2, 1.0],
  methods = ALL_METHODS,
  hint,
  question,
}: PES3DProps) {
  const uid = useId();
  const avail = methods.length > 0 ? methods : ALL_METHODS;
  const [view, setView] = useState<'contour' | 'surface'>(mode);
  const [showStat, setShowStat] = useState(showStationary);
  const [method, setMethod] = useState<PesMethod>(avail[0]);
  const [start, setStart] = useState<Vec2>([
    clamp(initialStart[0], MB_X_RANGE[0], MB_X_RANGE[1]),
    clamp(initialStart[1], MB_Y_RANGE[0], MB_Y_RANGE[1]),
  ]);
  const [step, setStep] = useState(0.0003);
  const [runs, setRuns] = useState<Run[]>([]);
  const [status, setStatus] = useState('');
  const [themeTick, setThemeTick] = useState(0);
  const [isDark, setIsDark] = useState(false);
  const [plotState, setPlotState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);

  const host = useRef<HTMLDivElement>(null);
  const plotly = useRef<PlotlyLib>(null);
  const drawnView = useRef<'contour' | 'surface' | null>(null);
  const idRef = useRef(0);
  const clickRef = useRef<(x: number, y: number) => void>(() => {});

  const grid = useMemo(buildGrid, []);
  const stat = useMemo(() => stationaryPoints(), []);
  const stableStep = useMemo(() => {
    const lmax = Math.max(...stat.filter((p) => p.kind === 'minimum').map((p) => p.hessianEigenvalues[1]));
    return 2 / lmax;
  }, [stat]);

  const setStartClamped = useCallback((x: number, y: number) => {
    setStart([clamp(Math.round(x * 100) / 100, MB_X_RANGE[0], MB_X_RANGE[1]), clamp(Math.round(y * 100) / 100, MB_Y_RANGE[0], MB_Y_RANGE[1])]);
  }, []);
  clickRef.current = (x, y) => {
    if (view === 'contour') setStartClamped(x, y);
  };

  // Legend colors follow the theme (read after mount, so SSR markup is never theme-dependent).
  useEffect(() => {
    setIsDark(readPlotlyTheme().dark);
  }, [themeTick]);

  // Theme changes redraw with new colors.
  useEffect(() => watchTheme(() => setThemeTick((t) => t + 1)), []);

  // Load Plotly once the widget is on screen; purge on unmount.
  useEffect(() => {
    let cancelled = false;
    setPlotState('loading');
    loadPlotly()
      .then((P) => {
        if (cancelled) return;
        plotly.current = P;
        setPlotState('ready');
      })
      .catch(() => {
        if (!cancelled) setPlotState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [retry]);

  useEffect(() => {
    const el = host.current;
    return () => {
      if (plotly.current && el) {
        try {
          plotly.current.purge(el);
        } catch {
          /* ignore */
        }
      }
      drawnView.current = null;
    };
  }, []);

  // Draw / update.
  useEffect(() => {
    const el = host.current;
    const P = plotly.current;
    if (plotState !== 'ready' || !el || !P) return;
    if (drawnView.current && drawnView.current !== view) {
      P.purge(el);
      drawnView.current = null;
    }
    const { traces, layout } = buildFigure({ view, theme: readPlotlyTheme(), grid, showStat, showOpt: showOptimizer, start, runs });
    const config = { displayModeBar: false, responsive: true, scrollZoom: false, displaylogo: false };
    const fresh = drawnView.current === null;
    P.react(el, traces, layout, config);
    drawnView.current = view;
    if (fresh) {
      (el as unknown as { on?: (n: string, f: (ev: ClickEvent) => void) => void }).on?.('plotly_click', (ev: ClickEvent) => {
        const pt = ev.points?.[0];
        if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') clickRef.current(pt.x, pt.y);
      });
    }
  }, [plotState, view, grid, showStat, showOptimizer, start, runs, themeTick]);

  // Keep Plotly sized to its container.
  useEffect(() => {
    const el = host.current;
    if (!el || plotState !== 'ready') return;
    const ro = new ResizeObserver(() => {
      if (plotly.current && drawnView.current) {
        try {
          plotly.current.Plots.resize(el);
        } catch {
          /* ignore */
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [plotState]);

  const advance = (all: boolean) => {
    const last = runs[runs.length - 1];
    const sameRun = last && last.method === method && last.start[0] === start[0] && last.start[1] === start[1] && last.step === step && last.shown < last.res.path.length;
    let next: Run[];
    let touched: Run;
    if (sameRun) {
      touched = { ...last, shown: all ? last.res.path.length : last.shown + 1 };
      next = [...runs.slice(0, -1), touched];
    } else {
      const res = runMethod(method, start, step);
      touched = { id: ++idRef.current, method, start, step, res, shown: all ? res.path.length : Math.min(2, res.path.length) };
      next = [...runs, touched];
    }
    setRuns(next);
    setStatus(statusText(touched));
  };
  const executeAll = () => advance(true);
  const stepOnce = () => advance(false);

  const clearRuns = () => {
    setRuns([]);
    setStatus('경로를 모두 지웠습니다.');
  };

  const is2d = view === 'contour';
  const stepIsFixed = method === 'sd';
  const legendColors = isDark ? METHOD_COLOR_DARK : METHOD_COLOR_LIGHT;

  return (
    <VizFrame
      title="퍼텐셜 에너지 곡면 (Müller–Brown)"
      hint={hint ?? (showOptimizer ? HINT_OPTIMIZER : HINT_TERRAIN)}
      question={question ?? (showOptimizer ? QUESTION_OPTIMIZER : QUESTION_TERRAIN)}
    >
      <div className="viz-controls">
        <fieldset className="viz-toggle">
          <legend>보기</legend>
          <label>
            <input type="radio" name={`${uid}-view`} checked={view === 'contour'} onChange={() => setView('contour')} />등고선 (2D)
          </label>
          <label>
            <input type="radio" name={`${uid}-view`} checked={view === 'surface'} onChange={() => setView('surface')} />곡면 (3D)
          </label>
        </fieldset>
        <fieldset className="viz-toggle">
          <legend>표시</legend>
          <label>
            <input type="checkbox" checked={showStat} onChange={(e) => setShowStat(e.target.checked)} />극소·안장점
          </label>
        </fieldset>
      </div>

      <div
        ref={host}
        className="pes3d-plot viz-chart"
        role="img"
        aria-label={`Müller–Brown 퍼텐셜 에너지 곡면의 ${is2d ? '등고선 지도' : '3차원 곡면'}. 극소 3개와 안장점 2개가 있습니다.`}
      />
      {plotState === 'loading' && <p className="viz-caption" role="status">그래프를 불러오는 중입니다…</p>}
      {plotState === 'error' && (
        <p className="viz-caption" role="alert">
          그래프 라이브러리를 불러오지 못했습니다.{' '}
          <button type="button" className="pes3d-btn" onClick={() => setRetry((k) => k + 1)}>다시 시도</button>
        </p>
      )}

      <ul className="pes3d-legend" aria-label="범례">
        {showStat && (
          <>
            <li><span aria-hidden="true" className="pes3d-sym">●</span> 극소 (숫자는 에너지)</li>
            <li><span aria-hidden="true" className="pes3d-sym">×</span> 안장점</li>
          </>
        )}
        {showOptimizer && (
          <>
            <li><span aria-hidden="true" className="pes3d-sym pes3d-star">★</span> 시작점</li>
            {avail.map((m) => (
              <li key={m}>
                <svg width="34" height="10" aria-hidden="true">
                  <line x1="1" x2="33" y1="5" y2="5" stroke={legendColors[m]} strokeWidth="3" strokeDasharray={METHOD_SVG_DASH[m]} />
                </svg>{' '}
                {METHOD_SHORT[m]}
              </li>
            ))}
          </>
        )}
      </ul>
      <p className="viz-caption">
        {showOptimizer
          ? is2d
            ? '등고선 위의 한 점을 클릭하면 시작점이 됩니다. '
            : '곡면은 끌어서 돌릴 수 있습니다(시작점 지정은 등고선 보기에서 클릭하거나 슬라이더로). '
          : is2d
            ? ''
            : '곡면은 끌어서 돌릴 수 있습니다. '}
        V ≥ {E_CAP}인 영역은 {E_CAP}으로 잘라 그렸습니다. 에너지는 모형의 무차원 단위입니다.
      </p>

      {showOptimizer && (
        <>
          <div className="viz-controls pes3d-opt">
            <div className="viz-control">
              <label htmlFor={`${uid}-sx`}>
                시작점 x = <span className="viz-value">{fmt(start[0], 2)}</span>
              </label>
              <input id={`${uid}-sx`} type="range" min={MB_X_RANGE[0]} max={MB_X_RANGE[1]} step={0.01} value={start[0]} onChange={(e) => setStartClamped(Number(e.target.value), start[1])} />
            </div>
            <div className="viz-control">
              <label htmlFor={`${uid}-sy`}>
                시작점 y = <span className="viz-value">{fmt(start[1], 2)}</span>
              </label>
              <input id={`${uid}-sy`} type="range" min={MB_Y_RANGE[0]} max={MB_Y_RANGE[1]} step={0.01} value={start[1]} onChange={(e) => setStartClamped(start[0], Number(e.target.value))} />
            </div>
            <fieldset className="viz-toggle">
              <legend>최적화 방법</legend>
              {avail.map((m) => (
                <label key={m}>
                  <input type="radio" name={`${uid}-method`} checked={method === m} onChange={() => setMethod(m)} />
                  {METHOD_LABEL[m]}
                </label>
              ))}
            </fieldset>
            {stepIsFixed && (
              <div className="viz-control">
                <label htmlFor={`${uid}-step`}>
                  고정 보폭 α = <span className="viz-value">{step.toFixed(4)}</span>
                </label>
                <input id={`${uid}-step`} type="range" min={0.0001} max={0.006} step={0.0001} value={step} onChange={(e) => setStep(Number(e.target.value))} />
                <span className="viz-caption">가장 가파른 골짜기에서 α &gt; 2/λ<sub>max</sub> ≈ {stableStep.toFixed(4)}이면 진동합니다.</span>
              </div>
            )}
          </div>
          <div className="pes3d-actions">
            <button type="button" className="pes3d-btn pes3d-btn-primary" onClick={executeAll}>실행</button>
            <button type="button" className="pes3d-btn" onClick={stepOnce}>단계별</button>
            <button type="button" className="pes3d-btn" onClick={clearRuns} disabled={runs.length === 0}>지우기</button>
          </div>
          <p className="viz-sr-only" role="status" aria-live="polite">{status}</p>

          <div className="pes3d-table-wrap">
            <table className="pes3d-table">
              <caption className="viz-caption">최적화 결과 (실행할 때마다 한 줄 추가)</caption>
              <thead>
                <tr>
                  <th scope="col">방법</th>
                  <th scope="col">시작점</th>
                  <th scope="col">반복</th>
                  <th scope="col">최종 (x, y)</th>
                  <th scope="col">최종 V</th>
                  <th scope="col">|∇V|</th>
                  <th scope="col">도착한 곳</th>
                </tr>
              </thead>
              <tbody>
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="viz-caption">아직 실행한 결과가 없습니다.</td>
                  </tr>
                )}
                {runs.map((r) => {
                  const p = r.res.path[r.shown - 1];
                  const o = outcomeOf(r);
                  return (
                    <tr key={r.id}>
                      <th scope="row">
                        <svg width="22" height="8" aria-hidden="true">
                          <line x1="1" x2="21" y1="4" y2="4" stroke={legendColors[r.method]} strokeWidth="3" strokeDasharray={METHOD_SVG_DASH[r.method]} />
                        </svg>{' '}
                        {METHOD_SHORT[r.method]}
                        {r.method === 'sd' ? ` (α=${r.step.toFixed(4)})` : ''}
                      </th>
                      <td className="viz-mono">({fmt(r.start[0], 2)}, {fmt(r.start[1], 2)})</td>
                      <td className="viz-mono">{r.shown - 1}</td>
                      <td className="viz-mono">({fmt(p[0])}, {fmt(p[1])})</td>
                      <td className="viz-mono">{fmt(p[2], 2)}</td>
                      <td className="viz-mono">{fmtG(p[3])}</td>
                      <td>
                        <span className={`pes3d-tag pes3d-tag-${o.tone}`}>{o.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </VizFrame>
  );
}
