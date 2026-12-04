import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCurriculum } from '../src/lib/curriculum';
import {
  DONT_KNOW,
  parsePlacementQuiz,
  pickStartConcepts,
  recommendConcepts,
  scorePlacement,
  unknownRelatedConcepts,
  type PlacementAnswer,
  type PlacementConcept,
  type PlacementLevel,
  type PlacementQuestion,
} from '../src/lib/placement';

const quizText = readFileSync('src/data/placement-quiz.yaml', 'utf8');
const curriculum = parseCurriculum(readFileSync('src/data/curriculum.yaml', 'utf8'));
const questions = parsePlacementQuiz(quizText);

/** Answers: correct for levels in `pass`, wrong (DONT_KNOW) otherwise. */
function answersPassing(qs: PlacementQuestion[], pass: number[]): PlacementAnswer[] {
  return qs.map((q) => (pass.includes(q.level) ? q.answer : DONT_KNOW));
}
const wrongOf = (q: PlacementQuestion) => (q.answer + 1) % 4;

describe('placement-quiz.yaml', () => {
  it('has 10 questions with the L1 2 · L2 3 · L3 2 · L4 2 · L5 1 distribution', () => {
    expect(questions).toHaveLength(10);
    const count = (l: number) => questions.filter((q) => q.level === l).length;
    expect([1, 2, 3, 4, 5].map(count)).toEqual([2, 3, 2, 2, 1]);
  });

  it('every question has 4 options and an answer in range', () => {
    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(4);
    }
  });

  it('relatedConcepts all exist in curriculum.yaml', () => {
    expect(unknownRelatedConcepts(questions, curriculum.concepts.map((c) => c.id))).toEqual([]);
  });

  it('answer positions are not all the same', () => {
    expect(new Set(questions.map((q) => q.answer)).size).toBeGreaterThan(2);
  });

  it('the correct option is the strictly longest one in at most 3 of the questions', () => {
    const longest = questions.filter((q) => {
      const lens = q.options.map((o) => o.length);
      const max = Math.max(...lens);
      return lens[q.answer] === max && lens.filter((l) => l === max).length === 1;
    });
    expect(longest.map((q) => q.id).length).toBeLessThanOrEqual(3);
  });

  it('rejects schema violations', () => {
    const bad = quizText.replace('answer: 1', 'answer: 4');
    expect(() => parsePlacementQuiz(bad)).toThrow(/스키마/);
    expect(() => parsePlacementQuiz('questions: []')).toThrow();
    expect(unknownRelatedConcepts([{ ...questions[0], relatedConcepts: ['no-such-concept'] }], ['a'])).toEqual([
      `${questions[0].id} → no-such-concept`,
    ]);
  });
});

describe('scorePlacement', () => {
  it('all "모르겠음" → L1', () => {
    const r = scorePlacement(questions, questions.map(() => DONT_KNOW));
    expect(r.level).toBe(1);
    expect(r.passedThrough).toBe(0);
    expect(r.correctByLevel[1]).toEqual({ correct: 0, total: 2 });
  });

  it('all correct → L5', () => {
    const r = scorePlacement(questions, questions.map((q) => q.answer));
    expect(r.level).toBe(5);
    expect(r.passedThrough).toBe(5);
    expect(r.correctByLevel[2]).toEqual({ correct: 3, total: 3 });
  });

  it('pass L1·L2, stuck at L3 → L3', () => {
    expect(scorePlacement(questions, answersPassing(questions, [1, 2])).level).toBe(3);
  });

  it('pass L1–L4, fail L5 → L5 (capped)', () => {
    const r = scorePlacement(questions, answersPassing(questions, [1, 2, 3, 4]));
    expect(r.level).toBe(5);
    expect(r.passedThrough).toBe(4);
  });

  it('exactly 50% passes a level (1 of 2 at L1)', () => {
    const l1 = questions.filter((q) => q.level === 1);
    const answers = questions.map((q) => (q === l1[0] ? q.answer : q.level === 1 ? wrongOf(q) : DONT_KNOW));
    const r = scorePlacement(questions, answers);
    expect(r.correctByLevel[1]).toEqual({ correct: 1, total: 2 });
    expect(r.level).toBe(2);
  });

  it('1 of 3 at L2 (33%) does not pass', () => {
    const l2 = questions.filter((q) => q.level === 2);
    const answers = questions.map((q) => (q.level === 1 || q === l2[0] ? q.answer : DONT_KNOW));
    const r = scorePlacement(questions, answers);
    expect(r.correctByLevel[2]).toEqual({ correct: 1, total: 3 });
    expect(r.level).toBe(2);
  });

  it('2 of 3 at L2 (67%) passes', () => {
    const l2 = questions.filter((q) => q.level === 2);
    const answers = questions.map((q) => (q.level === 1 || q === l2[0] || q === l2[2] ? q.answer : DONT_KNOW));
    expect(scorePlacement(questions, answers).level).toBe(3);
  });

  it('levels must pass in a row: fail L1 but ace L2–L5 → L1', () => {
    const r = scorePlacement(questions, answersPassing(questions, [2, 3, 4, 5]));
    expect(r.level).toBe(1);
    expect(r.correctByLevel[5]).toEqual({ correct: 1, total: 1 });
  });

  it('a gap in the middle stops the run: pass L1, L2, L4, L5 but fail L3 → L3', () => {
    expect(scorePlacement(questions, answersPassing(questions, [1, 2, 4, 5])).level).toBe(3);
  });

  it('unanswered (null/undefined) and out-of-range answers count as wrong', () => {
    const r = scorePlacement(questions, []);
    expect(r.level).toBe(1);
    const odd = questions.map((q) => (q.level === 1 ? 7 : null));
    expect(scorePlacement(questions, odd).correctByLevel[1].correct).toBe(0);
  });

  it('levels without questions are skipped', () => {
    const qs = [
      { level: 1 as const, answer: 0 },
      { level: 3 as const, answer: 2 },
    ];
    expect(scorePlacement(qs, [0, 2]).level).toBe(4);
    // L2 has no questions, so the run stops after L1 when L3 fails: start = L1 + 1 = L2 (untested level).
    expect(scorePlacement(qs, [0, 1]).level).toBe(2);
  });

  it('gives a rationale for each case', () => {
    expect(scorePlacement(questions, []).rationale).toMatch(/L1/);
    expect(scorePlacement(questions, answersPassing(questions, [1, 2])).rationale).toMatch(/L3/);
    expect(scorePlacement(questions, questions.map((q) => q.answer)).rationale).toMatch(/L5/);
  });
});

