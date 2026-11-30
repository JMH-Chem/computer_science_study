# 계산화학 학습 플랫폼 "CompChem Atlas(계산화학 아틀라스)" — 구체화 계획 (v2, 검토·보완판)

## Context
- 사용자는 입문자부터 교수급까지 계산화학 지식을 한곳에 모아 전문가를 키우는 웹 플랫폼을 원함. 유기·물리·무기·양자화학 등 전 분야를 아우르고, 개념들이 서로 연결되어 "타고타고" 이어지며, 각 개념을 시각화해 쉽게 이해하게 하는 것이 핵심.
- 사용자가 고른 것: **MVP 사이트까지 구현**, **정적 사이트**(로그인 없음, 진도는 브라우저 저장), **한국어 본문 + 영어 용어 병기**, 시각화 4종 모두(**지식 그래프 / 3D 분자·오비탈 / 인터랙티브 그래프 / 브라우저 내 Python 실행**).
- 레포 `JMH-Chem/computer_science_study`는 비어 있음(커밋 없음, public). 개발 브랜치 `claude/sharp-allen-jiyx4v`.
- 확인된 환경: Node 22, Python 3.13, PySCF 2.15(PyPI), jsDelivr CDN(Pyodide) 접근 가능. public 레포라 GitHub Pages 무료 배포 가능.
- "어떤 지식이 필요한지 모르겠다" → **전체 커리큘럼 지도(약 200개 개념, 11개 트랙 × 5개 레벨)**를 1차 결과물로 만들고, 본문이 없는 개념도 "준비 중" 노드로 지도에 표시.

## v1 대비 보완한 점 (검토 결과)
| 문제 | 보완 |
|---|---|
| MVP가 한 번에 너무 큼(개념 31 + 위젯 16) | **3개 마일스톤**으로 분할, 각 마일스톤이 단독으로 배포 가능(§6) |
| 한 개념 = 한 레벨이라 "같은 개념을 레벨별로 다르게" 보는 요구를 못 담음 | 개념은 `level`(진입 레벨)을 갖되 본문은 **레벨 층**(`<Deeper level>`)으로 구성 + 전역 **"내 레벨" 설정**으로 자동 펼침. 큰 주제는 여러 노드로 분할 |
| 관계가 선수/관련뿐이라 분야 간 연결이 약함 | 관계 유형 추가: `applications`(응용), `contrasts`(비교). 트랙을 넘는 연결은 **"다리(bridge)"**로 강조 표시 |
| 교수급까지가 목표인데 L4–L5 본문 표본이 없음 | L4 1개(`casscf`), L5 1개(`second-quantization`) 표본 추가 → 고급 템플릿 검증 |
| Claude 초안의 정확성 보장 장치 부족 | 수치·공식은 **스크립트/테스트로 검증된 값만** 본문에 기재, 개념별 사실 점검 체크리스트, `reviewed` 배지, 교재 장·절 인용 필수(§7) |
| 병렬 작성 시 문체·깊이 불일치 위험 | **기준 개념 3개**를 먼저 완성해 사용자 확인 → 그 뒤 배치 작성 |
| 용어 번역 불일치 | `src/data/terms.yaml`을 용어 단일 출처로(대한화학회 용어 우선), 빌드 시 미등록 용어 경고, 표기·단위 규약 페이지 |
| 무거운 라이브러리(Plotly ~3.5MB, Pyodide ~10MB) | 2D 차트는 경량 `uPlot`, Plotly는 3D 표면이 있는 페이지에서만 지연 로드. Pyodide는 **"실행" 클릭 시에만** 로드 + 사전 계산된 예상 출력을 기본 표시(오프라인·실패 시 대체) |
| 모바일에서 전체 그래프 사용성 | 좁은 화면에서는 트랙×레벨 **격자 목록 뷰**를 기본, 그래프는 선택 |
| 입문자가 어디서 시작할지 모름 | **레벨 진단 퀴즈**(10문항) → 추천 경로. 실무용 **방법 선택 가이드**(범함수·기저 결정 트리) 추가 |
| 레포 이름과 URL 불일치, 한국어 검색 품질 미확인 | base 경로를 환경변수로(레포 이름 변경·커스텀 도메인 대비). Pagefind 한국어 검색을 M1에서 실측, 부족하면 제목·별칭 Fuse 색인 병행 |
| 라이선스·기여 절차 없음 | 코드 MIT, 본문 CC BY-SA 4.0(제안), `npm run new:concept` 스캐폴드, 작성 가이드 |

