# CompChem Atlas 작업지시서 (Work Orders)

기준 문서: [`docs/plan.md`](./plan.md) (계획 v2). 이 문서는 계획을 **하위 모델 서브에이전트에게 그대로 넘길 수 있는 작업 단위(WP)**로 쪼갠 것이다.
계획과 이 문서가 충돌하면 이 문서의 §2 인터페이스 계약이 우선한다.

---

## 0. 운영 체계

### 0-1. 역할
| 역할 | 담당 모델 | 하는 일 |
|---|---|---|
| **총괄(오케스트레이터)** | Fable 5.2 (최상위) | WP 발주, 산출물 검토, 수정 지시, 통합·커밋·push, 게이트 판정, 사용자 보고. **직접 구현은 하지 않는다**(통합 충돌 해소·소규모 수정 제외) |
| **작업자 S** | Opus | 설계 판단·도메인 지식이 필요한 작업: 핵심 라이브러리, Pyodide, PySCF, L3 이상 본문, 커리큘럼 |
| **작업자 A** | Sonnet | 명세가 명확한 구현: 페이지, 위젯, L1–L2 본문 |
| **작업자 B** | Haiku | 기계적 작업: 생성 스크립트, 설정 파일, 일괄 점검 |
| **독립 검토자** | Opus (작성자와 다른 에이전트) | 본문 사실 점검. 작성 과정·결론을 넘겨받지 않고 결과물만 받는다 |
| **최종 승인** | 사용자 | 게이트 G1·G2·G3에서 확인 |

### 0-2. 한 WP의 수명
```
발주(§5 템플릿) → 작업 → 작업자 자체 검증 → 보고(§0-4 양식)
   → 총괄 검토(§6 체크리스트) → [반려: 같은 에이전트에 SendMessage로 수정 지시 | 승인]
   → 총괄이 통합 검증(npm test / build) → 커밋 → 다음 WP
```
- 반려는 **최대 2회**. 3번째도 미달이면 총괄이 상위 등급 모델로 재발주하고 원인을 기록한다.
- 총괄은 보고서의 "통과했다"는 말을 믿지 않고 **검증 명령을 직접 다시 실행**한다.

### 0-3. 병렬 작업 규칙
- 같은 웨이브(§3)의 WP는 한 메시지에서 동시에 발주한다.
- 각 WP는 **소유 파일**이 정해져 있다. 소유 파일 밖은 읽기만 한다. 밖을 고쳐야 하면 고치지 말고 보고서에 "변경 요청"으로 적는다.
- 공유 파일(`package.json`, `astro.config.mjs`, `tsconfig.json`, `src/content.config.ts`, `src/styles/global.css`)은 WP-101 이후 **총괄만** 수정한다. 의존성 추가가 필요하면 보고서에 패키지명·버전·이유를 적는다.
- 병렬 WP는 `isolation: "worktree"`로 실행하고, 총괄이 순서대로 병합한다.
- 작업자는 **커밋·push·PR을 하지 않는다.** 커밋은 총괄이 WP 단위로 한다(메시지: `WP-xxx: 요약`).

### 0-4. 작업자 보고 양식 (모든 WP 공통, 이 형식 그대로)
```
## WP-xxx 보고
1. 생성/수정한 파일 목록
2. 완료 기준별 결과 (기준 번호 — 통과/미달 — 근거: 실행한 명령과 출력 요약)
3. 실행한 검증 명령과 실제 출력의 마지막 20줄
4. 명세와 다르게 한 점과 이유 (없으면 "없음")
5. 변경 요청 (소유 파일 밖 수정, 의존성 추가)
6. 확신이 낮은 부분 / 확인하지 못한 것
```
"확인하지 못한 것"을 숨기지 말 것. 미완료를 완료로 보고하면 반려 사유다.

### 0-5. 전 작업자 공통 금지사항
- 명세에 없는 기능·의존성·파일 추가, 무관한 리팩터링.
- 테스트를 건너뛰거나 비활성화해서 통과시키기, 검증 스크립트의 기준 완화.
- 근거 없는 수치·인용 작성(§4-2). 모르면 비워 두고 보고서 6번에 적는다.
- 사용자 개인 정보(이름, 이메일)를 코드·문서·외부 요청에 넣기.

---

## 1. 공통 규약 (모든 발주에 첨부)

- **스택**: Astro(최신 안정판, 버전 고정) + MDX + React islands, TypeScript strict. Node 22. Python 3.13.
- **언어**: UI·본문은 한국어. 전문 용어는 첫 등장 시 `한국어(English)` 병기. 코드 식별자·주석은 영어.
- **경로**: 내부 링크·정적 자원은 반드시 `src/lib/paths.ts`의 `withBase(path)`를 거친다. 하드코딩된 `/concepts/...` 금지.
- **스타일**: 색·간격은 `src/styles/global.css`의 CSS 변수만 사용. 다크/라이트 모두에서 읽을 수 있어야 한다. 화면 폭 390px에서 가로 스크롤 없음.
- **클라이언트 코드**: 모듈 최상위에서 `window`/`document` 접근 금지(SSR 빌드 깨짐). 무거운 라이브러리(3dmol, plotly, cytoscape)는 `useEffect` 안에서 동적 `import()`.
- **localStorage**: 읽기·쓰기 전부 try/catch, 실패해도 페이지가 정상 동작. 키 접두사 `cca:`.
- **검증 명령**: `npm test`, `npm run validate`, `npm run build`, `python -m pytest python/tests -q`.
- **단위**: 에너지는 Hartree(Ha) 기본, 화학적 비교는 kcal/mol 병기. 길이는 Å(이론 유도에서는 bohr).

---

## 2. 인터페이스 계약 (병렬 작업의 기준. 변경은 총괄만)

### 2-1. ID와 분류
- 개념 id: 영문 kebab-case 단수형, 파일명과 동일 (`src/content/concepts/<id>.mdx`).
- 트랙 id: `math`(A) `quantum-basics`(B) `electronic-structure`(C) `physical-chemistry`(D) `organic`(E) `inorganic`(F) `simulation`(G) `solid-state`(H) `biomolecular`(I) `data-ml`(J) `practice`(K).
- 레벨: 정수 1–5.

### 2-2. 개념 frontmatter (zod 스키마, `src/content.config.ts`)
```yaml
title: string              # 한국어
titleEn: string
aliases: string[]          # 기본 []
level: 1|2|3|4|5
tracks: TrackId[]          # 1개 이상, 첫 번째가 주 트랙
summary: string            # 80자 이내 한 문장
prerequisites: ConceptId[] # 기본 []
related: ConceptId[]
applications: ConceptId[]
contrasts: ConceptId[]
estimatedMinutes: number
references: { text: string, url?: string }[]   # 1개 이상
status: published | draft
reviewed: boolean          # 기본 false. 작업자는 true로 바꾸지 않는다
```

### 2-3. `src/data/curriculum.yaml`
```yaml
tracks: [{ id, code, title, titleEn, color, description }]
levels: [{ level, name, audience, outcome }]
concepts:
  - { id, title, titleEn, level, tracks: [..], prerequisites: [..], summary }
```
같은 id의 MDX가 있으면 MDX가 우선하고 status는 MDX 값. MDX가 없으면 `planned`.

### 2-4. `src/lib/graph.ts` 공개 API
```ts
type Status = 'published' | 'draft' | 'planned';
type EdgeType = 'prerequisite' | 'related' | 'application' | 'contrast';
interface ConceptNode { id; title; titleEn; aliases: string[]; level: 1|2|3|4|5;
  tracks: string[]; summary: string; status: Status; estimatedMinutes?: number }
interface Edge { source: string; target: string; type: EdgeType }
// prerequisite 간선 방향: source = 선수 개념, target = 그것을 필요로 하는 개념
interface Graph { nodes: Map<string, ConceptNode>; edges: Edge[] }

buildGraph(mdx: MdxMeta[], curriculum: Curriculum): Graph
validateGraph(g: Graph): { errors: string[]; warnings: string[] }
getPrerequisites(g, id): ConceptNode[]        // 직접 선수
getLeadsTo(g, id): ConceptNode[]              // 직접 후행
getLearningPath(g, id): string[]              // 선수 폐포 위상정렬, 마지막 원소가 id
getNeighborhood(g, id, hops: number): Graph
isBridge(g, e: Edge): boolean                 // 두 끝의 주 트랙이 다르면 true
toClientJson(g): { nodes: ConceptNode[]; edges: Edge[] }
```
`validateGraph` 오류: 없는 id 참조, prerequisite 순환, 중복 id. 경고: 선수 레벨 > 자기 레벨, 고립 노드.
위상정렬은 결정적이어야 한다(동순위는 level 오름차순 → id 사전순).

### 2-5. 위키링크
`[[id]]` → 링크 텍스트는 해당 개념 `title`. `[[id|표시 문구]]` → 지정 문구.
출력: `<a class="concept-link" data-concept="id" data-status="published|draft|planned" href={withBase('/concepts/id/')}>`.
없는 id는 빌드 오류(파일·줄 번호 포함).

### 2-6. 시각화 위젯 규약 (`src/components/viz/<Name>.tsx`)
- React 함수 컴포넌트 default export. 모든 props 선택적, 기본값으로 단독 동작.
- 반드시 `<VizFrame title hint question>`로 감싼다. `hint` = 조작법 한 줄, `question` = 관찰 질문 한 줄.
- 조작부는 네이티브 `<input type="range">`/`<select>`/`<button>` + `<label>`. 현재 값과 단위를 숫자로 표시.
- 물리 계산은 순수 함수로 분리해 `src/lib/numerics.ts` 또는 `src/lib/physics/<name>.ts`에 두고 Vitest로 검증. 컴포넌트 안에 수식 인라인 금지.
- 2D 차트 = uPlot, 3D 표면 = Plotly(동적 import), 분자 = 3Dmol(동적 import).
- 데이터 파일은 `fetch(withBase('/data/...'))`. 로딩·실패 상태를 화면에 표시.

