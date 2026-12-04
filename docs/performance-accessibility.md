# 성능·접근성 점검 (WP-310)

측정하지 않은 것은 "미측정"으로 적었다. 측정 환경: 헤드리스 Chromium(Playwright, swiftshader), 로컬 정적 서버, 게시 개념 33개.

## 1. 점검 방법
- 색 대비: `src/styles/global.css`의 변수 조합을 WCAG 상대 휘도 식으로 계산(라이트·다크 각각; 배지 배경은 `color-mix(currentColor 10%, bg)`를 sRGB 혼합으로 재현). 기준은 글자 4.5:1, 그래픽·UI 3:1.
- 구조: 게시 개념 33개와 주요 페이지 11개를 열어 `lang`, h1 개수, 제목 단계 건너뜀, 건너뛰기 링크, 폼 컨트롤 이름(label/aria), canvas·svg의 `role="img"`+`aria-label`, 이미지 alt를 DOM에서 검사.
- 키보드: 개념 페이지 4곳(molecular-symmetry, xc-functionals, vibrational-analysis, hartree-fock)에서 Tab을 끝까지 눌러 포커스된 요소의 가시성, 포커스 표시(outline 또는 라벨의 :has 포커스 링), 도달하지 못한 컨트롤(라디오 그룹은 한 정지점으로 계산)을 확인.
- 움직임 줄이기: Playwright `reducedMotion: 'reduce'`로 LJ 분자동역학, 정상 모드, 대칭 조작 실행을 확인.
- 성능: `tests/e2e/crawl.mjs`의 jssize(load 이벤트까지 / 전체 스크롤 후 수신한 JS의 gzip 합), 별도 스크립트로 요청 목록·WebGL 컨텍스트 생성 수·cube 요청 시점 확인.

