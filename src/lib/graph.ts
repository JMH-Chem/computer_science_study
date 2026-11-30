/**
 * Concept graph: builds one graph from MDX frontmatter + curriculum.yaml and queries/validates it.
 *
 * Pure module: no file system, no Astro APIs. Safe to import from the browser.
 * Contract: docs/work-orders.md §2-4.
 */
import type { Curriculum } from './curriculum';

export type Status = 'published' | 'draft' | 'planned';
export type EdgeType = 'prerequisite' | 'related' | 'application' | 'contrast';
export type Level = 1 | 2 | 3 | 4 | 5;

export interface ConceptNode {
  id: string;
  title: string;
  titleEn: string;
  aliases: string[];
  level: Level;
  tracks: string[];
  summary: string;
  status: Status;
  estimatedMinutes?: number;
}

/**
 * prerequisite: source = the prerequisite concept, target = the concept that requires it.
 * related / application / contrast: source = the declaring concept, target = the referenced concept.
 * related and contrast are undirected (deduplicated by unordered pair); application is directed
 * (target is an application of source).
 */
export interface Edge {
  source: string;
  target: string;
  type: EdgeType;
}

export interface Graph {
  nodes: Map<string, ConceptNode>;
  edges: Edge[];
}

/** Concept frontmatter (§2-2). Fields with schema defaults are optional here. */
export interface ConceptFrontmatter {
  title: string;
  titleEn: string;
  aliases?: string[];
  level: Level;
  tracks: string[];
  summary: string;
  prerequisites?: string[];
  related?: string[];
  applications?: string[];
  contrasts?: string[];
  estimatedMinutes?: number;
  references?: { text: string; url?: string }[];
  status: 'published' | 'draft';
  reviewed?: boolean;
}

/** One MDX concept: its id (file name without extension) plus its frontmatter. */
export type MdxMeta = { id: string } & ConceptFrontmatter;

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}

/** Issues detected while building (e.g. duplicate ids), consumed by validateGraph. */
const buildIssues = new WeakMap<Graph, string[]>();

const FIELD_OF: Record<EdgeType, string> = {
  prerequisite: 'prerequisites',
  related: 'related',
  application: 'applications',
  contrast: 'contrasts',
};

