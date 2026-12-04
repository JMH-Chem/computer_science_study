/**
 * Method selection guide: schema, matching and coverage check (WP-304).
 *
 * Pure module (yaml + zod only): safe in the browser and in tests.
 *
 * Matching rule (recommend):
 *   - A recommendation's `when` is one condition or a list of alternative conditions (OR).
 *     A condition maps question ids to the answer ids it allows (AND across questions).
 *     A question missing from a condition is a wildcard.
 *   - Specificity of a condition = Σ over constrained questions of weight × narrowness + priority,
 *     narrowness = (number of options − number of allowed answers) / (number of options − 1)
 *     (1 when a single answer is allowed, 0 when every answer is allowed).
 *     For a list, the specificity is that of the best matching alternative.
 *   - Matches are sorted by specificity (descending, ties by yaml order). The first is the main
 *     recommendation; the rest are "함께 고려". A zero-specificity match (the general fallback) is
 *     returned only when nothing more specific matches.
 */
import { parse as parseYaml } from 'yaml';
import { z } from 'astro/zod';

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case 영문 id여야 함');
const text = z.string().trim().min(1);

export const optionSchema = z.object({ id: kebab, label: text, hint: text.optional() }).strict();

export const questionSchema = z
  .object({
    id: kebab,
    title: text,
    weight: z.number().positive().default(1),
    /** Answer used when nothing is chosen (default: the first option). */
    default: kebab.optional(),
    options: z.array(optionSchema).min(2),
  })
  .strict();

export const conditionSchema = z.record(kebab, z.array(kebab).min(1));

export const recommendationSchema = z
  .object({
    id: kebab,
    title: text,
    when: z.union([conditionSchema, z.array(conditionSchema).min(1)]),
    priority: z.number().default(0),
    method: text,
    examples: z.array(text).min(1).max(3),
    basis: text,
    workflow: z.array(text).min(2).max(4),
    rationale: text,
    limits: z.array(text).min(2).max(4),
    checks: z.array(text).min(1),
    concepts: z.array(kebab).min(3).max(6),
  })
  .strict();

export const methodGuideSchema = z
  .object({
    notice: text,
    examplesNote: text,
    questions: z.array(questionSchema).min(1),
    recommendations: z.array(recommendationSchema).min(1),
  })
  .strict();

export type GuideOption = z.infer<typeof optionSchema>;
export type GuideQuestion = z.infer<typeof questionSchema>;
export type GuideCondition = z.infer<typeof conditionSchema>;
export type GuideRecommendation = z.infer<typeof recommendationSchema>;
export type MethodGuide = z.infer<typeof methodGuideSchema>;

/** Answers keyed by question id (answer = option id). */
export type GuideAnswers = Record<string, string>;

/** Parse and validate method-guide.yaml text. Throws an Error listing every problem. */
export function parseMethodGuide(source: string): MethodGuide {
  const result = methodGuideSchema.safeParse(parseYaml(source) ?? {});
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.map(String).join('.') || '(root)'}: ${i.message}`);
    throw new Error(`method-guide.yaml 스키마 오류:\n${lines.join('\n')}`);
  }
  const guide = result.data;
  const problems: string[] = [];
  const qIds = new Set<string>();
  for (const q of guide.questions) {
    if (qIds.has(q.id)) problems.push(`질문 id 중복 "${q.id}"`);
    qIds.add(q.id);
    if (q.default && !q.options.some((o) => o.id === q.default)) problems.push(`질문 "${q.id}"의 기본값 "${q.default}"가 선택지에 없음`);
    const oIds = new Set<string>();
    for (const o of q.options) {
      if (oIds.has(o.id)) problems.push(`질문 "${q.id}"의 선택지 id 중복 "${o.id}"`);
      oIds.add(o.id);
    }
  }
  const rIds = new Set<string>();
  for (const r of guide.recommendations) {
    if (rIds.has(r.id)) problems.push(`추천 id 중복 "${r.id}"`);
    rIds.add(r.id);
    for (const cond of conditionsOf(r)) {
      for (const [qid, allowed] of Object.entries(cond)) {
        const q = guide.questions.find((x) => x.id === qid);
        if (!q) {
          problems.push(`추천 "${r.id}": 없는 질문 "${qid}"`);
          continue;
        }
        for (const a of allowed) {
          if (!q.options.some((o) => o.id === a)) problems.push(`추천 "${r.id}": 질문 "${qid}"에 없는 답 "${a}"`);
        }
      }
    }
  }
  if (problems.length > 0) throw new Error(`method-guide.yaml 오류:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  return guide;
}

/** The alternative conditions of a recommendation (always a list). */
export function conditionsOf(rec: Pick<GuideRecommendation, 'when'>): GuideCondition[] {
  return Array.isArray(rec.when) ? rec.when : [rec.when];
}

