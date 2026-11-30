// Build-time only (Astro frontmatter / endpoints). Do not import from client components.
import { getCollection } from 'astro:content';
import { loadCurriculum, type Curriculum } from './curriculum';
import { buildGraph, type Graph, type MdxMeta } from './graph';

let cached: Promise<{ graph: Graph; curriculum: Curriculum }> | undefined;

/** The whole concept graph: curriculum.yaml merged with the `concepts` content collection. */
export function getSiteGraph(): Promise<{ graph: Graph; curriculum: Curriculum }> {
  if (!cached || import.meta.env.DEV) {
    cached = (async () => {
      const [curriculum, entries] = await Promise.all([loadCurriculum(), getCollection('concepts')]);
      const mdx: MdxMeta[] = entries.map((e) => ({ id: e.id, ...e.data }));
      return { graph: buildGraph(mdx, curriculum), curriculum };
    })();
  }
  return cached;
}
