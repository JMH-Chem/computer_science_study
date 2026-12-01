import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Core, ElementDefinition, NodeSingular } from 'cytoscape';
import { withBase } from '../../lib/paths';
import { learnableNow, loadProgress, onProgressChange } from '../../lib/progress';
import {
  STATUS_LABEL,
  borderStyle,
  compactSize,
  fillOpacity,
  initialPositions,
  levelGridLayout,
  mapStylesheet,
  nodeBorder,
  nodeSize,
  primaryTrack,
  progressLabel,
  readTheme,
  searchNodes,
  trackColor,
  type GraphTheme,
  type GridLayout,
  type MapData,
} from './graph-style';
import type { ConceptNode } from '../../lib/graph';
import '../content/progress.css';
import './graph.css';

type LayoutMode = 'cluster' | 'level';

const MQ_DESKTOP = '(min-width: 768px)';

/** fcose parameters (tuned by looking at screenshots; see WP-106 report). */
const FCOSE_OPTIONS = {
  name: 'fcose',
  quality: 'default',
  randomize: false,
  animate: false,
  fit: true,
  padding: 30,
  nodeDimensionsIncludeLabels: false,
  uniformNodeDimensions: false,
  packComponents: false,
  nodeRepulsion: () => 16000,
  idealEdgeLength: (edge: any) => (edge.data('bridge') ? 260 : 48),
  edgeElasticity: (edge: any) => (edge.data('bridge') ? 0.03 : 0.6),
  nestingFactor: 0.1,
  gravity: 0.08,
  gravityRange: 3.8,
  numIter: 2500,
  tile: false,
  nodeSeparation: 60,
};

let pluginsRegistered = false;

function aspectOf(cy: Core): number {
  return Math.max(0.8, (cy.width() - MARGINS_LEVEL.l - MARGINS_LEVEL.r) / Math.max(1, cy.height() - MARGINS_LEVEL.t - MARGINS_LEVEL.b));
}

