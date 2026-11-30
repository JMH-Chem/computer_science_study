#!/usr/bin/env node
/**
 * 새 개념 MDX 골격 생성.
 *   node scripts/new-concept.mjs <id>
 *
 * - id는 영문 kebab-case여야 한다(docs/work-orders.md §2-1).
 * - src/content/concepts/<id>.mdx가 이미 있으면 덮어쓰지 않고 종료 코드 1.
 * - src/data/curriculum.yaml에 같은 id가 있으면 frontmatter 일부를 미리 채운다.
 *   없으면 빈 값으로 두고 경고를 출력한다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONCEPT_DIR = join(ROOT, 'src', 'content', 'concepts');
const CURRICULUM_PATH = join(ROOT, 'src', 'data', 'curriculum.yaml');
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const HEADINGS = [
  ['왜 중요한가', '이 개념이 계산화학에서 어떤 문제를 풀기 위해 필요한지 한두 문단으로 적습니다.'],
  ['직관으로 이해하기', '수식 없이 그림이나 비유로 핵심 아이디어를 설명합니다.'],
  ['수식으로 보기', '핵심 식을 유도 없이 제시하고 각 기호의 뜻을 설명합니다. 단위는 Hartree 기본입니다.'],
  ['직접 해 보기', '독자가 손으로 계산하거나 위젯을 조작해 볼 수 있는 과제를 제시합니다.'],
  ['코드로 확인하기', 'Python(PySCF 등)으로 결과를 재현하는 짧은 예제를 넣습니다.'],
  ['계산화학 실무에서는', '실제 계산 프로그램과 연구 현장에서 이 개념이 어떻게 쓰이는지 적습니다.'],
  ['흔한 오해', '초보자가 자주 빠지는 잘못된 이해와 그 바로잡기를 적습니다.'],
  ['확인 문제', '이해를 점검하는 문제와 해설을 적습니다.'],
];

function fail(msg, code = 1) {
  console.error(`오류: ${msg}`);
  process.exit(code);
}

function warn(msg) {
  console.warn(`경고: ${msg}`);
}

const id = process.argv[2];
if (!id) fail('사용법: node scripts/new-concept.mjs <id>   (예: hartree-fock)', 2);
if (!ID_RE.test(id)) fail(`id "${id}"은(는) 영문 소문자·숫자·하이픈(kebab-case)만 쓸 수 있습니다.`);

const target = join(CONCEPT_DIR, `${id}.mdx`);
if (existsSync(target)) fail(`이미 존재합니다: ${target}  (덮어쓰지 않습니다)`);

// curriculum.yaml에서 같은 id 찾기
let entry;
if (existsSync(CURRICULUM_PATH)) {
  const data = parseYaml(readFileSync(CURRICULUM_PATH, 'utf8')) ?? {};
  entry = (data.concepts ?? []).find((c) => c.id === id);
}
if (!entry) warn(`curriculum.yaml에 "${id}"가 없어 frontmatter를 빈 값으로 둡니다. 직접 채워 주세요.`);

const q = (v) => JSON.stringify(v ?? '');
const list = (arr) => `[${(arr ?? []).map((s) => JSON.stringify(s)).join(', ')}]`;

const frontmatter = [
  '---',
  `title: ${q(entry?.title)}`,
  `titleEn: ${q(entry?.titleEn)}`,
  'aliases: []',
  `level: ${entry?.level ?? ''}`,
  `tracks: ${list(entry?.tracks)}`,
  `summary: ${q(entry?.summary)}`,
  `prerequisites: ${list(entry?.prerequisites)}`,
  'related: []',
  'applications: []',
  'contrasts: []',
  'estimatedMinutes: 30',
  'references:',
  '  - text: "TODO"',
  'status: draft',
  'reviewed: false',
  '---',
];

const body = HEADINGS.flatMap(([title, guide]) => [`## ${title}`, '', `{/* ${guide} */}`, '']);

const content = [...frontmatter, '', ...body].join('\n');

writeFileSync(target, content, { flag: 'wx' });

console.log(`생성: ${target}`);
console.log('작성 지침: docs/content-guide.md');