---

## 1. 레벨 체계 (5단계)
| 레벨 | 이름 | 대상 | 이 레벨을 마치면 |
|---|---|---|---|
| L1 | 입문 | 학부 1–2학년 | 계산화학이 무엇을 푸는지 이해, 기본 양자 개념, 첫 계산을 돌려봄 |
| L2 | 중수 | 학부 3–4학년 | HF/DFT 원리, 기저·범함수 선택, 구조최적화·진동수·열화학 수행·해석 |
| L3 | 고수 | 석사 | Post-HF, 반응 메커니즘(TS/IRC), 용매화, MD, 스펙트럼, 벤치마킹, HPC |
| L4 | 전문가 | 박사·연구원 | 다참조, 여기상태, 자유에너지, QM/MM, 주기계 DFT, ML 포텐셜, 오차 분석·연구 설계 |
| L5 | 교수·방법론 개발자 | 방법 개발 | 2차 양자화, CC/MBPT 유도, 적분 알고리즘, 국소 상관·임베딩, 양자컴퓨팅, 코드 개발 |

**레벨 적용 방식**: 개념의 `level`은 "처음 만나는 레벨". 본문 안에서 `<Deeper level={3}>…</Deeper>` 블록이 상위 레벨 내용을 접어 둠. 상단의 "내 레벨" 선택(localStorage)에 따라 해당 레벨 이하 블록이 자동으로 펼쳐짐. 한 페이지가 과도하게 길어지면 별도 노드로 분리(예: DFT → Kohn–Sham → 범함수 → 분산 보정).

## 2. 지식 트랙 — `src/data/curriculum.yaml` 약 200개 개념
| 트랙 | 대표 개념 (L1 → L5) |
|---|---|
| A. 수학·수치해석 | 선형대수·고유값, 미분방정식, 푸리에, 확률통계, 최적화·수치적분·대각화, 군론, 텐서 |
| B. 양자역학 기초 | 공준·연산자, 모델계(상자/진동자/회전자/수소), 각운동량·스핀, 섭동·변분 |
| C. 전자구조(양자화학) | BO 근사, 슬레이터 행렬식, HF, 기저함수, 전자 상관, MP2/CI/CC, DFT·범함수, 다참조, 여기상태, 상대론·ECP, 2차 양자화 |
| D. 물리화학 | 열역학, 통계역학·분배함수, 반응속도론(TST, RRKM, 터널링), 분광학(IR/Raman/UV-Vis/NMR/EPR) |
| E. 계산 유기화학 | 형태 분석, 휘켈·방향족성, FMO·주기환 반응, 메커니즘·TS, 선택성, pKa, NMR 예측, 유기촉매 |
| F. 계산 무기화학 | 점군·대칭, 결정장/리간드장, 전이금속 스핀상태, ECP·상대론, 유기금속 촉매 사이클, f-원소 |
| G. 분자 시뮬레이션 | 힘장, MD, MC, 앙상블·열욕, 자유에너지(FEP/TI/umbrella/metadynamics), 강화 샘플링, 거친입자 |
| H. 고체·재료·표면 | 결정·역격자, 블로흐 정리, 평면파·PAW, 밴드구조·DOS, 표면·흡착, 포논 |
| I. 생체분자·의약 | 단백질 구조, 도킹, QM/MM, 결합 자유에너지, 약물 설계 |
| J. 데이터·머신러닝 | 분자 표현(SMILES, 지문), 케모인포매틱스, ML 포텐셜, 고처리량 스크리닝, 생성 모델 |
| K. 실무·소프트웨어·HPC | Linux·Python(NumPy, ASE, RDKit, PySCF), Gaussian/ORCA/VASP/CP2K/GROMACS 등, SLURM, 워크플로우, 시각화 도구, 재현성, 결과 보고 |