function hashId(): string {
  try {
    return decodeURIComponent(window.location.hash.replace(/^#/, ''));
  } catch {
    return '';
  }
}

function writeHash(id: string | null) {
  try {
    const url = window.location.pathname + window.location.search + (id ? `#${encodeURIComponent(id)}` : '');
    window.history.replaceState(null, '', url);
  } catch {
    /* history unavailable */
  }
}

function nodeData(n: ConceptNode, theme: GraphTheme) {
  const track = primaryTrack(n);
  return {
    id: n.id,
    label: n.title,
    title: n.title,
    level: n.level,
    track,
    status: n.status,
    size: nodeSize(n.level),
    csize: compactSize(n.level),
    bw: nodeBorder(n.level),
    color: trackColor(theme, track),
    fill: fillOpacity(n.status),
    bstyle: borderStyle(n.status),
  };
}

function runLayout(cy: Core, mode: LayoutMode, data: MapData, aspect: number, gridRef: { current: GridLayout | null }): Promise<number> {
  const t0 = performance.now();
  const concepts = cy.nodes('.concept');
  cy.edges().toggleClass('lvl', mode === 'level');
  const trackIds = data.tracks.map((t) => t.id);
  return new Promise((resolve) => {
    const done = () => {
      fitInto(cy, mode === 'level' ? MARGINS_LEVEL : MARGINS_CLUSTER);
      resolve(performance.now() - t0);
    };
    if (mode === 'cluster') {
      concepts.removeClass('rowlabel');
      const init = initialPositions(data.nodes, trackIds);
      concepts.positions((n) => init.get(n.id()) ?? { x: 0, y: 0 });
      const layout = concepts.union(concepts.edgesWith(concepts)).layout({ ...FCOSE_OPTIONS, fit: false } as any);
      layout.one('layoutstop', done);
      layout.run();
    } else {
      concepts.addClass('rowlabel');
      const grid = levelGridLayout(data.nodes, trackIds, aspect);
      gridRef.current = grid;
      const layout = concepts.layout({
        name: 'preset',
        positions: (n: NodeSingular) => grid.positions.get(n.id()) ?? { x: 0, y: 0 },
        fit: false,
        animate: false,
      } as any);
      layout.one('layoutstop', done);
      layout.run();
    }
  });
}

/** Fit the visible concepts into the canvas leaving room (in px) for the overlay labels. */
function fitInto(cy: Core, margins: { l: number; t: number; r: number; b: number }, animate = false) {
  const vis = cy.nodes('.concept:visible');
  const eles = vis.nonempty() ? vis : cy.nodes('.concept');
  const bb = eles.boundingBox();
  const w = Math.max(1, bb.x2 - bb.x1);
  const h = Math.max(1, bb.y2 - bb.y1);
  const z = Math.min((cy.width() - margins.l - margins.r) / w, (cy.height() - margins.t - margins.b) / h, 2);
  const pan = { x: margins.l - bb.x1 * z, y: margins.t - bb.y1 * z };
  if (animate) cy.animate({ zoom: z, pan }, { duration: 250 });
  else cy.viewport({ zoom: z, pan });
}

const MARGINS_CLUSTER = { l: 30, t: 30, r: 30, b: 30 };
const MARGINS_LEVEL = { l: 170, t: 46, r: 24, b: 24 };

export default function ConceptGraph() {
  const [enabled, setEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(MQ_DESKTOP).matches : true,
  );
  const [data, setData] = useState<MapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cyReady, setCyReady] = useState(false);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('cluster');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [trackOn, setTrackOn] = useState<Record<string, boolean>>({});
  const [levelOn, setLevelOn] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true, 4: true, 5: true });
  const [readyOn, setReadyOn] = useState(true);
  const [plannedOn, setPlannedOn] = useState(true);
  const [progressOn, setProgressOn] = useState(false);
  const [readyHi, setReadyHi] = useState(false);
  const [doneIds, setDoneIds] = useState<Set<string>>(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [themeTick, setThemeTick] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const [layoutMs, setLayoutMs] = useState<{ total: number; run: number; at: number } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const labelRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const levelRefs = useRef<Record<number, HTMLSpanElement | null>>({});
  const gridRef = useRef<GridLayout | null>(null);
  const updateLabelsRef = useRef<() => void>(() => {});
  const modeRef = useRef<LayoutMode>('cluster');
  const appliedMode = useRef<LayoutMode | null>(null);
  const dataRef = useRef<MapData | null>(null);
  dataRef.current = data;

  // Show the graph automatically when the viewport becomes wide.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MQ_DESKTOP);
    const on = () => {
      if (mq.matches) setEnabled(true);
    };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Load JSON once the graph is wanted.
  useEffect(() => {
    if (!enabled || data) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(withBase('/graph.json'));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as MapData;
        if (cancelled) return;
        setTrackOn(Object.fromEntries(json.tracks.map((t) => [t.id, true])));
        setData(json);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, data]);

  // Create the cytoscape instance.
  useEffect(() => {
    if (!enabled || !data || !containerRef.current) return;
    const container = containerRef.current;
    let cancelled = false;
    let cy: Core | null = null;
    let ro: ResizeObserver | null = null;
    const tStart = performance.now();
    (async () => {
      try {
        const [cyMod, fcoseMod] = await Promise.all([import('cytoscape'), import('cytoscape-fcose')]);
        if (cancelled) return;
        const cytoscape = cyMod.default;
        if (!pluginsRegistered) {
          cytoscape.use(fcoseMod.default);
          pluginsRegistered = true;
        }
        const theme = readTheme(data.tracks);
        const elements: ElementDefinition[] = [
          ...data.nodes.map((n) => ({ group: 'nodes' as const, data: nodeData(n, theme), classes: 'concept', position: { x: 0, y: 0 } })),
          ...data.edges.map((e, i) => ({
            group: 'edges' as const,
            data: { id: `e${i}`, source: e.source, target: e.target, type: e.type, bridge: e.bridge },
          })),
        ];
        cy = cytoscape({
          container,
          elements,
          style: mapStylesheet(theme) as any,
          minZoom: 0.1,
          maxZoom: 3,
          
          boxSelectionEnabled: false,
          autounselectify: true,
          layout: { name: 'null' },
        });
        cyRef.current = cy;
        const mode = modeRef.current;
        const run = await runLayout(cy, mode, data, aspectOf(cy), gridRef);
        if (cancelled) return;
        appliedMode.current = mode;
        setLayoutMs({ total: performance.now() - tStart, run, at: performance.now() });
        ro = new ResizeObserver(() => cy?.resize());
        ro.observe(container);

        cy.on('tap', 'node.concept', (ev) => {
          const id = ev.target.id() as string;
          setSelectedId(id);
          writeHash(id);
        });
        cy.on('tap', (ev) => {
          if (ev.target === cy) {
            setSelectedId(null);
            writeHash(null);
          }
        });
        cy.on('mouseover', 'node.concept', (ev) => {
          const p = ev.target.renderedPosition();
          container.style.cursor = 'pointer';
          setHover({ x: p.x, y: p.y, text: `${ev.target.data('title') ?? ev.target.data('label')} (레벨 ${ev.target.data('level')})` });
        });
        cy.on('mouseout', 'node.concept', () => {
          container.style.cursor = '';
          setHover(null);
        });
        cy.on('pan zoom drag', () => setHover(null));
        const updateLabels = () => {
          if (!cy) return;
          const pan = cy.pan();
          const z = cy.zoom();
          const level = modeRef.current === 'level' && gridRef.current;
          for (const t of data.tracks) {
            const el = labelRefs.current[t.id];
            if (!el) continue;
            const vis = cy.nodes(`.concept[track = "${t.id}"]:visible`);
            if (vis.empty() || (!level && z >= 0.85)) {
              el.style.display = 'none';
              continue;
            }
            el.style.display = 'block';
            if (level) {
              const y = gridRef.current!.trackY[t.id] * z + pan.y;
              el.style.transform = `translate(0, -50%) translate(6px, ${y}px)`;
            } else {
              const bb = vis.boundingBox();
              const x = ((bb.x1 + bb.x2) / 2) * z + pan.x;
              const y = ((bb.y1 + bb.y2) / 2) * z + pan.y;
              el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
            }
          }
          for (let l = 1; l <= 5; l++) {
            const el = levelRefs.current[l];
            if (!el) continue;
            if (!level) {
              el.style.display = 'none';
              continue;
            }
            el.style.display = 'block';
            const x = gridRef.current!.levelX[l] * z + pan.x - 8;
            const w = el.offsetWidth;
            el.style.transform = `translate(${Math.max(4, Math.min(x, cy.width() - w - 6))}px, 8px)`;
          }
        };
        updateLabelsRef.current = updateLabels;
        cy.on('render', updateLabels);
        updateLabels();
        setCyReady(true);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      setCyReady(false);
      setHover(null);
      appliedMode.current = null;
      if (cy) cy.destroy();
      cyRef.current = null;
    };
  }, [enabled, data]);

  // Re-run the layout when the user switches the mode.
  useEffect(() => {
    modeRef.current = layoutMode;
    const cy = cyRef.current;
    const d = dataRef.current;
    if (!cyReady || !cy || !d || appliedMode.current === layoutMode) return;
    appliedMode.current = layoutMode;
    void runLayout(cy, layoutMode, d, aspectOf(cy), gridRef).then(() => updateLabelsRef.current());
  }, [layoutMode, cyReady]);

  // Theme changes: re-read CSS variables and restyle.
  useEffect(() => {
    if (!cyReady) return;
    const bump = () => setThemeTick((t) => t + 1);
    const mo = new MutationObserver(bump);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', bump);
    return () => {
      mo.disconnect();
      mq.removeEventListener('change', bump);
    };
  }, [cyReady]);
  useEffect(() => {
    const cy = cyRef.current;
    const d = dataRef.current;
    if (!cyReady || !cy || !d || themeTick === 0) return;
    const theme = readTheme(d.tracks);
    cy.batch(() => {
      cy.nodes('.concept').forEach((n) => {
        n.data('color', trackColor(theme, n.data('track')));
      });
    });
    cy.style(mapStylesheet(theme) as any);
  }, [themeTick, cyReady]);

  // Visible node set from the filters.
  const visibleIds = useMemo(() => {
    const s = new Set<string>();
    if (!data) return s;
    for (const n of data.nodes) {
      if (!trackOn[primaryTrack(n)]) continue;
      if (!levelOn[n.level]) continue;
      const ready = n.status !== 'planned';
      if (ready ? !readyOn : !plannedOn) continue;
      s.add(n.id);
    }
    return s;
  }, [data, trackOn, levelOn, readyOn, plannedOn]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cyReady || !cy) return;
    cy.batch(() => {
      cy.nodes('.concept').forEach((n) => {
        n.toggleClass('hidden', !visibleIds.has(n.id()));
      });
    });
    updateLabelsRef.current();
  }, [visibleIds, trackOn, cyReady, layoutMode]);

  // Progress: read from localStorage after mount and follow changes (same tab and other tabs).
  useEffect(() => {
    const sync = () => setDoneIds(new Set(Object.keys(loadProgress())));
    sync();
    return onProgressChange(sync);
  }, []);

  const readyIds = useMemo(() => {
    if (!data) return new Set<string>();
    const progress = Object.fromEntries([...doneIds].map((id) => [id, { done: true as const, at: '' }]));
    const prereqEdges = data.edges.filter((e) => e.type === 'prerequisite');
    return new Set(learnableNow(progress, data.nodes, prereqEdges).map((n) => n.id));
  }, [data, doneIds]);

  // Progress overlay on the graph: classes for the style, text prefixes for the label.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cyReady || !cy) return;
    cy.batch(() => {
      cy.nodes('.concept').forEach((n) => {
        const id = n.id();
        const done = progressOn && doneIds.has(id);
        const ready = readyHi && readyIds.has(id);
        n.toggleClass('done', done);
        n.toggleClass('ready', ready && !done);
        const state = done ? 'done' : ready ? 'ready' : null;
        const label = progressLabel(n.data('title'), state);
        if (n.data('label') !== label) n.data('label', label);
      });
    });
  }, [cyReady, progressOn, readyHi, doneIds, readyIds]);

  const matches = useMemo(() => (data ? searchNodes(data.nodes.filter((n) => visibleIds.has(n.id)), query) : []), [data, visibleIds, query]);

  // Highlight: selection wins over search.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cyReady || !cy) return;
    cy.batch(() => {
      const all = cy.elements();
      all.removeClass('faded focus sel');
      let focus: any = null;
      if (selectedId && cy.getElementById(selectedId).nonempty()) {
        const n = cy.getElementById(selectedId);
        focus = n.closedNeighborhood();
        n.addClass('sel');
      } else if (query.trim() && matches.length > 0) {
        let col = cy.collection();
        for (const m of matches) col = col.union(cy.getElementById(m.id));
        focus = col.union(col.edgesWith(col));
      }
      if (focus) {
        all.not(focus).addClass('faded');
        focus.addClass('focus');
        if (selectedId) cy.getElementById(selectedId).addClass('sel');
      }
    });
  }, [selectedId, matches, query, cyReady, layoutMode]);

  const focusOn = useCallback((id: string) => {
    const cy = cyRef.current;
    if (!cy) return;
    const n = cy.getElementById(id);
    if (n.empty()) return;
    const bb = n.closedNeighborhood().nodes().boundingBox();
    const w = Math.max(60, bb.x2 - bb.x1);
    const h = Math.max(60, bb.y2 - bb.y1);
    const z = Math.min(1.4, Math.max(1.0, Math.min((cy.width() - 160) / w, (cy.height() - 160) / h)));
    const cx = (bb.x1 + bb.x2) / 2;
    const cyy = (bb.y1 + bb.y2) / 2;
    cy.animate({ zoom: z, pan: { x: cy.width() / 2 - cx * z, y: cy.height() / 2 - cyy * z } }, { duration: 300 });
  }, []);

  const choose = useCallback(
    (id: string, center: boolean) => {
      setSelectedId(id);
      writeHash(id);
      if (center) focusOn(id);
    },
    [focusOn],
  );

  // Restore selection from the URL hash once the graph exists, and follow later hash changes.
  useEffect(() => {
    if (!cyReady || !data) return;
    const apply = () => {
      const id = hashId();
      if (id && data.nodes.some((n) => n.id === id)) {
        setSelectedId(id);
        focusOn(id);
      }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [cyReady, data, focusOn]);

  const fit = useCallback(() => {
    const cy = cyRef.current;
    if (!cy) return;
    fitInto(cy, modeRef.current === 'level' ? MARGINS_LEVEL : MARGINS_CLUSTER, true);
  }, []);

  const zoomBy = useCallback((f: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({ level: cy.zoom() * f, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }, []);

  const byId = useMemo(() => new Map((data?.nodes ?? []).map((n) => [n.id, n])), [data]);
  const preds = useMemo(() => {
    const m = new Map<string, string[]>();
    const nx = new Map<string, string[]>();
    for (const e of data?.edges ?? []) {
      if (e.type !== 'prerequisite') continue;
      (m.get(e.target) ?? m.set(e.target, []).get(e.target)!).push(e.source);
      (nx.get(e.source) ?? nx.set(e.source, []).get(e.source)!).push(e.target);
    }
    return { prereq: m, next: nx };
  }, [data]);

  const selected = selectedId ? byId.get(selectedId) : undefined;

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (matches.length > 0) choose(matches[0].id, true);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const setAllTracks = (v: boolean) => {
    if (data) setTrackOn(Object.fromEntries(data.tracks.map((t) => [t.id, v])));
  };

  const graphLoading = enabled && !error && !cyReady;

  const renderList = (ids: string[] | undefined, empty: string) => {
    const list = (ids ?? []).map((id) => byId.get(id)).filter((n): n is ConceptNode => !!n);
    if (list.length === 0) return <p className="cg-empty">{empty}</p>;
    return (
      <ul>
        {list.map((n) => (
          <li key={n.id}>
            <button type="button" className="cg-linkbtn" onClick={() => choose(n.id, true)}>
              {n.title}
            </button>
            {n.status === 'planned' && <span className="cg-empty"> (준비 중)</span>}
          </li>
        ))}
      </ul>
    );
  };

  const otherRels = useMemo(() => {
    if (!selectedId || !data) return [];
    return data.edges.filter((e) => e.type !== 'prerequisite' && (e.source === selectedId || e.target === selectedId));
  }, [data, selectedId]);

  return (
    <div className="cg-root" data-layout-ms={layoutMs ? Math.round(layoutMs.total) : undefined} data-layout-run-ms={layoutMs ? Math.round(layoutMs.run) : undefined} data-layout-at={layoutMs ? Math.round(layoutMs.at) : undefined} data-layout-mode={layoutMode}>
      {!enabled && (
        <div className="cg-gate">
          <button type="button" className="cg-btn cg-btn-primary" onClick={() => setEnabled(true)}>
            그래프로 보기
          </button>
          <span className="gm-legend" style={{ margin: 0 }}>
            작은 화면에서는 아래 목록이 기본입니다. 그래프는 데이터를 추가로 내려받습니다.
          </span>
        </div>
      )}

      {enabled && (
        <>
          <div className="cg-gate cg-backrow">
            <button type="button" className="cg-btn cg-back" onClick={() => setEnabled(false)}>
              그래프 닫고 목록 보기
            </button>
          </div>

          <div className="cg-controls" role="group" aria-label="지도 조작">
            <div className="cg-search">
              <label htmlFor="cg-q">개념 검색</label>
              <input
                id="cg-q"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
                placeholder="한국어 또는 영어 제목 (Enter: 첫 결과로 이동)"
                autoComplete="off"
                disabled={!data}
              />
              <small aria-live="polite">
                {query.trim() ? (matches.length > 0 ? `${matches.length}개 일치` : '일치하는 개념이 없습니다') : data ? `표시 중 ${visibleIds.size} / ${data.nodes.length}개` : ''}
              </small>
            </div>

            <button
              type="button"
              className="cg-btn cg-filter-toggle"
              aria-expanded={filtersOpen}
              aria-controls="cg-filters"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              필터·배치 {filtersOpen ? '접기' : '펴기'}
            </button>
            <div id="cg-filters" className={`cg-filters${filtersOpen ? ' open' : ''}`}>
            {data && (
              <fieldset className="cg-tracks">
                <legend>트랙</legend>
                <div className="cg-checks">
                  {data.tracks.map((t) => (
                    <label key={t.id} className="cg-check">
                      <input type="checkbox" checked={!!trackOn[t.id]} onChange={(e) => setTrackOn((s) => ({ ...s, [t.id]: e.target.checked }))} />
                      <span className="cg-swatch" style={{ color: `var(--track-${t.id})`, background: `var(--track-${t.id})` }} aria-hidden="true" />
                      <span>{t.title}</span>
                    </label>
                  ))}
                </div>
                <div className="cg-track-tools">
                  <button type="button" className="cg-mini" onClick={() => setAllTracks(true)}>
                    전체 선택
                  </button>
                  <button type="button" className="cg-mini" onClick={() => setAllTracks(false)}>
                    전체 해제
                  </button>
                </div>
              </fieldset>
            )}

            <fieldset>
              <legend>레벨</legend>
              <div className="cg-checks">
                {[1, 2, 3, 4, 5].map((l) => (
                  <label key={l} className="cg-check">
                    <input type="checkbox" checked={levelOn[l]} onChange={(e) => setLevelOn((s) => ({ ...s, [l]: e.target.checked }))} />
                    <span>레벨 {l}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>상태</legend>
              <div className="cg-checks">
                <label className="cg-check">
                  <input type="checkbox" checked={readyOn} onChange={(e) => setReadyOn(e.target.checked)} />
                  <span>본문 있음</span>
                </label>
                <label className="cg-check">
                  <input type="checkbox" checked={plannedOn} onChange={(e) => setPlannedOn(e.target.checked)} />
                  <span>준비 중</span>
                </label>
              </div>
            </fieldset>

            <fieldset>
              <legend>배치</legend>
              <div className="cg-actions">
                <button type="button" className="cg-btn" aria-pressed={layoutMode === 'cluster'} onClick={() => setLayoutMode('cluster')}>
                  분야별 묶음
                </button>
                <button type="button" className="cg-btn" aria-pressed={layoutMode === 'level'} onClick={() => setLayoutMode('level')}>
                  레벨 순서
                </button>
              </div>
            </fieldset>

            <fieldset>
              <legend>보기</legend>
              <div className="cg-actions">
                <button type="button" className="cg-btn" onClick={fit} disabled={!cyReady}>
                  전체 보기
                </button>
                <button type="button" className="cg-btn" onClick={() => zoomBy(1.4)} disabled={!cyReady} aria-label="확대">
                  +
                </button>
                <button type="button" className="cg-btn" onClick={() => zoomBy(1 / 1.4)} disabled={!cyReady} aria-label="축소">
                  -
                </button>
              </div>
            </fieldset>

            <fieldset>
              <legend>내 진도</legend>
              <div className="cg-checks">
                <label className="cg-check">
                  <input type="checkbox" checked={progressOn} onChange={(e) => setProgressOn(e.target.checked)} />
                  <span>내 진도 표시</span>
                </label>
                <label className="cg-check">
                  <input type="checkbox" checked={readyHi} onChange={(e) => setReadyHi(e.target.checked)} />
                  <span>지금 배울 수 있는 개념 강조</span>
                </label>
              </div>
              <small className="cg-empty" aria-live="polite">
                완료 {data ? data.nodes.filter((n) => n.status !== 'planned' && doneIds.has(n.id)).length : 0}개{readyHi ? ` · 배울 수 있는 개념 ${readyIds.size}개` : ''}
              </small>
            </fieldset>
            </div>
          </div>

          <div className="cg-stage">
            <div className="cg-canvas-wrap">
              <div
                ref={containerRef}
                className="cg-canvas"
                role="img"
                aria-label="개념 지식 지도. 마우스와 터치로 탐색하는 그래프입니다. 키보드와 스크린 리더는 검색 입력과 아래 목록을 사용하세요."
              />
              {graphLoading && <div className="cg-status" role="status">지도를 불러오는 중...</div>}
              {error && (
                <div className="cg-status" role="alert">
                  지도를 불러오지 못했습니다 ({error}). 아래 목록을 이용해 주세요.
                </div>
              )}
              <div className="cg-tracklabels" aria-hidden="true">
                {data?.tracks.map((t) => (
                  <span
                    key={t.id}
                    ref={(el) => {
                      labelRefs.current[t.id] = el;
                    }}
                    style={{ color: `var(--track-${t.id})`, display: 'none' }}
                  >
                    {t.title}
                  </span>
                ))}
              </div>
              <div className="cg-tracklabels" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((l) => (
                  <span
                    key={l}
                    className="cg-levellabel"
                    ref={(el) => {
                      levelRefs.current[l] = el;
                    }}
                    style={{ display: 'none' }}
                  >
                    레벨 {l}
                    {data?.levels.find((x) => x.level === l)?.name ? ` · ${data.levels.find((x) => x.level === l)!.name}` : ''}
                  </span>
                ))}
              </div>
              {hover && (
                <div
                  className="cg-hint"
                  style={{ left: Math.min(hover.x + 12, 9999), top: Math.max(hover.y - 28, 0), bottom: 'auto', color: 'var(--text)', border: '1px solid var(--border)', padding: '0.1rem 0.4rem' }}
                >
                  {hover.text}
                </div>
              )}
              {cyReady && !selected && <div className="cg-hint">노드를 누르면 상세가, 빈 곳을 누르면 선택이 해제됩니다.</div>}
            </div>

            <aside className={`cg-panel${selected ? '' : ' cg-panel-empty'}`} aria-live="polite" aria-label="개념 상세">
              {selected ? (
                <>
                  <button type="button" className="cg-mini cg-close" onClick={() => { setSelectedId(null); writeHash(null); }}>
                    선택 해제
                  </button>
                  <h2>{selected.title}</h2>
                  <p className="cg-en">{selected.titleEn}</p>
                  <div className="cg-badges">
                    <span className="cg-badge">레벨 {selected.level}</span>
                    {selected.tracks.map((tid, i) => {
                      const tr = data?.tracks.find((t) => t.id === tid);
                      return (
                        <span key={tid} className="cg-badge">
                          <span className="cg-swatch" style={{ color: `var(--track-${tid})`, background: `var(--track-${tid})` }} aria-hidden="true" />
                          {tr?.title ?? tid}
                          {i === 0 && selected.tracks.length > 1 ? ' (주)' : ''}
                        </span>
                      );
                    })}
                    <span className="cg-badge">{STATUS_LABEL[selected.status]}</span>
                    {doneIds.has(selected.id) && <span className="cg-badge">✓ 학습 완료</span>}
                  </div>
                  <p>{selected.summary}</p>
                  <h3>선수 개념</h3>
                  {renderList(preds.prereq.get(selected.id), '선수 개념이 없습니다.')}
                  <h3>다음 개념</h3>
                  {renderList(preds.next.get(selected.id), '이 개념을 선수로 하는 개념이 아직 없습니다.')}
                  {otherRels.length > 0 && (
                    <>
                      <h3>관련 개념</h3>
                      {renderList(
                        otherRels.map((e) => (e.source === selected.id ? e.target : e.source)),
                        '',
                      )}
                    </>
                  )}
                  <a className="cg-go" href={withBase(`/concepts/${selected.id}/`)}>
                    개념 페이지로 이동
                  </a>
                </>
              ) : (
                <p className="cg-empty">지도에서 개념을 선택하면 요약과 선수·다음 개념이 여기에 표시됩니다.</p>
              )}
            </aside>
          </div>
        </>
      )}

      {enabled && <Legend tracks={data?.tracks} />}
    </div>
  );
}

function Legend({ tracks: loaded }: { tracks?: { id: string; title: string }[] }) {
  const fallback = [
    ['math', '수학·수치해석'],
    ['quantum-basics', '양자역학 기초'],
    ['electronic-structure', '전자구조'],
    ['physical-chemistry', '물리화학'],
    ['organic', '계산 유기'],
    ['inorganic', '계산 무기'],
    ['simulation', '시뮬레이션'],
    ['solid-state', '고체·재료'],
    ['biomolecular', '생체분자'],
    ['data-ml', '데이터·ML'],
    ['practice', '실무'],
  ];
  const tracks = loaded ? loaded.map((t) => [t.id, t.title]) : fallback;
  return (
    <div className="cg-legend" role="group" aria-label="범례">
      <section aria-label="색">
        <h3>색 = 주 트랙</h3>
        {tracks.map(([id, name]) => (
          <span key={id} className="it">
            <span className="cg-swatch" style={{ color: `var(--track-${id})`, background: `var(--track-${id})` }} aria-hidden="true" />
            {name}
          </span>
        ))}
      </section>
      <section aria-label="크기와 테두리">
        <h3>크기·테두리 = 레벨</h3>
        {[1, 3, 5].map((l) => (
          <span key={l} className="it">
            <span className="cg-dot" style={{ width: nodeSize(l) * 0.7, height: nodeSize(l) * 0.7, borderWidth: nodeBorder(l) * 0.8 }} aria-hidden="true" />
            레벨 {l}
          </span>
        ))}
      </section>
      <section aria-label="상태">
        <h3>상태</h3>
        <span className="it">
          <span className="cg-dot" style={{ width: 16, height: 16, borderStyle: 'solid', background: 'var(--text-muted)' }} aria-hidden="true" />
          본문 있음 (실선·진한 채움)
        </span>
        <span className="it">
          <span className="cg-dot" style={{ width: 16, height: 16, borderStyle: 'dashed' }} aria-hidden="true" />
          초안 (파선)
        </span>
        <span className="it">
          <span className="cg-dot" style={{ width: 16, height: 16, borderStyle: 'dotted', opacity: 0.8 }} aria-hidden="true" />
          준비 중 (점선·옅은 채움)
        </span>
      </section>
      <section aria-label="내 진도">
        <h3>내 진도 (켰을 때)</h3>
        <span className="it">
          <span className="cg-dot" style={{ width: 16, height: 16, borderWidth: 4, borderColor: 'var(--text)', borderStyle: 'solid' }} aria-hidden="true" />
          ✓ 완료: 굵은 테두리와 체크 표시
        </span>
        <span className="it">
          <span className="cg-dot" style={{ width: 12, height: 12, outline: '3px solid var(--accent)', outlineOffset: 2 }} aria-hidden="true" />
          ▶ 지금 배울 수 있음: 바깥 고리와 삼각형 표시
        </span>
      </section>
      <section aria-label="간선">
        <h3>간선</h3>
        <span className="it">
          <span className="cg-line" aria-hidden="true" />
          선수 → 후행 (화살표 방향)
        </span>
        <span className="it">
          <span className="cg-line" style={{ borderTopColor: 'var(--accent)', borderTopWidth: 3 }} aria-hidden="true" />
          다리: 주 트랙이 다른 연결
        </span>
      </section>
    </div>
  );
}
