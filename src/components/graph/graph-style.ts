/**
 * Shared graph helpers for ConceptGraph (full map) and LocalGraph (concept page).
 * Pure functions plus DOM reads that only run when called (never at module top level).
 */
import type { ConceptNode, EdgeType, Status } from '../../lib/graph';

export interface TrackInfo {
  id: string;
  code: string;
  title: string;
  titleEn: string;
  color: string;
}
export interface LevelInfo {
  level: number;
  name: string;
}
export interface ClientEdge {
  source: string;
  target: string;
  type: EdgeType;
  bridge: boolean;
}
export interface MapData {
  nodes: ConceptNode[];
  edges: ClientEdge[];
  tracks: TrackInfo[];
  levels: LevelInfo[];
}

/** Resolved (concrete) colours handed to cytoscape. */
export interface GraphTheme {
  tracks: Record<string, string>;
  levels: Record<number, string>;
  text: string;
  muted: string;
  border: string;
  bg: string;
  surface: string;
  accent: string;
  accentContrast: string;
}

export const STATUS_LABEL: Record<Status, string> = {
  published: '본문 있음',
  draft: '초안',
  planned: '준비 중',
};

export const EDGE_TYPE_LABEL: Record<EdgeType, string> = {
  prerequisite: '선수 관계',
  related: '관련',
  application: '응용',
  contrast: '대비',
};

/** Node diameter in px by level (map). */
export function nodeSize(level: number): number {
  return 16 + 5 * level;
}
/** Node border width in px by level (map). */
export function nodeBorder(level: number): number {
  return 1 + 0.6 * level;
}

/** Extract the custom property name from `var(--x)` (or `--x`); undefined for literal colours. */
export function cssVarName(expr: string | undefined): string | undefined {
  if (!expr) return undefined;
  const m = /^\s*var\(\s*(--[\w-]+)/.exec(expr);
  if (m) return m[1];
  return /^\s*--[\w-]+\s*$/.test(expr) ? expr.trim() : undefined;
}

function readVar(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = style.getPropertyValue(name).trim();
  return v || fallback;
}

/** Read every colour the graphs need from the current CSS variables. Browser only. */
export function readTheme(tracks: TrackInfo[]): GraphTheme {
  const s = getComputedStyle(document.documentElement);
  const t: Record<string, string> = {};
  for (const tr of tracks) {
    const name = cssVarName(tr.color) ?? `--track-${tr.id}`;
    t[tr.id] = readVar(s, name, readVar(s, '--accent', '#1a4fc4'));
  }
  const levels: Record<number, string> = {};
  for (let l = 1; l <= 5; l++) levels[l] = readVar(s, `--level-${l}`, '#888888');
  return {
    tracks: t,
    levels,
    text: readVar(s, '--text', '#1a1d23'),
    muted: readVar(s, '--text-muted', '#565e6b'),
    border: readVar(s, '--border', '#cfd5de'),
    bg: readVar(s, '--bg', '#ffffff'),
    surface: readVar(s, '--surface', '#f4f6f9'),
    accent: readVar(s, '--accent', '#1a4fc4'),
    accentContrast: readVar(s, '--accent-contrast', '#ffffff'),
  };
}

export function primaryTrack(n: Pick<ConceptNode, 'tracks'>): string {
  return n.tracks[0] ?? '';
}

export function trackColor(theme: GraphTheme, trackId: string): string {
  return theme.tracks[trackId] ?? theme.muted;
}

/** Case-insensitive substring match on Korean title, English title, aliases and id. */
export function matchRank(n: ConceptNode, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const title = n.title.toLowerCase();
  if (title.startsWith(q)) return 0;
  if (title.includes(q)) return 1;
  const en = n.titleEn.toLowerCase();
  if (en.startsWith(q)) return 2;
  if (en.includes(q) || n.aliases.some((a) => a.toLowerCase().includes(q)) || n.id.includes(q)) return 3;
  return -1;
}

/** Matching concepts, best match first, then level ascending, then id. */
export function searchNodes(nodes: ConceptNode[], query: string): ConceptNode[] {
  const out: { n: ConceptNode; r: number }[] = [];
  for (const n of nodes) {
    const r = matchRank(n, query);
    if (r >= 0) out.push({ n, r });
  }
  out.sort((a, b) => a.r - b.r || a.n.level - b.n.level || (a.n.id < b.n.id ? -1 : 1));
  return out.map((x) => x.n);
}

/** Initial fcose positions: tracks on a big circle, each track's nodes in a small spiral. */
export function initialPositions(nodes: ConceptNode[], trackIds: string[]): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const R = 1100;
  const golden = Math.PI * (3 - Math.sqrt(5));
  trackIds.forEach((tid, ti) => {
    const ang = (2 * Math.PI * ti) / Math.max(1, trackIds.length) - Math.PI / 2;
    const cx = R * Math.cos(ang);
    const cy = R * Math.sin(ang);
    const members = nodes.filter((n) => primaryTrack(n) === tid).sort((a, b) => a.level - b.level || (a.id < b.id ? -1 : 1));
    members.forEach((n, i) => {
      const r = 38 * Math.sqrt(i + 0.5);
      out.set(n.id, { x: cx + r * Math.cos(i * golden), y: cy + r * Math.sin(i * golden) });
    });
  });
  // Nodes whose track is unknown: park them at the origin spiral.
  let k = 0;
  for (const n of nodes) {
    if (!out.has(n.id)) {
      out.set(n.id, { x: 20 * k, y: 20 * k });
      k++;
    }
  }
  return out;
}