- id 규칙: 영문 kebab-case, 단수형, 약어는 풀어쓰되 통용 약어는 `aliases`에.
- 준비 중 노드도 `title/titleEn/level/tracks/prerequisites/summary(한 줄)`를 가짐 → 지도와 경로에서 의미 있게 보임.
- `docs/curriculum.md`: 트랙·레벨별 전체 목록 + 추천 교재(사람이 읽는 판, yaml에서 자동 생성).

## 3. 핵심 기능
1. **개념 연결("타고타고")**
   - 관계: `prerequisites`(선수), `related`(관련), `applications`(이 개념이 쓰이는 곳), `contrasts`(헷갈리기 쉬운/대비되는 개념). 역방향(`leadsTo`, `usedBy`)은 빌드 시 자동 계산.
   - 본문 위키링크 `[[hartree-fock]]`, `[[hartree-fock|HF 방법]]` → 개념 링크 + 호버 미리보기(제목·레벨·요약). 준비 중 개념은 점선.
   - 서로 다른 트랙을 잇는 연결은 "다리"로 강조(예: 휘켈 이론 ↔ 방향족성, 조화 진동자 ↔ IR 분광학) — 페이지에 "다른 분야에서는" 박스.
   - "이 개념까지 가는 학습 경로": 선수 폐포를 위상 정렬, 완료한 개념은 건너뜀 표시.
   - 개념 페이지 **로컬 그래프**(선수 → 현재 → 다음, 좌→우 DAG).
2. **전체 지식 지도** `/map`: 색 = 트랙, 테두리 = 레벨, 점선 = 준비 중. 트랙·레벨 필터, 검색, 사이드 패널, 내 진도 오버레이. 모바일 기본은 트랙×레벨 격자 목록.
3. **시각화**: 2D 그래프(uPlot), 3D 표면(Plotly, 지연 로드), 3D 분자·오비탈(3Dmol.js), 실시간 시뮬레이션(Canvas), Python 실습(Pyodide Web Worker). 모든 위젯은 조작 안내 1줄 + "무엇을 관찰할지" 질문을 함께 제공.
4. **학습 경로**(큐레이션 코스) + **레벨 진단 퀴즈**(홈에서 10문항 → 시작 레벨·경로 추천).
5. **진도·퀴즈**: "학습 완료" 토글(localStorage, try/catch), MDX `<Quiz>`(클라이언트 채점, 해설 포함), 진도 내보내기/가져오기(JSON).
6. **실무 도구**: 방법 선택 가이드(계의 종류·목적 → 범함수/기저/보정 추천 결정 트리, 근거 개념으로 링크), 표기·단위 규약 페이지(원자 단위, kcal/mol↔kJ/mol↔eV↔Hartree 변환기).
7. **검색**(Pagefind, 필요 시 Fuse 병행), **용어 사전**(`terms.yaml` + 개념 `aliases`), 다크/라이트, 사이트맵·OG 메타.

## 4. 기술 아키텍처
- **Astro(설치 시점 최신 안정판 고정) + MDX + React islands**. 콘텐츠 컬렉션 zod 스키마, 위젯은 `client:visible`.
- `remark-math` + `rehype-katex`(오류 시 빌드 실패), `cytoscape` + `fcose`/`dagre`, `3dmol`, `uplot`, `plotly.js-dist-min`(3D 전용), Pyodide(jsDelivr 버전 고정), `astro-pagefind`, Vitest, pytest, Playwright(사전 설치).
- 배포: GitHub Actions → GitHub Pages. `site`/`base`는 환경변수(`SITE_URL`, `BASE_PATH`)로, 기본값 `/computer_science_study`. 내부 링크는 전부 base 헬퍼 경유.
- 성능 예산: 개념 페이지 초기 JS ≤ 200KB(gzip), 위젯은 보일 때 로드, cube는 저해상도(~40³) gzip.

