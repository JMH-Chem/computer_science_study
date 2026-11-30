# 브라우저 순회 테스트 (WP-112)
1. `npm run build` 로 dist/ 를 먼저 만든다 (Playwright는 레포 또는 /opt/node-tools 의 것을 사용, 설치 불필요).
2. `node tests/e2e/crawl.mjs` — 서버를 자체 기동해 전 페이지를 순회하고 PASS/FAIL/SKIP/INFO 요약을 출력한다. 실패가 있으면 종료 코드 1.
3. 일부만: `node tests/e2e/crawl.mjs --only concepts,map,search` (이름: pages, concepts, scf, huckel, map, search, glossary, theme, jssize, shots).
4. 스크린샷은 tests/e2e/screenshots/ 에 저장된다 (`--no-shots` 로 생략). png 는 .gitignore 대상.
5. 수동 서빙: `node tests/e2e/serve.mjs 4600` → http://localhost:4600/computer_science_study/
