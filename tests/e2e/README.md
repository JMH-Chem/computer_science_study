# 브라우저 순회 테스트 (WP-112, WP-310 보완)
1. `npm run build` 로 dist/ 를 먼저 만든다 (Playwright는 레포 또는 /opt/node-tools 의 것을 사용, 설치 불필요).
2. `node tests/e2e/crawl.mjs` — 서버를 자체 기동해 전 페이지를 순회하고 PASS/FAIL/SKIP/INFO 요약을 출력한다. 실패가 있으면 종료 코드 1.
3. 일부만: `node tests/e2e/crawl.mjs --only concepts,map,search` (이름: pages, concepts, scf, huckel, map, search, glossary, theme, jssize, guide, dark3d, shots).
4. 스크린샷은 tests/e2e/screenshots/ 에 저장된다 (`--no-shots` 로 생략). png 는 .gitignore 대상.
5. 수동 서빙: `node tests/e2e/serve.mjs 4600` → http://localhost:4600/computer_science_study/

## 점검 내용 요약
- `pages`: 홈·개념·지도·용어집·검색·소개·트랙·레벨, 학습 경로(`/paths/`와 각 경로), `/placement/`, `/progress/`, `/guide/`, `/guide/conventions/`, `/guide/method-selection/`, 게시된 개념 전체와 예정 개념 표본을 1280px와 390px에서 열어 HTTP 200, 가로 스크롤 없음, h1, 깨진 이미지, 콘솔 오류를 본다.
- `concepts`: 게시된 개념마다 위젯 렌더, 로컬 그래프, 수식 오류, 위키링크, Deeper, 퀴즈를 확인한다. 위젯이 "그려졌다"는 기준은 (a) `.viz-frame` 안에 canvas 또는 svg가 있거나, (b) 프레임이 `data-viz-kind="html"`(VizFrame의 `kind="html"` prop; 캔버스 없이 HTML 컨트롤만으로 동작하는 위젯, 예: JacobsLadder)을 선언하고 수화가 끝났으며 활성 컨트롤이 1개 이상, 본문 텍스트가 200자 이상인 경우다. 기준을 낮추지 않았으며, `kind="html"`은 컨트롤이 없는 빈 틀을 통과시키지 않는다.
- `guide`: 방법 선택 가이드에서 선택을 바꾸면 주 추천이 바뀌는지 본다.
- `dark3d`: 3D 뷰어(MOViewer, OrbitalViewer, SymmetryViewer, NormalModeViewer)와 Plotly(PES3D)를 라이트로 연 뒤 테마 토글을 눌러, 뷰어 배경(실제 화면 픽셀)이 라이트에서 밝고 다크에서 어두워지는지, Plotly 글자색이 바뀌는지 확인한다.
- `jssize`: 개념마다 load 시점과 전체 스크롤 후의 JS 양(gzip)을 INFO로 출력한다.
- 실행 시간: 게시 개념 33개 기준 `--no-shots` 로 4분 이내를 목표로 한다(병렬도는 `CRAWL_WORKERS`로 조정).
