/**
 * Build-time concept index (Node only; never import from client code).
 *
 * Merges curriculum.yaml and the concept MDX frontmatter into `Map<id, ConceptIndexEntry>`:
 * MDX wins (including status); a curriculum entry without MDX is `planned` (§2-3).
 * Layout matches `scripts/validate.ts --data`: <dir>/curriculum.yaml and <dir>/concepts/*.mdx.
 * The default dir is `src/data` for the curriculum and `src/content` for the MDX files
 * (i.e. `src/data/curriculum.yaml`, `src/content/concepts/*.mdx`), relative to the process cwd.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { parseCurriculum } from './curriculum';

export type ConceptStatus = 'published' | 'draft' | 'planned';

export interface ConceptIndexEntry {
  title: string;
  titleEn: string;
  level: 1 | 2 | 3 | 4 | 5;
  summary: string;
  status: ConceptStatus;
  tracks: string[];
}

export type ConceptIndex = Map<string, ConceptIndexEntry>;

export interface LoadConceptIndexOptions {
  /** Data directory: `<dir>/curriculum.yaml`, `<dir>/concepts/*.mdx`. Default: the repo layout. */
  dataDir?: string;
}

interface Layout {
  curriculum: string;
  concepts: string;
}

function layoutOf(dataDir?: string): Layout {
  if (dataDir) return { curriculum: join(dataDir, 'curriculum.yaml'), concepts: join(dataDir, 'concepts') };
  return { curriculum: join('src', 'data', 'curriculum.yaml'), concepts: join('src', 'content', 'concepts') };
}

function mtime(path: string): number {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
}

function listMdx(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .sort()
    .map((f) => join(dir, f));
}

function frontmatterOf(text: string): unknown {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return undefined;
  try {
    return parseYaml(m[1]);
  } catch {
    return undefined;
  }
}

const isLevel = (v: unknown): v is 1 | 2 | 3 | 4 | 5 => v === 1 || v === 2 || v === 3 || v === 4 || v === 5;
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

function build(layout: Layout, files: string[]): ConceptIndex {
  const index: ConceptIndex = new Map();
  if (existsSync(layout.curriculum)) {
    const cur = parseCurriculum(readFileSync(layout.curriculum, 'utf8'));
    for (const c of cur.concepts) {
      index.set(c.id, {
        title: c.title,
        titleEn: c.titleEn,
        level: c.level,
        summary: c.summary,
        status: 'planned',
        tracks: [...c.tracks],
      });
    }
  }
  for (const file of files) {
    const id = file.replace(/^.*[\\/]/, '').replace(/\.mdx$/, '');
    const fm = frontmatterOf(readFileSync(file, 'utf8'));
    if (!fm || typeof fm !== 'object') continue; // validate.ts reports malformed frontmatter
    const f = fm as Record<string, unknown>;
    const prev = index.get(id);
    const level = isLevel(f.level) ? f.level : prev?.level;
    const title = str(f.title) ?? prev?.title;
    if (!title || !level) continue;
    index.set(id, {
      title,
      titleEn: str(f.titleEn) ?? prev?.titleEn ?? '',
      level,
      summary: str(f.summary) ?? prev?.summary ?? '',
      status: f.status === 'published' ? 'published' : 'draft',
      tracks: Array.isArray(f.tracks) ? f.tracks.filter((t): t is string => typeof t === 'string') : (prev?.tracks ?? []),
    });
  }
  return index;
}

const cache = new Map<string, { signature: string; index: ConceptIndex }>();

/**
 * Synchronously load the concept index. The result is cached per data dir and rebuilt when
 * the mtime of curriculum.yaml or of any concept MDX (or the file list) changes.
 */
export function loadConceptIndexSync(opts: LoadConceptIndexOptions = {}): ConceptIndex {
  const layout = layoutOf(opts.dataDir);
  const files = listMdx(layout.concepts);
  const signature = [mtime(layout.curriculum), ...files.map((f) => `${f}@${mtime(f)}`)].join('|');
  const key = `${layout.curriculum}\0${layout.concepts}`;
  const hit = cache.get(key);
  if (hit && hit.signature === signature) return hit.index;
  const index = build(layout, files);
  cache.set(key, { signature, index });
  return index;
}