/** Deterministic node order: level ascending, then id (lexicographic). */
function compareNodes(a: ConceptNode, b: ConceptNode): number {
  if (a.level !== b.level) return a.level - b.level;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function sortedNodes(g: Graph, ids: Iterable<string>): ConceptNode[] {
  const out: ConceptNode[] = [];
  for (const id of new Set(ids)) {
    const n = g.nodes.get(id);
    if (n) out.push(n);
  }
  return out.sort(compareNodes);
}

function edgeKey(e: Edge): string {
  if (e.type === 'related' || e.type === 'contrast') {
    const [a, b] = e.source < e.target ? [e.source, e.target] : [e.target, e.source];
    return `${e.type}|${a}|${b}`;
  }
  return `${e.type}|${e.source}|${e.target}`;
}

/** Edges whose two ends exist and differ (the edges that queries walk on). */
function validEdges(g: Graph): Edge[] {
  return g.edges.filter((e) => e.source !== e.target && g.nodes.has(e.source) && g.nodes.has(e.target));
}

export function buildGraph(mdx: MdxMeta[], curriculum: Curriculum): Graph {
  const nodes = new Map<string, ConceptNode>();
  const declared = new Map<string, { prerequisites: string[]; related: string[]; applications: string[]; contrasts: string[] }>();
  const issues: string[] = [];

  const seenCurriculum = new Set<string>();
  for (const c of curriculum.concepts) {
    if (seenCurriculum.has(c.id)) {
      issues.push(`중복 id: '${c.id}'가 curriculum.yaml에 두 번 이상 있음`);
      continue;
    }
    seenCurriculum.add(c.id);
    nodes.set(c.id, {
      id: c.id,
      title: c.title,
      titleEn: c.titleEn,
      aliases: [],
      level: c.level,
      tracks: [...c.tracks],
      summary: c.summary,
      status: 'planned',
    });
    declared.set(c.id, { prerequisites: [...(c.prerequisites ?? [])], related: [], applications: [], contrasts: [] });
  }

  const seenMdx = new Set<string>();
  for (const m of mdx) {
    if (seenMdx.has(m.id)) {
      issues.push(`중복 id: '${m.id}' MDX가 두 번 이상 있음`);
      continue;
    }
    seenMdx.add(m.id);
    const node: ConceptNode = {
      id: m.id,
      title: m.title,
      titleEn: m.titleEn,
      aliases: [...(m.aliases ?? [])],
      level: m.level,
      tracks: [...m.tracks],
      summary: m.summary,
      status: m.status,
    };
    if (m.estimatedMinutes !== undefined) node.estimatedMinutes = m.estimatedMinutes;
    // MDX wins over curriculum.yaml for every field, including relations.
    nodes.set(m.id, node);
    declared.set(m.id, {
      prerequisites: [...(m.prerequisites ?? [])],
      related: [...(m.related ?? [])],
      applications: [...(m.applications ?? [])],
      contrasts: [...(m.contrasts ?? [])],
    });
  }

  const edges: Edge[] = [];
  const seenEdges = new Set<string>();
  const push = (e: Edge) => {
    const k = edgeKey(e);
    if (seenEdges.has(k)) return;
    seenEdges.add(k);
    edges.push(e);
  };
  for (const [id, d] of declared) {
    for (const p of d.prerequisites) push({ source: p, target: id, type: 'prerequisite' });
    for (const r of d.related) push({ source: id, target: r, type: 'related' });
    for (const a of d.applications) push({ source: id, target: a, type: 'application' });
    for (const c of d.contrasts) push({ source: id, target: c, type: 'contrast' });
  }

  const g: Graph = { nodes, edges };
  buildIssues.set(g, issues);
  return g;
}

/** Find prerequisite cycles (excluding self loops). Each cycle is returned as a closed path [a, b, c, a]. */
function findPrerequisiteCycles(g: Graph): string[][] {
  const adj = new Map<string, string[]>();
  for (const id of g.nodes.keys()) adj.set(id, []);
  for (const e of validEdges(g)) {
    if (e.type === 'prerequisite') adj.get(e.source)!.push(e.target);
  }
  for (const list of adj.values()) list.sort();
  const ids = [...g.nodes.keys()].sort();

  // Tarjan's SCC (iterative).
  let index = 0;
  const idx = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];
  for (const root of ids) {
    if (idx.has(root)) continue;
    const work: { v: string; i: number }[] = [{ v: root, i: 0 }];
    idx.set(root, index);
    low.set(root, index);
    index++;
    stack.push(root);
    onStack.add(root);
    while (work.length > 0) {
      const frame = work[work.length - 1]!;
      const succ = adj.get(frame.v)!;
      if (frame.i < succ.length) {
        const w = succ[frame.i++]!;
        if (!idx.has(w)) {
          idx.set(w, index);
          low.set(w, index);
          index++;
          stack.push(w);
          onStack.add(w);
          work.push({ v: w, i: 0 });
        } else if (onStack.has(w)) {
          low.set(frame.v, Math.min(low.get(frame.v)!, idx.get(w)!));
        }
      } else {
        work.pop();
        if (work.length > 0) {
          const parent = work[work.length - 1]!.v;
          low.set(parent, Math.min(low.get(parent)!, low.get(frame.v)!));
        }
        if (low.get(frame.v) === idx.get(frame.v)) {
          const comp: string[] = [];
          let w: string;
          do {
            w = stack.pop()!;
            onStack.delete(w);
            comp.push(w);
          } while (w !== frame.v);
          if (comp.length > 1) sccs.push(comp.sort());
        }
      }
    }
  }

  // For each SCC, extract one concrete cycle starting at its smallest id (BFS shortest path back).
  const cycles: string[][] = [];
  for (const comp of sccs) {
    const inComp = new Set(comp);
    const start = comp[0]!;
    const prev = new Map<string, string>();
    const queue = [start];
    let closing: string | undefined;
    outer: while (queue.length > 0) {
      const v = queue.shift()!;
      for (const w of adj.get(v)!) {
        if (!inComp.has(w)) continue;
        if (w === start) {
          closing = v;
          break outer;
        }
        if (!prev.has(w)) {
          prev.set(w, v);
          queue.push(w);
        }
      }
    }
    if (closing === undefined) continue; // unreachable for a real SCC
    const path = [closing];
    while (path[0] !== start) path.unshift(prev.get(path[0]!)!);
    path.push(start);
    cycles.push(path);
  }
  return cycles.sort((a, b) => (a.join() < b.join() ? -1 : 1));
}

