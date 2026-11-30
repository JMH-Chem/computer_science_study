import type { APIRoute } from 'astro';
import { loadConceptIndexSync } from '../lib/concept-index';

/** Static endpoint: id -> { title, titleEn, level, summary, status } for the hover card. */
export const GET: APIRoute = () => {
  const out: Record<string, { title: string; titleEn: string; level: number; summary: string; status: string }> = {};
  for (const [id, c] of loadConceptIndexSync()) {
    out[id] = { title: c.title, titleEn: c.titleEn, level: c.level, summary: c.summary, status: c.status };
  }
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