```
astro.config.mjs, package.json, tsconfig.json, LICENSE(MIT), LICENSE-content(CC BY-SA 4.0)
src/
  content.config.ts              # concepts, paths 스키마
  content/concepts/*.mdx          # 개념 1개 = 파일 1개 (파일명 = id)
  content/paths/*.yaml            # 학습 경로
  data/curriculum.yaml            # 전체 지도 + tracks/levels 메타
  data/terms.yaml                 # 용어 단일 출처 (ko, en, 약어, 비권장 표기)
  data/placement-quiz.yaml        # 레벨 진단 문항
  data/method-guide.yaml          # 방법 선택 결정 트리
  lib/graph.ts                    # 그래프 구성·검증, 역방향 관계, 선수 폐포 위상정렬, 다리 판정
  lib/numerics.ts                 # Jacobi 고유값, 에르미트/라게르 등 위젯 공용
  lib/paths.ts                    # base 헬퍼
  plugins/remark-concept-links.ts
  components/graph/ConceptGraph.tsx (global/local), GridMap.astro
  components/viz/*.tsx            # §5 위젯
  components/code/PyRunner.tsx + pyodide.worker.ts
  components/content/{Deeper,Callout,Quiz,ConceptCard,LevelBadge,ProgressToggle,LevelSetting,BridgeBox}
  layouts/{Base,Concept}.astro
  pages/index, concepts/[id], map, tracks/[track], levels/[level], paths/[path],
        glossary, guide/method-selection, guide/conventions, search, about
python/                           # Pyodide용 교육 모듈 + pytest
scripts/                          # PySCF 사전 계산, new-concept 스캐폴드, curriculum.md 생성, 검증
public/data/                      # cube, xyz, json
docs/curriculum.md, docs/content-guide.md, README.md
.github/workflows/{ci.yml,deploy.yml}
```

**개념 frontmatter**
```yaml
title: 하트리–폭 방법
titleEn: Hartree–Fock method
aliases: [HF, SCF, 자기무모순장]
level: 2
tracks: [electronic-structure]
summary: 전자 하나하나가 다른 전자들의 평균장 안에서 움직인다고 보는 근사
prerequisites: [slater-determinant, variational-principle, basis-sets]
related: [density-functional-theory]
applications: [geometry-optimization]
contrasts: []
estimatedMinutes: 40
references: [{ text: "Szabo & Ostlund, Modern Quantum Chemistry, Ch.3" }]   # 최소 1개 필수
status: published        # published | draft
reviewed: false          # 전문가 검토 전 배지
```
빌드 검증: 없는 id 참조·선수 순환·참고문헌 누락 → 실패. 선수 레벨 > 현재 레벨, 미등록 용어, 고립 노드(연결 0개) → 경고.

**개념 페이지 템플릿**: 제목·레벨·트랙·시간 → 한 줄 요약 / 왜 중요한가 → 선수 개념(완료 체크) → 직관(비유·그림) → 수식 전개(`<Deeper>`) → 실무에서의 의미(언제 쓰고 언제 실패하는가) → 시각화 → 코드 실습 → 흔한 오해 → 확인 문제 → 다른 분야에서는(다리) → 다음·관련 개념·로컬 그래프 → 참고문헌.