### 2-7. Python 실습
- 교육 모듈: `python/<name>.py` (numpy + 표준 라이브러리만). 빌드 시 `public/py/`로 복사.
- `<PyRunner module="hf_h2_sto3g" code={...} expected={...} />`: 편집 가능한 코드 영역, "실행" 버튼, 출력 영역. 실행 전에는 `expected`(사전 계산 출력)를 "예상 출력"으로 표시. Pyodide는 **버튼을 누를 때만** 로드.
- 워커 프로토콜: `{type:'run', code, modules:string[]}` → `{type:'status', text}` `{type:'stdout', text}` `{type:'done', ms}` `{type:'error', text}`.

### 2-8. 사전 계산 데이터 (`public/data/`)
- `cubes/<molecule>_<orbital>.cube` (격자 ≤ 40³), `xyz/<name>.xyz`, `<name>.json`.
- 모든 json은 `meta: { method, basis, program: "PySCF x.y.z", script, units }` 포함.
- 생성 스크립트는 `scripts/gen_*.py`, 인자 없이 실행하면 같은 결과를 재생성(결정적).

---

## 3. 실행 순서 (웨이브 단위, 같은 웨이브는 병렬)

| 웨이브 | WP | 끝나면 |
|---|---|---|
| M1-1 | 101 | 빈 사이트가 빌드됨 |
| M1-2 | 102, 104a, 104b, 107, 108, 109 | 핵심 lib·데이터·위젯 재료 |
| M1-3 | 103, 104c, 105, 106 | 페이지와 지도 |
| M1-4 | 110 | 기준 개념 3개 |
| M1-5 | 111, 112 | CI·배포·순회 테스트 → **게이트 G1** |
| M2-1 | 201, 202, 203, 204, 205 | 위젯·학습 기능 |
| M2-2 | 206, 207, 208 | 본문 16개 |
| M2-3 | 209, 210 | 경로·사실 점검 → **게이트 G2** |
| M3-1 | 301, 302, 303, 304 | 데이터·위젯·가이드 |
| M3-2 | 305, 306, 307 | 본문 14개 |
| M3-3 | 308, 309, 310 | 마무리 → **게이트 G3** |

---

## 4. 작업 패키지

표기: **[등급]** S=Opus, A=Sonnet, B=Haiku · **선행** · **소유 파일** · **작업** · **완료 기준(AC)**

### M1. 수직 슬라이스

#### WP-101 프로젝트 스캐폴드 [A] · 선행 없음
- 소유: 루트 설정 파일 전부, `src/styles/`, `src/layouts/Base.astro`, `src/lib/paths.ts`, `src/pages/index.astro`(임시), `LICENSE`, `LICENSE-content`.
- 작업: Astro + MDX + React + remark-math + rehype-katex 설치·설정. `site`/`base`는 환경변수 `SITE_URL`/`BASE_PATH`(기본 `https://jmh-chem.github.io`, `/computer_science_study`). `withBase()` 구현. 전역 CSS 변수(배경·글자·강조, 트랙 색 11개, 레벨 색 5개, 다크/라이트), 헤더(홈·지도·경로·용어집·검색)·푸터·테마 토글이 있는 Base 레이아웃. npm 스크립트 `dev build preview test validate`. Vitest 설정. `.gitignore`.
- AC: ① `npm run build` 성공 ② `npm test` 실행됨(테스트 0개여도 종료 코드 0) ③ `BASE_PATH=/x npm run build` 후 산출물의 내부 링크가 `/x/`로 시작 ④ 수식 `$E=mc^2$`가 있는 샘플 MDX가 KaTeX로 렌더 ⑤ 390px에서 가로 스크롤 없음 ⑥ 의존성 버전이 정확히 고정(`^` 없음).

#### WP-102 스키마·그래프 라이브러리·검증 [S] · 선행 101
- 소유: `src/content.config.ts`, `src/lib/graph.ts`, `src/lib/curriculum.ts`, `scripts/validate.ts`, `tests/graph.test.ts`.
- 작업: §2-2~2-4 그대로 구현. `npm run validate`는 그래프 오류 시 종료 코드 1, 경고는 출력만. `prebuild`에 연결.
- AC: ① §2-4 API 전부 export, 타입 일치 ② 테스트: 순환 검출(자기 참조·3노드 순환), 없는 id, MDX가 curriculum을 덮어씀, `getLearningPath` 결정적 순서, `isBridge`, 다이아몬드 의존에서 중복 없음 — 최소 15개 케이스 통과 ③ 순환이 든 임시 데이터에서 `npm run validate`가 순환 경로를 출력하고 1로 종료.

#### WP-104a 전체 커리큘럼 지도 [S] · 선행 101
- 소유: `src/data/curriculum.yaml`.
- 작업: `docs/plan.md` §1·§2를 기준으로 11개 트랙 × 5개 레벨에 걸쳐 **180–220개** 개념. §4-3의 33개 id는 표의 id·레벨·트랙을 그대로 쓴다. 각 개념에 정확한 선수 관계(직접 선수만, 2–4개 권장)와 한 줄 요약.
- AC: ① 트랙마다 12개 이상, 레벨마다 20개 이상 ② 모든 개념이 L1 개념까지 선수 사슬로 닿음(고립 0) ③ 순환 0, 선수 레벨 역전 경고 5개 이하 ④ 트랙 간 선수 간선 30개 이상(분야 연결 확보) ⑤ id 중복·규칙 위반 0 ⑥ 요약에 수치 주장 없음.
- 주의: 실재하고 통용되는 개념·방법명만. 불확실한 항목은 넣지 말고 보고서에 후보로 적는다.

#### WP-104b 용어집 초판 [A] · 선행 101
- 소유: `src/data/terms.yaml`.
- 작업: `{ ko, en, abbr?, avoid?: string[], note? }` 150개 이상. 대한화학회 용어를 우선하고, 통용 표기가 갈리는 경우 `avoid`에 비권장 표기를 적는다. §4-3 개념들의 핵심 용어를 모두 포함.
- AC: ① 150개 이상, en 중복 0 ② 확신 없는 번역은 `note: "확인 필요"` 표시 ③ yaml 파싱 성공.

#### WP-107 수치 라이브러리 + 2D 위젯 2개 [A] · 선행 101
- 소유: `src/lib/numerics.ts`, `src/lib/physics/{pib,huckel}.ts`, `src/components/viz/{VizFrame,ParticleInBox,HuckelSolver}.tsx`, `tests/{numerics,pib,huckel}.test.ts`.
- 작업: `jacobiEigen(sym)`(고유값 오름차순, 고유벡터 정규직교), `hermite(n,x)`, `assocLaguerre`, `trapz`. ParticleInBox: n(1–8)·L 슬라이더, ψ와 |ψ|² 토글, 에너지 준위 사다리. HuckelSolver: 분자 선택(에틸렌, 알릴, 부타디엔, 사이클로부타디엔, 벤젠, 헥사트리엔) → 준위도(α, β 단위)·전자 채움·선택한 MO의 계수를 원자 위 원 크기/색으로.
- AC: ① 테스트: 벤젠 고유값 {α+2β, α+β×2, α−β×2, α−2β}, 부타디엔 ±1.618β·±0.618β(1e-6), 상자 에너지가 n²에 비례, ψ_n 수치 정규화 1(1e-3) ② 두 위젯 §2-6 준수 ③ 키보드만으로 조작 가능.

#### WP-108 Python 실습 기반 [S] · 선행 101
- 소유: `python/**`, `src/components/code/**`, `scripts/copy-python.mjs`.
- 작업: `hf_h2_sto3g.py`(Szabo–Ostlund 방식 s형 가우스 적분 직접 구현, 반복마다 에너지 출력), `huckel.py`, `pib_fd.py`(유한차분). pytest. PyRunner + 워커(§2-7). `expected` 값은 CPython 실행 결과를 그대로 사용.
- AC: ① pytest: H₂ R=1.4 bohr 총 에너지 −1.1167 Ha(±1e-3), 휘켈 벤젠, 유한차분 E₁ 상대오차 < 1% ② 브라우저에서 "실행" 전 pyodide 네트워크 요청 0건(Playwright로 확인) ③ 실행 후 출력의 최종 에너지가 CPython 결과와 6자리 일치 ④ 파이썬 예외가 출력 영역에 표시되고 재실행 가능 ⑤ 네트워크 실패 시 안내 문구 + 예상 출력 유지.

#### WP-109 MO 데이터 + 3D 뷰어 [A] · 선행 101
- 소유: `scripts/gen_mo_cubes.py`, `public/data/cubes/**`, `public/data/xyz/**`, `public/data/mo_index.json`, `src/components/viz/{MoleculeViewer,MOViewer}.tsx`.
- 작업: PySCF(RHF/STO-3G 또는 6-31G, 실험 구조 근방 고정 좌표)로 H₂, H₂O, 에틸렌, 부타디엔, 벤젠의 주요 MO cube 생성. `mo_index.json`에 분자별 오비탈 목록·에너지·점유수·meta. MOViewer: 분자·오비탈 선택, 등가면 값 슬라이더, 양/음 위상 두 색.
- AC: ① 스크립트 재실행 시 동일 결과 ② cube 파일 각 1.5MB 이하, 총 15MB 이하 ③ 벤젠 π MO 6개가 식별되어 index에 표시 ④ 뷰어가 회전·확대되고 로딩/실패 상태 표시 ⑤ json meta 완비.

#### WP-103 위키링크 + 미리보기 카드 [A] · 선행 102
- 소유: `src/plugins/remark-concept-links.ts`, `src/components/content/ConceptHoverCard.tsx`, `tests/concept-links.test.ts`.
- AC: ① §2-5 출력 형식 ② 코드 블록·인라인 코드·수식 안의 `[[..]]`는 변환 안 함 ③ 없는 id → 파일·줄 포함 오류 ④ 호버/포커스 시 카드(제목·레벨·요약), 터치 기기에서는 그냥 이동 ⑤ 테스트 8개 이상.

