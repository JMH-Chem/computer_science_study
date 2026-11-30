/**
 * curriculum.yaml parsing and the shared zod schemas (§2-1 ~ §2-3).
 *
 * `parseCurriculum` is pure (yaml + zod) and safe in the browser.
 * `loadCurriculum` reads a file and is Node-only (node:fs is imported lazily inside it).
 */
import { parse as parseYaml } from 'yaml';
import { z } from 'astro/zod';

/** Track ids (§2-1) and their fixed one-letter codes. */
export const TRACK_CODES = {
  math: 'A',
  'quantum-basics': 'B',
  'electronic-structure': 'C',
  'physical-chemistry': 'D',
  organic: 'E',
  inorganic: 'F',
  simulation: 'G',
  'solid-state': 'H',
  biomolecular: 'I',
  'data-ml': 'J',
  practice: 'K',
} as const;

export type TrackId = keyof typeof TRACK_CODES;
export const TRACK_IDS = Object.keys(TRACK_CODES) as TrackId[];

export const DEFAULT_CURRICULUM_PATH = 'src/data/curriculum.yaml';

/** Concept id: English kebab-case. */
export const conceptIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case 영문 id여야 함');
export const trackIdSchema = z.enum(TRACK_IDS as [TrackId, ...TrackId[]]);
export const levelSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

/** Max summary length in characters (code points). */
export const SUMMARY_MAX = 80;
const summarySchema = z
  .string()
  .min(1)
  .refine((s) => Array.from(s).length <= SUMMARY_MAX, `summary는 ${SUMMARY_MAX}자 이내여야 함`);

/** Concept MDX frontmatter (§2-2). */
export const conceptFrontmatterSchema = z.object({
  title: z.string().min(1),
  titleEn: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  level: levelSchema,
  tracks: z.array(trackIdSchema).min(1),
  summary: summarySchema,
  prerequisites: z.array(conceptIdSchema).default([]),
  related: z.array(conceptIdSchema).default([]),
  applications: z.array(conceptIdSchema).default([]),
  contrasts: z.array(conceptIdSchema).default([]),
  estimatedMinutes: z.number().positive(),
  references: z.array(z.object({ text: z.string().min(1), url: z.string().optional() })).min(1),
  status: z.enum(['published', 'draft']),
  reviewed: z.boolean().default(false),
});

/** Learning path file (src/content/paths/*.yaml). */
export const learningPathSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
  level: levelSchema,
  steps: z.array(conceptIdSchema).min(1),
  estimatedHours: z.number().positive().optional(),
});
export type LearningPathData = z.infer<typeof learningPathSchema>;

const trackMetaSchema = z
  .object({
    id: trackIdSchema,
    code: z.string(),
    title: z.string().min(1),
    titleEn: z.string().min(1),
    color: z.string().min(1),
    description: z.string(),
  })
  .refine((t) => TRACK_CODES[t.id] === t.code, {
    message: '트랙 code가 §2-1의 id↔code 대응과 다름',
    path: ['code'],
  });

const levelMetaSchema = z.object({
  level: levelSchema,
  name: z.string().min(1),
  audience: z.string(),
  outcome: z.string(),
});

const curriculumConceptSchema = z.object({
  id: conceptIdSchema,
  title: z.string().min(1),
  titleEn: z.string().min(1),
  level: levelSchema,
  tracks: z.array(trackIdSchema).min(1),
  prerequisites: z.array(conceptIdSchema).default([]),
  summary: summarySchema,
});

export const curriculumSchema = z.object({
  tracks: z.array(trackMetaSchema).default([]),
  levels: z.array(levelMetaSchema).default([]),
  concepts: z.array(curriculumConceptSchema).default([]),
});

export type TrackMeta = z.infer<typeof trackMetaSchema>;
export type LevelMeta = z.infer<typeof levelMetaSchema>;
export type CurriculumConcept = z.infer<typeof curriculumConceptSchema>;
export type Curriculum = z.infer<typeof curriculumSchema>;

export const EMPTY_CURRICULUM: Curriculum = { tracks: [], levels: [], concepts: [] };

/** Format zod issues as one line each: `path: message`. */
export function formatIssues(
  error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] },
  prefix = '',
): string[] {
  return error.issues.map((i) => {
    const path = i.path.map(String).join('.');
    return `${prefix}${path || '(root)'}: ${i.message}`;
  });
}

/** Parse and validate curriculum.yaml text. Throws an Error listing every problem. */
export function parseCurriculum(text: string): Curriculum {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (e) {
    throw new Error(`curriculum.yaml YAML 구문 오류: ${(e as Error).message}`);
  }
  const result = curriculumSchema.safeParse(raw ?? {});
  if (!result.success) {
    throw new Error(`curriculum.yaml 스키마 오류:\n${formatIssues(result.error, '  ').join('\n')}`);
  }
  return result.data;
}

/** Read and parse curriculum.yaml (Node only). Path is relative to the process cwd. */
export async function loadCurriculum(path: string = DEFAULT_CURRICULUM_PATH): Promise<Curriculum> {
  const { readFile } = await import('node:fs/promises');
  return parseCurriculum(await readFile(path, 'utf8'));
}
