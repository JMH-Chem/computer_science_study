# CompChem Atlas 본문 작성 가이드

이 문서는 개념 본문(`src/content/concepts/<id>.mdx`)을 쓰는 사람이 읽는 **유일한 지침서**입니다. 기준 본문 3개를 그대로 본보기로 삼습니다.

| 기준 본문 | 레벨 | 본보기로 볼 점 |
|---|---|---|
| [`particle-in-a-box.mdx`](../src/content/concepts/particle-in-a-box.mdx) | L1 | 수식 없는 직관, 2D 위젯 안내, L2 `Deeper` 하나 |
| [`huckel-theory.mdx`](../src/content/concepts/huckel-theory.mdx) | L2 | 결과 표, 위젯 2개(2D + 3D), 실제 계산과의 비교, L2·L3 `Deeper` |
| [`scf-procedure.mdx`](../src/content/concepts/scf-procedure.mdx) | L2 | 위젯 없는 개념에서 PyRunner로 실험하기, 번호 목록 알고리즘, 실패와 대처 |

새 본문을 쓰기 전에 셋 중 레벨이 가까운 것 하나를 **처음부터 끝까지** 읽으세요. 이 가이드와 기준 본문이 다르면 이 가이드를 따르고, 보고서에 알려 주세요.

---

## (a) 독자와 문체 원칙

### 독자

- 개념의 `level`은 "이 개념을 **처음 만나는** 레벨"입니다(L1 학부 1–2학년, L2 학부 3–4학년, L3 석사, L4 박사·연구원, L5 방법론 개발자).
- 본문의 기본 층(접히지 않은 부분)은 **그 레벨의 독자**가 읽고 이해할 수 있어야 합니다. "직관으로 이해하기"는 한 단계 아래 독자도 읽을 수 있어야 합니다(L1 개념이면 고등학교 화학·물리를 마친 독자).
- 더 어려운 내용은 지우지 말고 `<Deeper>`로 접습니다(§e).

### 문체 규칙

1. **경어체 평서문**("~합니다", "~입니다"). 명령형은 "~해 보세요"로. 반말·"~다" 체 금지.
2. **한 문장에 한 생각.** 쉼표로 세 절 이상 잇지 않습니다.
3. **용어 첫 등장 시 `한국어(English)`** 병기, 약어가 있으면 `한국어(English, ABBR)`. 두 번째부터는 한국어만.
4. **주어를 숨기지 않습니다.** "~라고 알려져 있다" 대신 무엇이 무엇을 하는지 씁니다.
5. **수치에는 단위와 출처**(§i). 근거 없는 "약", "대략", "보통"으로 얼버무리지 않습니다.
6. **이모지·느낌표·과장 금지**("놀랍게도", "매우 강력한").
7. 비유는 **한 개념에 하나**, 그리고 비유가 어디서 틀리는지 의식하고 씁니다.
8. 독자에게 무엇을 **관찰**하라고 할 때는 무엇을 보면 되는지 구체적으로(값, 모양, 개수) 씁니다.

### 좋은 예 / 나쁜 예 (기준 본문에서 발췌)

**직관 — 일상 경험에서 출발해 개념으로 넘어간다** (particle-in-a-box)

> 좋은 예: 기타 줄을 떠올려 보세요. 양 끝이 고정된 줄은 아무렇게나 떨 수 없고, 양 끝이 움직이지 않는 떨림만 오래 남습니다. 줄 길이에 반 파장이 1개, 2개, 3개 … 꼭 맞게 들어가는 떨림만 가능하므로 음높이도 띄엄띄엄 정해집니다.

> 나쁜 예: 경계조건 ψ(0)=ψ(L)=0을 만족하는 해는 sin(nπx/L)이므로 에너지가 양자화된다.
> (직관 섹션에 수식을 쓰고, 왜 그런지는 말하지 않음)

**수치 — 값, 단위, 출처를 함께** (scf-procedure)

> 좋은 예: `E_total`은 반복마다 내려가다가 −2.8606587171 Ha에서 멈춥니다. Szabo–Ostlund의 값 −2.860662 Ha와 일치합니다`{/* src: python/expected/hf_heh_sto3g.txt, ... */}`.

> 나쁜 예: 에너지는 대략 −2.86 Ha 정도로 수렴하며 이는 실험값과 잘 맞는다.
> ("대략", 출처 없음, 비교 대상(실험값)이 틀림 — 이 값은 HF/STO-3G 값이지 실험값이 아님)

**한계 — 언제 틀리는지 구체적으로** (huckel-theory)

> 좋은 예: 정사각형 사이클로부타디엔에서는 두 비결합 오비탈에 전자를 하나씩 넣는 결과를 주지만, 실제 분자는 직사각형으로 찌그러져 이 축퇴를 피합니다.

> 나쁜 예: 휘켈 이론은 근사적이므로 한계가 있다.

**위젯 안내 — 조작과 관찰을 짝지어** (particle-in-a-box)

> 좋은 예: **L 슬라이더**를 10 Å에서 5 Å으로 줄여 모든 준위가 4배가 되는지 보세요.

> 나쁜 예: 위젯을 자유롭게 조작해 보세요.

**흔한 오해 — 왜 그렇게 오해하는지 + 바른 이해** (scf-procedure)

> 좋은 예: (제목) SCF는 하트리–폭의 다른 이름이다 / (본문) SCF는 "답에 의존하는 행렬을 반복해서 푸는 절차"의 이름이고, HF는 그 절차로 푸는 방법 중 하나입니다.

> 나쁜 예: (제목) 주의 / (본문) SCF와 HF를 혼동하지 마세요.

---

## (b) frontmatter 필드별 작성법

스키마는 `src/lib/curriculum.ts`의 `conceptFrontmatterSchema`(work-orders §2-2). 예시는 `scf-procedure.mdx`.