#### WP-104c 커리큘럼 문서 생성기 [B] · 선행 104a
- 소유: `scripts/gen-curriculum-doc.mjs`, `docs/curriculum.md`(생성물).
- AC: ① 트랙별·레벨별 표, 개념 수 통계, 추천 교재 섹션(교재 목록은 발주 시 총괄이 제공) ② 재실행 시 동일 출력.

#### WP-105 페이지·레이아웃 [A] · 선행 101, 102
- 소유: `src/layouts/Concept.astro`, `src/pages/**`(index 포함, map 제외), `src/components/content/{LevelBadge,TrackTag,ConceptCard,Callout}.astro`.
- 작업: 홈(소개, 레벨 5개 카드, 트랙 11개, 최근 개념), 개념 페이지(계획 §4 템플릿 순서, 선수/다음/관련/응용/비교 목록, "검토 전" 배지, planned 개념은 "준비 중" 안내 + 선수·후행 목록), 트랙·레벨 목록, 용어집(`terms.yaml` + aliases, 초성/알파벳 색인), 검색(Pagefind), about.
- AC: ① curriculum의 모든 id에 대해 `/concepts/<id>/` 생성 ② 깨진 내부 링크 0 ③ 검색에서 "하트리", "Hartree", "HF" 모두 해당 개념이 나옴 — 안 되면 원인과 대안(Fuse 병행)을 보고 ④ 390px·다크모드 정상.

#### WP-106 지식 그래프 [A] · 선행 102
- 소유: `src/components/graph/**`, `src/pages/map.astro`.
- 작업: 전체 지도(fcose, 색=주 트랙, 테두리 굵기=레벨, 점선=planned, 다리 간선 강조, 트랙·레벨·상태 필터, 이름 검색, 클릭 시 사이드 패널), 로컬 그래프(dagre 좌→우, 2홉), 768px 미만 기본은 GridMap(트랙×레벨 격자), 그래프는 버튼으로.
- AC: ① 200노드에서 초기 배치 3초 이내, 필터 반응 즉시 ② 노드 클릭 → 패널 → 개념 페이지 이동 ③ 로컬 그래프에서 현재 개념 강조 ④ 범례 표시 ⑤ 그래프 없이도 GridMap으로 전 개념 접근 가능.

#### WP-110 작성 가이드 + 기준 개념 3개 [S] · 선행 103, 105, 107, 108, 109
- 소유: `docs/content-guide.md`, `src/content/concepts/{particle-in-a-box,huckel-theory,scf-procedure}.mdx`.
- 작업: §4-1·4-2 규칙으로 3개 완성. 그 과정에서 굳어진 문체·분량·컴포넌트 사용법·좋은 예/나쁜 예를 content-guide로 정리(이후 본문 작업자의 유일한 지침서).
- AC: §4-1 전 항목 + content-guide만 읽고 새 개념을 쓸 수 있을 만큼 구체적.

#### WP-111 CI·배포·README·스캐폴드 [B] · 선행 M1-3
- 소유: `.github/workflows/{ci,deploy}.yml`, `README.md`, `scripts/new-concept.mjs`.
- AC: ① ci: push/PR에서 test·validate·build·pytest ② deploy: main push 시 Pages 배포(공식 actions, 버전 고정) ③ `npm run new:concept -- <id>`가 템플릿 MDX 생성, 이미 있으면 거부 ④ README에 로컬 실행·콘텐츠 추가·Pages 설정 방법.

#### WP-112 브라우저 순회 테스트 [A] · 선행 M1-4
- 소유: `tests/e2e/**`, `playwright.config.ts`.
- 작업: 빌드 산출물을 preview로 띄워 모든 published 개념 + 홈·지도·용어집·검색 순회.
- AC: ① 페이지별 콘솔 오류 0, 4xx 요청 0 ② 위젯 캔버스 존재 확인 ③ SCF 실습 실행 → 에너지 문자열 확인 ④ 데스크톱(1280)·모바일(390)·다크 스크린샷을 `tests/e2e/screenshots/`에 저장 ⑤ `--trace off`.

**게이트 G1** — 총괄이 §6-3 수행 후 사용자에게 스크린샷과 함께 보고. 사용자가 문체·깊이·디자인을 확인하면 M2 진행.

### M2. 양자화학 척추

| WP | 등급 | 내용 | 소유 | 핵심 AC |
|---|---|---|---|---|
| 201 | A | HarmonicOscillator(Morse 비교), VariationalDemo, BasisSetFit | `viz/` 해당 파일, `lib/physics/{ho,variational,sto}.ts`, 테스트 | E_v 간격 균일, 최적 α=8/9π·E=−4/3π Ha(1e-6), STO-3G가 1G보다 겹침 큼 |
| 202 | S | OrbitalViewer: 수소 실수 오비탈 n≤4 해석해 → 격자 → 3Dmol 등가면, 방사 분포 그래프 | `viz/OrbitalViewer.tsx`, `lib/physics/hydrogen.ts`, 테스트 | 수치 정규화 1(1e-2), 방사상 마디 n−l−1개, 2p_x/2p_y/2p_z 방향 올바름 |
| 203 | A | PES3D: Müller–Brown 표면, 극소·안장점 표시, 시작점 클릭 → 최급강하/뉴턴 경로 | `viz/PES3D.tsx`, `lib/physics/mullerbrown.ts`, 테스트 | 알려진 극소 3개·안장점 2개 좌표에서 기울기 ≈ 0, Plotly는 동적 로드 |
| 204 | A | ProgressToggle, Quiz, Deeper, LevelSetting, 선수 개념 완료 체크, 지도 진도 오버레이 | `components/content/` 해당 파일, `lib/progress.ts`, 테스트 | localStorage 차단 환경에서도 동작, Deeper가 내 레벨 이하 자동 펼침, Quiz 해설 표시 |
| 205 | A(문항 S) | 레벨 진단 퀴즈 10문항 → 추천, 표기·단위 규약 페이지, 단위 변환기 | `data/placement-quiz.yaml`, `pages/guide/conventions.astro`, `pages/placement.astro`, `lib/units.ts` | 변환 상수 CODATA 값과 일치(1 Ha = 627.5095 kcal/mol = 27.2114 eV = 2625.50 kJ/mol), 문항마다 측정 레벨·정답·해설 |
| 206 | A | 본문 B1: eigenvalue-problem, operators-observables, schrodinger-equation, harmonic-oscillator, hydrogen-atom | 해당 mdx | §4-1 |
| 207 | S | 본문 B2: variational-principle, born-oppenheimer, potential-energy-surface, slater-determinant, lcao-molecular-orbitals, geometry-optimization | 해당 mdx | §4-1 |
| 208 | S | 본문 B3: basis-sets, hartree-fock, density-functional-theory, aromaticity, first-calculation | 해당 mdx | §4-1, first-calculation의 PySCF 예시는 실제 실행해 출력 첨부 |
| 209 | A | 학습 경로 1·2 + 경로 페이지(단계 목록, 진도 막대, 예상 총 시간) | `content/paths/*.yaml`, `pages/paths/**` | 경로 순서가 선수 관계와 모순 없음(검증 스크립트에 추가 요청) |
| 210 | S(독립) | M2 본문 16개 사실 점검 | 없음(읽기 전용, 보고서만) | §6-2 양식의 지적 목록 |

**게이트 G2** — 지적 사항 반영·재검증 후 사용자 보고.

### M3. 분야 확장

| WP | 등급 | 내용 | 소유 | 핵심 AC |
|---|---|---|---|---|
| 301 | S | PySCF 데이터: H₂ 해리(RHF/UHF/FCI/CASSCF(2,2), cc-pVDZ, 0.4–4.0 Å), H₂O 정상모드, HCN⇌HNC 완화 스캔 | `scripts/gen_{h2_dissociation,normal_modes,hcn_isomerization}.py`, 해당 `public/data/` | RHF가 해리 극한에서 FCI보다 뚜렷이 높음, H₂O 모드 3개(굽힘 < 대칭 신축 < 비대칭 신축), 스캔 프로필에 극대 1개, meta 완비 |
| 302 | A | CrystalField, ForceFieldTerms, ButaneTorsion, BoltzmannPopulation, JacobsLadder, ScalingChart, DissociationCurve | `viz/` 해당 파일, `lib/physics/` 해당, 테스트 | d⁴–d⁷에서 Δ와 P 대소에 따라 고/저스핀 전환, Td는 eg 아래·t2 위, 볼츠만 분율 합 1 |
| 303 | S | SymmetryViewer(대칭 요소 표시), NormalModeViewer, LJMolecularDynamics(2D, 속도 Verlet, 에너지 그래프, RDF) | `viz/` 해당 파일, `lib/physics/{lj,symmetry}.ts`, 테스트 | NVE에서 총 에너지 표류 < 1%/1000스텝(dt 기본값), 점군 표시 H₂O C₂ᵥ·NH₃ C₃ᵥ·CH₄ T_d·벤젠 D₆ₕ |
| 304 | S(데이터)+A(페이지) | 방법 선택 가이드 결정 트리 | `data/method-guide.yaml`, `pages/guide/method-selection.astro` | 각 추천에 근거 개념 링크와 "한계" 문구, 특정 범함수 추천은 벤치마크 문헌 인용 |
| 305 | A | 본문 C1: vibrational-analysis, molecular-symmetry, crystal-field-theory, force-fields, conformational-analysis | 해당 mdx | §4-1 |
| 306 | S | 본문 C2: electron-correlation, post-hf-methods, xc-functionals, transition-state, statistical-thermochemistry, molecular-dynamics, solvation-models | 해당 mdx | §4-1 |
| 307 | S | 본문 C3: casscf(L4), second-quantization(L5) | 해당 mdx | §4-1, `<Deeper>` 3층 이상, 유도 단계 생략 없음 |
| 308 | A | 학습 경로 3·4, BridgeBox("다른 분야에서는"), 진도 내보내기/가져오기 | 해당 파일 | 다리 간선이 있는 모든 개념에 BridgeBox 자동 표시 |
| 309 | S(독립) | M3 본문 14개 사실 점검 | 읽기 전용 | §6-2 |
| 310 | A | 성능·접근성 점검과 수정 제안, 전체 순회 테스트 갱신 | `tests/e2e/**`, 보고서 | 개념 페이지 초기 JS ≤ 200KB(gzip), 이미지·캔버스 대체 텍스트, 대비 4.5:1, 순회 콘솔 오류 0 |