export function validateGraph(g: Graph): ValidationResult {
  const errors: string[] = [...(buildIssues.get(g) ?? [])];
  const warnings: string[] = [];

  // Missing ids and self references.
  for (const e of g.edges) {
    const field = FIELD_OF[e.type];
    // The declaring concept: target for prerequisite edges, source otherwise.
    const [owner, ref] = e.type === 'prerequisite' ? [e.target, e.source] : [e.source, e.target];
    if (owner === ref) {
      errors.push(`자기 참조: '${owner}'의 ${field}에 자기 자신이 있음`);
      continue;
    }
    if (!g.nodes.has(ref)) errors.push(`없는 id 참조: '${owner}'의 ${field}에 있는 '${ref}'`);
  }

  for (const cycle of findPrerequisiteCycles(g)) {
    errors.push(`prerequisite 순환: ${cycle.join(' → ')}`);
  }

  // Level inversion: a prerequisite at a higher level than the concept requiring it.
  for (const e of validEdges(g)) {
    if (e.type !== 'prerequisite') continue;
    const pre = g.nodes.get(e.source)!;
    const self = g.nodes.get(e.target)!;
    if (pre.level > self.level) {
      warnings.push(`레벨 역전: '${self.id}'(L${self.level})의 선수 개념 '${pre.id}'가 L${pre.level}`);
    }
  }

  // Isolated nodes: no edge (of any type) to another existing node.
  const touched = new Set<string>();
  for (const e of validEdges(g)) {
    touched.add(e.source);
    touched.add(e.target);
  }
  for (const id of [...g.nodes.keys()].sort()) {
    if (!touched.has(id)) warnings.push(`고립 노드: '${id}'에 연결된 간선이 없음`);
  }

  return { errors, warnings };
}

/** Direct prerequisites of id. */
export function getPrerequisites(g: Graph, id: string): ConceptNode[] {
  return sortedNodes(
    g,
    validEdges(g).filter((e) => e.type === 'prerequisite' && e.target === id).map((e) => e.source),
  );
}

/** Concepts that list id as a direct prerequisite. */
export function getLeadsTo(g: Graph, id: string): ConceptNode[] {
  return sortedNodes(
    g,
    validEdges(g).filter((e) => e.type === 'prerequisite' && e.source === id).map((e) => e.target),
  );
}

function undirectedNeighbors(g: Graph, id: string, type: EdgeType): ConceptNode[] {
  const out: string[] = [];
  for (const e of validEdges(g)) {
    if (e.type !== type) continue;
    if (e.source === id) out.push(e.target);
    else if (e.target === id) out.push(e.source);
  }
  return sortedNodes(g, out);
}

/** Related concepts (undirected: declared on either side). */
export function getRelated(g: Graph, id: string): ConceptNode[] {
  return undirectedNeighbors(g, id, 'related');
}

/** Contrasting concepts (undirected: declared on either side). */
export function getContrasts(g: Graph, id: string): ConceptNode[] {
  return undirectedNeighbors(g, id, 'contrast');
}

/** Concepts listed in id's `applications`. */
export function getApplications(g: Graph, id: string): ConceptNode[] {
  return sortedNodes(
    g,
    validEdges(g).filter((e) => e.type === 'application' && e.source === id).map((e) => e.target),
  );
}

/** Reverse of applications: concepts that list id in their `applications`. */
export function getUsedBy(g: Graph, id: string): ConceptNode[] {
  return sortedNodes(
    g,
    validEdges(g).filter((e) => e.type === 'application' && e.target === id).map((e) => e.source),
  );
}

/** The other ends of bridge edges (different primary tracks) touching id. */
export function getBridges(g: Graph, id: string): ConceptNode[] {
  const out: string[] = [];
  for (const e of validEdges(g)) {
    if (!isBridge(g, e)) continue;
    if (e.source === id) out.push(e.target);
    else if (e.target === id) out.push(e.source);
  }
  return sortedNodes(g, out);
}

