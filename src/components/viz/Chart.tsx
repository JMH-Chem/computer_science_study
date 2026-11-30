import { useEffect, useRef, useState } from 'react';
import type uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import './viz.css';

export interface ChartSeries {
  label: string;
  /** CSS custom property name, e.g. '--accent'. */
  color?: string;
  width?: number;
  /** Fill the area under the curve with a translucent version of the color. */
  fill?: boolean;
}

export interface ChartProps {
  /** [x, y1, y2, ...] columns, as uPlot AlignedData. */
  data: number[][];
  series: ChartSeries[];
  xLabel: string;
  yLabel: string;
  height?: number;
  xRange?: [number, number];
  yRange?: [number, number];
  /** Accessible description of what the plot shows. */
  ariaLabel: string;
}

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function withAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `#${m[1]}${a}`;
}

/** Thin uPlot wrapper: dynamic import, theme colors from CSS variables, resize-aware, destroyed on unmount. */
export default function Chart({ data, series, xLabel, yLabel, height = 260, xRange, yRange, ariaLabel }: ChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const latest = useRef(data);
  latest.current = data;
  const [themeTick, setThemeTick] = useState(0);

  // Re-create the plot when the theme changes so axis/series colors follow the CSS variables.
  useEffect(() => {
    const bump = () => setThemeTick((t) => t + 1);
    const mo = new MutationObserver(bump);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', bump);
    } catch {
      mq = null;
    }
    return () => {
      mo.disconnect();
      mq?.removeEventListener('change', bump);
    };
  }, []);

  const seriesKey = JSON.stringify(series);
  const rangeKey = JSON.stringify([xRange, yRange]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let ro: ResizeObserver | null = null;

    import('uplot').then((mod) => {
      if (cancelled || !host.current) return;
      const UPlot = mod.default;
      const text = cssVar('--text-muted', '#565e6b');
      const grid = cssVar('--border', '#cfd5de');
      const font = cssVar('--font-body', 'sans-serif');
      const axis = (label: string): uPlot.Axis => ({
        label,
        stroke: text,
        grid: { stroke: grid, width: 1 },
        ticks: { stroke: grid, width: 1 },
        font: `12px ${font}`,
        labelFont: `12px ${font}`,
        labelSize: 18,
      });
      const opts: uPlot.Options = {
        width: Math.max(el.clientWidth, 200),
        height,
        legend: { show: false },
        cursor: { show: false },
        select: { show: false, left: 0, top: 0, width: 0, height: 0 },
        scales: {
          x: { time: false, ...(xRange ? { range: xRange } : {}) },
          y: yRange ? { range: yRange } : {},
        },
        axes: [axis(xLabel), axis(yLabel)],
        series: [
          {},
          ...series.map((s) => {
            const stroke = cssVar(s.color ?? '--accent', '#1a4fc4');
            return {
              label: s.label,
              stroke,
              width: s.width ?? 2,
              fill: s.fill ? withAlpha(stroke, 0.22) : undefined,
              points: { show: false },
            } as uPlot.Series;
          }),
        ],
      };
      plot.current = new UPlot(opts, latest.current as uPlot.AlignedData, host.current);
      ro = new ResizeObserver(() => {
        if (plot.current && host.current) plot.current.setSize({ width: Math.max(host.current.clientWidth, 200), height });
      });
      ro.observe(host.current);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      plot.current?.destroy();
      plot.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeTick, seriesKey, rangeKey, xLabel, yLabel, height]);

  useEffect(() => {
    plot.current?.setData(data as uPlot.AlignedData);
  }, [data]);

  return <div className="viz-chart" ref={host} role="img" aria-label={ariaLabel} style={{ minHeight: height }} />;
}