**게이트 G3** — 최종 보고, main 병합 여부는 사용자가 결정.

### 4-1. 본문 WP 공통 완료 기준
1. `docs/content-guide.md` 템플릿의 섹션 순서 준수, 분량 본문 1,800–3,500자(L4–L5는 상한 없음).
2. "직관" 섹션은 수식 없이 읽힌다. 수식 전개는 `<Deeper level={n}>` 안.
3. 선수 개념을 `[[..]]`로 3개 이상(선수 사슬이 그보다 짧으면 있는 만큼), 전체 위키링크 6개 이상. 다른 트랙 개념 링크 1개 이상.
4. "흔한 오해" 2개 이상, `<Quiz>` 3문항 이상(해설 포함).
5. "실무에서의 의미"에 **언제 실패하는가/한계** 명시.
6. 참고문헌 1개 이상(교재는 장 번호까지).
7. §4-3 표의 "반드시 다룰 것"을 전부 포함, 지정 위젯 배치.
8. `npm run validate`·`npm run build` 통과, KaTeX 오류 0.
9. frontmatter는 `status: published`, `reviewed: false`.

### 4-2. 사실성 규칙 (본문·위젯·데이터 공통)
- 수치는 다음 중 하나에 근거: ⓐ 이 레포의 테스트가 검증한 값 ⓑ `public/data/*.json` ⓒ 인용한 교재·논문. 본문 수치 옆에 주석 `{/* src: ... */}`으로 출처를 남긴다.
- 근거를 댈 수 없는 수치·연도·인명·인용은 쓰지 않는다. "대략", "보통" 같은 표현으로 얼버무려 넣지 않는다.
- 논문 인용은 저자·학술지·연도까지 확신할 때만. DOI를 지어내지 않는다.
- 근사·모형은 적용 범위를 함께 쓴다.

### 4-3. 개념별 지시 (반드시 다룰 것)
| id | 반드시 다룰 것 | 위젯 |
|---|---|---|
| particle-in-a-box | E_n = n²h²/8mL², ψ_n = √(2/L)·sin(nπx/L), 마디 n−1개, 영점 에너지, 공액 폴리엔 흡수와의 연결, 유한차분 수치해 | ParticleInBox, PyRunner(pib_fd) |
| huckel-theory | α·β의 의미, 영년 방정식, 에틸렌 α±β, 부타디엔 α±1.618β·α±0.618β, 벤젠 α±2β·α±β(중근), 비편재화 에너지, 방법의 한계 | HuckelSolver, PyRunner(huckel) |
| scf-procedure | Roothaan 식 FC=SCε, 추측→Fock→대각화→밀도→수렴 판정 순환, damping·DIIS 개요, 수렴 실패 시 대처, H₂/STO-3G 예 | PyRunner(hf_h2_sto3g) |
| eigenvalue-problem | Av=λv, 에르미트 행렬의 실수 고유값·직교 고유벡터, 일반화 고유값 문제 예고, 대각화 비용 O(N³) | PyRunner(eigh) |
| operators-observables | 연산자·고유함수, 에르미트성, 기댓값, 교환자와 불확정성 | — |
| schrodinger-equation | 시간 의존/비의존 식, 해밀토니안, 경계조건이 양자화를 낳음, 분자 해밀토니안의 다섯 항 | — |
| harmonic-oscillator | E_v=(v+½)ħω, ω=√(k/μ), 영점 에너지, 에르미트 다항식, Morse와 비조화성, IR과의 연결 | HarmonicOscillator |
| hydrogen-atom | E_n=−1/(2n²) Ha, 양자수 n·l·m, 방사상 마디 n−l−1·각 마디 l, 실수 오비탈, 방사 분포 함수 | OrbitalViewer |
| first-calculation | 입력의 다섯 요소(좌표·전하·다중도·방법·기저), 단일점→최적화→진동수 순서, 출력에서 확인할 것(수렴·에너지·허수 진동수), 단위 | 코드 예시(PySCF, ORCA, Gaussian) |
| variational-principle | 시도함수 에너지 ≥ 바닥상태 에너지, 선형 변분과 영년 방정식, 수소 원자 가우스 시도함수 최적 α=8/9π·E=−4/3π≈−0.4244 Ha | VariationalDemo |
| born-oppenheimer | 핵·전자 질량비, 핵 고정 전자 문제, PES 개념의 출발점, 근사가 깨지는 경우 예고 | — |
| potential-energy-surface | 3N−6 차원, 정류점(극소·안장점), 기울기·헤시안, 반응 좌표 | PES3D |
| slater-determinant | 반대칭 요구, 스핀 오비탈, 파울리 배타 원리의 유도, Hartree 곱과의 대비, 교환 구멍 | — |
| lcao-molecular-orbitals | H₂⁺ 결합·반결합, 겹침 적분, 결합 차수, H₂O의 MO | MOViewer |
| aromaticity | 4n+2 규칙의 휘켈 근거, 반방향족, 벤젠의 안정화, 계산 지표 개요(Deeper) | HuckelSolver, MOViewer(벤젠) |
| basis-sets | STO와 GTO(cusp·꼬리), 축약, 최소/분할 원자가/분극/확산, Pople·Dunning·def2 계열, BSSE와 CBS 외삽(Deeper) | BasisSetFit |
| hartree-fock | 평균장, Fock 연산자, 쿨롱 J·교환 K, Koopmans 정리, RHF/UHF/ROHF, 상관 에너지의 정의, 형식적 N⁴ 스케일링 | — |
| density-functional-theory | Hohenberg–Kohn 두 정리, Kohn–Sham 방정식, E_xc, HF와의 비교, 자기상호작용 오차·분산 누락 | — |
| geometry-optimization | 기울기, 최급강하·뉴턴·준뉴턴(BFGS), 수렴 기준, 좌표계 선택, 극소 확인은 진동수 계산으로 | PES3D(경로) |
| vibrational-analysis | 질량 가중 헤시안, 정상모드 3N−6(선형 3N−5), 허수 진동수의 의미, 조화 근사와 스케일링 인자, IR 세기와 쌍극자 미분, ZPE | NormalModeViewer |
| molecular-symmetry | 대칭 요소와 조작, 점군 판정 흐름, H₂O C₂ᵥ·NH₃ C₃ᵥ·CH₄ T_d·벤젠 D₆ₕ, 지표표 맛보기, 계산에서의 활용 | SymmetryViewer |
| crystal-field-theory | O_h의 t₂g/e_g 분리, Δ_o, Δ_t=4/9Δ_o, CFSE, d⁴–d⁷ 고/저스핀, 분광화학 계열, 리간드장으로의 확장, 스핀상태 에너지 계산의 어려움 | CrystalField |
| force-fields | 결합·각·비틀림·비결합 항의 함수형, 원자 유형과 매개변수화, 주요 힘장 계열, 한계(결합 절단 불가), 분극 힘장 | ForceFieldTerms |
| conformational-analysis | 부탄 anti/gauche(차이 약 0.9 kcal/mol)와 회전 장벽, 볼츠만 가중, 형태 탐색 방법, 계산 워크플로 | ButaneTorsion |
| electron-correlation | E_corr = E_exact − E_HF, 동적·정적 상관, H₂ 해리에서 RHF 실패, UHF의 스핀 오염, 쿨롱 구멍 | DissociationCurve |
| post-hf-methods | CI(절단과 크기 일관성), MP2(N⁵), CCSD(N⁶), CCSD(T)(N⁷), FCI, 느린 기저 수렴, 국소 근사 개요 | ScalingChart |
| xc-functionals | LDA→GGA→meta-GGA→hybrid→double hybrid, 단계별 대표 범함수, 분산 보정, 범위 분리, 선택 지침과 벤치마크 | JacobsLadder |
| transition-state | 1차 안장점, 허수 진동수 1개, TS 탐색법 개요, IRC로 연결 확인, Eyring 식 k=(k_BT/h)·exp(−ΔG‡/RT) | PES3D, HCN⇌HNC 프로필 |
| statistical-thermochemistry | 병진·회전·진동·전자 분배함수, RRHO, ZPE와 열 보정 → H·S·G, 저진동수 문제, 표준 상태 보정(1 atm→1 M, 298 K에서 1.89 kcal/mol) | BoltzmannPopulation |
| molecular-dynamics | 운동 방정식, velocity Verlet, 시간 간격 선택, 주기 경계, 열욕·압력욕, 평형화와 생산, RDF | LJMolecularDynamics |
| solvation-models | 암시적(PCM·COSMO·SMD)과 명시적, 공동, 용매화 자유에너지, 한계(특이적 상호작용), 클러스터–연속체 접근 | — |
| casscf | 정적 상관과 다참조성, 활성 공간 (n,m), 동적 상관 보완(NEVPT2·CASPT2), 활성 공간 선택 지침, H₂ (2,2)의 올바른 해리 | DissociationCurve |
| second-quantization | 생성·소멸 연산자, 반교환 관계, 2차 양자화 해밀토니안, 정규 순서와 Wick 정리, 여기 연산자와 CC로의 연결 | — |

---

## 5. 발주 프롬프트 템플릿 (총괄 → 작업자)