| 필드 | 규칙 |
|---|---|
| `title` | `src/data/curriculum.yaml`의 같은 id 항목과 **똑같이**. |
| `titleEn` | curriculum.yaml과 똑같이. |
| `aliases` | 검색용 이칭: 통용 약어(SCF, HMO, PIB), 다른 한국어 이름, 영어 이름의 변형(ASCII 표기 `Huckel theory` 포함). `terms.yaml`의 `avoid` 목록에 있는 비권장 표기는 넣지 않습니다(페이지에 "별칭"으로 보이기 때문). 다른 개념의 이름은 넣지 않습니다. |
| `level` | curriculum.yaml과 똑같이(바꾸려면 변경 요청). |
| `tracks` | curriculum.yaml과 똑같이. 첫 번째가 주 트랙. |
| `summary` | curriculum.yaml의 summary를 그대로 쓰는 것이 기본. 80자 이내 한 문장, 수치 금지. |
| `prerequisites` | curriculum.yaml과 똑같이. 본문에서 더 먼 선수 개념을 언급하고 싶으면 위키링크로만. |
| `related` | 함께 보면 좋은 같은 수준의 개념 2–5개. |
| `applications` | 이 개념이 **쓰이는** 곳 1–4개. |
| `contrasts` | 이 개념과 **헷갈리거나 대비되는** 개념 0–2개(예: scf-procedure ↔ huckel-theory: 반복 필요 vs 한 번 대각화). |
| `estimatedMinutes` | 본문 읽기 + 위젯 + 실습 + 퀴즈. L1 20–30, L2 30–45, L3 이상 40–60. |
| `references` | 1개 이상. §i 참조. |
| `status` | `published`(본문 완성) / `draft`. |
| `reviewed` | 항상 `false`. 작성자는 바꾸지 않습니다. |

**중복 금지 규칙.** 페이지는 "먼저 알아야 할 것"(prerequisites), "다음에 배울 것"(이 개념을 선수로 갖는 개념, 자동 계산), "관련/응용/헷갈리기 쉬운 개념"을 각각 카드로 그립니다. 같은 카드가 두 번 나오지 않도록, `related`·`applications`·`contrasts`에는 **(1) 자기 prerequisites (2) 이 개념을 선수로 갖는 개념**을 넣지 않습니다. (2)는 아래 명령으로 확인합니다.

```bash
python3 -c "import yaml,sys;c=yaml.safe_load(open('src/data/curriculum.yaml'))['concepts'];print([x['id'] for x in c if sys.argv[1] in x.get('prerequisites',[])])" scf-procedure
```

`related`·`contrasts`는 방향이 없어서 상대 개념 페이지에도 나타납니다(예: particle-in-a-box 페이지의 "관련 개념"에 huckel-theory가 보이는 것은 huckel-theory의 related 때문).

---

## (c) 본문 템플릿 (복사해서 시작)

`<id>`, `<…>`를 채우고, 쓰지 않는 import는 지웁니다.

```mdx
---
title: <curriculum.yaml과 같은 한국어 제목>
titleEn: <English title>
aliases: [<약어>, <이칭>, <English variant>]
level: <1-5>
tracks: [<주 트랙>, <보조 트랙>]
summary: <curriculum.yaml의 summary, 80자 이내>
prerequisites: [<curriculum.yaml과 동일>]
related: [<id>, <id>]
applications: [<id>]
contrasts: [<id>]
estimatedMinutes: <분>
references:
  - text: "<저자>, <서명>, <n>장 (<다루는 내용>)"
status: published
reviewed: false
---

import ParticleInBox from '../../components/viz/ParticleInBox';
import PyRunner from '../../components/code/PyRunner';
import Callout from '../../components/content/Callout.astro';
import Deeper from '../../components/content/Deeper.astro';
import Quiz from '../../components/content/Quiz';
import moduleExpected from '../../../python/expected/<module>.txt?raw';

export const moduleCode = `import <module> as m

# 이 코드가 하는 일 한 줄.
result = m.<function>(<python/expected/<module>.txt 를 만든 것과 같은 인자>)

# 바꿔 보기
#   <인자>=<값>  → <무엇을 관찰할지 질문>
#   <인자>=<값>  → <질문>
`;

## 왜 중요한가

<2–4문장. 이 개념이 계산화학의 어디에 쓰이는지. 선수 개념 위키링크 하나 이상.>

## 직관으로 이해하기

<수식 없이. 비유 하나 → 개념으로 옮기기 → 핵심 결론 2–4개(목록 가능).>

## 수식으로 보기

<핵심 식 1–3개($$…$$)와 기호 설명 목록. 식에서 바로 읽히는 결론을 문장으로.>

<Deeper level={<개념 레벨 이상>} title="<무엇을 유도하는지>">

<긴 유도, 번호 목록으로 단계 나누기.>

</Deeper>

## 직접 해 보기

<무엇을 조작하고(굵게) 무엇을 관찰할지(값·모양·개수) 2–4문장.>

<ParticleInBox client:visible />

## 코드로 확인하기

<코드가 무엇을 계산하는지 1–2문장 → 실행 결과에서 볼 것 → 바꿔 볼 것.>

<PyRunner client:visible module="<module>" code={moduleCode} expected={moduleExpected} title="<짧은 제목>" />

## 계산화학 실무에서는

<언제 쓰이는가 한 단락.>

<언제 실패하는가/한계: 굵은 머리말이 있는 목록 3–5개.>

## 흔한 오해

<Callout type="misconception" title="<오해를 그대로 문장으로>">
<왜 틀렸는지 + 바른 이해, 2–4문장.>
</Callout>

<Callout type="misconception" title="<두 번째 오해>">
<…>
</Callout>

## 확인 문제

<Quiz
  client:visible
  question="<질문>"
  options={['<보기 1>', '<보기 2>', '<보기 3>', '<보기 4>']}
  answer={<정답 인덱스, 0부터>}
  explanation="<왜 정답인지 + 대표 오답이 왜 틀렸는지>"
/>
```

h2 제목은 위 8개를 **이 순서, 이 글자 그대로** 씁니다(목차가 h2로 만들어짐). 위젯이 없는 개념도 "직접 해 보기"를 두고 PyRunner를 실험 도구로 씁니다(scf-procedure 방식). 둘 다 없으면 그 섹션에 손 계산 예제를 넣습니다.

