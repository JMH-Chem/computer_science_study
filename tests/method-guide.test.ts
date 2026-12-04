import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { parseCurriculum } from '../src/lib/curriculum';
import {
  allCombinations,
  answersFromParams,
  answersToQuery,
  conditionSpecificity,
  defaultAnswers,
  describeWhen,
  matchScore,
  parseMethodGuide,
  recommend,
  uncoveredCombinations,
  unknownConcepts,
  type GuideAnswers,
  type MethodGuide,
} from '../src/lib/method-guide';

const guideText = readFileSync('src/data/method-guide.yaml', 'utf8');
const curriculum = parseCurriculum(readFileSync('src/data/curriculum.yaml', 'utf8'));
const guide = parseMethodGuide(guideText);

const ask = (a: Partial<GuideAnswers>): GuideAnswers =>
  defaultAnswers(guide, { system: 'organic', goal: 'structure', size: 'medium', accuracy: 'standard', solvent: 'gas', ...a });
const primary = (a: Partial<GuideAnswers>) => recommend(guide, ask(a))[0].rec.id;
const ids = (a: Partial<GuideAnswers>) => recommend(guide, ask(a)).map((r) => r.rec.id);

describe('method-guide.yaml', () => {
  it('passes the schema with 4–6 questions and 12–18 recommendations', () => {
    expect(guide.questions.length).toBeGreaterThanOrEqual(4);
    expect(guide.questions.length).toBeLessThanOrEqual(6);
    expect(guide.recommendations.length).toBeGreaterThanOrEqual(12);
    expect(guide.recommendations.length).toBeLessThanOrEqual(18);
    expect(guide.questions.map((q) => q.id)).toEqual(['system', 'goal', 'size', 'accuracy', 'solvent']);
  });

  it('every recommendation has rationale, limits, checks, 3–6 concepts, 2–4 workflow steps, 1–3 examples', () => {
    for (const r of guide.recommendations) {
      expect(r.rationale.length, r.id).toBeGreaterThan(40);
      expect(r.limits.length, r.id).toBeGreaterThanOrEqual(2);
      expect(r.limits.length, r.id).toBeLessThanOrEqual(4);
      expect(r.checks.length, r.id).toBeGreaterThanOrEqual(1);
      expect(r.concepts.length, r.id).toBeGreaterThanOrEqual(3);
      expect(r.concepts.length, r.id).toBeLessThanOrEqual(6);
      expect(new Set(r.concepts).size, r.id).toBe(r.concepts.length);
      expect(r.workflow.length, r.id).toBeGreaterThanOrEqual(2);
      expect(r.workflow.length, r.id).toBeLessThanOrEqual(4);
      expect(r.examples.length, r.id).toBeGreaterThanOrEqual(1);
      expect(r.examples.length, r.id).toBeLessThanOrEqual(3);
    }
  });

  it('every concept id exists in curriculum.yaml', () => {
    expect(unknownConcepts(guide, curriculum.concepts.map((c) => c.id))).toEqual([]);
  });

  it('contains the required notice', () => {
    expect(guide.notice).toContain('출발점을 고르는 일반 지침');
    expect(guide.notice).toContain('AI가 작성한 초안');
    expect(guide.examplesNote).toMatch(/벤치마크 데이터 모음/);
  });

  it('rejects schema violations and unknown answers', () => {
    expect(() => parseMethodGuide('questions: []')).toThrow(/스키마/);
    expect(() => parseMethodGuide(guideText.replace('system: [periodic]', 'system: [no-such-system]'))).toThrow(
      /없는 답 "no-such-system"/,
    );
    expect(() => parseMethodGuide(guideText.replace('id: noncovalent\n    title:', 'id: nmr\n    title:'))).toThrow(
      /추천 id 중복/,
    );
    expect(unknownConcepts(guide, ['basis-sets'])).not.toEqual([]);
  });

  it('text avoids forbidden patterns (superlatives, error numbers, years)', () => {
    const forbidden: [string, RegExp][] = [
      ['최고', /최고/],
      ['가장 정확', /가장\s*정확/],
      ['가장 좋', /가장\s*좋/],
      ['energy number with unit', /\d+(?:\.\d+)?\s*(?:kcal|kJ|eV|mEh|mHa)/i],
      ['MAE', /\bMAE\b|평균\s*절대\s*오차/],
      ['year', /(?<![A-Za-z0-9-])(?:19|20)\d{2}(?![0-9])/],
      ['emoji', /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u],
    ];
    const texts: [string, string][] = [
      ['notice', guide.notice],
      ['examplesNote', guide.examplesNote],
      ...guide.questions.flatMap((q) => [
        [q.id, q.title] as [string, string],
        ...q.options.flatMap((o) => [[`${q.id}.${o.id}`, `${o.label} ${o.hint ?? ''}`] as [string, string]]),
      ]),
      ...guide.recommendations.map(
        (r) =>
          [
            r.id,
            [r.title, r.method, ...r.examples, r.basis, ...r.workflow, r.rationale, ...r.limits, ...r.checks].join('\n'),
          ] as [string, string],
      ),
    ];
    for (const [where, t] of texts) {
      for (const [name, re] of forbidden) expect(re.test(t), `${where}: ${name}`).toBe(false);
    }
  });

  it('uses terms.yaml spellings: no "avoid" variant of any term (all of terms.yaml, not a hand-picked list)', () => {
    const terms = (parseYaml(readFileSync('src/data/terms.yaml', 'utf8')) as { terms: { ko: string; avoid?: string[] }[] }).terms;
    const all = JSON.stringify(guide);
    // An avoided form may be a substring of a preferred form (e.g. "다중도" in "스핀 다중도", "최소 기저" in
    // "최소 기저 집합"), so blank out every preferred form first, longest first.
    const preferred = [...new Set(terms.map((t) => t.ko))].sort((a, b) => b.length - a.length);
    let stripped = all;
    for (const ko of preferred) stripped = stripped.split(ko).join('\u0000');
    const found = terms.flatMap((t) => (t.avoid ?? []).filter((bad) => stripped.includes(bad)).map((bad) => `${bad} → ${t.ko}`));
    expect(found).toEqual([]);
    // Extra spellings fixed by the coordinator (not all are avoid entries in terms.yaml).
    for (const bad of ['띠 간격', '개방 껍질', '전이 금속', '디라디칼 ', '포텐셜', '최소 기저 수준']) expect(all.includes(bad), bad).toBe(false);
  });

  it('does not use HOMO sign as the bound-anion rule and keeps double hybrids out of reference methods', () => {
    const anion = guide.recommendations.find((r) => r.id === 'diffuse-anion')!;
    expect(anion.checks.join(' ')).toMatch(/ΔSCF/);
    expect(anion.checks.join(' ')).not.toMatch(/HOMO/);
    const bench = guide.recommendations.find((r) => r.id === 'benchmark-wavefunction')!;
    expect([bench.method, ...bench.examples].join(' ')).not.toMatch(/이중 혼성|B2PLYP/);
  });
});