서브에이전트는 이 대화 내용을 모른다. 아래를 채워 **그 자체로 완결된** 지시를 보낸다.

```
당신은 CompChem Atlas(계산화학 학습 웹사이트, Astro 정적 사이트) 프로젝트의 작업자입니다.
레포: /home/user/computer_science_study

[작업] WP-xxx <제목>
[목표] <이 WP가 끝나면 무엇이 가능해지는지 1–2문장>

[먼저 읽을 것]
- docs/work-orders.md 의 §0-5, §1, §2, 그리고 WP-xxx 항목 (본문 작업이면 §4-1~4-3, docs/content-guide.md)
- <참고할 기존 파일 경로>

[소유 파일 — 이것만 생성·수정]
<목록>

[할 일]
<WP 항목의 작업 내용 + 총괄이 덧붙이는 구체 사항>

[완료 기준]
<AC 번호 목록 그대로>

[제약]
- 소유 파일 밖은 수정 금지. 필요하면 보고서의 "변경 요청"에 적을 것.
- 의존성 추가 금지(필요 시 변경 요청). 커밋·push 금지.
- 근거 없는 수치·인용 금지(§4-2).
- 이미 확인된 사항: <총괄이 배제한 접근, 알려진 함정>

[검증] 끝내기 전에 직접 실행: <명령 목록>
[보고] docs/work-orders.md §0-4 양식 그대로. 미완료·불확실한 부분을 숨기지 말 것.
```

독립 검토자(210, 309)에게는 작성자의 보고서나 총괄의 의견을 주지 않는다. 파일 경로, §4-1~4-3, §6-2 양식만 준다.

---

## 6. 총괄 검토 절차

### 6-1. 모든 WP 공통
1. 보고서 6항목이 다 있는가. 완료 기준마다 근거가 있는가.
2. `git status`/`git diff --stat`으로 **소유 파일 밖 변경이 없는지** 확인.
3. 검증 명령을 직접 재실행(`npm test && npm run validate && npm run build`, 해당 시 pytest).
4. diff를 읽는다: 계약(§2) 위반, 명세 외 추가, 테스트 약화, 하드코딩 경로, 최상위 `window` 접근.
5. 위젯·페이지는 브라우저로 실제 조작해 본다(Playwright 스크린샷, 390px·다크 포함).
6. 판정: 승인 / 반려(기준 번호 + 구체적 수정 지시). 승인 시 커밋.

### 6-2. 본문 사실 점검 양식 (독립 검토자 산출물)
개념마다:
```
### <id>
- 판정: 통과 / 수정 필요 / 재작성 필요
- 오류(사실·수식·단위·부호): [위치] 내용 → 올바른 내용 (근거)
- 근거 없는 주장: [위치] 내용
- 누락(§4-3 "반드시 다룰 것" 대비):
- 오해를 부를 표현:
- 레벨 적합성(진입 레벨 독자가 "직관" 섹션을 이해할 수 있는가):
- 링크·용어(terms.yaml 불일치):
```
총괄은 "오류" 항목을 **직접 재확인한 뒤** 원 작성자에게 수정 지시한다. 검토자와 작성자가 엇갈리면 총괄이 교재 근거로 판정한다.

### 6-3. 게이트 점검 (G1/G2/G3)
- 전체 검증 명령 통과, 순회 테스트 콘솔 오류 0, 깨진 링크 0.
- 해당 마일스톤 WP 전부 승인·커밋·push.
- 무작위 개념 3개를 총괄이 처음부터 끝까지 읽고 위젯을 조작.
- 사용자 보고: 완료 범위, 스크린샷, 알려진 한계, 미해결 변경 요청, 다음 마일스톤 범위.

---

## 7. 위험과 대응
| 위험 | 대응 |
|---|---|
| 병렬 작업 충돌 | 소유 파일 분리, worktree 격리, 공유 파일은 총괄만 |
| 계약 불일치(예: 그래프 API를 다르게 가정) | §2를 발주에 반드시 포함, 계약 변경은 총괄이 전 WP에 공지 |
| 본문의 그럴듯한 오류 | §4-2 사실성 규칙 + 독립 점검 + 총괄 재확인 + `reviewed: false` 유지 |
| 하위 모델이 미완료를 완료로 보고 | 총괄이 검증 명령 직접 재실행, 반려 2회 후 등급 상향 |
| CDN·네트워크 의존(Pyodide) | 버전 고정, 실패 시 예상 출력 대체 |
| 범위 팽창 | WP에 없는 것은 "변경 요청"으로만, 게이트에서 사용자와 결정 |

---

## 8. 총괄 공지 (계약 보충)
- **2026-11-30 · WP-101 승인 후**: 설치된 스택은 Astro 7.4 / React 19 / Vitest 5 / TypeScript 6. Astro 7의 기본 마크다운 처리기는 remark/rehype 플러그인을 실행하지 않으므로, 모든 remark/rehype 플러그인은 `astro.config.mjs`의 `markdown.processor: unified({...})` 안에 등록한다(총괄이 등록). `mdx({ remarkPlugins })`는 쓰지 않는다.
- 같은 웨이브의 작업자는 같은 작업 디렉토리를 공유한다(소유 파일이 겹치지 않음). 따라서 ① 자기 테스트만 실행(`npx vitest run tests/<자기 파일>`), ② 빌드 확인은 `npx astro build --outDir <스크래치 경로>`로 `dist/`를 건드리지 않게, ③ 다른 작업자의 진행 중 파일에서 나는 오류는 고치지 말고 보고서에 적는다.
- **WP-108 승인 후**: Pyodide 워커의 `error` 메시지에 `phase: 'load' | 'run'` 필드 추가(로드 실패와 파이썬 예외 구분). `python/*.py`의 주석은 한국어(교재 역할). 수렴 과정을 보여 주는 예제는 `run_scf_heh()`(HeH⁺, Szabo–Ostlund −2.860662 Ha).
- **WP-104a·b 승인 후**: 커리큘럼 220개 확정. 표기: 퍼텐셜(포텐셜 ✕), basis set = 기저 집합 / basis function = 기저 함수, normal mode = 정상 모드. 본문은 `src/data/terms.yaml`을 따른다.
- **빌드 시 그래프 접근**: 페이지·엔드포인트는 `src/lib/site-graph.ts`의 `getSiteGraph()`(→ `{ graph, curriculum }`)만 사용한다(총괄 소유). 클라이언트 컴포넌트는 이를 import하지 않고 props/JSON으로 받는다.
- **2026-12-01 · 게이트 G1 통과(사용자 승인), M2 시작**: 본문 지침은 `docs/content-guide.md`가 유일한 기준. 분량은 공백 제외 1,800–3,500자. Playwright는 `/opt/node-tools/node_modules/playwright`(레포에서 해석 안 되면 `createRequire`로). island 조작 전 `astro-island[ssr]` 속성이 사라질 때까지 대기(수화 완료). 순회 점검은 `npm run build && node tests/e2e/crawl.mjs --no-shots`.
- 새 위젯은 `src/pages/dev/viz-<wp>.astro` 데모 페이지를 함께 만들고, 보고서에 "컴포넌트 카탈로그 항목"(import 경로, props와 기본값, 사용 예 1개)을 적는다. 총괄이 content-guide (f)에 반영한다.
- **2026-12-04 · 게이트 G2 통과(사용자 승인), M3 시작**: 본문의 실제 계산 예는 `scripts/examples/*.py`(PySCF) + `python/expected/*.txt`에 근거. 검증 명령에 `python scripts/check-pyrunner-expected.py` 추가. "방법마다 에너지 기준점이 다르다"는 설명은 틀림 — 총에너지 비교 설명은 "근사마다 절대 오차가 다르다"로.
- **M3 데이터 계약(`public/data/`, 모두 `meta` 포함)**:
  - `h2_dissociation.json`: `{ meta, R: number[] (Å), curves: { "RHF": number[], "UHF": number[], "FCI": number[], "CASSCF(2,2)": number[] } (Ha), uhfS2: number[], atomLimit: number (2·E(H), 같은 기저, Ha) }`
  - `h2o_normal_modes.json`: `{ meta, atoms: {el,x,y,z}[] (Å), modes: { index, frequency (cm⁻¹), label, displacements: [dx,dy,dz][] (최대 변위 1로 정규화) }[] }`
  - `hcn_isomerization.json`: `{ meta, coordinate: {name, unit}, points: { angle, energy (Ha), relEnergy (kcal/mol), xyz: [el,x,y,z][] }[] }`
  - `butane_torsion.json`: `{ meta, points: { dihedral (deg), energy (Ha), relEnergy (kcal/mol), xyz: [el,x,y,z][] }[] }`
- **WP-301 승인 후(데이터 계약 보충)**: 실제 JSON은 계약 필드에 더해 `meta.equilibrium`, `meta.cfPoint {R,…}`(H₂), `modes[].kind`·`symmetry`, `meta.geometry`·`zpe`(H₂O), `meta.reactant`·`product`·`maxPoint`·`ts`(HCN), `meta.antiGaucheGap`·`barriers`·`gaucheDihedral`(부탄)을 갖는다. H₂의 `meta.method`는 문자열 배열. 최적화가 있는 생성 스크립트는 결정성을 위해 단일 스레드로 실행한다.
- 표기 확정: "관측 가능량"(띄어 씀), "유효 코어 퍼텐셜", "보른–오펜하이머".

---

## 9. M4. 본문 확장 1차 (2026-12-06, 사용자 승인)

