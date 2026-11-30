/**
 * remark plugin: `[[id]]` / `[[id|표시 문구]]` -> concept link (§2-5).
 *
 * Output: <a class="concept-link" data-concept data-status data-level href="<base>/concepts/<id>/">.
 * Not converted inside code, inlineCode, math, inlineMath, links, or MDX/HTML raw nodes.
 * Unknown ids fail the build with `<file>:<line>:<col>`.
 *
 * Node only (reads the concept index via fs). Register in astro.config.mjs `unified({ remarkPlugins })`.
 */
import { joinBase } from '../lib/paths';
import { loadConceptIndexSync, type ConceptIndex } from '../lib/concept-index';

export interface RemarkConceptLinksOptions {
  /** Concept index; default: loaded (and mtime-cached) from `dataDir`. */
  index?: ConceptIndex;
  /** Site base path. Default: BASE_PATH env, then '/computer_science_study'. */
  base?: string;
  /** Data directory (`<dir>/curriculum.yaml`, `<dir>/concepts/*.mdx`). Default: repo layout. */
  dataDir?: string;
}

interface Point {
  line: number;
  column: number;
}
interface MdNode {
  type: string;
  value?: string;
  name?: string | null;
  children?: MdNode[];
  position?: { start: Point; end: Point };
  [key: string]: unknown;
}
interface VFileLike {
  path?: string;
  history?: string[];
  fail(reason: string, place?: unknown, origin?: string): never;
}

/** Node types whose contents are never scanned. */
const SKIP_TYPES = new Set([
  'code',
  'inlineCode',
  'math',
  'inlineMath',
  'link',
  'linkReference',
  'definition',
  'html',
  'yaml',
  'toml',
  'mdxjsEsm',
  'mdxFlowExpression',
  'mdxTextExpression',
]);

const WIKILINK = /\[\[([^[\]|]*)(?:\|([^[\]]*))?\]\]/g;

function resolveBase(base?: string): string {
  return base ?? (process.env.BASE_PATH || '/computer_science_study');
}

/** Line/column of `offset` characters into a text node (best effort: ignores markdown escapes). */
function pointAt(node: MdNode, offset: number): Point | undefined {
  const start = node.position?.start;
  if (!start) return undefined;
  const before = (node.value ?? '').slice(0, offset);
  const nl = before.split('\n');
  if (nl.length === 1) return { line: start.line, column: start.column + offset };
  return { line: start.line + nl.length - 1, column: nl[nl.length - 1].length + 1 };
}

export default function remarkConceptLinks(options: RemarkConceptLinksOptions = {}) {
  return (tree: MdNode, file: VFileLike): void => {
    const index = options.index ?? loadConceptIndexSync({ dataDir: options.dataDir });
    const base = resolveBase(options.base);
    const filePath = file.path ?? file.history?.[file.history.length - 1] ?? '(unknown file)';

    const convert = (node: MdNode): MdNode[] | undefined => {
      const text = node.value ?? '';
      if (!text.includes('[[')) return undefined;
      const out: MdNode[] = [];
      let last = 0;
      WIKILINK.lastIndex = 0;
      for (let m = WIKILINK.exec(text); m; m = WIKILINK.exec(text)) {
        const id = m[1].trim();
        const entry = index.get(id);
        if (!entry) {
          const at = pointAt(node, m.index);
          const where = at ? `:${at.line}:${at.column}` : '';
          const what = id === '' ? '빈 id' : `없는 개념 id "${id}"`;
          file.fail(`${filePath}${where} 위키링크 ${m[0]}: ${what} (curriculum.yaml 또는 concepts/*.mdx에 정의되어야 함)`, at, 'remark-concept-links');
        }
        if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) });
        const label = m[2] !== undefined && m[2].trim() !== '' ? m[2].trim() : entry.title;
        out.push({
          type: 'link',
          url: joinBase(base, `/concepts/${id}/`),
          title: null,
          children: [{ type: 'text', value: label }],
          data: {
            hProperties: {
              className: ['concept-link'],
              dataConcept: id,
              dataStatus: entry.status,
              dataLevel: String(entry.level),
            },
          },
        });
        last = m.index + m[0].length;
      }
      if (last === 0) return undefined;
      if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
      return out;
    };

    const walk = (node: MdNode): void => {
      if (!node.children || SKIP_TYPES.has(node.type)) return;
      // Raw JSX anchors: leave their text alone.
      if ((node.type === 'mdxJsxTextElement' || node.type === 'mdxJsxFlowElement') && node.name === 'a') return;
      const next: MdNode[] = [];
      for (const child of node.children) {
        if (child.type === 'text') {
          next.push(...(convert(child) ?? [child]));
        } else {
          walk(child);
          next.push(child);
        }
      }
      node.children = next;
    };
    walk(tree);
  };
}
