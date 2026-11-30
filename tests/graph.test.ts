import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCurriculum, type Curriculum, type CurriculumConcept } from '../src/lib/curriculum';
import {
  buildGraph,
  getApplications,
  getBridges,
  getContrasts,
  getLeadsTo,
  getLearningPath,
  getNeighborhood,
  getPrerequisites,
  getRelated,
  getUsedBy,
  isBridge,
  toClientJson,
  validateGraph,
  type Level,
  type MdxMeta,
} from '../src/lib/graph';

function concept(
  id: string,
  prerequisites: string[] = [],
  level: Level = 1,
  tracks: CurriculumConcept['tracks'] = ['math'],
): CurriculumConcept {
  return { id, title: `T-${id}`, titleEn: `E-${id}`, level, tracks, prerequisites, summary: `${id} 요약` };
}

function cur(concepts: CurriculumConcept[]): Curriculum {
  return { tracks: [], levels: [], concepts };
}

function mdx(id: string, extra: Partial<MdxMeta> = {}): MdxMeta {
  return {
    id,
    title: `M-${id}`,
    titleEn: `ME-${id}`,
    level: 1,
    tracks: ['math'],
    summary: 'MDX 요약',
    estimatedMinutes: 15,
    references: [{ text: 'ref' }],
    status: 'published',
    ...extra,
  };
}

const ids = (nodes: { id: string }[]) => nodes.map((n) => n.id);

describe('validateGraph errors', () => {
  it('detects a self reference in prerequisites', () => {
    const g = buildGraph([], cur([concept('a', ['a'])]));
    const { errors } = validateGraph(g);
    expect(errors.some((e) => e.includes('자기 참조') && e.includes("'a'") && e.includes('prerequisites'))).toBe(true);
  });

  it('detects a self reference in related', () => {
    const g = buildGraph([mdx('a', { related: ['a'] })], cur([]));
    expect(validateGraph(g).errors.some((e) => e.includes('자기 참조') && e.includes('related'))).toBe(true);
  });

  it('detects a 3-node prerequisite cycle and prints the path', () => {
    const g = buildGraph([], cur([concept('a', ['c']), concept('b', ['a']), concept('c', ['b'])]));
    const { errors } = validateGraph(g);
    expect(errors).toContain('prerequisite 순환: a → b → c → a');
  });

  it('reports a missing id with the concept and field', () => {
    const g = buildGraph([mdx('a', { applications: ['ghost'] })], cur([concept('b', ['nope'])]));
    const { errors } = validateGraph(g);
    expect(errors).toContain("없는 id 참조: 'a'의 applications에 있는 'ghost'");
    expect(errors).toContain("없는 id 참조: 'b'의 prerequisites에 있는 'nope'");
  });

  it('reports duplicate ids in curriculum and MDX', () => {
    const g = buildGraph([mdx('x'), mdx('x')], cur([concept('a'), concept('a')]));
    const { errors } = validateGraph(g);
    expect(errors.filter((e) => e.includes('중복 id'))).toHaveLength(2);
  });

  it('a valid graph has no errors', () => {
    const g = buildGraph([], cur([concept('a'), concept('b', ['a'])]));
    expect(validateGraph(g)).toEqual({ errors: [], warnings: [] });
  });
});

describe('validateGraph warnings', () => {
  it('warns when a prerequisite has a higher level', () => {
    const g = buildGraph([], cur([concept('hard', [], 3), concept('easy', ['hard'], 1)]));
    const { errors, warnings } = validateGraph(g);
    expect(errors).toEqual([]);
    expect(warnings.some((w) => w.includes('레벨 역전') && w.includes("'easy'") && w.includes("'hard'"))).toBe(true);
  });

  it('warns about isolated nodes only', () => {
    const g = buildGraph([], cur([concept('a'), concept('b', ['a']), concept('lonely')]));
    const { warnings } = validateGraph(g);
    expect(warnings).toEqual(["고립 노드: 'lonely'에 연결된 간선이 없음"]);
  });

  it('does not warn about one-sided related/contrasts and deduplicates them', () => {
    const g = buildGraph(
      [mdx('a', { related: ['b'], contrasts: ['b'] }), mdx('b', { related: ['a'] })],
      cur([]),
    );
    expect(validateGraph(g)).toEqual({ errors: [], warnings: [] });
    expect(g.edges.filter((e) => e.type === 'related')).toHaveLength(1);
    expect(ids(getRelated(g, 'a'))).toEqual(['b']);
    expect(ids(getRelated(g, 'b'))).toEqual(['a']);
    expect(ids(getContrasts(g, 'b'))).toEqual(['a']);
  });
});