목표: 이미 게시된 본문이 선수 개념으로 요구하거나 자주 링크하는데 "준비 중"인 개념 19개를 채운다. 규칙은 §4-1(완료 기준), §4-2(사실성), `docs/content-guide.md` 그대로. 새 위젯은 만들지 않는다 — 기존 위젯 카탈로그(content-guide (f))와 `Chart`, PyRunner만 쓴다. 위젯이 꼭 필요하면 보고서에 "변경 요청"으로 적는다.

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 401 | A | vector-and-matrix, differential-equation, wave-particle-duality, quantum-tunneling | 행렬 곱·전치·에르미트·유니터리와 양자화학에서의 쓰임 / 변수 분리, 경계 조건이 양자화를 낳는 과정 / 드브로이 파장 수치 예, 이중 슬릿 / 사각 장벽 투과 확률(질량·폭·높이 의존), 수소 이동 반응에서의 의미 |
| 402 | A | rigid-rotor, many-electron-atom, boltzmann-distribution, chemical-kinetics | E_J=BJ(J+1), 축퇴도 2J+1, 회전 상수와 결합 길이 / 가림과 유효 핵전하, 쌓음 원리·훈트 규칙, 오비탈 근사의 한계 / 분율 식, kT 크기 감각(298 K에서 0.593 kcal/mol), 축퇴도 포함 / 속도 법칙·차수, 아레니우스 식, 속도 결정 단계, 전이상태 본문으로 연결 |
| 403 | S | dirac-notation, generalized-eigenvalue-problem, numerical-optimization, statistical-ensemble | 브라·켓·완전성 관계, 행렬 원소와 기저 전개 / FC=SCε가 나오는 이유, 겹침 행렬, 대칭 직교화(S^-1/2)와 선형 종속 / 최급강하·뉴턴·준뉴턴(BFGS), 수렴 기준, 구조 최적화와의 관계 / NVE·NVT·NPT, 분배함수와의 관계, 에르고딕 가정, 요동 |
| 404 | S | unrestricted-hartree-fock, noncovalent-interaction, dispersion-correction | RHF/UHF/ROHF 차이, 스핀 오염 ⟨S²⟩, 언제 무엇을 쓰는가 / 정전기·유도·분산·교환 반발 분해, 수소 결합·π 쌓임, BSSE와 카운터포이즈 / 준국소 범함수가 분산을 놓치는 이유, D3·D4·비국소(VV10) 개요, 감쇠 함수, 한계 |
| 405 | S | configuration-interaction, moller-plesset-perturbation-theory, coupled-cluster-theory, density-matrix | 들뜸 행렬식 전개, 브릴루앙 정리, 절단 CI의 크기 일관성 문제, FCI 비용 / 분할 해밀토니안, E(0)+E(1)=E_HF, MP2 식, 발산 사례와 적용 한계 / 지수 가설, 크기 일관성, CCSD 방정식의 구조, (T), T1 진단 / 1-RDM·2-RDM, 자연 오비탈과 점유수, 순수·혼합 상태, HF의 멱등성 |
| 406 | S(독립) | M4 본문 19개 사실 점검 | §6-2 양식 |

공통 주의:
- 수치는 레포 안 근거(테스트, `python/expected/*.txt`, `public/data/*.json`, `scripts/examples/*.py` 실행 결과)나 인용 교재에서만. 새 계산이 필요하면 `scripts/examples/<개념>_*.py`를 추가해 실제 실행하고 출력 파일을 `python/expected/`에 둔다(PySCF 2.15.1 설치됨).
- `post-hf-methods`, `electron-correlation`, `casscf`, `xc-functionals`와 내용이 겹치는 개념은 그 본문을 먼저 읽고, 개요를 반복하지 말고 한 단계 깊이 들어간다. 수치가 겹치면 같은 근거 파일의 같은 값을 쓴다.
- 표기는 `src/data/terms.yaml` 우선. 확정 표기: 전이금속(붙여 씀), 자유 에너지(띄어 씀), 묄러–플레세트, 용매화 모형, 스핀 다중도.
- `curriculum.yaml`, `terms.yaml`, 공용 컴포넌트는 총괄 소유 — 바꿀 것이 있으면 보고서에 적는다.

- **2026-12-06 · M4 통합**: 표기 확정 — 들뜸 연산자(여기 연산자 ✕), 이합체(이량체 ✕), 가려막기(가림 ✕), 기저 집합 중첩 오차. 선수 사슬이 3개보다 짧은 개념은 선수 링크를 있는 만큼만. 사실 점검에서 반복된 유형: 스캔 최대점을 장벽으로 쓰기, 중간 기저 계산값을 기준값처럼 쓰기, 초분자 MP2−HF 차이를 분산으로 읽기, 스핀 오비탈/공간 오비탈 관례 혼용.

---

## 10. M5. 본문 확장 2차 (2026-12-08, 사용자 승인)

목표: M4 뒤에도 게시 본문이 선수 개념으로 요구하거나 자주 링크하는 "준비 중" 개념 21개. 규칙은 §9(M4)와 같다: §4-1, §4-2, `docs/content-guide.md`, 새 위젯 없음(기존 위젯·`Chart`·PyRunner), 수치는 레포 근거나 인용 문헌에서만, PySCF 예는 `scripts/examples/` + `python/expected/`.

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 501 | A | chemical-bonding-and-lewis-structure, resonance-and-hybridization, stereochemistry, periodic-trend, coordination-compound | 이온·공유 결합, 루이스 구조·형식 전하·옥텟 규칙의 한계 / 공명 구조의 의미(실제 구조 사이의 진동이 아님), sp·sp²·sp³, 혼성이 모형이라는 점과 MO 관점 연결 / 카이랄성, R/S·E/Z, 거울상·부분입체 이성질체, 계산에서 입체 정보가 좌표에 들어가는 방식 / 유효 핵전하로 설명하는 반지름·이온화 에너지·전기음성도 경향과 예외 / 리간드·배위수·기하 구조, 산화수와 d 전자 수 세기, 결정장 본문으로 연결 |
| 502 | A | multivariable-calculus, probability-and-statistics, law-of-thermodynamics, chemical-equilibrium, classical-mechanics | 편미분·기울기·헤시안·다중 적분, PES와의 연결 / 확률 분포·기댓값·분산, 표본 평균의 오차(표준 오차), 상관된 표본 / 0–3법칙, U·H·S·G·A, 상태 함수 / ΔG° = −RT ln K, 1 kcal/mol 오차가 K에 주는 영향, 표준 상태 / 뉴턴·라그랑주·해밀턴 형식, 위상 공간, 에너지 보존, MD와의 연결 |
| 503 | S | electron-spin, angular-momentum, perturbation-theory, term-symbol | 슈테른–게를라흐, 스핀 1/2과 파울리 행렬, 스핀 오비탈, 스핀 다중도 / 교환 관계, 사다리 연산자, L²·L_z 고유값, 구면 조화 함수 / 레일리–슈뢰딩거 1·2차 식 유도, 축퇴 섭동, 수렴하지 않는 경우(MP 본문 연결) / 두 각운동량의 결합, ^{2S+1}L_J, 훈트 규칙으로 바닥 항 찾기, 미시 상태 세기 |
| 504 | S | numerical-integration, iterative-diagonalization, periodic-boundary-condition, group-theory | 사다리꼴·심프슨·가우스 구적, DFT 격자(방사×각도, 베케 분할)와 격자 오차 / 멱법→란초스→데이비드슨, 왜 큰 CI 행렬에서 몇 개 고유값만 구하는가, 선조건자 / 최소 영상 규약, 절단 반경과 상자 크기, 유한 크기 효과, 장거리 정전기는 다음 본문으로 / 군의 공리, 표현과 지표표, 기약 표현, 직적과 선택 규칙, molecular-symmetry와 겹치지 않게 한 단계 깊이 |
| 505 | S | transition-state-theory, basis-set-superposition-error, spin-state-energetics | 준평형 가정에서 아이링 식 유도, 전달 계수·재교차, 변분 TST, 표준 상태와 단위 / CP 보정 절차와 한계, 분자 내 BSSE, 2점·3점 CBS 외삽식과 HF·상관 에너지를 따로 외삽하는 이유 / 고스핀–저스핀 에너지 차가 범함수의 정확한 교환 비율에 민감한 이유, 실제 계산 예(작은 Fe(II) 착물 등), 기준 방법의 한계 |
| 506 | S(독립) | M5 본문 21개 사실 점검 | §6-2 양식 |

M4 사실 점검에서 반복된 오류 유형(작성 전에 읽을 것):
- 스캔 최대점을 장벽으로 쓰기, 중간 크기 기저의 계산값을 기준값처럼 쓰기, 초분자 MP2−HF 차이를 분산으로 읽기, 스핀 오비탈/공간 오비탈 관례 혼용.
- 퀴즈 해설의 산수 오류(제곱근·자릿수), 위젯 조작 안내가 실제 위젯 상태와 다른 경우(값을 되돌리는 단계 누락), "~만", "항상", "가장 중요" 같은 한정 없는 일반화.
- 교재 장 번호를 기억으로 적기 — 확실하지 않으면 장 번호 없이 책과 주제만.

## 11. M6. 본문 확장 3차 (2026-12-09, 사용자 승인)

