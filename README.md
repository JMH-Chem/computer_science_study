# CompChem Atlas (계산화학 아틀라스)

CompChem Atlas는 입문자부터 연구자까지 계산화학 지식을 한곳에 모아 두는 한국어 학습 웹사이트입니다. 수학과 양자역학의 기초에서 출발해 전자구조 이론, 물리화학, 유기·무기 화학의 계산 응용, 분자 시뮬레이션, 고체·재료, 생체분자, 데이터 기반 방법, 실무 소프트웨어까지 분야를 가로질러 개념을 잇습니다. 각 개념은 선수 개념, 관련 개념, 응용 분야, 비교 대상으로 연결되어 있어 어디서든 "이 개념을 이해하려면 무엇을 먼저 알아야 하는지"를 따라갈 수 있습니다.

전체 지식 지도는 11개 트랙과 5개 레벨(입문, 중수, 고수, 전문가, 교수·방법론 개발자)로 나뉘며, 개념 220개가 등록되어 있습니다. 개념 설명은 시각화와 함께 읽도록 구성했습니다. 현재 제공하는 시각화는 네 가지로, 개념 간 관계를 보여 주는 지식 그래프, 3D 분자와 분자 오비탈 뷰어, 2D 인터랙티브 그래프, 브라우저 안에서 실행하는 Python 실습입니다.

사이트는 정적 사이트로 만들어 로그인 없이 동작합니다. 학습 진도는 각자의 브라우저에 저장되며 서버로 전송되지 않습니다. 코드는 MIT 라이선스, 본문은 CC BY-SA 4.0 라이선스로 공개합니다.

## 현재 상태

본문은 AI가 작성한 초안이며 아직 전문가 검토를 거치지 않았습니다. 수식, 수치, 참고 문헌은 사용 전에 원문으로 다시 확인해 주세요. 검토가 끝난 개념은 `reviewed` 항목으로 표시합니다.

## 로컬 실행

요구 사항: Node 22

의존성을 설치합니다.

```bash
npm ci
```

개발 서버를 실행합니다. 기본 주소는 `http://localhost:4321/computer_science_study/`입니다.

```bash
npm run dev
```

단위 테스트를 실행합니다.

```bash
npm test
```

프로덕션 빌드를 만듭니다. 빌드 전에 콘텐츠 그래프를 검증하고 Astro 타입 검사를 수행합니다.

```bash
npm run build
```

빌드 결과를 로컬에서 미리 봅니다.

```bash
npm run preview
```

## Python 교육 모듈 테스트

Python 교육 모듈(`python/`)의 테스트에는 NumPy와 pytest가 필요합니다.

```bash
pip install numpy pytest
```

```bash
python -m pytest python/tests -q
```

## 사전 계산 데이터 재생성

분자 오비탈 큐브 파일과 좌표 파일(`public/data/`)은 PySCF로 미리 계산해 둡니다. 재생성이 필요할 때만 실행하세요.

```bash
pip install pyscf numpy
```

```bash
python scripts/gen_mo_cubes.py
```

## 새 개념 추가

새 개념의 MDX 골격을 만듭니다. 개념 id는 영문 kebab-case여야 합니다. `src/data/curriculum.yaml`에 같은 id가 있으면 제목, 레벨, 트랙, 선수 개념, 요약이 자동으로 채워집니다.

```bash
node scripts/new-concept.mjs <id>
```

작성 규칙(frontmatter 스키마 등)은 `docs/content-guide.md`를 따릅니다. 본문을 채운 뒤 그래프와 frontmatter를 검증합니다.

```bash
npm run validate
```

## 디렉토리 구조

- `src/content/concepts/`: 개념 본문 MDX 파일 (`<id>.mdx`)
- `src/data/`: 커리큘럼(`curriculum.yaml`)과 용어집(`terms.yaml`)의 원자료
- `src/lib/`: 그래프 구성, 커리큘럼 스키마, 경로 처리 등 공용 로직
- `src/components/`: React 컴포넌트와 시각화 위젯(`viz/`, `graph/`, `code/`, `content/`)
- `src/pages/`: Astro 페이지 (지식 지도, 트랙, 레벨, 용어집, 검색 등)
- `src/styles/`, `src/layouts/`, `src/plugins/`: 스타일, 레이아웃, Markdown 플러그인
- `python/`: 브라우저에서 실행하는 Python 교육 모듈과 기대 출력(`expected/`), 테스트(`tests/`)
- `scripts/`: 검증(`validate.ts`), 커리큘럼 문서 생성, 사전 계산, 새 개념 스캐폴드
- `tests/`: Vitest 단위 테스트
- `public/`: 정적 자원과 사전 계산 데이터
- `docs/`: 기획(`plan.md`), 작업 명세(`work-orders.md`), 커리큘럼 문서(`curriculum.md`)

## 배포

GitHub Pages로 배포합니다. 저장소의 Settings, Pages 메뉴에서 Source를 "GitHub Actions"로 설정하면 `main` 브랜치에 push할 때마다 `.github/workflows/deploy.yml`이 빌드하고 배포합니다. 배포 주소는 https://jmh-chem.github.io/computer_science_study/ 입니다.

모든 push와 pull request에서는 `.github/workflows/ci.yml`이 테스트, 빌드, Python 테스트를 실행합니다.

## 문서

- [docs/plan.md](docs/plan.md): 프로젝트 계획과 설계
- [docs/work-orders.md](docs/work-orders.md): 작업 명세와 인터페이스 계약
- [docs/content-guide.md](docs/content-guide.md): 본문 작성 가이드
- [docs/curriculum.md](docs/curriculum.md): 트랙과 레벨별 전체 개념 목록

## 라이선스

- 코드: MIT 라이선스 ([LICENSE](LICENSE))
- 콘텐츠(본문, 그림, 문서): CC BY-SA 4.0 ([LICENSE-content](LICENSE-content))