export interface GridLayout {
  positions: Map<string, { x: number; y: number }>;
  /** Model y of each track band's centre, and model x of each level column's left edge. */
  trackY: Record<string, number>;
  levelX: Record<number, number>;
}

/** Compact node diameter used in the level-order layout. */
export function compactSize(level: number): number {
  return 14 + 3 * level;
}

function gridFor(nodes: ConceptNode[], trackIds: string[], maxRows: number): GridLayout & { width: number; height: number } {
  const ROW = 26; // vertical pitch inside a cell
  const SUBCOL = 190; // horizontal pitch between sub-columns
  const BAND_GAP = 20;
  const COL_GAP = 50;
  const cell = new Map<string, ConceptNode[]>();
  for (const n of nodes) {
    const key = `${primaryTrack(n)}|${n.level}`;
    (cell.get(key) ?? cell.set(key, []).get(key)!).push(n);
  }
  for (const list of cell.values()) list.sort((a, b) => (a.id < b.id ? -1 : 1));
  const subcols: Record<number, number> = {};
  const rowsInBand: Record<string, number> = {};
  for (const [key, list] of cell) {
    const [tid, lv] = key.split('|');
    const l = Number(lv);
    subcols[l] = Math.max(subcols[l] ?? 1, Math.ceil(list.length / maxRows));
    rowsInBand[tid] = Math.max(rowsInBand[tid] ?? 1, Math.min(maxRows, list.length));
  }
  const colX: Record<number, number> = {};
  let x = 0;
  for (let l = 1; l <= 5; l++) {
    colX[l] = x;
    x += (subcols[l] ?? 1) * SUBCOL + COL_GAP;
  }
  const positions = new Map<string, { x: number; y: number }>();
  const trackY: Record<string, number> = {};
  let y = 0;
  for (const tid of trackIds) {
    const rows = rowsInBand[tid] ?? 1;
    trackY[tid] = y + ((rows - 1) * ROW) / 2;
    for (let l = 1; l <= 5; l++) {
      const list = cell.get(`${tid}|${l}`) ?? [];
      const nrows = Math.min(maxRows, list.length);
      const yOff = ((rows - nrows) * ROW) / 2;
      list.forEach((n, i) => {
        positions.set(n.id, { x: colX[l] + Math.floor(i / maxRows) * SUBCOL, y: y + yOff + (i % maxRows) * ROW });
      });
    }
    y += (rows - 1) * ROW + BAND_GAP + ROW;
  }
  return { positions, trackY, levelX: colX, width: x, height: y };
}