목표: 선수 개념이 모두 게시돼 있거나 같은 묶음 안에서 채워지는 "준비 중" 개념 22개. 이 묶음으로 유기·생체·고체·데이터·실무 트랙의 입구(L1)가 열린다. 규칙은 §9·§10과 같다: §4-1, §4-2, `docs/content-guide.md`, 새 위젯 없음(기존 위젯·`Chart`·PyRunner), 수치는 레포 근거나 인용 문헌에서만, PySCF 예는 `scripts/examples/` + `python/expected/`, 패키지 추가 설치 금지(RDKit·ASE 등 없음. 필요한 예는 NumPy로 직접 구현하거나 정성적으로).

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 601 | A | acid-base-chemistry, reaction-mechanism-basics, spectroscopy-basics, amino-acid-and-protein-structure, crystal-structure | 브뢴스테드·루이스 정의, pKa와 ΔG의 관계, 짝염기 안정화 요인 / 굽은 화살표, 친핵체·친전자체, 중간체와 전이상태의 구분, 반응 좌표 그림 / 빛과 물질의 에너지 준위, 전이 에너지와 파장·파수 환산, 선택 규칙의 뜻, 회전·진동·전자 영역 / 20개 아미노산의 분류, 펩타이드 결합, 1–4차 구조, 이면각 φ·ψ / 격자와 기저, 단위 세포, 브라베 격자, 밀러 지수, 분율 좌표 |
| 602 | A | linux-command-line, python-basics, numpy-scientific-computing, molecular-file-format, smiles-notation | 파일·경로·파이프·권한, 계산 작업에서 실제로 쓰는 명령 / 자료형·반복·함수, 계산화학 예로 / 배열·브로드캐스팅·선형대수, 반복문 대신 벡터화 / xyz·pdb·mol·cube 형식의 구조와 단위(Å vs bohr), 형식에 없는 정보(전하·스핀·결합) / SMILES 문법(원자·결합·가지·고리·방향족·입체), 하나의 분자에 여러 SMILES, 3D 정보가 없다는 점 |
| 603 | A | fourier-transform, finite-difference-method, energy-minimization, water-model | 푸리에 급수→변환, 불확정성(폭의 곱), 이산 변환과 나이퀴스트, 스펙트럼·평면파와의 연결 / 미분의 차분 근사와 오차 차수, 수치 기울기·헤시안의 간격 선택(절단 vs 반올림 오차) / 최속 강하·켤레 기울기, 힘장 최소화와 양자 구조 최적화의 차이, 극소 하나만 찾는다는 한계 / 3·4·5점 모형(SPC/E, TIP3P, TIP4P 등), 매개변수가 맞춰진 성질과 못 맞추는 성질, 강체·분극 없음의 한계 |
| 604 | S | population-analysis, eighteen-electron-rule, quantum-chemistry-software, regression-and-classification | 멀리컨·뢰브딘·자연(NPA)·정전기 퍼텐셜 맞춤 전하, 기저 의존성, 전하가 관측 가능량이 아니라는 점 / 전자 세기(공유·이온 모형), 9개 원자가 오비탈과 MO 근거, 규칙이 깨지는 경우(16전자 평면 사각형, 앞전이 금속) / 주요 프로그램의 분류(가우스 기저·평면파, 상용·오픈), 같은 방법도 기본 설정(격자·수렴·동결 코어)에 따라 수치가 다르다는 점, 버전·키워드 기록 / 선형 회귀·최소 제곱, 과적합과 정규화, 분류의 지표, 화학 데이터의 예 |
| 605 | S | direct-inversion-in-iterative-subspace, effective-core-potential, monte-carlo-simulation, thermostat-barostat | 오차 벡터 FDS−SDF, 외삽 계수의 작은 연립방정식 유도, 실제 SCF 수렴 비교, 실패하는 경우 / 원자가만 다루는 이유, 큰 코어·작은 코어, 스칼라 상대론 효과를 담는 방식, 짝이 맞는 기저 집합 / 메트로폴리스 기준과 세부 균형 유도, 수용률, MD와의 비교(동역학 없음) / 속도 재조정·베렌센·노제–후버·랑주뱅, 어떤 것이 정준 분포를 주는가, 압력 조절, 열욕이 동역학을 바꾼다는 점 |
| 606 | S(독립) | M6 본문 22개 사실 점검 | §6-2 양식 |

M4·M5 사실 점검에서 반복된 오류 유형(작성 전에 읽을 것):
- §10의 목록 전체.
- 계산 결과로 모형을 "반박"하는 논리 비약(예: 정준 MO의 모양으로 혼성 그림을 틀렸다고 하기). 같은 파동함수의 다른 표현인지 먼저 따질 것.
- 식에 붙는 조건 누락(등온, 가역, 표준 상태, 대칭 사용 여부). 조건 없이 쓴 식은 오류로 본다.
- 인용한 근거 파일의 내용과 본문 문장이 다른 경우, 형제 본문의 수치와 모순되는 정성 서술("차이가 작다" 등). 관련 본문을 먼저 읽을 것.
- 이 페이지에 놓인 위젯의 처음 설정이 아니라 컴포넌트 기본값을 기준으로 쓴 안내·퀴즈.
- 코드 주석의 수학 용어 오용(대각 우세, 게르시고린 등), 비교 실험에서 조건(출발 벡터 등)을 통일하지 않은 것.
- 계산에 쓴 전하·스핀·구조 출처를 본문에 밝히지 않은 것.

## 12. M7. 본문 확장 4차 (2026-12-09, 사용자 승인)

M6가 끝나기 전에 승인됐으므로 둘로 나눈다. 규칙은 §11과 같다(공통 지시서, 반복된 오류 유형 포함).

**4차-가 (즉시 발주: 선수 개념이 M5까지 모두 게시됨)**

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 701 | S | matrix-decomposition, time-dependent-perturbation-theory, molecular-property | LU·촐레스키·QR·SVD·고유값 분해의 쓰임, 조건수, 저차원 근사(밀도 맞춤·촐레스키 분해 적분으로 이어짐) / 상호작용 묘사, 1차 전이 진폭, 페르미 황금률, 조화 섭동과 공명, 전이 쌍극자와 선택 규칙 / 에너지의 미분으로서의 성질(쌍극자·편극률·힘·진동수), 기댓값 vs 응답, 유한 장 방법과 해석적 미분 |
| 702 | S | semiempirical-method, jahn-teller-effect, benchmarking | NDDO 계열의 근사(무엇을 버리고 매개변수화하는가), 휘켈→확장 휘켈→NDDO→DFTB/xTB의 흐름, 매개변수화 범위 밖에서의 실패 / 축퇴 전자 상태와 대칭을 낮추는 변형(정리의 조건: 비선형·공간 축퇴), d⁹·고스핀 d⁴ 팔면체, 2차(유사) 얀–텔러 / 기준값의 출처(고수준 계산 vs 실험), 오차 통계(MAE·RMSE·최대 오차), 벤치마크 집합, 자기 계에 맞는 검증, 오차 상쇄 |

**4차-나 (M6 통합 뒤 발주: M6 본문을 선수로 요구)**
frontier-molecular-orbital-theory, substituent-effect, pka-calculation, reaction-mechanism-calculation, magnetic-resonance-basics, reciprocal-lattice, bloch-theorem, molecular-fingerprint, model-validation, protein-ligand-binding, bonding-analysis, long-range-electrostatics, density-fitting(701의 matrix-decomposition 뒤), hpc-job-scheduler 가운데 M6 검증 결과를 보고 확정한다.

## 13. M8. 본문 확장 5차 (2026-12-09, 사용자 승인)

M6·M7이 진행 중일 때 승인됐다. 선수 개념이 M5까지 모두 게시된 L4 개념 9개를 먼저 쓴다. 규칙은 §11과 같다. L4 본문의 본보기는 `casscf.mdx`. L4는 유도와 한계를 `<Deeper level={4}>`·`{5}`로 깊게 두되, 본문 첫 절(직관)은 L2 독자도 따라올 수 있게 쓴다. 동시에 작업자가 많으므로 PySCF 계산은 단일 스레드·작은 계·메모리 2 GB 이내로.

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 801 | S | rrkm-theory, tunneling-correction, marcus-theory | 미시정준 속도 상수 k(E) = N‡(E−E₀)/hρ(E), 빠른 IVR 가정, 린데만–힌셜우드와 압력 의존(fall-off), 상태 수 세기 / 위그너·에카르트·작은 곡률(SCT) 보정의 가정과 적용 범위, 교차 온도, 동위원소 효과 / 재배열 에너지 λ와 ΔG°로 쓴 활성화 자유 에너지 유도, 역전 영역, 전자 결합과 단열·비단열, λ의 계산법(4점법) |
| 802 | S | relativistic-quantum-mechanics, multireference-perturbation-theory, ab-initio-molecular-dynamics | 디랙 방정식의 4성분 구조와 큰·작은 성분, 스칼라 상대론 효과와 스핀–궤도 결합의 분리, DKH·ZORA·X2C의 생각 / CASPT2·NEVPT2의 0차 해밀토니안, 침입 상태와 준위 이동, IPEA, 활성 공간 의존성 / 보른–오펜하이머 MD와 카–파리넬로 MD, 시간 간격·SCF 수렴과 에너지 보존, 비용과 도달 가능한 시간 규모 |
| 803 | S | spin-crossover, magnetic-exchange-coupling, force-field-parameterization | 전이 온도 T½ = ΔH/ΔS, 진동 엔트로피의 역할, 에너지 차 수 kcal/mol 오차가 T½에 주는 영향, 협동성 / 하이젠베르크 해밀토니안(부호·인자 관례 명시), 대칭 깨진 DFT와 야마구치 식, 스핀 사영 / 결합·각·이면각·전하 매개변수를 양자 계산에서 얻는 절차(이면각 스캔 맞춤, RESP 개념), 전이성과 과적합, 검증 |

## 14. M9. 본문 확장 4차-나 (2026-12-09, 사용자 승인)