### 페이지가 자동으로 그리는 것 — 본문에 쓰지 말 것

제목·영문 제목, 레벨·트랙·검토 배지, 예상 시간, 별칭, 요약 상자, "먼저 알아야 할 것"(선수 개념 카드), "여기까지 오는 길", 로컬 그래프, "다음에 배울 것", "관련 개념", "이 개념이 쓰이는 곳", "헷갈리기 쉬운 개념", "다른 분야에서는", "참고문헌". 본문에 `# 제목`(h1)이나 "참고문헌" 섹션을 만들지 않습니다.

---

## (d) 섹션별 작성 요령과 분량

분량은 **본문 1,800–3,500자**(L4–L5는 상한 없음). 세는 법: frontmatter·import·`export const`·MDX 주석·코드 블록·수식(`$…$`, `$$…$$`)·컴포넌트 속성(Quiz, 위젯, PyRunner)을 빼고, `<Callout>`·`<Deeper>` 안의 글은 넣고, **공백을 뺀** 글자 수입니다. 기준 본문은 이 스크립트로 2,800–3,400자(공백 포함 3,600–4,300자)입니다. 아래 스크립트로 셉니다.

```bash
node -e '
const fs=require("fs");for(const f of process.argv.slice(1)){let s=fs.readFileSync(f,"utf8");
s=s.replace(/^---[\s\S]*?\n---\n/,"").replace(/^export const[\s\S]*?`;\s*$/gm,"").replace(/^import .*$/gm,"")
 .replace(/\{\/\*[\s\S]*?\*\/\}/g,"").replace(/```[\s\S]*?```/g,"").replace(/\$\$[\s\S]*?\$\$/g,"").replace(/\$[^$\n]+\$/g,"")
 .replace(/<(Quiz|PyRunner|ParticleInBox|HuckelSolver|MOViewer|MoleculeViewer|OrbitalViewer|HarmonicOscillator|Chart|BoltzmannPopulation|CrystalField|PES3D|SymmetryViewer|LJMolecularDynamics|NormalModeViewer|DissociationCurve|ScalingChart|JacobsLadder|ButaneTorsion|ForceFieldTerms|BasisSetFit|VariationalDemo|ReactionProfile)\b[\s\S]*?\/>/g,"").replace(/<\/?[A-Z][^>]*>/g,"")
 .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g,"$2").replace(/\[\[([^\]]+)\]\]/g,"XXXXXX");
console.log(f, [...s.replace(/\s+/g,"")].length);}' src/content/concepts/<id>.mdx
```

| 섹션 | 분량(공백 제외) | 요령 |
|---|---|---|
| 왜 중요한가 | 150–250자, 2–4문장 | 첫 문장에 용어 정의(한국어(English)). 계산화학에서 **어디에** 쓰이는지 구체적으로(어떤 계산, 어떤 개념의 바탕). |
| 직관으로 이해하기 | 400–700자 | 비유 하나 → 개념 → 핵심 결론 목록. 수식 금지(α, β, n 같은 기호 이름 정도는 허용). 앞 레벨 독자 기준. |
| 수식으로 보기 | 400–800자 + Deeper | 핵심 식을 `$$`로, 바로 아래 기호 설명 목록. "식에서 읽히는 결론"을 문장으로(n²에 비례, 1/L² 등). 결과가 여러 개면 표(huckel-theory). 유도는 `<Deeper>`. 하위 주제는 `###`. |
| 직접 해 보기 | 150–300자 | **굵은 글씨**로 조작부 이름(위젯의 라벨 그대로), 그다음 관찰할 값·모양. 위젯 질문(question)과 겹치지 않게 순서 있는 미션으로. |
| 코드로 확인하기 | 150–350자 | 코드가 계산하는 것 → 출력에서 볼 값(expected의 실제 숫자 인용) → 바꿔 볼 것. "바꿔 보기"는 코드 주석에도 2–3개. |
| 계산화학 실무에서는 | 350–600자 | 첫 단락: 실제로 언제·어떻게 쓰이나. 다음: **언제 실패하는가/한계** 목록(굵은 머리말 + 이유 + 대안 개념 링크). 필수. |
| 흔한 오해 | Callout 2–3개, 각 80–200자 | 제목은 오해를 **그대로 문장으로**. 본문은 왜 틀렸는지와 바른 이해. |
| 확인 문제 | Quiz 3–4개 | 계산 1개 이상 + 개념 1개 이상 + (가능하면) 실습 출력 해석 1개. 보기 4개, 그럴듯한 오답(흔한 오해에서 가져오기). 해설에는 정답 이유와 대표 오답이 틀린 이유. |

---

## (e) 레벨별 깊이 조절과 `<Deeper>` 사용 기준

- 접히지 않은 본문 = 개념 `level`의 독자가 **반드시** 알아야 할 것.
- `<Deeper level={n}>`의 `n`은 그 블록을 펼쳐 볼 독자의 레벨입니다. **n ≥ 개념 level**이고 2–5만 가능합니다(L1 내용은 접지 않음).
  - `n = 개념 레벨`: 본문 핵심 식의 유도(particle-in-a-box의 L2 블록은 L1 개념의 유도이므로 L2; huckel-theory의 "영년 방정식이 나오는 과정"은 L2).
  - `n = 개념 레벨 + 1`: 일반화·확장·알고리즘 세부(huckel-theory의 사슬·고리 일반해(L3), scf-procedure의 DIIS 계수 식(L3)).
- 한 본문에 Deeper 1–3개. L4–L5 개념은 3층 이상 허용.
- 기본으로 닫혀 있습니다. 나중에 "내 레벨" 설정(WP-204)이 `data-level` 이하 블록을 자동으로 펼칩니다. 그러니 Deeper 안의 내용 없이도 본문이 **끊기지 않게** 씁니다(Deeper 바로 뒤 문장이 그 안의 결과를 전제하지 않도록).
- Deeper 안에서는 `##` 제목을 쓰지 않습니다(목차가 깨짐). 단계는 번호 목록으로.
- Deeper 안의 긴 식은 별도 `$$` 줄로 둡니다(좁은 화면에서 인라인 식이 깨짐, §k).