/**
 * "레벨 순서" preset layout: levels are x columns 1-5, tracks are y bands. The number of rows per cell
 * is chosen so the whole grid is close to the aspect ratio of the canvas.
 */
export function levelGridLayout(nodes: ConceptNode[], trackIds: string[], targetAspect = 1.7): GridLayout {
  let best: ReturnType<typeof gridFor> | undefined;
  let bestScore = Infinity;
  for (let rows = 2; rows <= 10; rows++) {
    const g = gridFor(nodes, trackIds, rows);
    const score = Math.abs(Math.log(g.width / g.height / targetAspect));
    if (score < bestScore) {
      bestScore = score;
      best = g;
    }
  }
  return best!;
}

/** Fill opacity by status. */
export function fillOpacity(status: Status): number {
  return status === 'published' ? 0.92 : status === 'draft' ? 0.55 : 0.4;
}
export function borderStyle(status: Status): 'solid' | 'dashed' | 'dotted' {
  return status === 'published' ? 'solid' : status === 'draft' ? 'dashed' : 'dotted';
}

/** Cytoscape stylesheet for the full map. */
export function mapStylesheet(theme: GraphTheme): any[] {
  const s: any[] = [
    {
      selector: 'node.concept',
      style: {
        width: 'data(size)',
        height: 'data(size)',
        'background-color': 'data(color)',
        'background-opacity': 'data(fill)',
        'border-color': 'data(color)',
        'border-width': 'data(bw)',
        'border-style': 'data(bstyle)',
        label: 'data(label)',
        color: theme.text,
        'font-size': 11,
        'font-family': 'inherit',
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 3,
        'text-wrap': 'wrap',
        'text-max-width': '84px',
        'text-outline-color': theme.bg,
        'text-outline-width': 3,
        'text-outline-opacity': 0.9,
        'min-zoomed-font-size': 9,
        'overlay-opacity': 0,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 0.9,
        'line-color': theme.muted,
        'target-arrow-color': theme.muted,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 0.7,
        'curve-style': 'bezier',
        opacity: 0.38,
        'overlay-opacity': 0,
      },
    },
    { selector: 'edge[?bridge]', style: { width: 1.3, 'line-color': theme.accent, 'target-arrow-color': theme.accent, opacity: 0.4 } },
    { selector: 'edge.lvl', style: { opacity: 0.2 } },
    { selector: 'edge.lvl[?bridge]', style: { opacity: 0.3 } },
    { selector: 'edge[type = "related"]', style: { 'line-style': 'dashed', 'target-arrow-shape': 'none' } },
    { selector: 'edge[type = "application"]', style: { 'line-style': 'dotted', 'target-arrow-shape': 'vee' } },
    { selector: 'edge[type = "contrast"]', style: { 'line-style': 'dashed', 'source-arrow-shape': 'tee', 'target-arrow-shape': 'tee' } },
    { selector: '.hidden', style: { display: 'none' } },
    { selector: '.faded', style: { opacity: 0.1, 'text-opacity': 0 } },
    { selector: 'edge.faded', style: { opacity: 0.04 } },
    {
      selector: 'node.focus',
      style: { 'min-zoomed-font-size': 0, 'z-index': 20, 'text-outline-width': 3.5 },
    },
    { selector: 'edge.focus', style: { opacity: 0.95, width: 2, 'line-color': theme.text, 'target-arrow-color': theme.text, 'z-index': 15 } },
    {
      selector: 'node.sel',
      style: { 'border-width': 5, 'border-style': 'solid', 'border-color': theme.text, 'font-weight': 'bold', 'font-size': 13, 'z-index': 30, 'background-opacity': 1 },
    },
    // Level-order layout: compact nodes with the label to the right.
    {
      selector: 'node.concept.rowlabel',
      style: {
        width: 'data(csize)',
        height: 'data(csize)',
        'border-width': 2,
        'text-valign': 'center',
        'text-halign': 'right',
        'text-margin-x': 5,
        'text-margin-y': 0,
        'text-max-width': '150px',
        'font-size': 11,
        'min-zoomed-font-size': 8,
      },
    },
    // Progress overlay (WP-204): completed = heavy dark border (plus a "✓" label prefix),
    // learnable now = outer ring (plus a "▶" label prefix). Shape and text, never colour alone.
    {
      selector: 'node.concept.done',
      style: { 'border-style': 'solid', 'border-width': 4.5, 'border-color': theme.text, 'background-opacity': 1, 'font-weight': 'bold' },
    },
    { selector: 'node.concept.done.sel', style: { 'border-width': 6 } },
    {
      selector: 'node.concept.ready',
      style: { 'outline-width': 3, 'outline-style': 'solid', 'outline-color': theme.accent, 'outline-offset': 3, 'font-weight': 'bold' },
    },
  ];
  return s;
}

