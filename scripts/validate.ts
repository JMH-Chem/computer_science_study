/**
 * Content graph validator. Run: `tsx scripts/validate.ts [--data <dir>]`
 *
 * Default layout (repo root):
 *   src/data/curriculum.yaml, src/content/concepts/*.mdx, src/content/paths/*.yaml
 * With `--data <dir>` (e.g. test fixtures):
 *   <dir>/curriculum.yaml, <dir>/concepts/*.mdx, <dir>/paths/*.yaml
 *
 * Errors -> listed, exit code 1. Warnings -> printed only.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  EMPTY_CURRICULUM,
  SUMMARY_MAX,
  conceptFrontmatterSchema,
  formatIssues,
  learningPathSchema,
  parseCurriculum,
  type Curriculum,
} from '../src/lib/curriculum';
import { buildGraph, isBridge, validateGraph, type EdgeType, type Graph, type MdxMeta } from '../src/lib/graph';

interface Layout {
  curriculum: string;
  concepts: string;
  paths: string;
}

function parseArgs(argv: string[]): Layout {
  const i = argv.indexOf('--data');
  if (i >= 0) {
    const dir = argv[i + 1];
    if (!dir) {
      console.error('사용법: tsx scripts/validate.ts [--data <dir>]');
      process.exit(2);
    }
    return { curriculum: join(dir, 'curriculum.yaml'), concepts: join(dir, 'concepts'), paths: join(dir, 'paths') };
  }
  return {
    curriculum: join('src', 'data', 'curriculum.yaml'),
    concepts: join('src', 'content', 'concepts'),
    paths: join('src', 'content', 'paths'),
  };
}

function listFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => join(dir, f));
}

/** Extract the leading `---` ... `---` block. Returns undefined if there is none. */
function extractFrontmatter(text: string): string | undefined {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  return m ? m[1] : undefined;
}

/** Is `a` a (transitive) prerequisite of `b`? */
function makeAncestorCheck(g: Graph): (a: string, b: string) => boolean {
  const preds = new Map<string, string[]>();
  for (const e of g.edges) {
    if (e.type !== 'prerequisite' || e.source === e.target) continue;
    (preds.get(e.target) ?? preds.set(e.target, []).get(e.target)!).push(e.source);
  }
  const cache = new Map<string, Set<string>>();
  const ancestors = (id: string): Set<string> => {
    let s = cache.get(id);
    if (s) return s;
    s = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      for (const p of preds.get(stack.pop()!) ?? []) {
        if (!s.has(p)) {
          s.add(p);
          stack.push(p);
        }
      }
    }
    cache.set(id, s);
    return s;
  };
  return (a, b) => ancestors(b).has(a);
}

function main(): number {
  const layout = parseArgs(process.argv.slice(2));
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. curriculum.yaml
  let curriculum: Curriculum = EMPTY_CURRICULUM;
  if (!existsSync(layout.curriculum)) {
    warnings.push(`curriculum.yaml 없음 — 건너뜀 (${layout.curriculum})`);
  } else {
    try {
      curriculum = parseCurriculum(readFileSync(layout.curriculum, 'utf8'));
    } catch (e) {
      errors.push(`${layout.curriculum}: ${(e as Error).message}`);
    }
  }

  // 2. Concept MDX frontmatter
  const mdx: MdxMeta[] = [];
  for (const file of listFiles(layout.concepts, '.mdx')) {
    const id = basename(file, '.mdx');
    const block = extractFrontmatter(readFileSync(file, 'utf8'));
    if (block === undefined) {
      errors.push(`${file}: frontmatter(--- 블록) 없음`);
      continue;
    }
    let raw: unknown;
    try {
      raw = parseYaml(block);
    } catch (e) {
      errors.push(`${file}: frontmatter YAML 구문 오류: ${(e as Error).message}`);
      continue;
    }
    const fm = (raw ?? {}) as Record<string, unknown>;
    const fileErrors: string[] = [];
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fileErrors.push(`파일명(id) '${id}'가 kebab-case 영문이 아님`);
    if (!Array.isArray(fm.references) || fm.references.length === 0) {
      fileErrors.push('references가 1개 이상 있어야 함');
    }
    if (typeof fm.summary === 'string' && Array.from(fm.summary).length > SUMMARY_MAX) {
      fileErrors.push(`summary가 ${SUMMARY_MAX}자 초과 (${Array.from(fm.summary).length}자)`);
    }
    const parsed = conceptFrontmatterSchema.safeParse(fm);
    if (!parsed.success) {
      // references / summary length are already reported above in plain words.
      const issues = parsed.error.issues.filter(
        (i) =>
          !(i.path[0] === 'references' && i.path.length === 1 && (i.code === 'too_small' || i.code === 'invalid_type')) &&
          !(i.path[0] === 'summary' && i.code === 'custom'),
      );
      fileErrors.push(...formatIssues({ issues }, 'frontmatter.'));
    }
    errors.push(...fileErrors.map((m) => `${file}: ${m}`));
    if (parsed.success) mdx.push({ id, ...parsed.data });
  }

  // 3. Graph
  const g = buildGraph(mdx, curriculum);
  const result = validateGraph(g);
  errors.push(...result.errors);
  warnings.push(...result.warnings);

  // 4. Learning paths
  const isAncestor = makeAncestorCheck(g);
  for (const file of listFiles(layout.paths, '.yaml')) {
    let raw: unknown;
    try {
      raw = parseYaml(readFileSync(file, 'utf8'));
    } catch (e) {
      errors.push(`${file}: YAML 구문 오류: ${(e as Error).message}`);
      continue;
    }
    const parsed = learningPathSchema.safeParse(raw ?? {});
    if (!parsed.success) {
      errors.push(...formatIssues(parsed.error, `${file}: `));
      continue;
    }
    const steps = parsed.data.steps;
    steps.forEach((s, i) => {
      if (!g.nodes.has(s)) errors.push(`${file}: steps[${i}] '${s}'는 없는 id`);
      if (steps.indexOf(s) !== i) errors.push(`${file}: steps[${i}] '${s}'가 중복됨`);
    });
    for (let i = 0; i < steps.length; i++) {
      for (let j = i + 1; j < steps.length; j++) {
        if (isAncestor(steps[j]!, steps[i]!)) {
          errors.push(`${file}: 순서 모순 — '${steps[j]}'(steps[${j}])는 '${steps[i]}'(steps[${i}])의 선수 개념인데 뒤에 옴`);
        }
      }
    }
  }

  // 5. Report
  for (const w of warnings) console.warn(`경고: ${w}`);
  for (const e of errors) console.error(`오류: ${e}`);

  const status = { published: 0, draft: 0, planned: 0 };
  for (const n of g.nodes.values()) status[n.status]++;
  const byType: Record<EdgeType, number> = { prerequisite: 0, related: 0, application: 0, contrast: 0 };
  let bridges = 0;
  for (const e of g.edges) {
    if (e.source === e.target || !g.nodes.has(e.source) || !g.nodes.has(e.target)) continue;
    byType[e.type]++;
    if (isBridge(g, e)) bridges++;
  }
  console.log(
    `요약: 노드 ${g.nodes.size}개 (published ${status.published} / draft ${status.draft} / planned ${status.planned}) · ` +
      `간선 prerequisite ${byType.prerequisite} / related ${byType.related} / application ${byType.application} / contrast ${byType.contrast} · ` +
      `다리 간선 ${bridges}개 · 오류 ${errors.length} · 경고 ${warnings.length}`,
  );
  return errors.length > 0 ? 1 : 0;
}

process.exit(main());