describe('buildGraph merge', () => {
  it('MDX overrides curriculum fields, status and prerequisites', () => {
    const g = buildGraph(
      [mdx('b', { level: 2, status: 'draft', prerequisites: ['c'], estimatedMinutes: 30 })],
      cur([concept('a'), concept('b', ['a']), concept('c')]),
    );
    const b = g.nodes.get('b')!;
    expect(b.title).toBe('M-b');
    expect(b.level).toBe(2);
    expect(b.status).toBe('draft');
    expect(b.estimatedMinutes).toBe(30);
    expect(ids(getPrerequisites(g, 'b'))).toEqual(['c']);
  });

  it('curriculum-only concepts are planned', () => {
    const g = buildGraph([mdx('a')], cur([concept('a'), concept('b', ['a'])]));
    expect(g.nodes.get('a')!.status).toBe('published');
    expect(g.nodes.get('b')!.status).toBe('planned');
    expect(g.nodes.get('b')!.aliases).toEqual([]);
    expect(g.nodes.get('b')!.estimatedMinutes).toBeUndefined();
  });
});

describe('queries', () => {
  // Diamond: base -> left, base -> right, left -> top, right -> top; plus an extra root.
  const diamond = buildGraph(
    [],
    cur([
      concept('top', ['right', 'left'], 3),
      concept('left', ['base'], 2),
      concept('right', ['base'], 1),
      concept('base', [], 1),
      concept('aux', [], 1),
      concept('mid', ['aux'], 2),
    ]),
  );

  it('learning path is a deterministic topological order ending with id', () => {
    const g = buildGraph([], cur([concept('z'), concept('y'), concept('m', [], 2), concept('goal', ['z', 'y', 'm'], 3)]));
    expect(getLearningPath(g, 'goal')).toEqual(['y', 'z', 'm', 'goal']);
    // Same result regardless of input order.
    const g2 = buildGraph([], cur([concept('goal', ['m', 'y', 'z'], 3), concept('m', [], 2), concept('y'), concept('z')]));
    expect(getLearningPath(g2, 'goal')).toEqual(getLearningPath(g, 'goal'));
  });

  it('diamond dependencies appear once, prerequisites first', () => {
    const path = getLearningPath(diamond, 'top');
    expect(path).toEqual(['base', 'right', 'left', 'top']);
    expect(new Set(path).size).toBe(path.length);
    expect(getLearningPath(diamond, 'base')).toEqual(['base']);
    expect(getLearningPath(diamond, 'missing')).toEqual([]);
  });

  it('getPrerequisites / getLeadsTo are direct only', () => {
    expect(ids(getPrerequisites(diamond, 'top'))).toEqual(['right', 'left']);
    expect(ids(getLeadsTo(diamond, 'base'))).toEqual(['right', 'left']);
    expect(ids(getLeadsTo(diamond, 'top'))).toEqual([]);
  });

  it('getApplications / getUsedBy are reverses of each other', () => {
    const g = buildGraph([mdx('dft', { applications: ['catalysis', 'materials'] })], cur([concept('catalysis'), concept('materials')]));
    expect(ids(getApplications(g, 'dft'))).toEqual(['catalysis', 'materials']);
    expect(ids(getUsedBy(g, 'catalysis'))).toEqual(['dft']);
    expect(ids(getUsedBy(g, 'dft'))).toEqual([]);
  });

  it('isBridge compares primary tracks (tracks[0]) and getBridges returns the other ends', () => {
    const g = buildGraph(
      [],
      cur([
        concept('la', [], 1, ['math']),
        concept('qm', ['la'], 2, ['quantum-basics', 'math']),
        concept('calc', ['la'], 2, ['math', 'quantum-basics']),
      ]),
    );
    const edge = (s: string, t: string) => g.edges.find((e) => e.source === s && e.target === t)!;
    expect(isBridge(g, edge('la', 'qm'))).toBe(true);
    expect(isBridge(g, edge('la', 'calc'))).toBe(false);
    expect(ids(getBridges(g, 'la'))).toEqual(['qm']);
    expect(ids(getBridges(g, 'qm'))).toEqual(['la']);
    expect(isBridge(g, { source: 'la', target: 'ghost', type: 'related' })).toBe(false);
  });

  it('getNeighborhood 1 hop ignores direction', () => {
    const n = getNeighborhood(diamond, 'left', 1);
    expect([...n.nodes.keys()].sort()).toEqual(['base', 'left', 'top']);
    expect(n.edges).toHaveLength(2);
    expect(n.edges.every((e) => n.nodes.has(e.source) && n.nodes.has(e.target))).toBe(true);
  });

  it('getNeighborhood 2 hops includes edges among the included nodes', () => {
    const n = getNeighborhood(diamond, 'left', 2);
    expect([...n.nodes.keys()].sort()).toEqual(['base', 'left', 'right', 'top']);
    expect(n.edges).toHaveLength(4);
    expect(getNeighborhood(diamond, 'left', 0).nodes.size).toBe(1);
    expect(getNeighborhood(diamond, 'ghost', 2).nodes.size).toBe(0);
  });

  it('toClientJson is JSON-serializable and drops dangling edges', () => {
    const g = buildGraph([mdx('a', { related: ['ghost'], aliases: ['A'] })], cur([concept('b', ['a'], 2)]));
    const json = toClientJson(g);
    const round = JSON.parse(JSON.stringify(json));
    expect(round).toEqual(json);
    expect(json.nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(json.edges).toEqual([{ source: 'a', target: 'b', type: 'prerequisite' }]);
    expect(Array.isArray(json.nodes)).toBe(true);
  });
});

describe('parseCurriculum', () => {
  const track = "{ id: math, code: A, title: 수학, titleEn: Mathematics, color: '#000', description: d }";

  it('parses a valid document', () => {
    const c = parseCurriculum(
      `tracks:\n  - ${track}\nlevels:\n  - { level: 1, name: 입문, audience: a, outcome: o }\nconcepts:\n  - { id: linear-algebra, title: 선형대수, titleEn: Linear Algebra, level: 1, tracks: [math], summary: s }\n`,
    );
    expect(c.tracks[0]!.id).toBe('math');
    expect(c.concepts[0]!.prerequisites).toEqual([]);
  });

  it('rejects an unknown track id', () => {
    expect(() =>
      parseCurriculum(`concepts:\n  - { id: x, title: t, titleEn: t, level: 1, tracks: [chemistry], summary: s }\n`),
    ).toThrow(/concepts\.0\.tracks\.0/);
    expect(() =>
      parseCurriculum(`tracks:\n  - { id: biology, code: Z, title: t, titleEn: t, color: c, description: d }\n`),
    ).toThrow(/스키마 오류/);
  });

  it('rejects a track code that does not match §2-1 and an out-of-range level', () => {
    expect(() =>
      parseCurriculum(`tracks:\n  - { id: math, code: B, title: t, titleEn: t, color: c, description: d }\n`),
    ).toThrow(/code/);
    expect(() =>
      parseCurriculum(`concepts:\n  - { id: x, title: t, titleEn: t, level: 6, tracks: [math], summary: s }\n`),
    ).toThrow();
  });

  it('accepts an empty document as an empty curriculum', () => {
    expect(parseCurriculum('')).toEqual({ tracks: [], levels: [], concepts: [] });
  });
});

describe('scripts/validate.ts on fixtures', () => {
  const run = (dir: string) => {
    try {
      const out = execFileSync('npx', ['tsx', 'scripts/validate.ts', '--data', `tests/fixtures/graph/${dir}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { code: 0, out };
    } catch (e) {
      const err = e as { status: number; stdout: string; stderr: string };
      return { code: err.status, out: err.stdout + err.stderr };
    }
  };

  it('fixture files exist', () => {
    expect(readFileSync('tests/fixtures/graph/cycle/curriculum.yaml', 'utf8')).toContain('alpha');
  });

  it('cycle fixture prints the cycle path and exits 1', () => {
    const r = run('cycle');
    expect(r.code).toBe(1);
    expect(r.out).toContain('alpha → beta → gamma → alpha');
  }, 30000);

  it('valid fixture exits 0 with a summary line', () => {
    const r = run('valid');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/노드 3개 \(published 0 \/ draft 1 \/ planned 2\)/);
  }, 30000);

  it('path order contradicting prerequisites is an error', () => {
    const r = run('bad-path');
    expect(r.code).toBe(1);
    expect(r.out).toContain('순서 모순');
    expect(r.out).toContain("'no-such-concept'는 없는 id");
  }, 30000);
});