/**
 * Topological order of id's prerequisite closure; the last element is id.
 * Ties are broken by level ascending, then id. Returns [] if id is unknown.
 * If the closure contains a cycle (invalid graph), the remaining nodes are appended in tie-break order.
 */
export function getLearningPath(g: Graph, id: string): string[] {
  if (!g.nodes.has(id)) return [];
  const preds = new Map<string, string[]>();
  for (const e of validEdges(g)) {
    if (e.type !== 'prerequisite') continue;
    const list = preds.get(e.target);
    if (list) list.push(e.source);
    else preds.set(e.target, [e.source]);
  }

  const closure = new Set<string>([id]);
  const stack = [id];
  while (stack.length > 0) {
    for (const p of preds.get(stack.pop()!) ?? []) {
      if (!closure.has(p)) {
        closure.add(p);
        stack.push(p);
      }
    }
  }

  const indeg = new Map<string, number>();
  const succ = new Map<string, string[]>();
  for (const v of closure) {
    indeg.set(v, 0);
    succ.set(v, []);
  }
  for (const v of closure) {
    for (const p of preds.get(v) ?? []) {
      if (!closure.has(p)) continue;
      indeg.set(v, indeg.get(v)! + 1);
      succ.get(p)!.push(v);
    }
  }

  const byPriority = (a: string, b: string) => compareNodes(g.nodes.get(a)!, g.nodes.get(b)!);
  const ready = [...closure].filter((v) => indeg.get(v) === 0 && v !== id).sort(byPriority);
  const order: string[] = [];
  const done = new Set<string>();
  while (ready.length > 0) {
    const v = ready.shift()!;
    order.push(v);
    done.add(v);
    for (const w of succ.get(v)!) {
      indeg.set(w, indeg.get(w)! - 1);
      if (indeg.get(w) === 0 && w !== id) {
        ready.push(w);
        ready.sort(byPriority);
      }
    }
  }
  // Cycle fallback: append anything left (except id) deterministically.
  const rest = [...closure].filter((v) => !done.has(v) && v !== id).sort(byPriority);
  return [...order, ...rest, id];
}

/** Nodes within `hops` of id (ignoring edge direction) and the edges among them. */
export function getNeighborhood(g: Graph, id: string, hops: number): Graph {
  const nodes = new Map<string, ConceptNode>();
  const start = g.nodes.get(id);
  if (!start) return { nodes, edges: [] };
  const edges = validEdges(g);
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    (adj.get(e.source) ?? adj.set(e.source, []).get(e.source)!).push(e.target);
    (adj.get(e.target) ?? adj.set(e.target, []).get(e.target)!).push(e.source);
  }
  const dist = new Map<string, number>([[id, 0]]);
  const queue = [id];
  while (queue.length > 0) {
    const v = queue.shift()!;
    const d = dist.get(v)!;
    if (d >= hops) continue;
    for (const w of adj.get(v) ?? []) {
      if (!dist.has(w)) {
        dist.set(w, d + 1);
        queue.push(w);
      }
    }
  }
  for (const n of sortedNodes(g, dist.keys())) nodes.set(n.id, n);
  return { nodes, edges: edges.filter((e) => nodes.has(e.source) && nodes.has(e.target)) };
}

/** True when the two ends' primary tracks (tracks[0]) differ. False if either end is unknown. */
export function isBridge(g: Graph, e: Edge): boolean {
  const a = g.nodes.get(e.source);
  const b = g.nodes.get(e.target);
  if (!a || !b) return false;
  return a.tracks[0] !== b.tracks[0];
}

/** Plain JSON-serializable form. Nodes sorted by level then id; dangling/self edges dropped. */
export function toClientJson(g: Graph): { nodes: ConceptNode[]; edges: Edge[] } {
  const nodes = [...g.nodes.values()].sort(compareNodes).map((n) => {
    const out: ConceptNode = {
      id: n.id,
      title: n.title,
      titleEn: n.titleEn,
      aliases: [...n.aliases],
      level: n.level,
      tracks: [...n.tracks],
      summary: n.summary,
      status: n.status,
    };
    if (n.estimatedMinutes !== undefined) out.estimatedMinutes = n.estimatedMinutes;
    return out;
  });
  const edges = validEdges(g).map((e) => ({ source: e.source, target: e.target, type: e.type }));
  return { nodes, edges };
}