## 5. MVP 범위
### 5-1. 본문 개념 33개
| id | 제목 | L | 트랙 | 시각화/실습 | M |
|---|---|---|---|---|---|
| particle-in-a-box | 상자 속 입자 | 1 | B | ParticleInBox + Python 유한차분 | 1 |
| huckel-theory | 휘켈 이론 | 2 | C·E | HuckelSolver + Python | 1 |
| scf-procedure | SCF 반복과 수렴 | 2 | C | Python: H₂ STO-3G HF + 수렴 그래프 | 1 |
| eigenvalue-problem | 고유값 문제와 행렬 대각화 | 1 | A | Python: eigh | 2 |
| operators-observables | 연산자와 관측가능량 | 1 | B | — | 2 |
| schrodinger-equation | 슈뢰딩거 방정식 | 1 | B | — | 2 |
| harmonic-oscillator | 조화 진동자 | 1 | B·D | HarmonicOscillator(Morse 비교) | 2 |
| hydrogen-atom | 수소 원자와 원자 오비탈 | 1 | B | OrbitalViewer(n,l,m 3D 등가면) | 2 |
| first-calculation | 첫 계산: 입력부터 해석까지 | 1 | K | PySCF/ORCA/Gaussian 입력 예시 | 2 |
| variational-principle | 변분 원리 | 2 | B | VariationalDemo | 2 |
| born-oppenheimer | 보른–오펜하이머 근사 | 2 | C | — | 2 |
| potential-energy-surface | 퍼텐셜 에너지 곡면 | 2 | C·D | PES3D(Müller–Brown) | 2 |
| slater-determinant | 파울리 원리와 슬레이터 행렬식 | 2 | C | — | 2 |
| lcao-molecular-orbitals | LCAO와 분자 오비탈 | 2 | C | MOViewer(H₂, H₂O cube) | 2 |
| aromaticity | 방향족성 | 2 | E | HuckelSolver + 벤젠 π MO | 2 |
| basis-sets | 기저함수 | 2 | C | BasisSetFit(STO-nG) | 2 |
| hartree-fock | 하트리–폭 방법 | 2 | C | — | 2 |
| density-functional-theory | 밀도범함수 이론 | 2 | C | — | 2 |
| geometry-optimization | 구조 최적화 | 2 | C | PES3D + 최적화 경로 | 2 |
| vibrational-analysis | 진동수 계산과 IR | 2 | C·D | 정상모드 애니메이션(H₂O) | 3 |
| molecular-symmetry | 분자 대칭과 점군 | 2 | F | SymmetryViewer | 3 |
| crystal-field-theory | 결정장·리간드장 이론 | 2 | F | CrystalField(Δ vs P) | 3 |
| force-fields | 분자역학과 힘장 | 2 | G | ForceFieldTerms | 3 |
| conformational-analysis | 형태 분석 | 2 | E | ButaneTorsion | 3 |
| electron-correlation | 전자 상관 | 3 | C | H₂ 해리 곡선(RHF/UHF/FCI) | 3 |
| post-hf-methods | MP2·CI·CC 개요 | 3 | C | 비용 스케일링 차트 | 3 |
| xc-functionals | 교환–상관 범함수와 야곱의 사다리 | 3 | C | JacobsLadder | 3 |
| transition-state | 전이상태와 반응 경로(IRC) | 3 | C·E | PES3D 안장점 + HCN⇌HNC | 3 |
| statistical-thermochemistry | 분배함수와 열화학 | 3 | D | BoltzmannPopulation | 3 |
| molecular-dynamics | 분자동역학 | 3 | G | LJ 2D 실시간 MD | 3 |
| solvation-models | 용매화 모델 | 3 | C·G | — | 3 |
| casscf | 다참조 방법과 CASSCF | 4 | C | H₂ 해리 곡선 재사용(활성 공간 설명) | 3 |
| second-quantization | 2차 양자화 | 5 | C | — (유도 중심, `<Deeper>` 다층) | 3 |

### 5-2. 학습 경로 4개
1. 양자화학 첫걸음: 슈뢰딩거 방정식 → 하트리–폭
2. DFT 계산 실전: 구조·에너지·진동수 구하기
3. 반응 메커니즘 계산(유기): PES → 최적화 → TS → 진동수 → 열화학 → 용매화
4. 분자 시뮬레이션 입문: 힘장 → 형태 분석 → MD

### 5-3. 사전 계산 데이터 (PySCF, `scripts/`, 결과 커밋)
MO cube(H₂·H₂O·에틸렌·부타디엔·벤젠), H₂ 해리 곡선(RHF/UHF/FCI/CASSCF), H₂O 정상모드, HCN⇌HNC 완화 스캔. 각 스크립트는 사용한 방법·기저·버전을 출력 json 메타에 기록 → 본문 수치는 이 파일에서 직접 읽음(손으로 옮겨 적지 않음).