§12에서 미뤄 둔 14개를 모두 확정한다. 규칙은 §11과 같다(공통 지시서 `m6-common.md`, §10·§11의 반복 오류 유형). M6–M8 점검에서 더해진 반복 오류 유형:
- 표본 몇 개의 범위를 전체 범위처럼 쓰기, 한 번의 실행 결과에서 원인을 단정하기("…로 해석됩니다"로 한정하거나 근거 출력을 추가한다).
- 위젯에 없는 기능(원자 선택, 거리 표시 등)이나 표시되지 않는 자릿수를 안내하기. 컴포넌트 코드를 읽고 쓴다.
- 퀴즈 오답 해설의 산수, 정답 위치가 모두 같은 번호.
- 용어집 확정 표기: 일중항, 준위 이동, 침입자 상태, 분극률, 깨진 대칭, 스핀 사영, 규제(regularization), 특이값, 저랭크 근사, 직교 좌표, 의사퍼텐셜, 확산 함수, 암시적 용매 모형, 이면각, 분자동역학.
- 동시 빌드는 `.astro/.prerender`를 공유해 ERR_MODULE_NOT_FOUND로 실패할 수 있다. 다시 돌리면 된다.

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 901 | S | frontier-molecular-orbital-theory, substituent-effect, pka-calculation, reaction-mechanism-calculation | HOMO–LUMO 상호작용과 2차 섭동 근거, 친핵체·친전자체, 고리화 첨가의 궤도 대칭(우드워드–호프만과의 관계), FMO의 한계(전하 조절 반응, 입체 효과) / 유도·공명 효과, 하메트 식(σ, ρ)과 선형 자유 에너지 관계, 계산으로 본 치환기 효과(탈양성자화 에너지 등 실제 계산), 한계 / 열역학 순환, 기체상 자유 에너지와 용매화 자유 에너지, 표준 상태 보정(1 atm→1 M), 양성자의 용매화 자유 에너지 문제, 상대 pKa와 등전자 반응, 오차 1.36 kcal/mol = 1 pKa 단위 / 반응 경로 계산의 전체 작업 흐름(반응물·생성물 최적화 → TS 탐색 → 진동수 → IRC → 열화학 → 용매), 형태 탐색, 자유 에너지 프로파일과 속도 결정 상태, 흔한 실패(잘못된 TS, 낮은 진동수 모드, 표준 상태) |
| 902 | A | magnetic-resonance-basics, reciprocal-lattice, bloch-theorem | 제만 분리와 라머 진동수, 화학적 이동(가려막기)과 스핀–스핀 결합의 뜻, NMR과 EPR의 차이, 볼츠만 분포 차가 작은 이유, 계산과의 연결(가려막기 텐서는 2차 미분) / 역격자 벡터의 정의(a_i·b_j = 2πδ_ij), 푸리에 급수와의 관계, 브릴루앙 영역, 밀러 지수·면 간격과의 관계, 회절 조건 / 블로흐 정리의 진술과 병진 대칭 유도, 결정 운동량 k, 띠와 띠틈이 생기는 까닭(1차원 모형 계산), k점 표본화로의 연결. reciprocal-lattice를 먼저 쓴다 |
| 903 | A | molecular-fingerprint, model-validation, protein-ligand-binding | 분자를 고정 길이 벡터로(부분 구조 키, 원형 지문 ECFP의 원리), 타니모토 유사도, 해시 충돌, 한계(3D·입체 정보). RDKit이 없으므로 NumPy로 원리만 구현 / 훈련·검증·시험 분할, k겹 교차 검증, 자료 누출, 화학 자료의 골격 분할, 외삽과 적용 영역, 지표의 불확도 / 결합 상수 K_d와 ΔG°의 관계, 결합을 이루는 상호작용(수소 결합, 소수성, 정전기, 분산), 엔탈피–엔트로피 보상, 유도 적합과 형태 선택, 도킹·자유 에너지 계산으로의 연결 |
| 904 | S | bonding-analysis, long-range-electrostatics, density-fitting, hpc-job-scheduler | 결합 차수(멀리컨·마이어·위버그), 국소화 오비탈과 NBO, QTAIM의 결합 임계점, 에너지 분해 분석은 이름과 역할, 방법 의존성 / 쿨롱 합의 조건부 수렴, 에발트 합(실공간·역공간 분리와 가우스 가리기), PME와 격자 보간, 차단의 문제, 중성 조건 / 오비탈 곱을 보조 기저로 전개(쿨롱 계량), 3중심 적분, RI-J·RI-K·RI-MP2, 보조 기저의 짝, 오차의 크기와 상쇄(실제 계산), 촐레스키 분해와의 관계 / 작업 스케줄러가 하는 일, SLURM 작업 스크립트의 요소(코어·메모리·시간·큐), 스레드와 MPI, 메모리와 스크래치, 병렬 효율과 암달 법칙, 흔한 실패 |

## 15. M10. 본문 확장 6차 (2026-12-09, 사용자 승인)

M9까지 게시되면 선수 개념이 모두 갖춰지는 L2–L3 개념 18개를 쓴다. 규칙은 §11·§14와 같다(공통 지시서 `m6-common.md`, §10·§11·§14의 반복 오류 유형). M9 점검에서 더해진 것:
- 부호가 입자마다 다른 양(전자와 양성자의 자기 모멘트 등)을 한 문장으로 뭉뚱그리기, "일반적으로"로 쓴 근사 결과(조건을 적는다).
- 형제 본문의 실습을 다른 주장의 예로 끌어다 쓸 때 그 실습의 조건(자료 범위 등)을 확인하지 않기.
- 모형 값으로 꾸민 예를 현상의 증거처럼 쓰기("모형 값으로 꾸민 예에서"로 한정).
- 용어집 확정 표기 추가: 차폐(NMR shielding; 가려막기는 핵전하 screening 전용), 콘–샴, k점, 초세포, 밴드·밴드 갭·밴드 구조, 차단 에너지, 적외선 세기.
- 교재 장 번호는 확신이 없으면 빼고 책 이름과 주제만 적는다.
- ASE·RDKit·scikit-learn·PyTorch는 설치돼 있지 않다. PyRunner는 NumPy만 쓴다. 설치되지 않은 라이브러리의 코드는 실행 블록이 아닌 일반 코드 블록으로 보이고 "이 사이트에서는 실행되지 않는다"고 밝히며, 출력 값을 지어내지 않는다.

| WP | 등급 | 본문 | 반드시 다룰 것 |
|---|---|---|---|
| 1001 | S | time-dependent-dft, nmr-parameter-calculation, pericyclic-reaction, selectivity-prediction | 선형 응답 TDDFT와 카시다 방정식의 구조, 단열 근사, 탐–댄코프 근사, 실패 사례(전하 이동·뤼드베리·이중 들뜸)와 범위 분리 범함수, 진동자 세기. PySCF로 작은 분자의 들뜬 에너지 계산 / 차폐 텐서와 게이지 원점 문제(GIAO), 스핀–스핀 결합의 네 기여(이름과 역할), 기저·범함수 의존성, 기준 물질과 선형 보정, 형태 평균 / 고리화 첨가·전자 고리화·시그마 결합 자리 옮김, 우드워드–호프만 규칙과 궤도 대칭 보존, 방향족 전이 상태, 열·광 조건의 차이, 휘켈 계산으로 보이기 / 커틴–해밋 원리, ΔΔG‡와 선택성 비의 관계(1.36 kcal/mol ↔ 10배, 298 K), 위치·입체·거울상 선택성, 오차 요구 수준과 형태 표본화 |
| 1002 | A | tight-binding-model, plane-wave-basis, k-point-sampling | 밀착 결합 근사와 1차원 사슬의 분산 E(k) = α + 2β cos ka, 휘켈 이론과의 관계, 2원자 기저와 갭, 그래핀은 이름과 결과만 / 블로흐 함수의 평면파 전개, 차단 에너지와 기저 크기, 체계적 수렴, 핵 근처 진동과 의사퍼텐셜이 필요한 이유, FFT와 실공간 격자 / 브릴루앙 영역 적분, 몽크호스트–팩 격자, 대칭 축약, 금속과 번짐(smearing), 수렴 시험, 초세포와 k점의 관계. 1차원 모형으로 수렴 보이기 |
| 1003 | A | neural-network, gaussian-process-regression, quantitative-structure-activity-relationship, dataset-and-benchmark | 다층 퍼셉트론, 활성화 함수, 역전파와 경사 하강, 과적합과 규제. NumPy로 작은 신경망 학습 / 핵 함수와 사전·사후 분포, 예측 평균과 분산, 하이퍼매개변수(길이 눈금·잡음), 비용 O(N³), 핵 릿지 회귀와의 관계. NumPy 구현 / 기술자와 활성의 관계, 선형 모형에서 비선형으로, 적용 영역, 활성 절벽, 검증 원칙(model-validation과 연결) / 화학 자료 집합의 종류와 한계(이름을 들 때는 확실한 것만), 기준 방법의 수준, 분할과 누출, 벤치마크 과적합, 통계 지표(MAE·RMSE·최대 오차)의 차이 |
| 1004 | A | protein-data-bank, biomolecular-force-field, organometallic-reaction, ase-and-rdkit | PDB 형식(ATOM/HETATM 열 구성), 분해능·R 인자·B 인자의 뜻, 빠진 원자·수소·대체 형태·양성자화 상태 등 계산 전 준비, 실험 방법별 차이. NumPy로 PDB 조각 읽기 / 생체분자 힘장의 계열(이름과 설계 철학), 물 모형, 1–4 상호작용과 전하 유도 방식, 고정 전하의 한계, 힘장–물 모형 조합 / 산화성 첨가·환원성 제거·이동 삽입·β-수소 제거·금속 교환의 정의와 산화수·전자 수 변화, 18전자 규칙과의 관계, 계산에서의 주의(스핀 상태·분산·용매) / 두 라이브러리의 역할(원자 구조·계산기 인터페이스 대 화학정보학), 대표 객체와 흐름, 설치되지 않았으므로 실행 블록 없이 코드 예시만 |
| 1005 | S | parallel-computing, md-engine-usage, method-basis-selection | 공유 메모리(OpenMP)와 분산 메모리(MPI), 암달의 법칙과 강·약 스케일링, 병렬 효율 측정, 양자화학·MD에서 병렬화되는 부분, 과다 할당의 문제. NumPy로 암달 곡선 계산 / MD 실행의 표준 흐름(구조 준비→에너지 최소화→평형화→생산), 시간 간격·구속·차단·PME 설정의 근거, 출력 주기와 궤적 분석, 엔진 이름은 일반적 수준으로(입력 문법을 지어내지 않는다) / 목적(구조·에너지·장벽·들뜬 상태·비공유)별 방법·기저 선택 절차, 비용–정확도, 기저 외삽과 보정, 검증(벤치마크·상위 방법 단일점), 방법 선택 가이드 페이지와 연결 |