---

## (f) 컴포넌트 카탈로그

모든 import 경로는 `src/content/concepts/<id>.mdx` 기준입니다. React 컴포넌트(.tsx)는 **반드시 `client:visible`**(없으면 정적 HTML만 나오고 동작하지 않음). Astro 컴포넌트(.astro)에는 붙이지 않습니다.

### Callout — `../../components/content/Callout.astro`

| prop | 타입 | 기본 |
|---|---|---|
| `type` | `'note' \| 'tip' \| 'warning' \| 'misconception'` | `'note'` |
| `title` | string | 없음 |

```mdx
<Callout type="misconception" title="바닥 상태의 입자는 가만히 멈춰 있다">
고전 역학에서는 … 가장 낮은 에너지도 $E_1 = h^2/8mL^2 > 0$입니다.
</Callout>
```
안에 마크다운·수식·위키링크를 쓸 수 있습니다. "흔한 오해" 섹션은 `misconception`, 실무 팁은 `tip`, 계산이 틀어지는 함정은 `warning`.

### Deeper — `../../components/content/Deeper.astro`

| prop | 타입 | 기본 |
|---|---|---|
| `level` | `2 \| 3 \| 4 \| 5` (필수) | — |
| `title` | string | 없음 |

요약 줄은 "더 깊이 · L3 고수 — {title}"로 그려집니다. 시작·끝 태그 앞뒤에 **빈 줄**을 두어야 안의 마크다운이 처리됩니다.

```mdx
<Deeper level={2} title="경계 조건에서 에너지 공식 유도하기">

1. $\psi(0) = 0$이므로 $B = 0$입니다.
2. …

</Deeper>
```

### Quiz — `../../components/content/Quiz` (React, `client:visible`)

| prop | 타입 | 설명 |
|---|---|---|
| `question` | string | 질문 |
| `options` | string[] | 보기(3–5개 권장, 4개 표준) |
| `answer` | number | 정답 인덱스, **0부터** |
| `explanation` | string | 해설("확인" 후 정답·오답 모두에 표시) |

속성은 일반 문자열이라 **마크다운·KaTeX·위키링크가 동작하지 않습니다.** 수식은 유니코드로: `E₁`, `n²`, `ħ`, `α + 2β`, `|β|`, `ΔE`, `S^(−1/2)`, 빼기는 `−`(U+2212). 문자열 안에 큰따옴표가 필요하면 바깥을 작은따옴표로 쓰거나 피합니다. 정답 위치를 1번에 몰지 말고 섞습니다.

```mdx
<Quiz
  client:visible
  question="n = 4 상태의 파동함수에는 양쪽 벽을 제외하고 마디가 몇 개 있나요?"
  options={['4개', '3개', '5개', '2개']}
  answer={1}
  explanation="ψₙ = √(2/L)·sin(nπx/L)은 x = L/4, 2L/4, 3L/4에서 0이 됩니다. 마디 수는 n − 1 = 3개입니다."
/>
```

### PyRunner — `../../components/code/PyRunner` (React, `client:visible`)

| prop | 타입 | 설명 |
|---|---|---|
| `module` | string \| string[] | 미리 불러올 교육 모듈(`python/<name>.py`의 name) |
| `code` | string (필수) | 편집기에 들어갈 코드 |
| `expected` | string | "예상 출력"으로 미리 보여 줄 CPython 출력 |
| `title` | string | 상자 제목 |

- `expected`는 **손으로 쓰지 않고** `python/expected/<file>.txt`를 `?raw`로 import합니다. 그 파일은 특정 호출의 실제 출력이므로, `code`의 실행 부분은 그 파일을 만든 호출과 **똑같이** 둡니다(바꿔 볼 것은 주석으로). 현재 있는 출력:

| 파일 | 만든 호출 |
|---|---|
| `pib_fd.txt` | `pib_fd.solve(L=1.0, n_grid=200, n_states=5)` |
| `huckel.txt` | `huckel.report("benzene")` |
| `hf_h2_sto3g.txt` | `hf_h2_sto3g.run_scf(R=1.4)` |
| `hf_heh_sto3g.txt` | `hf_h2_sto3g.run_scf_heh(damping=0.0)` |

  다른 호출의 출력이 필요하면 WP-108 소유자에게 expected 파일 추가를 요청합니다.