describe('pickStartConcepts / recommendConcepts', () => {
  const mk = (
    id: string,
    level: PlacementLevel,
    status: PlacementConcept['status'],
    prereqCount: number,
  ): PlacementConcept => ({ id, title: id, titleEn: id, level, status, summary: '', prereqCount });

  it('puts concepts with a body first, then fewest prerequisites', () => {
    const cs = [mk('a', 2, 'planned', 2), mk('b', 2, 'planned', 0), mk('c', 2, 'published', 3), mk('d', 2, 'planned', 1), mk('e', 2, 'planned', 0), mk('x', 1, 'published', 0)];
    expect(pickStartConcepts(2, cs).map((c) => c.id)).toEqual(['c', 'b', 'e', 'd']);
    expect(pickStartConcepts(2, cs, 3).map((c) => c.id)).toEqual(['c', 'b', 'e']);
    expect(pickStartConcepts(2, cs, 99)).toHaveLength(5);
  });

  it('breaks prerequisite ties by more dependents, then given order', () => {
    const cs = [
      { ...mk('a', 3, 'planned', 1), leadsToCount: 1 },
      { ...mk('b', 3, 'planned', 1), leadsToCount: 5 },
      { ...mk('c', 3, 'planned', 0), leadsToCount: 0 },
      { ...mk('d', 3, 'planned', 1) },
      { ...mk('e', 3, 'planned', 1), leadsToCount: 1 },
    ];
    expect(pickStartConcepts(3, cs).map((c) => c.id)).toEqual(['c', 'b', 'a', 'e']);
  });

  it('uses only concepts with a body when there are enough', () => {
    const cs = [1, 2, 3, 4, 5, 6].map((i) => mk(`p${i}`, 3, i % 2 ? 'published' : 'draft', 5));
    cs.push(mk('q', 3, 'planned', 0));
    expect(pickStartConcepts(3, cs).map((c) => c.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('works on the real curriculum: every level yields 3–5 concepts of that level', () => {
    const cs: PlacementConcept[] = curriculum.concepts.map((c) => ({
      id: c.id,
      title: c.title,
      titleEn: c.titleEn,
      level: c.level,
      status: 'planned',
      summary: c.summary,
      prereqCount: c.prerequisites.length,
    }));
    for (const l of [1, 2, 3, 4, 5] as const) {
      const picked = pickStartConcepts(l, cs);
      expect(picked.length).toBeGreaterThanOrEqual(3);
      expect(picked.length).toBeLessThanOrEqual(5);
      expect(picked.every((c) => c.level === l)).toBe(true);
    }
  });

  it('review = relatedConcepts of wrong answers, deduplicated, excluding start', () => {
    const qs = [
      { answer: 0, relatedConcepts: ['a', 'b'] },
      { answer: 1, relatedConcepts: ['b', 'c'] },
      { answer: 2, relatedConcepts: ['d'] },
    ];
    const r = recommendConcepts(qs, [1, DONT_KNOW, 2], [{ id: 'c' }]);
    expect(r).toEqual({ start: ['c'], review: ['a', 'b'] });
    expect(recommendConcepts(qs, [0, 1, 2], []).review).toEqual([]);
  });
});
