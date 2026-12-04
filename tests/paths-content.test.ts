import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { learningPathSchema, parseCurriculum } from '../src/lib/curriculum';

const PATHS_DIR = 'src/content/paths';
const CONCEPTS_DIR = 'src/content/concepts';

const curriculum = parseCurriculum(readFileSync('src/data/curriculum.yaml', 'utf8'));

/** Frontmatter block of an MDX concept file. */
function frontmatter(id: string): Record<string, unknown> {
  const text = readFileSync(join(CONCEPTS_DIR, `${id}.mdx`), 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) throw new Error(`${id}: frontmatter 없음`);
  return parseYaml(m[1]!) as Record<string, unknown>;
}

/** Direct prerequisites: MDX frontmatter wins over curriculum.yaml (same rule as buildGraph). */
function directPrereqs(id: string): string[] {
  if (existsSync(join(CONCEPTS_DIR, `${id}.mdx`))) {
    return (frontmatter(id).prerequisites as string[] | undefined) ?? [];
  }
  return curriculum.concepts.find((c) => c.id === id)?.prerequisites ?? [];
}

/** Is `anc` a (transitive) prerequisite of `id`? */
function isAncestor(anc: string, id: string): boolean {
  const seen = new Set<string>();
  const stack = [...directPrereqs(id)];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === anc) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...directPrereqs(cur));
  }
  return false;
}

const files = readdirSync(PATHS_DIR).filter((f) => f.endsWith('.yaml'));

describe('learning path files', () => {
  it('contains the five expected paths', () => {
    expect(files).toContain('quantum-chemistry-first-steps.yaml');
    expect(files).toContain('dft-in-practice.yaml');
    for (const f of ['reaction-mechanism', 'molecular-simulation-intro', 'beyond-dft']) expect(files).toContain(`${f}.yaml`);
  });

  for (const file of files) {
    describe(file, () => {
      const raw = parseYaml(readFileSync(join(PATHS_DIR, file), 'utf8'));

      it('passes the schema', () => {
        expect(learningPathSchema.safeParse(raw).success).toBe(true);
      });

      const data = learningPathSchema.parse(raw);

      it('has no duplicate steps', () => {
        expect(new Set(data.steps).size).toBe(data.steps.length);
      });

      it('uses only concepts that have a body', () => {
        for (const id of data.steps) {
          expect(existsSync(join(CONCEPTS_DIR, `${id}.mdx`)), `${id}.mdx 없음`).toBe(true);
        }
      });

      it('has estimatedHours equal to the ceiling of the summed estimatedMinutes', () => {
        const minutes = data.steps.reduce((s, id) => s + Number(frontmatter(id).estimatedMinutes), 0);
        expect(data.estimatedHours).toBe(Math.ceil(minutes / 60));
      });

      it('orders steps consistently with prerequisites (transitive)', () => {
        for (let i = 0; i < data.steps.length; i++) {
          for (let j = i + 1; j < data.steps.length; j++) {
            expect(isAncestor(data.steps[j]!, data.steps[i]!), `${data.steps[j]}가 ${data.steps[i]}의 선수인데 뒤에 있음`).toBe(false);
          }
        }
      });
    });
  }
});