describe('recommend / specificity', () => {
  it('every answer combination matches at least one recommendation', () => {
    expect(allCombinations(guide)).toHaveLength(8 * 6 * 4 * 3 * 2);
    expect(uncoveredCombinations(guide)).toEqual([]);
  });

  it('every recommendation is the main recommendation for some combination, except the fallback', () => {
    const mains = new Set(allCombinations(guide).map((a) => recommend(guide, a)[0].rec.id));
    for (const r of guide.recommendations) {
      if (r.id === 'general-start' || r.id === 'solution-phase') continue;
      expect(mains.has(r.id), r.id).toBe(true);
    }
  });

  it('specificity: one allowed answer = weight, all answers = 0, narrower is higher', () => {
    const sys = guide.questions.find((q) => q.id === 'system')!;
    expect(conditionSpecificity(guide, {})).toBe(0);
    expect(conditionSpecificity(guide, { system: ['organic'] })).toBeCloseTo(sys.weight);
    expect(conditionSpecificity(guide, { system: sys.options.map((o) => o.id) })).toBe(0);
    expect(conditionSpecificity(guide, { system: ['organic', 'diffuse'] })).toBeLessThan(
      conditionSpecificity(guide, { system: ['organic'] }),
    );
    expect(conditionSpecificity(guide, { system: ['organic'], goal: ['energy'] })).toBeGreaterThan(
      conditionSpecificity(guide, { system: ['organic'] }),
    );
  });

  it('specific conditions outrank the general fallback, which only appears when nothing else matches', () => {
    for (const a of allCombinations(guide)) {
      const r = recommend(guide, a);
      for (let i = 1; i < r.length; i++) expect(r[i - 1].score).toBeGreaterThanOrEqual(r[i].score);
      expect(r.some((x) => x.rec.id === 'general-start')).toBe(false);
    }
    const fallback = guide.recommendations.find((r) => r.id === 'general-start')!;
    expect(matchScore(guide, fallback, ask({}))).toBe(0);
    // With only the fallback and the solution modifier, the fallback is dropped behind the modifier.
    const tiny: MethodGuide = {
      ...guide,
      recommendations: guide.recommendations.filter((r) => r.id === 'general-start' || r.id === 'solution-phase'),
    };
    expect(recommend(tiny, ask({ solvent: 'solution' })).map((r) => r.rec.id)).toEqual(['solution-phase']);
    expect(recommend(tiny, ask({ solvent: 'gas' })).map((r) => r.rec.id)).toEqual(['general-start']);
    expect(uncoveredCombinations(tiny)).toEqual([]);
    const none: MethodGuide = { ...guide, recommendations: tiny.recommendations.filter((r) => r.id !== 'general-start') };
    expect(uncoveredCombinations(none).length).toBe(allCombinations(guide).length / 2);
  });

  it('a list of alternative conditions matches if any alternative matches', () => {
    expect(primary({ system: 'biomolecular', size: 'small' })).toBe('biomolecular-large');
    expect(primary({ system: 'organic', size: 'huge' })).toBe('biomolecular-large');
    expect(ids({ system: 'periodic', size: 'huge' })).not.toContain('biomolecular-large');
  });

  it('representative scenarios give the expected main recommendation', () => {
    // Organic closed shell, structure, ~100 atoms, standard → dispersion-corrected hybrid DFT.
    expect(primary({ system: 'organic', goal: 'structure', size: 'medium', accuracy: 'standard' })).toBe('closed-shell-dft');
    expect(guide.recommendations.find((r) => r.id === 'closed-shell-dft')!.method).toMatch(/분산 보정/);
    // Bond breaking / near-degeneracy → CASSCF family.
    expect(primary({ system: 'multireference', goal: 'energy', size: 'small' })).toBe('multireference');
    expect(primary({ system: 'multireference', goal: 'uvvis', size: 'medium', accuracy: 'screening' })).toBe('multireference');
    expect(guide.recommendations.find((r) => r.id === 'multireference')!.method).toMatch(/CASSCF/);
    // Periodic → plane waves, whatever the goal.
    expect(primary({ system: 'periodic', goal: 'energy', size: 'large' })).toBe('periodic');
    expect(primary({ system: 'periodic', goal: 'sampling', size: 'huge', solvent: 'solution' })).toBe('periodic');
    expect(guide.recommendations.find((r) => r.id === 'periodic')!.method).toMatch(/평면파/);
    // Thousands of atoms → force field / QM/MM.
    expect(primary({ system: 'organic', goal: 'sampling', size: 'huge' })).toBe('biomolecular-large');
    expect(primary({ system: 'biomolecular', goal: 'energy', size: 'large' })).toBe('biomolecular-large');
    expect(guide.recommendations.find((r) => r.id === 'biomolecular-large')!.method).toMatch(/힘장.*QM\/MM/);
    // Anion → diffuse functions.
    expect(primary({ system: 'diffuse', goal: 'energy', size: 'small' })).toBe('diffuse-anion');
    expect(guide.recommendations.find((r) => r.id === 'diffuse-anion')!.basis).toMatch(/확산 함수/);
    // Others.
    expect(primary({ system: 'transition-metal', goal: 'energy', size: 'medium' })).toBe('transition-metal');
    expect(primary({ system: 'open-shell', goal: 'structure', size: 'small' })).toBe('open-shell');
    expect(primary({ system: 'noncovalent', goal: 'energy', size: 'small' })).toBe('noncovalent');
    expect(primary({ system: 'organic', goal: 'energy', size: 'small', accuracy: 'benchmark' })).toBe('benchmark-wavefunction');
    expect(primary({ system: 'noncovalent', goal: 'energy', size: 'small', accuracy: 'benchmark' })).toBe('benchmark-wavefunction');
    expect(primary({ system: 'organic', goal: 'energy', size: 'medium', accuracy: 'screening' })).toBe('fast-screening');
    expect(primary({ system: 'organic', goal: 'structure', size: 'large' })).toBe('large-molecule');
    expect(primary({ system: 'organic', goal: 'thermo', size: 'small' })).toBe('thermochemistry');
    expect(primary({ system: 'organic', goal: 'uvvis', size: 'medium' })).toBe('excited-states');
    expect(primary({ system: 'organic', goal: 'nmr', size: 'medium', solvent: 'solution' })).toBe('nmr');
    expect(primary({ system: 'organic', goal: 'sampling', size: 'medium' })).toBe('conformer-sampling');
    expect(primary({ system: 'multireference', goal: 'structure', size: 'large' })).toBe('multireference-large');
  });

  it('"함께 고려" lists the other matches (e.g. the solvent modifier and system caveats)', () => {
    const r = ids({ system: 'organic', goal: 'energy', size: 'medium', solvent: 'solution' });
    expect(r[0]).toBe('closed-shell-dft');
    expect(r).toContain('solution-phase');
    const tm = ids({ system: 'transition-metal', goal: 'thermo', size: 'small' });
    expect(tm[0]).toBe('transition-metal');
    expect(tm).toContain('thermochemistry');
    expect(ids({ system: 'organic', goal: 'structure', size: 'medium', solvent: 'gas' })).not.toContain('solution-phase');
  });
});

