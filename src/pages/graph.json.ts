import type { APIRoute } from 'astro';
import { getSiteGraph } from '../lib/site-graph';
import { isBridge, toClientJson } from '../lib/graph';

/** Static endpoint for the full knowledge map: nodes, edges (with `bridge`), track and level metadata. */
export const GET: APIRoute = async () => {
  const { graph, curriculum } = await getSiteGraph();
  const { nodes, edges } = toClientJson(graph);
  const body = {
    nodes,
    edges: edges.map((e) => ({ ...e, bridge: isBridge(graph, e) })),
    tracks: curriculum.tracks.map((t) => ({ id: t.id, code: t.code, title: t.title, titleEn: t.titleEn, color: t.color })),
    levels: curriculum.levels.map((l) => ({ level: l.level, name: l.name })),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