- 코드는 `export const xxxCode = \`…\`;`로 파일 위쪽에 둡니다. 템플릿 리터럴이므로 코드 안에 백틱(`` ` ``)과 `${`를 쓰지 않습니다. 코드 주석은 한국어(교재 역할).
- Pyodide는 "실행"을 누를 때만 불러오고(약 10MB), 실패하면 예상 출력이 그대로 남습니다.

### ParticleInBox — `../../components/viz/ParticleInBox` (React)

| prop | 타입 | 기본 |
|---|---|---|
| `initialN` | number (1–8) | 2 |
| `initialL` | number, Å (2–20, 0.5 간격) | 10 |

조작부: "양자수 n", "상자 길이 L"(Å) 슬라이더, "그래프 종류"(ψ / |ψ|²). 에너지는 전자 질량 기준 eV. 표시: 현재 에너지, Eₙ/E₁, 마디 수.

### HuckelSolver — `../../components/viz/HuckelSolver` (React)

| prop | 타입 | 기본 |
|---|---|---|
| `initialMolecule` | `'ethylene' \| 'allyl' \| 'butadiene' \| 'cyclobutadiene' \| 'benzene' \| 'hexatriene'` | `'butadiene'` |

조작부: "분자" 선택, 알릴은 "π 전자 수"(양이온·라디칼·음이온), "MO 선택" 라디오. 표시: 준위도(α, β 단위), 원자별 계수(원 크기·위상), 총 π 에너지, 비편재화 에너지(|β| 단위).

### MOViewer — `../../components/viz/MOViewer` (React, 3D)

| prop | 타입 | 기본 |
|---|---|---|
| `molecule` | `'h2' \| 'h2o' \| 'ethylene' \| 'butadiene' \| 'benzene'` | `'h2o'` |
| `orbital` | 오비탈 라벨(`'π1'`…`'π6'`, `'HOMO-1'` 등) 또는 `'HOMO'`/`'LUMO'` | HOMO |
| `molecules` | string[] (목록 제한) | 전부 |
| `height` | number(px) | 380 |
| `title`, `hint`, `question` | string | 일반 문구 |

데이터는 `public/data/mo_index.json`(PySCF RHF/STO-3G). 본문에서 오비탈 에너지를 인용할 때 이 파일 값을 쓰고 출처 주석을 답니다. `hint`·`question`은 본문 맥락에 맞게 바꿔 주세요(huckel-theory 참조).

### MoleculeViewer — `../../components/viz/MoleculeViewer` (React, 3D)

| prop | 타입 | 기본 |
|---|---|---|
| `src` | `public/data` 기준 xyz 경로(`'xyz/h2o.xyz'` 등; 있는 파일: h2, h2o, ethylene, butadiene, benzene) | `'xyz/benzene.xyz'` |
| `xyz` | 인라인 xyz 문자열(`src`보다 우선) | 없음 |
| `style` | `'stick' \| 'ballstick' \| 'sphere'` | `'ballstick'` |
| `height`, `title`, `hint`, `question` | | |

---

### HarmonicOscillator — `../../components/viz/HarmonicOscillator` (React)

조화 진동자의 준위·파동함수, Morse 퍼텐셜과의 비교. 무차원 단위(ħ = m = ω = 1).

- props(모두 선택): `initialV`(0–8, 기본 2), `initialMorse`(기본 false), `initialD`(Morse 우물 깊이, ħω 단위 5–30, 기본 10)
- 예: `<HarmonicOscillator client:visible initialV={3} initialMorse />`
- 검증된 수치의 출처: `tests/ho.test.ts`

### VariationalDemo — `../../components/viz/VariationalDemo` (React)

수소 원자 바닥상태를 가우스 시도함수 exp(−αr²)로 근사. E(α) 곡선과 정확한 값 −0.5 Ha 비교.

- props: `initialAlpha`(0.02–1.0, 기본 0.6)
- 예: `<VariationalDemo client:visible initialAlpha={0.3} />`
- 검증된 수치: 최적 α = 8/9π, E = −4/3π = −0.424413 Ha (`tests/variational.test.ts`)

### BasisSetFit — `../../components/viz/BasisSetFit` (React)

슬레이터 1s(ζ = 1)를 가우스 함수로 근사(STO-nG, 또는 가우스 1개 직접 맞추기).

- props: `initialMode`(`'sto'` | `'fit'`, 기본 `'sto'`), `initialN`(1|2|3, 기본 3), `initialAlpha`(직접 맞추기 시작 지수, 기본 0.5)
- 예: `<BasisSetFit client:visible initialMode="fit" initialAlpha={0.8} />`
- 검증된 수치: 슬레이터와의 겹침 1G < 2G < 3G < 1 (`tests/sto.test.ts`). 구체적인 겹침 값을 본문에 쓰려면 위젯 화면이 아니라 테스트가 고정한 값만 인용

### OrbitalViewer — `../../components/viz/OrbitalViewer` (React, 3D)

수소 원자 실수 오비탈(n ≤ 4)의 3D 등가면과 방사 분포. 데이터 파일 없이 해석해로 계산.

- props: `n`(기본 2), `l`(기본 1), `m`(기본 0; m = 0 띠 함수, m > 0 cos형, m < 0 sin형 — p_z = 0, p_x = +1, p_y = −1), `maxN`(기본 4), `height`(기본 360)
- 예: `<OrbitalViewer client:visible n={3} l={2} m={0} />`
- 방사상 마디가 있는 오비탈(2s 등)은 "속 보기: 앞쪽 1/8 잘라내기"로 안쪽 껍질을 보여 줌
- 검증된 수치: `tests/hydrogen.test.ts` (E_n = −1/2n² Ha, 방사상 마디 n − l − 1, ⟨r⟩ = (3n² − l(l+1))/2 bohr)

### PES3D — `../../components/viz/PES3D` (React, Plotly)

Müller–Brown 모형 곡면 위의 극소·안장점과 최적화 경로(최급강하·고정 보폭 / 선탐색 / 뉴턴 / BFGS).

- props: `mode`(`'contour'` | `'surface'`, 기본 `'contour'`), `showOptimizer`(기본 true), `showStationary`(기본 true), `initialStart`(기본 `[-0.2, 1.0]`), `methods`(기본 `['sd','sd-ls','newton','bfgs']`)
- 예: `<PES3D client:visible mode="contour" methods={['sd-ls','newton','bfgs']} initialStart={[0.5, 1.5]} />`
- 개념만 보여 줄 때: `<PES3D client:visible mode="surface" showOptimizer={false} />`
- 검증된 수치: 극소 3개(−146.70, −108.17, −80.77), 안장점 2개(−72.25, −40.66), 모형의 무차원 에너지 (`tests/mullerbrown.test.ts`). 뉴턴법은 정류점에서 먼 곳에서 시작하면 수렴하지 않을 수 있음 — 본문에서 이 점을 설명할 것
- 무거운 위젯(Plotly). 한 본문에 한 번만 쓸 것

### 추가된 예상 출력 파일 (PyRunner의 `expected`)

- `python/expected/hf_heh_sto3g_damping05.txt` — `m.run_scf_heh(damping=0.5)`
- `python/expected/pib_fd_n400.txt` — `m.solve(n_grid=400)`
- M4부터는 본문 mdx 안의 `export const` 코드를 `python/` 폴더에서 그대로 실행한 출력을 `python/expected/<개념>_<내용>.txt`로 두고, `python scripts/check-pyrunner-expected.py`가 전부 대조합니다(M10 기준 182개). PySCF 계산의 출력은 `scripts/examples/<개념>_*.py`와 같은 이름의 `.txt`입니다. 반올림 오차 수준의 값이나 경로에 민감한 수치를 찍는 출력 몇 개는 CPU에 따라 끝자리가 달라지므로 스크립트의 `PLATFORM_SENSITIVE` 목록에 두고, 실행 성공과 줄 수만 확인합니다(`--strict`는 전부 글자 그대로 대조).

### M3에서 추가된 위젯

모두 React 위젯이며 MDX에서 `client:visible`로 씁니다. props는 전부 선택입니다. 화면에 나오는 계산 수치를 본문에 인용할 때는 아래 "수치 출처"의 파일에서 직접 읽은 값만 씁니다.

| 위젯 (`../../components/viz/…`) | 주요 props (기본값) | 수치 출처 |
|---|---|---|
| `CrystalField` | `initialGeometry` 'Oh'\|'Td'\|'D4h' ('Oh'), `initialN` 1–10 (6), `initialDelta` (2), `initialP` (1.2) | `tests/crystalfield.test.ts` |
| `BoltzmannPopulation` | `initialMode` 'harm'\|'two'\|'rot' ('harm'), `initialT` K (298.15), `initialSpacing` cm⁻¹ (1000), `initialDE` kcal/mol (1), `initialB` cm⁻¹ (2) | `tests/boltzmann.test.ts` |
| `JacobsLadder` | `initialRung` 1–5 (4) | `src/data/jacobs-ladder.ts` (서술만, 수치 없음) |
| `ScalingChart` | `initialRatio` (2), `initialM` (10), `initialElectrons` (10) | `tests/scaling.test.ts` |
| `ForceFieldTerms` | `initialTab` 'bond'\|'angle'\|'torsion'\|'vdw'\|'elec' ('bond') | `tests/forcefield.test.ts` (매개변수는 예시값, 특정 힘장 값 아님) |
| `ButaneTorsion` | `src` ('butane_torsion.json'), `initialDihedral` (180), `temperature` (298.15) | `public/data/butane_torsion.json` (HF/6-31G(d)) |
| `DissociationCurve` | `src` ('h2_dissociation.json'), `curves` (['RHF','UHF','FCI','CASSCF(2,2)']), `initialR`, `unit` 'Ha'\|'kcal' ('Ha') | `public/data/h2_dissociation.json` (cc-pVDZ) |
| `ReactionProfile` | `src` ('hcn_isomerization.json'), `title`, `initialAngle` | `public/data/hcn_isomerization.json` (HF/6-31G(d)) |
| `SymmetryViewer` | `molecule` ('h2o'; nh3, ch4, benzene, ethylene, bf3, trans-dce, sf6, co2), `molecules` (메뉴 제한), `height` (380) | `tests/symmetry.test.ts` (점군·차수·켤레류) |
| `NormalModeViewer` | `src` ('h2o_normal_modes.json'), `initialMode` (0), `amplitude` Å (0.25), `height` (340) | `public/data/h2o_normal_modes.json` (B3LYP/6-31G(d), 조화 근사) |
| `LJMolecularDynamics` | `n` 36\|64\|100 (64), `density` (0.5), `temperature` (1.0), `dt` (0.005), `thermostat` (true), `stepsPerFrame` (5) | `tests/lj.test.ts` (환산 단위) |
| `PES3D` (추가 props) | `hint`, `question` (지정하면 기본 문구 대신 사용; `showOptimizer={false}`면 지형 관찰용 문구) | `tests/mullerbrown.test.ts` |
| `MoleculeViewer` (추가 prop) | `zoom` (1; 자동 맞춤 위의 추가 배율) | — |

계산 데이터의 핵심 값(본문 인용 시 JSON의 해당 필드를 src 주석에 적을 것):

- `h2_dissociation.json`: `meta.equilibrium`(FCI 최소), `meta.cfPoint`(UHF가 RHF에서 갈라지는 R), `atomLimit`, `uhfS2`
- `h2o_normal_modes.json`: `modes[].frequency`, `meta.geometry`, `meta.zpe`
- `hcn_isomerization.json`: `meta.reactant`, `meta.product`, `meta.maxPoint`(스캔 최대점), `meta.ts`(전이상태 최적화 결과, 허수 진동수)
- `butane_torsion.json`: `meta.antiGaucheGap`, `meta.barriers`, gauche 극소는 격자상 70°/290°(60°가 아님)

방법 선택 가이드는 `/guide/method-selection/`에 있습니다. 본문에서 방법·기저 집합 선택을 다룰 때 그 페이지와 모순되지 않게 쓰고 링크합니다(일반 마크다운 링크는 쓰지 말고 "방법 선택 가이드" 페이지를 언급만 — 내부 링크는 위키링크 개념 id만 지원).

## (g) 위키링크 규칙

- 형식: `[[id]]`(링크 문구 = 그 개념의 title) 또는 `[[id|표시 문구]]`. 문장 속에서 조사가 자연스럽게 붙도록 고릅니다: `[[wave-particle-duality|파동처럼 행동]]합니다`.
- id는 `src/data/curriculum.yaml`에 있는 220개만. 없는 id는 **빌드 오류**(파일:줄 표시).
- 코드·인라인 코드·수식 안의 `[[…]]`는 변환되지 않습니다. Quiz 속성 안에서도 동작하지 않습니다.
- 최소 개수(§4-1 ③):
  - **선수 개념 3개 이상**: 자기 `prerequisites`와 그 선수의 선수(“여기까지 오는 길”에 보이는 개념)를 셉니다. 선수가 1개뿐인 개념은 사슬 위쪽 개념으로 채웁니다(particle-in-a-box: schrodinger-equation, wave-particle-duality, differential-equation).
  - **전체 6개 이상**(기준 본문은 8–11개).
  - **다른 트랙 개념 1개 이상**(주 트랙이 다른 개념. 예: math의 eigenvalue-problem, solid-state의 tight-binding-model).
- 같은 개념은 첫 등장 한 번만 링크합니다. 자기 자신에게 링크하지 않습니다.
- 링크는 그 개념이 **필요한 자리**에 겁니다. "관련 개념: [[a]], [[b]]" 같은 나열은 페이지가 자동으로 하므로 쓰지 않습니다.
- 아직 본문이 없는(planned) 개념에 링크해도 됩니다(점선 링크, 호버 카드로 요약 표시).

---

## (h) 수식·단위·용어 규칙

### 수식

- 인라인 `$…$`, 블록 `$$`(앞뒤 줄을 따로). MDX에서 `{`, `}`, `<`, `>`는 JSX로 해석되므로 **수식 밖 본문에 쓰지 않습니다.** "β < 0"는 `$\beta < 0$`으로.
- 벡터·행렬은 `\mathbf{F}`, 전치는 `^{\mathsf T}`, 절댓값은 `\lvert x \rvert`(표 안에서 `|`는 칸 구분자로 오인됨), 노름 `\lVert x \rVert`, 브라·켓은 `\langle\phi_\mu\vert\phi_\nu\rangle`.
- KaTeX는 strict 모드이고 오류는 빌드 실패입니다. 수식 안에 한글을 쓰지 않습니다(`\text{chain}`처럼 영문은 가능). 조건은 수식 밖 문장으로.
- 블록 식 하나가 390px 화면 폭을 넘지 않게: 긴 식은 `\begin{aligned}…\end{aligned}`, `\begin{gathered}…\end{gathered}`로 줄을 나눕니다. 행렬처럼 줄일 수 없는 식은 Deeper 안에 둡니다(가로 스크롤됨).
- 인라인 수식은 짧게. 등호가 둘 이상인 식, 분수가 들어간 긴 식은 블록으로 뺍니다.

### 단위

- 에너지 기본 단위는 Hartree(Ha). 화학적 비교에는 kcal/mol 병기. 길이는 Å, 이론 유도와 원자 단위 계산은 bohr.
- 값과 단위 사이 한 칸(`1.4 bohr`, `−1.1167 Ha`). 음수는 `−`(U+2212) 또는 수식 안 `-`.
- 지수 표기는 `2.036×10⁻⁵`(유니코드 위첨자) 또는 `$2.036\times10^{-5}$`. 코드 출력을 그대로 인용할 때만 `2.036e-05`.
- 위젯의 단위를 본문에서 그대로 말합니다(ParticleInBox: Å, eV).

### 용어

- **`src/data/terms.yaml`이 우선**합니다. 첫 등장 `한국어(English)`. `avoid`에 있는 표기는 쓰지 않습니다. 자주 틀리는 것:

| 쓰는 표기 | 쓰지 않는 표기 |
|---|---|
| 퍼텐셜 | 포텐셜 |
| 폭 행렬, 폭 연산자 | 포크 행렬 |
| 하트리–폭 (en dash) | 하트리-포크, 하트리-폭 |
| 기저 집합 / 기저 함수 | 기저함수계, 기저계 |
| 오비탈 | 궤도 함수 |
| 파동함수 | 파동 함수 |
| 규격화 | 정규화(terms.yaml 기준) |
| 휘켈 | 휴켈, 허켈 |
| 겹침 행렬, 겹침 적분 | 중첩 행렬 |
| 영년 방정식 | 세속 방정식 |
| 로타안 방정식 | 룻한 방정식 |
| 자기무모순장(SCF) | 자체 일관장 |
| 정상 모드 | — |

- terms.yaml에 없는 용어는 통용 표기를 쓰고 보고서에 "용어집 추가 후보"로 적습니다. conjugated는 기준 본문에서 "공액"을 씁니다(curriculum.yaml 요약과 같음).
- 사람 이름은 한글 표기 + 첫 등장 원어(`휘켈(Hückel)`)를 원칙으로 하되, 방법명에 굳은 것은 그대로(Szabo–Ostlund).

---

## (i) 사실성 규칙과 출처 주석

work-orders §4-2를 그대로 따릅니다.

1. **모든 수치**는 다음 중 하나에 근거합니다.
   - ⓐ 이 레포의 테스트가 검증한 값: `tests/*.test.ts`, `python/tests/*.py`
   - ⓑ 사전 계산 데이터·출력: `public/data/*.json`, `python/expected/*.txt`
   - ⓒ 인용한 교재·논문(references에 있는 것)
   - 식에서 대수적으로 바로 나오는 값(예: $(n+1)^2 - n^2 = 2n+1$)은 "유도"로 표시합니다.
2. 수치 바로 뒤에 출처 주석을 붙입니다. 주석은 화면에 보이지 않습니다.
   ```mdx
   … 4.93480220 Ha입니다{/* src: python/expected/pib_fd.txt (E_exact, n = 1) */}.
   … 일치합니다{/* src: python/tests/test_hf_h2_sto3g.py (SZABO_HEH_E_TOTAL = -2.860662) */}.
   … 1:2:2:1 패턴{/* src: public/data/mo_index.json (benzene π1–π6) */}.
   … 간격은 넓어집니다{/* src: 유도 — E_n = n^2 E_1 에서 (n+1)^2 - n^2 = 2n + 1 */}.
   ```
   표 아래에는 표 전체의 출처를 한 줄 주석으로(huckel-theory).
3. **근거를 댈 수 없는 수치·연도·인명·인용은 쓰지 않습니다.** 직접 실행해 본 값이라도 레포에 테스트나 expected가 없으면 본문에 쓰지 말고, 학습자에게 "직접 확인해 보세요"로 남깁니다(scf-procedure의 damping 실험: 반복 수를 본문에 적지 않음).
4. 실험값(흡수 파장, 결합 에너지 등)은 교재의 표·쪽을 확인할 수 있을 때만. 기준 본문은 실험 수치를 하나도 쓰지 않았습니다.
5. 근사·모형은 **적용 범위**를 함께 씁니다("정성적으로 설명합니다", "정량 예측에는 쓸 수 없습니다").
6. 비교 대상을 정확히: HF/STO-3G 결과는 "Szabo–Ostlund의 같은 계산 값"과 일치하는 것이지 실험값과 일치하는 것이 아닙니다.
7. **참고문헌**: 교재는 장 번호까지(`3장`, 가능하면 절). 장 번호에 확신이 없으면 책 이름만 쓰고 괄호에 다루는 주제를 적은 뒤 보고서 6번에 남깁니다. DOI·쪽 번호·연도를 지어내지 않습니다. 논문은 저자·학술지·연도를 모두 확신할 때만. 이 사이트의 데이터를 근거로 쓰면 그것도 references에 적습니다(huckel-theory의 mo_index.json).

---

## (j) 제출 전 자가 점검표

§4-1의 9개 항목:

- [ ] 1. h2 8개가 템플릿 순서·글자 그대로. 분량 1,800–3,500자(§d의 세는 법, L4–L5 상한 없음).
- [ ] 2. "직관으로 이해하기"에 수식(`$`)이 없다. 유도는 `<Deeper level={n}>` 안.
- [ ] 3. 선수 개념(선수 사슬 포함) 위키링크 3개 이상, 전체 6개 이상, 다른 트랙 1개 이상.
- [ ] 4. `<Callout type="misconception">` 2개 이상, `<Quiz>` 3개 이상, 모든 Quiz에 explanation.
- [ ] 5. "계산화학 실무에서는"에 언제 실패하는가/한계가 목록으로 있다.
- [ ] 6. references 1개 이상, 교재는 장 번호까지.
- [ ] 7. work-orders §4-3 표의 "반드시 다룰 것"을 항목별로 본문에서 찾아 표시해 보았다. 지정 위젯을 배치했다.
- [ ] 8. `npx tsx scripts/validate.ts` 오류 0, `npx astro build --outDir <스크래치>` 성공(KaTeX 오류는 빌드 실패로 나타남).
- [ ] 9. `status: published`, `reviewed: false`.

MDX·품질 함정:

- [ ] 본문(수식 밖)에 `{`, `}`, `<`, `>`가 없다.
- [ ] 모든 React 컴포넌트에 `client:visible`이 있다.
- [ ] 쓰는 컴포넌트만 import, import 경로가 `../../components/...`, expected는 `../../../python/expected/...?raw`.
- [ ] PyRunner `code`의 실행 줄이 expected를 만든 호출과 같다.
- [ ] Quiz `answer`가 0부터 센 인덱스이고, 해설과 일치한다. 정답 위치가 섞여 있다.
- [ ] 모든 수치 뒤에 `{/* src: … */}`.
- [ ] terms.yaml의 avoid 표기가 없다(`grep -n "포크\|포텐셜\|휴켈\|정규화\|기저함수계" <file>`).
- [ ] `**굵게(English)**조사` 꼴이 없다(§k-5).
- [ ] related/applications/contrasts에 선수·후행 개념 중복이 없다(§b).
- [ ] 빌드 결과를 1280px·390px·다크 모드에서 열어 처음부터 끝까지 읽었다: 수식 잘림, 위젯 겹침, 다크 대비.

---

## (k) 흔한 빌드 오류와 해결

| 증상 | 원인 | 해결 |
|---|---|---|
| `Could not parse expression with acorn` / `Unexpected character … before name` | 본문(수식 밖)에 `{…}` 또는 `<` 바로 뒤 글자가 있음(예: `β<0`, `{2, 1, −1}`) | 수식 `$…$` 안으로 옮기거나 말로 풀어 씀. MDX 주석 `{/* */}` 안은 괜찮음 |
| 오류 없이 글자가 **사라짐** | `{2, 1, 1}`처럼 우연히 올바른 JS 식이 된 중괄호(마지막 값 `1`만 출력되거나 아무것도 안 나옴) | 빌드가 통과해도 생길 수 있으니 `grep -n '[{}]' <file>`로 주석·import·export·컴포넌트 속성 외의 중괄호가 없는지 확인 |
| `Expected a closing tag for <Deeper>` | 닫는 태그 누락, 또는 태그와 내용 사이 빈 줄 없음 | `<Deeper …>` 다음과 `</Deeper>` 앞에 빈 줄 |
| `KaTeX error in …: …` | 지원하지 않는 명령, 수식 안 한글, 짝 안 맞는 중괄호 | 오류 줄 확인. 한글은 수식 밖으로, `\text{}` 안도 영문만 |
| `<파일>:<줄> 위키링크 [[xxx]]: … (curriculum.yaml 또는 concepts/*.mdx에 정의되어야 함)` | curriculum.yaml에 없는 위키링크 id | curriculum.yaml에서 정확한 id 확인 |
| validate: `summary가 80자 초과` / references 누락 | frontmatter 규칙 위반 | §b |
| 위젯 자리에 아무것도 안 움직임 | `client:visible` 누락 | 추가 |
| `X is not defined` (MDX) | 컴포넌트 import 누락 또는 이름 오타 | import 확인 |
| 굵게가 적용되지 않고 `**`가 보임 | `**감쇠(damping)**는`처럼 닫는 `**` 앞이 문장부호이고 뒤가 글자 | `**감쇠**(damping)는`으로 괄호를 밖에 둠 |
| 표가 깨짐 | 셀 안 `|`(절댓값) | `\lvert\beta\rvert` |
| 예상 출력과 실행 출력의 숫자 하나가 끝자리만 다름 | 부동소수점(브라우저 Pyodide와 CPython) — 예: HeH⁺ 7번째 반복 dE −1.137e-12 vs −1.136e-12 | 정상. 본문에는 수렴값(최종 에너지)만 인용 |
| 좁은 화면에서 블록 식이 잘림 | 한 줄 식이 너무 김 | `aligned`/`gathered`로 줄 나눔, 식 둘을 `$$` 둘로 분리 |
| 인라인 식이 아래첨자 앞에서 줄바꿈됨(`E` / `n`) | 전역 CSS `overflow-wrap: anywhere`(변경 요청 중) | 수정 전까지는 긴 인라인 식을 블록으로 빼서 피함 |

빌드 확인 명령(다른 작업자의 `dist/`를 건드리지 않게):

```bash
npx tsx scripts/validate.ts
node scripts/copy-python.mjs
npx astro build --outDir <스크래치 경로>/dist
```
