/**
 * Level placement quiz: schema, scoring and concept recommendation (WP-205).
 *
 * Pure module (yaml + zod only): safe in the browser and in tests.
 *
 * Scoring rule (scorePlacement):
 *   - A level "passes" when at least half of its questions are answered correctly (correct / total >= 0.5).
 *   - "모르겠음" (DONT_KNOW) and unanswered questions (null / undefined / out of range) count as wrong.
 *   - Levels with no questions are skipped (they neither pass nor block); passedThrough only advances on
 *     a level that has questions and passes, so start = passedThrough + 1 may be such an untested level.
 *   - Let k be the highest level such that every level 1..k (that has questions) passes.
 *     The starting level is k + 1, capped at 5. If level 1 fails, k = 0 and the start is L1;
 *     if every level passes (including L5), the start is L5.
 *   - Passing a higher level after failing a lower one does not raise the start (levels must pass in a row).
 *
 * Recommendation rule (pickStartConcepts / recommendConcepts):
 *   - Start concepts: concepts of the starting level that have a body (status published or draft) first,
 *     in the given (curriculum) order. If fewer than `count` (default 4, kept within 3–5), the rest is
 *     filled with that level's other concepts with the fewest direct prerequisites (ties: more direct
 *     dependents first — foundational concepts — then the given order).
 *   - Review concepts: relatedConcepts of every wrongly answered question, in question order,
 *     without duplicates and without concepts already in the start list.
 */
import { parse as parseYaml } from 'yaml';
import { z } from 'astro/zod';

export type PlacementLevel = 1 | 2 | 3 | 4 | 5;
export const PLACEMENT_LEVELS: readonly PlacementLevel[] = [1, 2, 3, 4, 5];

/** Answer value for the "모르겠음" choice. Graded as wrong. */
export const DONT_KNOW = -1;

/** One answer per question: option index, DONT_KNOW, or null/undefined when not answered. */
export type PlacementAnswer = number | null | undefined;

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case 영문 id여야 함');

export const placementQuestionSchema = z
  .object({
    id: kebab,
    level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    topic: z.string().min(1),
    question: z.string().min(1),
    options: z.array(z.string().min(1)).length(4),
    answer: z.number().int().min(0).max(3),
    explanation: z.string().min(1),
    relatedConcepts: z.array(kebab).min(1),
  })
  .strict();

export const placementQuizSchema = z.object({ questions: z.array(placementQuestionSchema).min(1) }).strict();

export type PlacementQuestion = z.infer<typeof placementQuestionSchema>;

