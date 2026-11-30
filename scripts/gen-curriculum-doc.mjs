// WP-104c: src/data/curriculum.yaml -> docs/curriculum.md
// 실행: node scripts/gen-curriculum-doc.mjs
// 출력은 결정적이다(날짜·시간 없음). 생성물을 직접 고치지 말 것.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src/data/curriculum.yaml');
const OUT = path.join(ROOT, 'docs/curriculum.md');

const BOOKS = [
  '- 양자화학 입문: McQuarrie & Simon, *Physical Chemistry: A Molecular Approach*; Atkins & Friedman, *Molecular Quantum Mechanics*',
  '- 전자구조 이론: Szabo & Ostlund, *Modern Quantum Chemistry*; Helgaker, Jørgensen & Olsen, *Molecular Electronic-Structure Theory*',
  '- 계산화학 전반: Jensen, *Introduction to Computational Chemistry*; Cramer, *Essentials of Computational Chemistry*',
  "- 밀도범함수 이론: Koch & Holthausen, *A Chemist's Guide to Density Functional Theory*; Parr & Yang, *Density-Functional Theory of Atoms and Molecules*",
  '- 분자 시뮬레이션: Frenkel & Smit, *Understanding Molecular Simulation*; Allen & Tildesley, *Computer Simulation of Liquids*; Tuckerman, *Statistical Mechanics: Theory and Molecular Simulation*',
  '- 고체 전자구조: Martin, *Electronic Structure: Basic Theory and Practical Methods*',
  '- 물리유기화학: Anslyn & Dougherty, *Modern Physical Organic Chemistry*',
  '- 무기화학·군론: Cotton, *Chemical Applications of Group Theory*',
  '- 통계역학: McQuarrie, *Statistical Mechanics*',
];

// 표 셀 이스케이프: 파이프 문자와 줄바꿈
const cell = (s) => String(s ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();

const data = parse(readFileSync(SRC, 'utf8'));
const { tracks, levels, concepts } = data;

const trackById = new Map(tracks.map((t) => [t.id, t]));
const conceptById = new Map(concepts.map((c) => [c.id, c]));

// 주 트랙 = tracks[0]
const primaryTrack = (c) => c.tracks[0];

// 검증: 모든 참조가 존재해야 한다
for (const c of concepts) {
  for (const t of c.tracks) {
    if (!trackById.has(t)) throw new Error(`개념 ${c.id}: 알 수 없는 트랙 ${t}`);
  }
  if (!levels.some((l) => l.level === c.level)) throw new Error(`개념 ${c.id}: 알 수 없는 레벨 ${c.level}`);
  for (const p of c.prerequisites ?? []) {
    if (!conceptById.has(p)) throw new Error(`개념 ${c.id}: 알 수 없는 선수 개념 ${p}`);
  }
}

const sortedTracks = [...tracks].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
const sortedLevels = [...levels].sort((a, b) => a.level - b.level);
const levelNums = sortedLevels.map((l) => l.level);

const edgeCount = concepts.reduce((n, c) => n + (c.prerequisites ?? []).length, 0);

// 트랙 × 레벨 매트릭스 (주 트랙 기준)
const matrix = new Map(); // code -> Map(level -> count)
for (const t of sortedTracks) matrix.set(t.id, new Map(levelNums.map((n) => [n, 0])));
for (const c of concepts) {
  matrix.get(primaryTrack(c)).set(c.level, matrix.get(primaryTrack(c)).get(c.level) + 1);
}

const colTotals = new Map(levelNums.map((n) => [n, 0]));
let grand = 0;
const rowTotals = new Map();
for (const t of sortedTracks) {
  const row = matrix.get(t.id);
  let rt = 0;
  for (const n of levelNums) {
    const v = row.get(n);
    colTotals.set(n, colTotals.get(n) + v);
    rt += v;
  }
  rowTotals.set(t.id, rt);
  grand += rt;
}
if (grand !== concepts.length) throw new Error(`합계 불일치: ${grand} != ${concepts.length}`);

const L = [];
const push = (...lines) => L.push(...lines);
let emittedRows = 0; // 트랙별 개념 표에 실제로 찍힌 개념 행 수

push('# CompChem Atlas 커리큘럼 지도', '');
push('이 문서는 src/data/curriculum.yaml 에서 자동 생성됩니다. 직접 고치지 마세요.', '');

// 한눈에 보기
push('## 한눈에 보기', '');
push(`- 전체 개념 수: ${concepts.length}`);
push(`- 선수 관계 수: ${edgeCount}`);
push('- 아래 표는 개념의 주 트랙(첫 번째 트랙) 기준 개수입니다.', '');
push('| 트랙 | ' + levelNums.map((n) => `L${n}`).join(' | ') + ' | 합계 |');
push('|---|' + levelNums.map(() => '---:').join('|') + '|---:|');
for (const t of sortedTracks) {
  const row = matrix.get(t.id);
  push(`| ${cell(`${t.code}. ${t.title}`)} | ` + levelNums.map((n) => row.get(n)).join(' | ') + ` | ${rowTotals.get(t.id)} |`);
}
push('| **합계** | ' + levelNums.map((n) => `**${colTotals.get(n)}**`).join(' | ') + ` | **${grand}** |`, '');

// 레벨
push('## 레벨', '');
push('| 레벨 | 이름 | 대상 | 도달 목표 |');
push('|---|---|---|---|');
for (const l of sortedLevels) {
  push(`| L${l.level} | ${cell(l.name)} | ${cell(l.audience)} | ${cell(l.outcome)} |`);
}
push('');

// 트랙별 개념
push('## 트랙별 개념', '');
for (const t of sortedTracks) {
  push(`### ${t.code}. ${t.title} (${t.titleEn})`, '');
  push(t.description, '');
  const own = concepts.filter((c) => primaryTrack(c) === t.id);
  for (const l of sortedLevels) {
    push(`#### L${l.level} ${l.name}`, '');
    const rows = own
      .filter((c) => c.level === l.level)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (rows.length === 0) {
      push('_이 레벨에 개념이 없습니다._', '');
      continue;
    }
    push('| 개념 | 영어 | 선수 개념 | 요약 |');
    push('|---|---|---|---|');
    for (const c of rows) {
      const pre = (c.prerequisites ?? []).map((p) => conceptById.get(p).title);
      push(`| ${cell(c.title)} | ${cell(c.titleEn)} | ${pre.length ? cell(pre.join(', ')) : '—'} | ${cell(c.summary)} |`);
      emittedRows += 1;
    }
    push('');
  }
}

// 추천 교재
push('## 추천 교재', '');
push(...BOOKS, '');

if (emittedRows !== concepts.length) {
  throw new Error(`개념 행 수 불일치: 표 ${emittedRows} != 데이터 ${concepts.length}`);
}

const doc = L.join('\n').replace(/\n+$/, '') + '\n';
writeFileSync(OUT, doc, 'utf8');

console.log(`wrote ${path.relative(ROOT, OUT)}`);
console.log(`${concepts.length} concepts, ${edgeCount} prerequisite edges`);