describe('URL query helpers and descriptions', () => {
  it('round-trips answers through the query string and ignores unknown values', () => {
    const a = ask({ system: 'periodic', goal: 'energy', size: 'large', accuracy: 'benchmark', solvent: 'solution' });
    const q = answersToQuery(guide, a);
    expect(q).toBe('system=periodic&goal=energy&size=large&accuracy=benchmark&solvent=solution');
    expect(answersFromParams(guide, new URLSearchParams(q))).toEqual(a);
    const d = defaultAnswers(guide);
    expect(answersFromParams(guide, new URLSearchParams('system=nope&goal=nmr'))).toEqual({ ...d, goal: 'nmr' });
    expect(answersFromParams(guide, new URLSearchParams(''))).toEqual(d);
  });

  it('defaults: the question default or its first option; the default state is a common case', () => {
    expect(defaultAnswers(guide)).toEqual({
      system: 'organic',
      goal: 'structure',
      size: 'medium',
      accuracy: 'standard',
      solvent: 'gas',
    });
    expect(recommend(guide, defaultAnswers(guide))[0].rec.id).toBe('closed-shell-dft');
    expect(() => parseMethodGuide(guideText.replace('default: medium', 'default: tiny'))).toThrow(/기본값/);
  });

  it('describes conditions in Korean', () => {
    const fb = guide.recommendations.find((r) => r.id === 'general-start')!;
    expect(describeWhen(guide, fb)).toMatch(/모든 경우/);
    const bio = guide.recommendations.find((r) => r.id === 'biomolecular-large')!;
    expect(describeWhen(guide, bio)).toMatch(/큰 생체분자.*\/ 또는 /);
  });
});