/** Parse and validate placement-quiz.yaml text. Throws an Error listing every problem. */
export function parsePlacementQuiz(text: string): PlacementQuestion[] {
  const result = placementQuizSchema.safeParse(parseYaml(text) ?? {});
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.map(String).join('.') || '(root)'}: ${i.message}`);
    throw new Error(`placement-quiz.yaml 스키마 오류:\n${lines.join('\n')}`);
  }
  const ids = new Set<string>();
  for (const q of result.data.questions) {
    if (ids.has(q.id)) throw new Error(`placement-quiz.yaml: 문항 id 중복 "${q.id}"`);
    ids.add(q.id);
  }
  return result.data.questions;
}

/** Concept ids in relatedConcepts that are not in `knownIds`, as "questionId → conceptId" strings. */
export function unknownRelatedConcepts(questions: PlacementQuestion[], knownIds: Iterable<string>): string[] {
  const known = new Set(knownIds);
  return questions.flatMap((q) => q.relatedConcepts.filter((c) => !known.has(c)).map((c) => `${q.id} → ${c}`));
}

export function isCorrect(question: Pick<PlacementQuestion, 'answer'>, answer: PlacementAnswer): boolean {
  return typeof answer === 'number' && answer >= 0 && answer === question.answer;
}

export interface LevelTally {
  correct: number;
  total: number;
}

export interface PlacementResult {
  /** Recommended starting level. */
  level: PlacementLevel;
  correctByLevel: Record<PlacementLevel, LevelTally>;
  /** Highest level k such that levels 1..k all passed (0 when level 1 failed). */
  passedThrough: 0 | PlacementLevel;
  /** One-sentence Korean explanation of how the level was chosen. */
  rationale: string;
}

export function passes(t: LevelTally): boolean {
  return t.total > 0 && t.correct * 2 >= t.total;
}

/** Score the quiz. `answers[i]` is the answer to `questions[i]`. */
export function scorePlacement(
  questions: Pick<PlacementQuestion, 'level' | 'answer'>[],
  answers: readonly PlacementAnswer[],
): PlacementResult {
  const correctByLevel = Object.fromEntries(PLACEMENT_LEVELS.map((l) => [l, { correct: 0, total: 0 }])) as Record<
    PlacementLevel,
    LevelTally
  >;
  questions.forEach((q, i) => {
    const t = correctByLevel[q.level];
    t.total += 1;
    if (isCorrect(q, answers[i])) t.correct += 1;
  });

  let passedThrough: 0 | PlacementLevel = 0;
  let blockedAt: PlacementLevel | null = null;
  for (const l of PLACEMENT_LEVELS) {
    const t = correctByLevel[l];
    if (t.total === 0) continue;
    if (!passes(t)) {
      blockedAt = l;
      break;
    }
    passedThrough = l;
  }
  const level = Math.min(5, passedThrough + 1) as PlacementLevel;

  let rationale: string;
  if (blockedAt === null) {
    rationale = '모든 레벨의 문항을 절반 이상 맞혔습니다. 가장 높은 L5부터 시작해도 좋습니다.';
  } else if (passedThrough === 0) {
    const t = correctByLevel[blockedAt];
    rationale = `L${blockedAt} 문항 ${t.total}개 중 ${t.correct}개를 맞혀 절반에 못 미쳤습니다. L1부터 차근차근 시작하길 권합니다.`;
  } else {
    const t = correctByLevel[blockedAt];
    rationale = `L1–L${passedThrough} 문항은 레벨마다 절반 이상 맞혔고, L${blockedAt} 문항은 ${t.total}개 중 ${t.correct}개를 맞혔습니다. 막힌 L${level}부터 시작하길 권합니다.`;
  }
  return { level, correctByLevel, passedThrough, rationale };
}

/** The concept fields the quiz needs (a subset of graph ConceptNode plus a prerequisite count). */
export interface PlacementConcept {
  id: string;
  title: string;
  titleEn: string;
  level: PlacementLevel;
  status: 'published' | 'draft' | 'planned';
  summary: string;
  /** Number of direct prerequisites. */
  prereqCount: number;
  /** Number of concepts that list this one as a direct prerequisite (tie-breaker; default 0). */
  leadsToCount?: number;
}

/**
 * Starting concepts for one level: concepts with a body first (given order), then, if fewer than
 * `count`, that level's other concepts with the fewest direct prerequisites (ties: more direct dependents
 * first, then the given order).
 */
export function pickStartConcepts(
  level: PlacementLevel,
  concepts: readonly PlacementConcept[],
  count = 4,
): PlacementConcept[] {
  const n = Math.max(3, Math.min(5, Math.floor(count)));
  const atLevel = concepts.filter((c) => c.level === level);
  const withBody = atLevel.filter((c) => c.status !== 'planned');
  if (withBody.length >= n) return withBody.slice(0, n);
  const rest = atLevel
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.status === 'planned')
    .sort(
      (a, b) =>
        a.c.prereqCount - b.c.prereqCount || (b.c.leadsToCount ?? 0) - (a.c.leadsToCount ?? 0) || a.i - b.i,
    )
    .map(({ c }) => c);
  return [...withBody, ...rest].slice(0, n);
}

export interface Recommendation {
  /** Concept ids to start with. */
  start: string[];
  /** Concept ids related to wrongly answered questions (not already in `start`). */
  review: string[];
}

export function recommendConcepts(
  questions: Pick<PlacementQuestion, 'answer' | 'relatedConcepts'>[],
  answers: readonly PlacementAnswer[],
  startConcepts: readonly Pick<PlacementConcept, 'id'>[],
): Recommendation {
  const start = startConcepts.map((c) => c.id);
  const seen = new Set(start);
  const review: string[] = [];
  questions.forEach((q, i) => {
    if (isCorrect(q, answers[i])) return;
    for (const id of q.relatedConcepts) {
      if (seen.has(id)) continue;
      seen.add(id);
      review.push(id);
    }
  });
  return { start, review };
}