/** Label with the progress overlay marker: "✓ " for completed, "▶ " for learnable now. */
export function progressLabel(title: string, state: 'done' | 'ready' | null): string {
  return state === 'done' ? `✓ ${title}` : state === 'ready' ? `▶ ${title}` : title;
}

/** Estimated box size of a wrapped label (cytoscape's `width: label` is deprecated). */
export function labelBox(label: string, fontSize: number, maxText = 120, pad = 18): { w: number; h: number } {
  let width = 0;
  for (const ch of label) width += (ch.charCodeAt(0) > 0x2e80 ? 1 : 0.58) * fontSize;
  const lines = Math.max(1, Math.ceil(width / maxText));
  return { w: Math.min(width, maxText) + pad, h: lines * fontSize * 1.3 + pad - 2 };
}

/** Cytoscape stylesheet for the concept-page local graph. */
export function localStylesheet(theme: GraphTheme): any[] {
  return [
    {
      selector: 'node',
      style: {
        shape: 'round-rectangle',
        width: 'data(w)',
        height: 'data(h)',
        label: 'data(label)',
        'text-wrap': 'wrap',
        'text-max-width': '120px',
        'text-valign': 'center',
        'text-halign': 'center',
        'font-size': 12,
        'font-family': 'inherit',
        color: theme.text,
        'background-color': 'data(color)',
        'background-opacity': 'data(fill)',
        'border-color': 'data(color)',
        'border-width': 2,
        'border-style': 'data(bstyle)',
        'overlay-opacity': 0,
      },
    },
    {
      selector: 'node.center',
      style: {
        'background-color': 'data(color)',
        'background-opacity': 1,
        'border-width': 4,
        'border-style': 'solid',
        'border-color': theme.text,
        color: theme.bg,
        'font-weight': 'bold',
        'font-size': 14,
        'z-index': 10,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.6,
        'line-color': theme.muted,
        'target-arrow-color': theme.muted,
        'target-arrow-shape': 'triangle',
        'curve-style': 'bezier',
        opacity: 0.8,
      },
    },
    { selector: 'edge[?bridge]', style: { 'line-color': theme.accent, 'target-arrow-color': theme.accent, width: 2.2 } },
    { selector: 'edge[type = "related"]', style: { 'line-style': 'dashed', 'target-arrow-shape': 'none' } },
    { selector: 'edge[type = "application"]', style: { 'line-style': 'dotted' } },
    { selector: 'edge[type = "contrast"]', style: { 'line-style': 'dashed', 'source-arrow-shape': 'tee', 'target-arrow-shape': 'tee' } },
  ];
}