## 6. 구현 순서 — 3개 마일스톤 (각각 빌드·배포 가능, 끝날 때 커밋·push 후 사용자 확인)
**M1. 수직 슬라이스 (뼈대 + 기준 개념 3개)**
1. Astro 스캐폴드, 테마, 레이아웃, base 헬퍼, KaTeX/MDX.
2. 스키마 + `lib/graph.ts` + 위키링크 플러그인 + 검증 + Vitest.
3. `curriculum.yaml` 전체(약 200개) + `terms.yaml` 초판 + `docs/curriculum.md` 생성 스크립트.
4. 페이지: 홈, 개념, 지도(그래프 + 격자), 트랙, 레벨, 용어집, 검색(한국어 검색 실측).
5. 4종 시각화를 각 1개씩 끝까지: ParticleInBox(uPlot), HuckelSolver, PyRunner(H₂ HF), ConceptGraph, MOViewer(3Dmol).
6. **기준 개념 3개**(particle-in-a-box, huckel-theory, scf-procedure) 완성 + `docs/content-guide.md`.
7. CI·배포 워크플로, README. → **사용자에게 문체·깊이·디자인 확인받고 진행.**

**M2. 양자화학 척추 (개념 +16, 경로 1·2)**: L1–L2 전자구조 개념, 나머지 Plotly/3Dmol 위젯, 진도·퀴즈·내 레벨 설정, 레벨 진단 퀴즈, 표기·단위 규약 페이지.

**M3. 분야 확장 (개념 +14, 경로 3·4)**: 유기·무기·물리화학·시뮬레이션 가지, L3 개념, L4·L5 표본, 방법 선택 가이드, 다리 박스, 진도 내보내기, 성능·접근성 점검.

본문은 기준 개념과 content-guide를 따라 트랙별 배치로 작성(배치 병렬 가능). 각 배치 후 사실 점검(§7) 수행.

## 7. 품질·검증
**콘텐츠 정확성**
- 본문의 모든 수치는 (a) `python/` 테스트, (b) `scripts/` 출력 json, (c) 인용한 교재 중 하나에 근거. 근거 없는 수치는 쓰지 않음.
- 개념별 점검표: 수식 차원·부호, 단위, 근사의 적용 한계 명시, 용어가 `terms.yaml`과 일치, 참고문헌 장·절 표기, 위젯 값과 본문 값 일치.
- 작성자와 다른 관점의 독립 검토 1회(배치 단위) 후에도 `reviewed: false` 유지 — true는 사용자/전문가만 전환.

**자동 검증**
- `npm test`: 그래프(순환·없는 id·역방향·위상정렬), 위키링크, 수치 함수(벤젠 휘켈 고유값 α±2β·α±β 중근, 상자 속 입자 에너지, 수소 오비탈 정규화, 가우스 시도함수 최적 α=8/9π·E=−4/3π Ha).
- `python -m pytest python/tests`: H₂ STO-3G HF, R=1.4 bohr에서 E ≈ −1.1167 Ha(Szabo–Ostlund); 휘켈; 유한차분 상자 에너지 수렴.
- `npm run build`: astro check + 그래프·용어·참고문헌 검증 + KaTeX 오류 0 + Pagefind 색인.
- Playwright: **모든** 개념 페이지를 순회해 콘솔 에러 0, 위젯 캔버스 렌더, 깨진 링크 0 확인. SCF 실습 "실행" → 에너지 출력 대기. 데스크톱·모바일(390px)·다크모드 스크린샷을 사용자에게 공유. 초기 JS 크기 예산 확인.
- CI(`ci.yml`): PR/push마다 위 테스트·빌드 실행.

**배포**: main 병합 후 Actions로 Pages 배포. **사용자 작업 필요**: Settings → Pages → Source를 "GitHub Actions"로.

## 8. 이후 로드맵
- 1단계: L2–L3 본문 ~100개, 분광학·주기계 위젯, 퀴즈·실습 확대.
- 2단계: L4–L5 본문, "핵심 논문 읽기" 가이드, 소프트웨어별 튜토리얼(ORCA/VASP/GROMACS), 영어판.
- 3단계: giscus 댓글(정적 유지), PR 기반 기여·전문가 검토 워크플로, 필요 시 회원·진도 동기화 백엔드.

## 열린 결정 (진행에 지장 없음, 기본값으로 시작)
- 사이트 이름: "CompChem Atlas"(가칭). 레포 이름 변경 여부. 본문 라이선스 CC BY-SA 4.0.