/** Concept ids not in `knownIds`, as "recommendationId → conceptId" strings. */
export function unknownConcepts(guide: MethodGuide, knownIds: Iterable<string>): string[] {
  const known = new Set(knownIds);
  return guide.recommendations.flatMap((r) => r.concepts.filter((c) => !known.has(c)).map((c) => `${r.id} → ${c}`));
}

/** Default answers: each question's `default` (or its first option), unless overridden. */
export function defaultAnswers(guide: MethodGuide, overrides: Partial<GuideAnswers> = {}): GuideAnswers {
  return Object.fromEntries(
    guide.questions.map((q) => {
      const o = overrides[q.id];
      return [q.id, o && q.options.some((x) => x.id === o) ? o : (q.default ?? q.options[0].id)];
    }),
  );
}

/**
 * Answers from URL query parameters (`?system=…&goal=…`). Unknown or missing values fall back to
 * `fallback` (default answers when omitted).
 */
export function answersFromParams(
  guide: MethodGuide,
  params: URLSearchParams,
  fallback: GuideAnswers = defaultAnswers(guide),
): GuideAnswers {
  return Object.fromEntries(
    guide.questions.map((q) => {
      const v = params.get(q.id);
      return [q.id, v && q.options.some((o) => o.id === v) ? v : fallback[q.id]];
    }),
  );
}

/** Query string (without "?") for the answers, in question order. */
export function answersToQuery(guide: MethodGuide, answers: GuideAnswers): string {
  const p = new URLSearchParams();
  for (const q of guide.questions) if (answers[q.id]) p.set(q.id, answers[q.id]);
  return p.toString();
}

/** Specificity of one condition (ignores whether it matches). */
export function conditionSpecificity(guide: MethodGuide, cond: GuideCondition): number {
  let score = 0;
  for (const [qid, allowed] of Object.entries(cond)) {
    const q = guide.questions.find((x) => x.id === qid);
    if (!q) continue;
    const n = q.options.length;
    const k = new Set(allowed).size;
    score += (q.weight * Math.max(0, n - k)) / (n - 1);
  }
  return score;
}

export function conditionMatches(cond: GuideCondition, answers: GuideAnswers): boolean {
  return Object.entries(cond).every(([qid, allowed]) => allowed.includes(answers[qid]));
}

export interface ScoredRecommendation {
  rec: GuideRecommendation;
  /** Specificity of the best matching alternative + priority. */
  score: number;
}

/** Score of a recommendation for these answers, or null when no alternative matches. */
export function matchScore(guide: MethodGuide, rec: GuideRecommendation, answers: GuideAnswers): number | null {
  let best: number | null = null;
  for (const cond of conditionsOf(rec)) {
    if (!conditionMatches(cond, answers)) continue;
    const s = conditionSpecificity(guide, cond);
    if (best === null || s > best) best = s;
  }
  return best === null ? null : best + rec.priority;
}

/**
 * Matching recommendations, most specific first. The first element is the main recommendation.
 * Zero-score matches (the general fallback) are dropped when anything more specific matches.
 */
export function recommend(guide: MethodGuide, answers: GuideAnswers): ScoredRecommendation[] {
  const scored: (ScoredRecommendation & { i: number })[] = [];
  guide.recommendations.forEach((rec, i) => {
    const score = matchScore(guide, rec, answers);
    if (score !== null) scored.push({ rec, score, i });
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const positive = scored.filter((s) => s.score > 0);
  return (positive.length > 0 ? positive : scored).map(({ rec, score }) => ({ rec, score }));
}

/** Every combination of answers (cartesian product of all options, in question order). */
export function allCombinations(guide: MethodGuide): GuideAnswers[] {
  let combos: GuideAnswers[] = [{}];
  for (const q of guide.questions) {
    combos = combos.flatMap((c) => q.options.map((o) => ({ ...c, [q.id]: o.id })));
  }
  return combos;
}

/** Answer combinations that match no recommendation at all (should be empty). */
export function uncoveredCombinations(guide: MethodGuide): GuideAnswers[] {
  return allCombinations(guide).filter((a) => recommend(guide, a).length === 0);
}

/** Human-readable Korean summary of when a recommendation applies (for the static list). */
export function describeWhen(guide: MethodGuide, rec: Pick<GuideRecommendation, 'when'>): string {
  const parts = conditionsOf(rec).map((cond) => {
    const items = guide.questions
      .filter((q) => cond[q.id])
      .map((q) => {
        const labels = q.options.filter((o) => cond[q.id].includes(o.id)).map((o) => o.label);
        return labels.length === q.options.length ? null : labels.join(' 또는 ');
      })
      .filter((s): s is string => s !== null);
    return items.length === 0 ? '모든 경우(다른 추천이 맞지 않을 때)' : items.join(' · ');
  });
  return parts.join(' / 또는 ');
}