## 2. 색 대비 (전/후)
| 조합 | 전 | 후 | 조치 |
|---|---|---|---|
| 라이트: level-1 배지 글자/배지 배경 | 4.49 (미달) | 4.66 | `--level-1` #2f7d32 → #2d7a30 |
| 라이트: 발행 배지(track-inorganic)/배지 배경 | 4.45 (미달) | 4.69 | `--track-inorganic` #8a6a00 → #866600 |
| 위상 주황/라이트 배경 (그래픽 3:1) | 2.72 (미달) | 3.49 | MOViewer·OrbitalViewer의 NEG_COLOR #e8832a → #d96a12 (다크 배경에서 6.72 → 5.24, 여전히 통과) |
| 위상 파랑 #2f6fe0 | 라이트 4.70, 다크 3.89 | 변경 없음 | 통과 |
| 대칭 뷰어 원자색 H(#c9ced6 → #8c929e), B, C, F, S | H 1.58, B 2.01, F 2.66, S 2.01 (라이트 배경) | 모두 3.0 이상(라이트·다크) | SymmetryViewer ATOM_COLORS (정상 모드 뷰어 공유) |
| PES3D 범례 별(★) | 2.59 | 3.85 | `.pes3d-star` #c99a00 → #a67b00 |
| 본문·보조 글자·링크(accent)·활성 탭/버튼(accent-contrast/accent)·포커스(3:1)·트랙 색 글자 | 라이트·다크 모두 4.5 이상(포커스 3 이상) | 변경 없음 | 통과 |
| `--border`/배경 (입력창 등 UI 경계 3:1) | 라이트 1.48, 다크 1.78 | 변경 없음 | 미해결(아래 한계) |

계산 스크립트는 점검 때 쓴 일회용이며 레포에 넣지 않았다.

## 3. 접근성 점검 결과
- `<html lang="ko">`: 33개 개념 + 주요 11개 페이지 모두 통과. h1은 모두 1개.
- canvas·3D·svg: 점검한 모든 페이지에서 `role="img"`+`aria-label`이 없는 canvas/svg 0건, 이름 없는 입력·버튼 0건, alt 없는 이미지 0건. 현재 상태를 담도록 MOViewer(분자·오비탈·에너지·등가면 값), MoleculeViewer(표시 방식), SymmetryViewer(점군·선택 조작·자리별 번호), NormalModeViewer(모드·유형·재생 여부), LJ(밀도·온도·열욕·재생), ScalingChart(현재 배율)의 라벨을 갱신했다.
- Tab 순회(4개 페이지): 포커스가 사라지는 구간 0, 포커스 표시 없는 요소 0, 도달하지 못한 컨트롤 0(문서 끝에서만 브라우저로 빠짐).
- 움직임 줄이기: LJ는 자동 재생하지 않고 버튼이 "시작"(스텝 0 유지), 정상 모드는 "재생" 상태로 시작하며 0.7초간 화면이 동일, 대칭 조작은 애니메이션 없이 즉시 적용. 줄이기 설정이 없으면 LJ와 정상 모드는 자동 재생.
- 위반(소유 파일 밖이라 고치지 못함, 변경 요청): (1) 건너뛰기 링크 없음(44개 페이지 전부), (2) 개념 페이지 "선수 개념" 섹션이 h2 다음 h4(게시 개념 33개 전부), (3) `/map/`의 h1→h3, h2→h4.
- 개발용 페이지(`/dev/`)는 건너뛰기 링크가 있는 자체 레이아웃을 쓴다.

## 4. JS 크기 (crawl jssize, gzip)
load 시점 값은 React 런타임(약 65KB)을 쓰는 client:load 섬이 load 이벤트 전에 도착했는가에 따라 3KB 또는 68~72KB로 갈린다(실행 타이밍에 좌우되는 값). 전체 스크롤 후 값이 실제 페이지 비용이다. 33개 모두 전체 스크롤 후 200KB 예산을 넘는다(최소 230KB, 중앙값 259KB). 이는 예산이 로컬 그래프·3Dmol·uPlot을 포함하지 않는 값으로 정해졌기 때문이며 예산은 바꾸지 않았다.

| 개념 | load 시점(KB) | 스크롤 후(KB) |
|---|---|---|
| aromaticity | 68.1 | 398.6 |
| basis-sets | 68.1 | 258.0 |
| born-oppenheimer | 71.7 | 231.6 |
| casscf | 68.1 | 260.9 |
| conformational-analysis | 68.1 | 422.2 |
| crystal-field-theory | 71.7 | 236.5 |
| density-functional-theory | 2.9 | 229.9 |
| eigenvalue-problem | 68.1 | 231.6 |
| electron-correlation | 3.4 | 260.9 |
| first-calculation | 68.7 | 392.0 |
| force-fields | 68.1 | 264.1 |
| geometry-optimization | 68.1 | 1619.4 |
| harmonic-oscillator | 2.9 | 257.6 |
| hartree-fock | 2.9 | 394.5 |
| huckel-theory | 2.9 | 398.6 |
| hydrogen-atom | 2.9 | 420.6 |
| lcao-molecular-orbitals | 68.1 | 394.5 |
| molecular-dynamics | 71.0 | 272.1 |
| molecular-symmetry | 2.9 | 402.9 |
| operators-observables | 2.9 | 257.1 |
| particle-in-a-box | 2.9 | 257.1 |
| post-hf-methods | 68.1 | 258.9 |
| potential-energy-surface | 2.9 | 1619.4 |
| scf-procedure | 2.9 | 231.6 |
| schrodinger-equation | 2.9 | 257.1 |
| second-quantization | 2.9 | 231.6 |
| slater-determinant | 2.9 | 231.6 |
| solvation-models | 2.9 | 231.6 |
| statistical-thermochemistry | 68.1 | 236.4 |
| transition-state | 68.1 | 1812.5 |
| variational-principle | 3.4 | 257.8 |
| vibrational-analysis | 2.9 | 406.1 |
| xc-functionals | 2.9 | 233.1 |

## 5. 가장 무거운 3개 페이지의 구성
| 페이지 | 합계 | 구성(gzip 추정) |
|---|---|---|
| transition-state | 1813KB | plotly 1380, 3Dmol 159, cytoscape 135 + dagre 15, 공용 client(React) 64, uPlot 21, 위젯·데이터 모듈 수 KB |
| geometry-optimization | 1619KB | plotly 1380, cytoscape 135 + dagre 15, client 64, PES3D 8 |
| potential-energy-surface | 1619KB | geometry-optimization과 같은 구성(WebGL 컨텍스트 1개) |

세 페이지 모두 크기의 85% 이상이 Plotly 한 덩어리다. 4~6위(conformational-analysis, hydrogen-atom, vibrational-analysis)는 약 400KB로 3Dmol 159 + cytoscape 150 + client 64가 대부분이다. Pyodide는 CDN에서 실행 시점에 받으므로 위 합계에 없다(미측정).

## 6. 저비용 개선 점검
- 로컬 그래프(cytoscape): `client:visible`이며, 스크롤 전(load 후 0.8초)에는 cytoscape 요청이 없음을 확인. 변경 불필요.
- 3Dmol·Plotly: 페이지당 한 번만 요청(중복 JS 요청 0). 스크롤 전에는 요청되지 않음.
- WebGL 컨텍스트: 개념 페이지의 3D 뷰어는 최대 2개(transition-state: 3Dmol 1개와 Plotly 1개), 측정에서 실제 생성된 컨텍스트는 페이지당 1개(transition-state, huckel-theory 측정; Plotly는 이 페이지에서 WebGL 컨텍스트를 만들지 않았음). 브라우저 한도(약 16개)에 한참 못 미치므로 "화면 밖 해제" 조치는 적용하지 않았다. 한 페이지에 3D 뷰어가 수십 개가 되면 재검토 필요.
- `public/data/cubes`: huckel-theory에서 load 직후에는 0건, 뷰어가 보인 뒤 선택한 오비탈 하나(benzene_pi3.cube, 약 100KB)만 요청. 요청 시에만 로드됨.

## 7. 고친 것(요약)
LJ 문구·표기·열욕 표류 표시, 대칭 뷰어 첨자 표기와 조작 목록(select를 라디오 칩으로), 결정장 준위도 첨자·글자 크기(390px에서 약 12.3px 이상), 스케일링 현재 배율 세로선, 정상 모드 화살표(원자 표면에서 시작 + 반투명 토글), 개발자 표기 제거, 야곱의 사다리 4단계 입력 요약, 위 색 변수, 위젯 aria-label, 순회 테스트 보완, `/dev/` noindex·Pagefind 제외·robots.txt·목록 페이지.

## 8. 남은 한계와 제안
- `--border`가 UI 경계 3:1에 못 미침(입력창·카드 테두리). 별도 변수(예: `--border-strong`)를 총괄이 추가하고 입력창·버튼에 쓰는 것을 제안.
- 위상 파랑·주황은 서로 1.7:1이라 색만으로 구분하면 색각 이상에서 불리. 등가면을 점선·투명도로도 구분하는 방안 제안(미구현).
- MoleculeViewer는 3Dmol 기본 색(H 흰색)을 써 라이트 배경에서 H가 흐림. 원소 색 지정은 미적용.
- Plotly 전체 번들(약 1.4MB gzip)을 부분 번들(`plotly.js-gl3d-dist-min` 또는 `plotly.js-cartesian-dist-min` 등)로 바꾸면 크게 줄 수 있으나 의존성 추가가 필요해 제안만 한다(효과는 미측정).
- `public/robots.txt`는 프로젝트 사이트 경로(`/computer_science_study/robots.txt`)에 놓이므로 크롤러가 읽는 호스트 루트의 robots.txt가 아니다. 실제로 막는 것은 각 dev 페이지의 `noindex`이다.
- 본문 이미지 alt 점검: 점검한 페이지의 `main img`는 0개여서 대상이 없었다. 이미지가 추가되면 alt가 필요하다.
- 스크린리더 실제 낭독 확인, 확대 200%·텍스트 간격 조정 점검은 하지 않았다(미측정).
- `data-json.ts`의 검증 오류 문구에 `meta.method` 같은 필드명이 들어 있어 데이터가 깨졌을 때만 화면에 보임(소유 파일 밖).
