# CompChem Atlas 커리큘럼 지도

이 문서는 src/data/curriculum.yaml 에서 자동 생성됩니다. 직접 고치지 마세요.

## 한눈에 보기

- 전체 개념 수: 220
- 선수 관계 수: 383
- 아래 표는 개념의 주 트랙(첫 번째 트랙) 기준 개수입니다.

| 트랙 | L1 | L2 | L3 | L4 | L5 | 합계 |
|---|---:|---:|---:|---:|---:|---:|
| A. 수학·수치해석 | 6 | 5 | 2 | 1 | 1 | 15 |
| B. 양자역학 기초 | 10 | 5 | 2 | 1 | 0 | 18 |
| C. 전자구조(양자화학) | 0 | 13 | 16 | 6 | 11 | 46 |
| D. 물리화학 | 5 | 2 | 4 | 6 | 2 | 19 |
| E. 계산 유기화학 | 5 | 5 | 6 | 2 | 1 | 19 |
| F. 계산 무기화학 | 2 | 4 | 3 | 4 | 1 | 14 |
| G. 분자 시뮬레이션 | 1 | 4 | 4 | 10 | 3 | 22 |
| H. 고체·재료·표면 | 1 | 3 | 6 | 6 | 1 | 17 |
| I. 생체분자·의약 | 1 | 2 | 5 | 6 | 1 | 15 |
| J. 데이터·머신러닝 | 1 | 3 | 5 | 5 | 2 | 16 |
| K. 실무·소프트웨어·HPC | 5 | 2 | 8 | 3 | 1 | 19 |
| **합계** | **37** | **48** | **61** | **50** | **24** | **220** |

## 레벨

| 레벨 | 이름 | 대상 | 도달 목표 |
|---|---|---|---|
| L1 | 입문 | 학부 1–2학년 | 계산화학이 무엇을 푸는지 이해, 기본 양자 개념, 첫 계산을 돌려봄 |
| L2 | 중수 | 학부 3–4학년 | HF/DFT 원리, 기저·범함수 선택, 구조최적화·진동수·열화학 수행·해석 |
| L3 | 고수 | 석사 | Post-HF, 반응 메커니즘(TS/IRC), 용매화, MD, 스펙트럼, 벤치마킹, HPC |
| L4 | 전문가 | 박사·연구원 | 다참조, 여기상태, 자유 에너지, QM/MM, 주기계 DFT, ML 퍼텐셜, 오차 분석·연구 설계 |
| L5 | 교수·방법론 개발자 | 방법 개발 | 2차 양자화, CC/MBPT 유도, 적분 알고리즘, 국소 상관·임베딩, 양자컴퓨팅, 코드 개발 |

## 트랙별 개념

### A. 수학·수치해석 (Mathematics & Numerical Methods)

선형대수, 미분방정식, 최적화, 대칭과 텐서 등 계산화학 전반을 받치는 수학과 수치 기법.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 미분방정식 | Differential equations | 다변수 미적분 | 상미분·편미분방정식과 경계조건, 고유값 형태의 방정식을 푸는 기본 기법. |
| 고유값 문제와 행렬 대각화 | Eigenvalue problems and matrix diagonalization | 벡터와 행렬 | 행렬을 대각화해 고유값과 고유벡터를 얻는 문제로, 양자화학 계산의 핵심 연산이다. |
| 유한차분법 | Finite difference method | 미분방정식, 고유값 문제와 행렬 대각화 | 도함수를 격자점 값의 차분으로 근사해 미분방정식을 행렬 문제로 바꾸는 수치 기법. |
| 다변수 미적분 | Multivariable calculus | — | 편미분, 기울기, 다중 적분 등 에너지 곡면과 파동함수를 다루는 데 필요한 미적분. |
| 확률과 통계 | Probability and statistics | — | 확률 분포, 기댓값, 분산과 표본 통계 등 통계역학과 데이터 분석의 기초. |
| 벡터와 행렬 | Vectors and matrices | — | 벡터 공간, 행렬 곱, 내적과 직교성 등 계산화학 전반의 언어가 되는 선형대수 기초. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 푸리에 변환 | Fourier transform | 미분방정식 | 함수를 진동수 성분으로 분해하는 변환으로 분광학, 평면파, 정전기 계산에 쓰인다. |
| 일반화 고유값 문제 | Generalized eigenvalue problem | 고유값 문제와 행렬 대각화 | 겹침 행렬이 들어간 고유값 문제를 직교화 변환으로 표준형으로 바꾸어 푸는 방법. |
| 군론 기초 | Introduction to group theory | 벡터와 행렬 | 군의 정의, 표현, 지표 등 분자 대칭을 수학적으로 다루는 도구. |
| 수치 적분 | Numerical integration (quadrature) | 다변수 미적분 | 구적법과 적분 격자로 해석적으로 풀 수 없는 적분을 근사하는 방법. |
| 수치 최적화 | Numerical optimization | 다변수 미적분, 벡터와 행렬 | 최급강하법, 곡률 정보를 쓰는 방법과 그 근사 등 함수의 극소를 반복적으로 찾는 알고리즘. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 반복 대각화와 데이비드슨 방법 | Iterative diagonalization and the Davidson method | 고유값 문제와 행렬 대각화 | 큰 행렬의 일부 고유값만 부분공간 확장으로 구하는 방법으로, CI와 여기상태 계산에 쓰인다. |
| 행렬 분해 | Matrix decompositions | 고유값 문제와 행렬 대각화 | LU, 촐레스키, 특이값 분해 등 선형 방정식 풀이와 저랭크 근사의 기반이 되는 기법. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 텐서 축약 | Tensor contraction | NumPy와 과학 계산, 결합 클러스터 이론 | 다차원 배열의 지표를 합산하는 연산과 표기법으로, 상관 방법 구현의 계산 핵심이다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 텐서 분해와 저랭크 근사 | Tensor decomposition and low-rank approximation | 텐서 축약, 행렬 분해 | 고차 텐서를 작은 인자들의 곱으로 근사해 저장량과 계산량을 줄이는 기법. |

### B. 양자역학 기초 (Quantum Mechanics Fundamentals)

공준과 연산자, 모델계, 각운동량과 스핀, 섭동과 변분 등 양자화학의 출발점이 되는 양자역학.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 전자 스핀 | Electron spin | 수소 원자와 원자 오비탈 | 전자의 고유 각운동량인 스핀과 스핀 양자수, 스핀 함수의 표기. |
| 조화 진동자 | Harmonic oscillator | 상자 속 입자, 연산자와 관측 가능량 | 포물선 퍼텐셜 속 입자의 양자화된 준위로, 분자 진동과 적외선 분광의 기본 모형. |
| 수소 원자와 원자 오비탈 | Hydrogen atom and atomic orbitals | 강체 회전자 | 수소 원자의 정확한 해에서 양자수와 원자 오비탈의 모양이 나오는 과정. |
| 다전자 원자와 전자 배치 | Many-electron atoms and electron configurations | 전자 스핀 | 가려막기와 쌓음 원리로 다전자 원자의 전자 배치와 주기성을 이해한다. |
| 연산자와 관측 가능량 | Operators and observables | 슈뢰딩거 방정식, 고유값 문제와 행렬 대각화 | 물리량을 에르미트 연산자로 나타내고 고유값과 기댓값으로 측정 결과를 해석하는 틀. |
| 상자 속 입자 | Particle in a box | 슈뢰딩거 방정식 | 경계조건이 에너지 양자화를 낳는 과정을 보여 주는 가장 단순한 양자 모형. |
| 양자 터널링 | Quantum tunneling | 상자 속 입자 | 고전적으로 넘을 수 없는 에너지 장벽을 파동함수가 투과하는 현상. |
| 강체 회전자 | Rigid rotor | 연산자와 관측 가능량 | 결합 길이가 고정된 분자의 양자화된 회전 준위와 구면 조화 함수. |
| 슈뢰딩거 방정식 | Schrödinger equation | 파동–입자 이중성, 미분방정식 | 해밀토니안으로 계의 파동함수와 에너지를 결정하는 양자역학의 기본 방정식. |
| 파동–입자 이중성 | Wave–particle duality | — | 빛과 전자가 상황에 따라 파동과 입자의 성질을 모두 보인다는 양자역학의 출발점. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 각운동량 | Angular momentum | 전자 스핀 | 각운동량 연산자의 교환 관계, 사다리 연산자, 고유상태에 관한 일반 이론. |
| 디랙 표기법 | Dirac notation | 연산자와 관측 가능량 | 브라와 켓으로 상태와 행렬 요소를 간결하게 쓰는 양자역학의 표준 표기. |
| 섭동 이론 | Perturbation theory | 디랙 표기법, 조화 진동자 | 풀 수 있는 계에 작은 변화를 더해 에너지와 파동함수의 보정을 차수별로 구하는 방법. |
| 각운동량 결합과 항 기호 | Angular momentum coupling and term symbols | 각운동량, 다전자 원자와 전자 배치 | 여러 전자의 궤도·스핀 각운동량을 결합해 원자 상태와 스핀 다중도를 항 기호로 분류한다. |
| 변분 원리 | Variational principle | 수소 원자와 원자 오비탈, 디랙 표기법 | 어떤 시도함수의 에너지 기댓값도 바닥상태 에너지보다 낮지 않다는 원리와 그 활용. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 밀도 행렬 | Density matrix | 파울리 원리와 슬레이터 행렬식 | 파동함수의 정보를 축약한 밀도 행렬과 축약 밀도 행렬, 자연 오비탈의 개념. |
| 시간 의존 섭동 이론 | Time-dependent perturbation theory | 섭동 이론 | 시간에 따라 변하는 섭동에 의한 상태 간 전이 확률과 선택 규칙을 다룬다. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 상대론적 양자역학과 디랙 방정식 | Relativistic quantum mechanics and the Dirac equation | 각운동량, 섭동 이론 | 특수 상대론을 반영한 전자의 운동 방정식과 그 안에서 스핀이 자연스럽게 나타나는 과정. |

#### L5 교수·방법론 개발자

_이 레벨에 개념이 없습니다._

### C. 전자구조(양자화학) (Electronic Structure Theory)

하트리–폭과 밀도범함수에서 상관 방법, 다참조, 상대론, 방법론 개발까지 분자의 전자 문제를 푸는 이론.

#### L1 입문

_이 레벨에 개념이 없습니다._

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 기저 집합 | Basis sets | LCAO와 분자 오비탈 | 분자 오비탈을 전개하는 원자 중심 함수 집합의 구성과 계열, 선택 기준. |
| 보른–오펜하이머 근사 | Born–Oppenheimer approximation | 다전자 원자와 전자 배치 | 무거운 핵을 고정하고 전자 문제를 먼저 풀어 분자 문제를 분리하는 근사. |
| 밀도범함수 이론 | Density functional theory | 하트리–폭 방법, 수치 적분 | 전자 밀도를 기본 변수로 삼고 교환–상관 효과를 범함수로 다루는 전자구조 이론. |
| 구조 최적화 | Geometry optimization | 퍼텐셜 에너지 곡면, 수치 최적화, SCF 반복과 수렴 | 에너지 기울기를 따라 퍼텐셜 에너지 곡면의 극소 구조를 찾는 반복 계산. |
| 하트리–폭 방법 | Hartree–Fock method | 파울리 원리와 슬레이터 행렬식, 기저 집합 | 각 전자가 다른 전자들의 평균장 속에서 움직인다고 보고 최적의 단일 행렬식을 구한다. |
| 휘켈 이론 | Hückel theory | LCAO와 분자 오비탈 | π 전자만 단순한 매개변수로 다루어 공액계의 오비탈 에너지를 손으로 구하는 모형. |
| LCAO와 분자 오비탈 | LCAO and molecular orbitals | 변분 원리, 보른–오펜하이머 근사 | 원자 오비탈의 선형 결합으로 분자 오비탈을 만들고 결합과 반결합을 이해한다. |
| 전하 분포 분석 | Population analysis | 하트리–폭 방법 | 계산된 전자 밀도를 원자별 부분 전하와 결합 차수로 나누어 해석하는 방법들. |
| 퍼텐셜 에너지 곡면 | Potential energy surface | 보른–오펜하이머 근사 | 핵 배치의 함수로 나타낸 에너지 곡면으로, 극소와 안장점이 구조와 반응을 결정한다. |
| SCF 반복과 수렴 | SCF iterations and convergence | 하트리–폭 방법, 일반화 고유값 문제 | 추측 밀도에서 유효 연산자 행렬을 만들고 대각화를 반복해 자기일관 해에 이르는 절차. |
| 파울리 원리와 슬레이터 행렬식 | Pauli principle and Slater determinants | 다전자 원자와 전자 배치, 디랙 표기법 | 전자 파동함수의 반대칭성을 행렬식으로 보장하고 배타 원리를 이끌어 낸다. |
| 비제한·제한 열린 껍질 하트리–폭 | Unrestricted and restricted open-shell Hartree–Fock | 하트리–폭 방법, 각운동량 결합과 항 기호 | 열린 껍질 분자를 위한 비제한·제한 열린 껍질 방법의 차이와 스핀 오염 문제. |
| 진동수 계산과 IR | Vibrational frequency calculation and IR spectra | 구조 최적화, 조화 진동자 | 헤시안을 대각화해 정상 모드와 진동수, 적외선 세기를 얻고 정류점의 성격을 판정한다. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 기저 집합 중첩 오차와 완전 기저 외삽 | Basis set superposition error and complete basis set extrapolation | MP2·CI·CC 개요, 비공유 상호작용 | 유한 기저 때문에 생기는 상호작용 에너지 오차의 보정과 완전 기저 극한으로의 외삽. |
| 배치 상호작용 | Configuration interaction | MP2·CI·CC 개요, 반복 대각화와 데이비드슨 방법 | 들뜬 행렬식들의 선형 결합으로 파동함수를 확장하는 방법과 크기 일관성 문제. |
| 결합 클러스터 이론 | Coupled-cluster theory | 배치 상호작용, 묄러–플레세트 섭동 이론 | 지수형 들뜸 연산자로 크기 일관적인 상관 파동함수를 만드는 고정밀 방법. |
| 밀도 맞춤과 RI 근사 | Density fitting (resolution of the identity) | 하트리–폭 방법, 행렬 분해 | 보조 기저로 전자 반발 적분을 분해해 계산 비용을 크게 줄이는 근사. |
| DIIS 수렴 가속 | Direct inversion in the iterative subspace (DIIS) | SCF 반복과 수렴, 수치 최적화 | 이전 반복들의 오차 벡터를 외삽해 SCF 수렴을 빠르고 안정적으로 만드는 기법. |
| 분산 보정 | Dispersion corrections | 교환–상관 범함수와 야곱의 사다리, 비공유 상호작용 | 범함수가 놓치는 장거리 분산 인력을 경험적 항이나 비국소 항으로 보완하는 방법. |
| 유효 코어 퍼텐셜 | Effective core potentials | 기저 집합, 주기적 경향성 | 무거운 원자의 핵심 전자를 퍼텐셜로 대체해 비용을 줄이고 상대론 효과를 일부 반영한다. |
| 전자 상관 | Electron correlation | 비제한·제한 열린 껍질 하트리–폭 | 평균장 근사가 놓친 전자 간 상관을 동적 상관과 정적 상관으로 나누어 이해한다. |
| 분자 성질: 쌍극자와 분극률 | Molecular properties: dipole moments and polarizabilities | SCF 반복과 수렴, 섭동 이론 | 쌍극자 모멘트, 분극률처럼 외부장에 대한 에너지 미분으로 정의되는 분자 성질. |
| 묄러–플레세트 섭동 이론 | Møller–Plesset perturbation theory | MP2·CI·CC 개요, 섭동 이론 | 평균장 연산자를 기준 해밀토니안으로 삼은 섭동 전개로 상관 에너지를 구하는 방법. |
| MP2·CI·CC 개요 | Overview of post-Hartree–Fock methods | 전자 상관 | 평균장 해 위에 상관을 더하는 섭동, 배치 상호작용, 결합 클러스터 방법의 비교. |
| 반경험적 방법 | Semiempirical methods | 하트리–폭 방법, 휘켈 이론 | 적분을 근사하고 매개변수화해 큰 계를 빠르게 계산하는 NDDO 계열과 밀착 결합 계열 방법. |
| 용매화 모형 | Solvation models | 밀도범함수 이론, 비공유 상호작용 | 암시적 용매 모형과 명시적 용매로 용매 효과와 용매화 자유 에너지를 계산하는 방법. |
| 시간 의존 밀도범함수 이론 | Time-dependent density functional theory | 시간 의존 섭동 이론, 교환–상관 범함수와 야곱의 사다리 | 선형 응답으로 들뜸 에너지와 진동자 세기를 구하는, 가장 널리 쓰이는 들뜬 상태 방법. |
| 전이상태와 반응 경로(IRC) | Transition states and reaction paths (IRC) | 진동수 계산과 IR, 반응 속도론 기초 | 허수 진동수가 하나인 안장점을 찾고 고유 반응 좌표로 반응물·생성물과 잇는다. |
| 교환–상관 범함수와 야곱의 사다리 | Exchange–correlation functionals and Jacob's ladder | 밀도범함수 이론 | 국소 밀도 근사에서 이중 혼성까지 범함수의 계층과 대표 범함수, 선택 지침. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 다참조 방법과 CASSCF | Multireference methods and CASSCF | 배치 상호작용, SCF 반복과 수렴 | 활성 공간 안의 완전 CI와 오비탈 최적화를 함께 수행해 정적 상관을 다룬다. |
| 원뿔 교차 | Conical intersections | 다참조 방법과 CASSCF, 시간 의존 밀도범함수 이론 | 두 전자 상태의 퍼텐셜 곡면이 만나는 점으로, 빠른 비복사 전이의 통로가 된다. |
| 운동 방정식 결합 클러스터 | Equation-of-motion coupled-cluster | 결합 클러스터 이론, 시간 의존 섭동 이론 | 결합 클러스터 바닥상태에서 출발해 들뜬 상태와 이온화 상태를 구하는 고정밀 방법. |
| 다참조 섭동 이론(CASPT2·NEVPT2) | Multireference perturbation theory (CASPT2, NEVPT2) | 다참조 방법과 CASSCF, 묄러–플레세트 섭동 이론 | 다참조 기준 파동함수 위에 섭동으로 동적 상관을 더하는 방법. |
| 스칼라 상대론 방법(DKH·ZORA) | Scalar relativistic methods (DKH, ZORA) | 상대론적 양자역학과 디랙 방정식, 하트리–폭 방법 | 상대론적 해밀토니안을 근사·변환해 무거운 원소의 스칼라 상대론 효과를 분자 계산에 넣는다. |
| 스핀–궤도 결합 | Spin–orbit coupling | 스칼라 상대론 방법(DKH·ZORA), 각운동량 결합과 항 기호 | 전자 스핀과 궤도 운동 사이의 상대론적 상호작용과 그것이 준위·반응에 주는 영향. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 해석적 에너지 미분 | Analytic energy derivatives | 구조 최적화, 분자 적분 계산 알고리즘, 분자 성질: 쌍극자와 분극률 | 에너지의 핵 좌표 미분을 해석적으로 유도·구현해 최적화와 진동수 계산을 가능하게 한다. |
| 밀도 행렬 재규격화군 | Density matrix renormalization group | 다참조 방법과 CASSCF, 텐서 분해와 저랭크 근사 | 행렬 곱 상태로 큰 활성 공간의 강한 상관을 다루는 방법. |
| 명시적 상관 방법(F12) | Explicitly correlated (F12) methods | 결합 클러스터 이론, 기저 집합 중첩 오차와 완전 기저 외삽 | 전자 간 거리를 파동함수에 직접 넣어 상관 에너지의 기저 수렴을 크게 가속하는 방법. |
| 국소 상관 방법(DLPNO 등) | Local correlation methods (e.g., DLPNO) | 결합 클러스터 이론, 밀도 맞춤과 RI 근사 | 상관의 국소성을 이용해 쌍과 가상 공간을 압축하고 큰 분자의 상관 계산을 가능하게 한다. |
| 다체 섭동 이론과 다이어그램 | Many-body perturbation theory and diagrams | 2차 양자화, 결합 클러스터 이론 | 다이어그램 기법으로 섭동 이론과 결합 클러스터 방정식을 체계적으로 유도하고 분류한다. |
| 분자 적분 계산 알고리즘 | Molecular integral evaluation | 밀도 맞춤과 RI 근사, 수치 적분 | 기저 함수 사이의 전자 반발 적분을 점화식과 특수 함수로 효율적으로 계산하는 알고리즘. |
| 양자컴퓨팅과 양자화학 | Quantum computing for chemistry | 2차 양자화, 수치 최적화 | 큐비트로 전자 해밀토니안을 표현하고 변분 양자 고유값 해법 등으로 에너지를 구한다. |
| 양자 임베딩 | Quantum embedding methods | 다참조 방법과 CASSCF, QM/MM 방법 | 관심 영역은 고수준, 나머지는 저수준 방법으로 다루어 자기일관적으로 결합하는 이론. |
| 양자 몬테카를로 | Quantum Monte Carlo | 몬테카를로 시뮬레이션, MP2·CI·CC 개요 | 확률적 표본 추출로 다전자 문제를 푸는 변분·확산 방법. |
| 응답 이론 | Response theory | 해석적 에너지 미분, 시간 의존 밀도범함수 이론 | 외부 섭동에 대한 파동함수의 응답으로 분광 성질과 들뜬 상태를 통일적으로 유도한다. |
| 2차 양자화 | Second quantization | 배치 상호작용, 밀도 행렬 | 생성·소멸 연산자로 다전자 상태와 해밀토니안을 표현하는 형식론. |

### D. 물리화학 (Physical Chemistry)

열역학, 통계역학, 반응 속도론, 분광학을 계산 결과와 실험 관측량을 잇는 관점에서 다룬다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 볼츠만 분포 | Boltzmann distribution | 확률과 통계, 열역학 법칙 | 열평형에서 에너지 준위의 점유 확률이 에너지와 온도로 결정되는 분포. |
| 화학 평형과 깁스 자유 에너지 | Chemical equilibrium and Gibbs free energy | 열역학 법칙 | 자유 에너지 변화와 평형 상수의 관계로 반응의 자발성과 평형 위치를 판단한다. |
| 반응 속도론 기초 | Introduction to chemical kinetics | 화학 평형과 깁스 자유 에너지 | 속도 법칙, 반응 차수, 활성화 에너지로 반응이 얼마나 빨리 일어나는지 기술한다. |
| 열역학 법칙 | Laws of thermodynamics | — | 에너지 보존, 엔트로피 증가 등 계의 거시적 변화를 지배하는 기본 법칙. |
| 분광학 기초 | Fundamentals of spectroscopy | 수소 원자와 원자 오비탈 | 빛의 흡수·방출과 에너지 준위의 관계, 회전·진동·전자 분광의 개관. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 자기 공명 기초 | Fundamentals of magnetic resonance | 전자 스핀, 분광학 기초 | 자기장 속에서 핵·전자 스핀 준위가 갈라지는 현상에 기반한 NMR과 EPR의 원리. |
| 통계 앙상블 | Statistical ensembles | 볼츠만 분포 | 미시 정준, 정준, 등온등압 앙상블과 분배함수로 거시 성질을 계산하는 틀. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| NMR 매개변수 계산 | Calculation of NMR parameters | 자기 공명 기초, 분자 성질: 쌍극자와 분극률 | 자기 차폐 텐서와 스핀–스핀 결합 상수를 계산하는 방법과 게이지 원점 문제. |
| 분배함수와 열화학 | Partition functions and thermochemistry | 통계 앙상블, 진동수 계산과 IR | 병진·회전·진동·전자 분배함수로 계산 결과에서 엔탈피, 엔트로피, 자유 에너지를 얻는다. |
| 전이상태 이론 | Transition state theory | 전이상태와 반응 경로(IRC), 분배함수와 열화학 | 반응물과 활성화 착물 사이의 준평형을 가정해 반응 속도 상수를 계산하는 이론. |
| UV-Vis 흡수 스펙트럼 계산 | Calculation of UV-Vis absorption spectra | 시간 의존 밀도범함수 이론, 분광학 기초 | 들뜸 에너지와 진동자 세기로 흡수 스펙트럼을 모사하고 실험과 비교하는 방법. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| EPR 매개변수 계산 | Calculation of EPR parameters | 자기 공명 기초, 스핀–궤도 결합 | g-텐서와 초미세 결합 상수를 계산해 라디칼과 금속 착물의 EPR 스펙트럼을 해석한다. |
| 동위원소 효과 | Kinetic isotope effects | 터널링 보정 | 동위원소 치환에 따른 영점 에너지와 터널링 차이로 반응 속도가 달라지는 현상과 그 계산. |
| 마커스 이론 | Marcus theory | 전이상태 이론, 용매화 모형 | 재배열 에너지와 반응 자유 에너지로 전자 전달 속도를 기술하는 이론. |
| 비단열 동역학 | Nonadiabatic dynamics | 원뿔 교차, 제일원리 분자동역학 | 여러 전자 상태 사이의 전이를 포함해 광화학 과정의 시간 변화를 모사하는 방법. |
| RRKM 이론 | RRKM theory | 전이상태 이론 | 에너지가 정해진 분자의 단분자 반응 속도를 상태 밀도로 계산하는 미시적 속도 이론. |
| 터널링 보정 | Tunneling corrections to reaction rates | 전이상태 이론, 양자 터널링 | 가벼운 입자가 이동하는 반응에서 장벽 투과가 속도 상수에 주는 기여를 근사적으로 반영한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 비조화 진동 계산 | Anharmonic vibrational methods | 진동수 계산과 IR, 섭동 이론 | 진동 섭동 이론과 진동 자기일관장 방법으로 조화 근사를 넘어선 진동 준위를 계산한다. |
| 다배치 시간 의존 하트리 방법(MCTDH) | Multiconfiguration time-dependent Hartree (MCTDH) | 비단열 동역학, 텐서 분해와 저랭크 근사 | 다차원 핵 파동함수를 시간 의존 기저의 곱으로 전개해 양자 동역학을 푸는 방법. |

### E. 계산 유기화학 (Computational Organic Chemistry)

형태, 방향족성, 오비탈 상호작용, 반응 메커니즘과 선택성 등 유기화학 문제에 계산을 적용한다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 산과 염기 | Acids and bases | 화학 평형과 깁스 자유 에너지, 화학 결합과 루이스 구조 | 양성자 주고받기와 산 해리 상수로 산과 염기의 세기를 비교하는 기초. |
| 화학 결합과 루이스 구조 | Chemical bonding and Lewis structures | 다전자 원자와 전자 배치 | 원자가 전자로 공유·이온 결합과 분자 구조를 표현하고 분자 모양을 예측하는 기초. |
| 반응 메커니즘 기초 | Fundamentals of reaction mechanisms | 공명과 혼성 오비탈, 반응 속도론 기초 | 굽은 화살표, 친핵체와 친전자체, 중간체로 유기 반응의 단계를 기술한다. |
| 공명과 혼성 오비탈 | Resonance and orbital hybridization | 화학 결합과 루이스 구조 | 공명 구조와 혼성 오비탈로 유기 분자의 결합과 전자 비편재화를 설명한다. |
| 입체화학 | Stereochemistry | 화학 결합과 루이스 구조 | 키랄성, 입체 이성질체, 배열 표기 등 분자의 공간적 구조를 기술하는 방법. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 방향족성 | Aromaticity | 휘켈 이론, 공명과 혼성 오비탈 | 고리형 공액계의 특별한 안정성과 그 오비탈적 근거, 방향족성의 계산 지표. |
| 형태 분석 | Conformational analysis | 입체화학, 퍼텐셜 에너지 곡면, 볼츠만 분포 | 결합 회전에 따른 형태 이성질체의 에너지와 분포, 형태 탐색 방법. |
| 프런티어 분자 오비탈 이론 | Frontier molecular orbital theory | 휘켈 이론, 반응 메커니즘 기초 | 최고 점유 오비탈과 최저 비점유 오비탈의 상호작용으로 반응성과 선택성을 설명한다. |
| 비공유 상호작용 | Noncovalent interactions | 화학 결합과 루이스 구조 | 수소 결합, 분산, π 쌓임 등 분자 사이와 분자 안에서 작용하는 약한 상호작용. |
| 치환기 효과와 하메트 식 | Substituent effects and the Hammett equation | 산과 염기, 공명과 혼성 오비탈 | 치환기의 유도·공명 효과가 반응성과 산도에 주는 영향을 선형 자유 에너지 관계로 정량화한다. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 결합 분석(NBO·QTAIM) | Chemical bonding analysis (NBO, QTAIM) | 전하 분포 분석, 밀도 행렬 | 자연 결합 오비탈과 전자 밀도 위상 분석으로 계산 결과에서 화학 결합을 해석한다. |
| NMR 화학적 이동 예측 | NMR chemical shift prediction | NMR 매개변수 계산, 형태 분석 | 계산한 차폐 상수를 형태 평균해 화학적 이동을 예측하고 구조 결정에 활용한다. |
| 주기환 반응과 우드워드–호프만 규칙 | Pericyclic reactions and the Woodward–Hoffmann rules | 프런티어 분자 오비탈 이론, 분자 대칭과 점군 | 고리형 전이상태를 거치는 반응의 허용과 금지를 오비탈 대칭 보존으로 판단한다. |
| pKa 계산 | pKa calculation | 용매화 모형, 산과 염기, 분배함수와 열화학 | 열역학 순환과 용매화 자유 에너지로 산 해리 상수를 예측하는 방법과 오차 요인. |
| 반응 메커니즘 계산 | Computational study of reaction mechanisms | 전이상태와 반응 경로(IRC), 용매화 모형, 반응 메커니즘 기초 | 치환·제거 반응 등의 전이상태와 자유 에너지 프로필을 계산해 메커니즘을 판별한다. |
| 위치·입체 선택성 예측 | Prediction of regio- and stereoselectivity | 반응 메커니즘 계산, 형태 분석 | 경쟁하는 전이상태들의 자유 에너지 차이로 생성물 선택성을 예측하는 방법. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 변형–상호작용 분석 | Distortion/interaction analysis (activation strain model) | 반응 메커니즘 계산, 프런티어 분자 오비탈 이론 | 활성화 에너지를 반응물의 변형 에너지와 상호작용 에너지로 나누어 반응성을 해석한다. |
| 유기촉매 계산 | Computational organocatalysis | 위치·입체 선택성 예측, 변형–상호작용 분석 | 유기 분자 촉매의 반응 경로와 비공유 상호작용으로 촉매 활성과 선택성을 설명한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 자동 반응 경로 탐색 | Automated reaction network exploration | 반응 메커니즘 계산, 워크플로 자동화 | 가능한 중간체와 전이상태를 자동으로 생성·탐색해 복잡한 반응 네트워크를 구성한다. |

### F. 계산 무기화학 (Computational Inorganic Chemistry)

대칭, 리간드장, 전이금속 스핀 상태, 유기금속 촉매, 무거운 원소의 계산을 다룬다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 배위 화합물 | Coordination compounds | 화학 결합과 루이스 구조, 주기적 경향성 | 중심 금속과 리간드가 이루는 착물의 구조, 배위수, 산화 상태, 명명. |
| 주기적 경향성 | Periodic trends | 다전자 원자와 전자 배치 | 이온화 에너지, 전자 친화도, 원자 반지름 등 주기율표를 따라 나타나는 성질의 경향. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 결정장·리간드장 이론 | Crystal field and ligand field theory | 배위 화합물, 분자 대칭과 점군 | 리간드가 만드는 장에서 d 오비탈이 갈라지는 양상으로 착물의 색, 자성, 스핀 상태를 설명한다. |
| 18전자 규칙 | 18-electron rule | 배위 화합물, LCAO와 분자 오비탈 | 전이금속 착물의 원자가 전자 수를 세어 안정성을 판단하는 경험 규칙과 그 오비탈적 근거. |
| 분자 대칭과 점군 | Molecular symmetry and point groups | 군론 기초, 화학 결합과 루이스 구조 | 대칭 요소와 대칭 조작으로 분자의 점군을 판정하고 계산에 활용한다. |
| 유기금속 기본 반응 | Elementary organometallic reactions | 18전자 규칙, 반응 메커니즘 기초 | 산화성 첨가, 환원성 제거, 이동 삽입 등 촉매 사이클을 이루는 기본 단계. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 촉매 사이클과 에너지 스팬 모형 | Catalytic cycles and the energy span model | 유기금속 기본 반응, 전이상태 이론 | 계산한 촉매 사이클의 자유 에너지 프로필에서 전환 빈도를 결정하는 상태들을 찾는다. |
| 얀–텔러 효과 | Jahn–Teller effect | 결정장·리간드장 이론, 진동수 계산과 IR | 축퇴된 전자 상태를 가진 비선형 분자가 대칭을 낮추며 뒤틀리는 현상. |
| 스핀 상태 에너지학 | Spin-state energetics | 결정장·리간드장 이론, 교환–상관 범함수와 야곱의 사다리 | 전이금속 착물의 고스핀·저스핀 상태 에너지 차이와 범함수 선택에 따른 민감성. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 에너지 분해 분석(EDA) | Energy decomposition analysis | 결합 분석(NBO·QTAIM), 결정장·리간드장 이론 | 금속–리간드 결합 등의 에너지를 정전기, 교환 반발, 오비탈 상호작용 항으로 분해해 해석한다. |
| f-원소 계산화학 | Computational chemistry of f-elements | 스핀–궤도 결합, 유효 코어 퍼텐셜 | 란타넘족·악티늄족의 강한 상대론 효과와 다참조성을 다루는 계산 전략. |
| 자기 교환 결합과 깨진 대칭 방법 | Magnetic exchange coupling and the broken-symmetry approach | 스핀 상태 에너지학, 비제한·제한 열린 껍질 하트리–폭 | 다핵 착물에서 스핀 사이의 교환 상호작용을 깨진 대칭 계산으로 추정하는 방법. |
| 스핀 교차 | Spin crossover | 스핀 상태 에너지학, 분배함수와 열화학 | 온도나 압력에 따라 스핀 상태가 바뀌는 착물의 열역학과 계산적 예측. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 순이론 리간드장 이론 | Ab initio ligand field theory | 다참조 섭동 이론(CASPT2·NEVPT2), 스핀 상태 에너지학 | 다참조 계산 결과에서 리간드장 매개변수를 추출해 전이금속 착물의 성질을 해석한다. |

### G. 분자 시뮬레이션 (Molecular Simulation)

힘장, 분자동역학, 몬테카를로, 자유 에너지와 강화 샘플링으로 많은 입자의 거동을 모사한다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 고전역학과 운동 방정식 | Classical mechanics and equations of motion | 미분방정식 | 힘과 가속도의 관계, 에너지 보존으로 입자의 궤적을 기술하는 기초. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 에너지 최소화 | Energy minimization | 분자역학과 힘장, 수치 최적화 | 힘장 에너지를 최소화해 원자 충돌을 풀고 시뮬레이션의 시작 구조를 준비한다. |
| 분자역학과 힘장 | Molecular mechanics and force fields | 퍼텐셜 에너지 곡면, 비공유 상호작용 | 결합·각·비틀림·비결합 상호작용의 고전 함수로 분자 에너지를 빠르게 계산하는 모형. |
| 주기 경계 조건 | Periodic boundary conditions | 고전역학과 운동 방정식 | 시뮬레이션 상자를 무한히 복제해 유한한 계로 벌크를 흉내 내는 방법과 최소 영상 규약. |
| 물 모형 | Water models | 분자역학과 힘장 | 점전하 배치와 강체성 여부로 구분되는 물 분자 힘장 모형과 그 선택. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 장거리 정전기(Ewald·PME) | Long-range electrostatics (Ewald summation, PME) | 주기 경계 조건, 푸리에 변환, 분자역학과 힘장 | 주기계의 느리게 감소하는 정전기 상호작용을 실공간과 역공간으로 나누어 계산한다. |
| 분자동역학 | Molecular dynamics | 분자역학과 힘장, 주기 경계 조건, 통계 앙상블 | 운동 방정식을 수치 적분해 분자의 시간 변화와 평형 성질을 얻는 시뮬레이션. |
| 몬테카를로 시뮬레이션 | Monte Carlo simulation | 통계 앙상블, 분자역학과 힘장 | 무작위 이동과 수락 규칙으로 앙상블을 표본 추출해 평형 성질을 계산한다. |
| 열욕과 압력욕 | Thermostats and barostats | 분자동역학 | 온도와 압력을 조절해 원하는 앙상블에서 시뮬레이션하는 알고리즘. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 제일원리 분자동역학 | Ab initio molecular dynamics | 분자동역학, 밀도범함수 이론 | 힘을 매 단계 전자구조 계산으로 구해 결합 형성과 절단을 포함하는 동역학을 수행한다. |
| 거친입자 모형 | Coarse-grained models | 힘장 매개변수화 | 여러 원자를 하나의 입자로 묶어 더 큰 계와 더 긴 시간 규모를 시뮬레이션한다. |
| 집단 변수와 자유 에너지 곡면 | Collective variables and free energy surfaces | 열욕과 압력욕 | 느린 운동을 나타내는 집단 변수를 정의하고 그 위의 자유 에너지 곡면을 해석한다. |
| 힘장 매개변수화 | Force field parameterization | 분자동역학, SCF 반복과 수렴 | 양자화학 계산과 실험 자료로 부분 전하, 비틀림 항 등 힘장 매개변수를 결정한다. |
| 자유 에너지 섭동 | Free energy perturbation | 열욕과 압력욕, 분배함수와 열화학 | 두 상태의 에너지 차이를 앙상블 평균해 자유 에너지 차이를 구하는 알케미컬 방법. |
| 마르코프 상태 모형 | Markov state models | 집단 변수와 자유 에너지 곡면, 반응 속도론 기초 | 많은 짧은 궤적을 상태 간 전이 행렬로 엮어 느린 동역학과 속도를 추정한다. |
| 메타다이내믹스 | Metadynamics | 집단 변수와 자유 에너지 곡면 | 방문한 집단 변수 영역에 편향을 쌓아 장벽을 넘고 자유 에너지 곡면을 추정한다. |
| 레플리카 교환 | Replica exchange | 열욕과 압력욕, 몬테카를로 시뮬레이션 | 서로 다른 온도의 복제본을 교환해 거친 에너지 지형의 표본 추출을 가속한다. |
| 열역학 적분 | Thermodynamic integration | 자유 에너지 섭동 | 결합 매개변수를 따라 에너지 미분의 평균을 적분해 자유 에너지 차이를 구한다. |
| 우산 샘플링과 WHAM | Umbrella sampling and WHAM | 집단 변수와 자유 에너지 곡면, 자유 에너지 섭동 | 편향 퍼텐셜로 드문 영역을 표본 추출하고 가중 히스토그램으로 자유 에너지를 재구성한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 경로적분 분자동역학 | Path integral molecular dynamics | 제일원리 분자동역학, 분배함수와 열화학 | 핵을 고리형 고분자로 사상해 영점 에너지와 터널링 같은 핵 양자 효과를 반영한다. |
| 분극 힘장 | Polarizable force fields | 힘장 매개변수화, 분자 성질: 쌍극자와 분극률 | 유도 쌍극자나 요동 전하로 환경에 따른 전하 분포 변화를 반영하는 힘장. |
| 전이 경로 샘플링 | Transition path sampling | 마르코프 상태 모형, 전이상태 이론 | 반응물과 생성물을 잇는 드문 반응 궤적 자체를 몬테카를로 방식으로 표본 추출한다. |

### H. 고체·재료·표면 (Solids, Materials & Surfaces)

결정과 역격자, 평면파 DFT, 밴드 구조, 표면 흡착과 촉매, 포논 등 주기계의 계산.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 결정 구조와 격자 | Crystal structures and lattices | 벡터와 행렬 | 단위 세포, 격자 유형, 결정면 지수로 결정의 주기적 원자 배열을 기술한다. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 블로흐 정리 | Bloch's theorem | 역격자와 브릴루앙 영역, 상자 속 입자 | 주기 퍼텐셜 속 전자 파동함수가 평면파와 주기 함수의 곱으로 쓰인다는 정리. |
| 역격자와 브릴루앙 영역 | Reciprocal lattice and Brillouin zone | 결정 구조와 격자, 푸리에 변환 | 실공간 격자에 대응하는 파수 공간 격자와 그 기본 영역으로 파동 벡터를 다룬다. |
| 밀착 결합 모형 | Tight-binding model | 휘켈 이론, 블로흐 정리 | 원자 오비탈의 결합으로 고체의 밴드를 만드는 모형으로, 분자 오비탈 이론의 주기계 확장이다. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 밴드 구조와 상태밀도 | Band structure and density of states | 주기계 DFT 계산, 밀착 결합 모형 | 파동 벡터에 따른 에너지 밴드와 상태밀도로 금속, 반도체, 절연체를 구분한다. |
| k점 샘플링 | k-point sampling | 블로흐 정리, 수치 적분 | 역공간 기본 영역에 대한 적분을 유한한 k점 격자로 근사하는 방법과 수렴 점검. |
| 주기계 DFT 계산 | Periodic DFT calculations | 의사퍼텐셜과 PAW, k점 샘플링, 밀도범함수 이론 | 평면파와 의사퍼텐셜로 결정과 표면의 전자구조를 계산하는 표준 절차. |
| 평면파 기저 | Plane-wave basis sets | 블로흐 정리, 기저 집합 | 차단 에너지로 크기가 정해지는 평면파 기저의 원리와 원자 중심 기저와의 비교. |
| 의사퍼텐셜과 PAW | Pseudopotentials and the projector augmented-wave method | 평면파 기저, 유효 코어 퍼텐셜 | 핵 근처에서 급변하는 파동함수를 매끄럽게 대체해 평면파 계산을 가능하게 한다. |
| 표면 슬랩 모형 | Surface slab models | 주기계 DFT 계산 | 진공층을 둔 유한 두께의 판으로 표면을 모형화하는 방법과 수렴 점검. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| DFT+U 방법 | DFT+U method | 밴드 구조와 상태밀도, 결정장·리간드장 이론 | 국재된 d·f 전자에 현장 반발 보정을 더해 자기상호작용 오차를 줄이는 방법. |
| GW 근사 | GW approximation | 밴드 구조와 상태밀도, 교환–상관 범함수와 야곱의 사다리 | 다체 섭동 이론의 준입자 보정으로 밴드 갭과 이온화 에너지를 개선하는 방법. |
| 불균일 촉매 계산 | Computational heterogeneous catalysis | 표면 흡착, NEB 방법, 전이상태 이론 | 표면 반응 단계의 에너지와 속도 모형으로 고체 촉매의 활성과 경향을 분석한다. |
| NEB 방법 | Nudged elastic band method | 전이상태와 반응 경로(IRC), 주기계 DFT 계산 | 이미지 사슬을 최적화해 최소 에너지 경로와 반응 장벽을 찾는 방법. |
| 포논과 격자 동역학 | Phonons and lattice dynamics | 주기계 DFT 계산, 진동수 계산과 IR | 결정의 집단 진동을 계산해 열적 성질과 동적 안정성을 평가한다. |
| 표면 흡착 | Surface adsorption | 표면 슬랩 모형, 분산 보정 | 흡착 자리와 흡착 에너지를 계산해 표면과 분자 사이의 상호작용을 이해한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 베테–살피터 방정식 | Bethe–Salpeter equation | GW 근사, 응답 이론 | 전자–정공 상호작용을 포함해 고체와 분자의 광학 흡수와 엑시톤을 계산한다. |

### I. 생체분자·의약 (Biomolecular Modeling & Drug Design)

단백질 구조와 동역학, 도킹, QM/MM, 결합 자유 에너지, 약물 설계에 계산을 적용한다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 아미노산과 단백질 구조 | Amino acids and protein structure | 입체화학 | 아미노산의 성질과 단백질의 일차부터 사차 구조까지의 계층. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 단백질 구조 데이터와 PDB | Protein structure data and the Protein Data Bank | 아미노산과 단백질 구조, 분자 파일 형식 | 실험 구조 데이터베이스에서 구조를 찾고 품질을 판단해 계산용으로 정리하는 방법. |
| 단백질–리간드 결합 | Protein–ligand binding | 아미노산과 단백질 구조, 화학 평형과 깁스 자유 에너지, 비공유 상호작용 | 결합 친화도와 해리 상수, 결합을 이루는 상호작용을 열역학적으로 이해한다. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 생체분자 힘장 | Biomolecular force fields | 분자역학과 힘장, 아미노산과 단백질 구조 | 단백질, 핵산, 지질을 위한 힘장 계열의 구성과 선택, 리간드 매개변수 처리. |
| 호몰로지 모델링 | Homology modeling | 단백질 구조 데이터와 PDB | 서열이 유사한 단백질의 실험 구조를 주형으로 삼아 미지 단백질의 구조를 만든다. |
| 분자 도킹 | Molecular docking | 단백질–리간드 결합, 형태 분석, 단백질 구조 데이터와 PDB | 리간드의 결합 자세를 탐색하고 점수화해 단백질과의 결합 모드를 예측한다. |
| 단백질 분자동역학 | Molecular dynamics of proteins | 생체분자 힘장, 분자동역학 | 용매화된 단백질 계의 준비, 평형화, 생산 시뮬레이션과 구조 변화 분석. |
| 스코어링 함수 | Scoring functions | 분자 도킹, 분자역학과 힘장 | 도킹 자세의 결합 강도를 빠르게 추정하는 물리·경험·지식 기반 함수와 그 한계. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 결합 자유 에너지 계산 | Binding free energy calculations | 스코어링 함수, 자유 에너지 섭동, 단백질 분자동역학 | 말단점 방법과 알케미컬 자유 에너지 방법으로 리간드 결합 친화도를 예측한다. |
| 약물 설계 워크플로 | Computational drug design workflow | 정량적 구조–활성 관계(QSAR), 결합 자유 에너지 계산 | 가상 탐색, 결합 친화도 예측, ADMET 평가를 엮어 후보 분자를 선별하는 과정. |
| 효소 반응 메커니즘 계산 | Computational enzyme mechanisms | QM/MM 방법, 반응 메커니즘 계산 | 활성 부위 모형과 QM/MM으로 효소 촉매 반응의 경로와 장벽을 규명한다. |
| 금속효소 모델링 | Modeling of metalloenzymes | QM/MM 방법, 스핀 상태 에너지학 | 금속 활성 부위의 스핀 상태와 전자구조를 고려해 금속효소의 반응을 계산한다. |
| 단백질 구조 예측 | Protein structure prediction | 호몰로지 모델링, 신경망 기초 | 서열로부터 단백질 구조를 예측하는 딥러닝 기반 방법과 그 신뢰도 지표. |
| QM/MM 방법 | QM/MM methods | 단백질 분자동역학, 밀도범함수 이론 | 반응 중심은 양자역학으로, 주변 환경은 힘장으로 다루어 큰 계의 화학 반응을 계산한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 계산 효소 설계 | Computational enzyme design | 효소 반응 메커니즘 계산, 단백질 구조 예측 | 목표 반응의 전이상태를 안정화하도록 활성 부위와 서열을 설계하는 방법. |

### J. 데이터·머신러닝 (Data Science & Machine Learning)

분자 표현, 케모인포매틱스, 머신러닝 퍼텐셜, 고처리량 스크리닝과 생성 모형을 다룬다.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| SMILES와 선형 표기법 | SMILES and line notations | 화학 결합과 루이스 구조 | 분자 그래프를 문자열로 표기하는 규칙과 정준화, 컴퓨터에서의 분자 표현. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 모델 검증과 과적합 | Model validation and overfitting | 회귀와 분류 기초 | 데이터 분할, 교차 검증, 규제로 모델의 일반화 성능을 정직하게 평가한다. |
| 분자 지문과 기술자 | Molecular fingerprints and descriptors | SMILES와 선형 표기법 | 분자 구조를 고정 길이 벡터나 수치 특성으로 바꾸어 유사도 검색과 모델링에 쓴다. |
| 회귀와 분류 기초 | Fundamentals of regression and classification | 확률과 통계, 수치 최적화 | 손실 함수 최소화로 연속값과 범주를 예측하는 지도 학습의 기초. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 화학 데이터셋과 벤치마크 | Chemical datasets and benchmarks | 모델 검증과 과적합, SMILES와 선형 표기법 | 공개 분자·물성 데이터셋의 구성과 편향, 공정한 비교를 위한 벤치마크 설계. |
| 커널 방법과 가우스 과정 회귀 | Kernel methods and Gaussian process regression | 모델 검증과 과적합, 행렬 분해 | 커널로 유사도를 정의해 비선형 회귀와 예측 불확도을 함께 얻는 방법. |
| 고처리량 계산 스크리닝 | High-throughput computational screening | 워크플로 자동화, 화학 데이터셋과 벤치마크 | 많은 후보 물질을 자동화된 계산으로 평가해 유망한 후보를 걸러내는 전략. |
| 신경망 기초 | Fundamentals of neural networks | 모델 검증과 과적합 | 층을 쌓은 비선형 함수와 역전파 학습으로 복잡한 관계를 근사하는 모델. |
| 정량적 구조–활성 관계(QSAR) | Quantitative structure–activity relationship (QSAR) | 분자 지문과 기술자, 모델 검증과 과적합 | 분자 기술자와 활성·물성 사이의 통계 모델을 만들어 새 분자의 성질을 예측한다. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 능동 학습 | Active learning | 머신러닝 원자간 퍼텐셜, 불확실성 정량화 | 불확실성이 큰 구조를 골라 추가 계산하며 훈련 데이터를 효율적으로 늘리는 전략. |
| 분자 생성 모형 | Generative models for molecules | 그래프 신경망, 화학 데이터셋과 벤치마크 | 학습한 화학 공간에서 원하는 성질을 가진 새 분자를 생성하는 모델. |
| 그래프 신경망 | Graph neural networks | 신경망 기초, 분자 지문과 기술자 | 원자를 노드, 결합을 간선으로 보고 메시지 전달로 분자 성질을 학습하는 모델. |
| 머신러닝 원자간 퍼텐셜 | Machine-learning interatomic potentials | 그래프 신경망, 커널 방법과 가우스 과정 회귀, 제일원리 분자동역학 | 양자화학 데이터로 학습한 모델로 제일원리 수준의 에너지와 힘을 빠르게 예측한다. |
| 불확실성 정량화 | Uncertainty quantification | 커널 방법과 가우스 과정 회귀, 신경망 기초 | 앙상블, 베이즈 방법 등으로 모델 예측의 신뢰 구간과 적용 영역을 평가한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 등변 신경망 | Equivariant neural networks | 머신러닝 원자간 퍼텐셜, 군론 기초 | 회전과 병진 대칭을 구조적으로 보존하도록 설계한 신경망과 원자간 퍼텐셜에의 응용. |
| 머신러닝 전자구조 방법 | Machine-learned electronic structure methods | 신경망 기초, 교환–상관 범함수와 야곱의 사다리, 양자 몬테카를로 | 학습된 범함수나 신경망 파동함수로 전자구조 계산의 정확도와 비용을 개선한다. |

### K. 실무·소프트웨어·HPC (Practice, Software & HPC)

명령줄과 파이썬, 계산 프로그램, 클러스터, 워크플로, 재현성과 결과 보고까지 실제 계산의 기술.

#### L1 입문

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 첫 계산: 입력부터 해석까지 | Your first calculation: from input to interpretation | 분자 파일 형식 | 좌표, 전하, 스핀 다중도, 방법, 기저를 지정해 첫 양자화학 계산을 실행하고 출력을 읽는다. |
| 리눅스 명령줄 | Linux command line | — | 파일 조작, 텍스트 처리, 원격 접속 등 계산 서버 작업의 기본 명령어. |
| 분자 파일 형식 | Molecular file formats | 리눅스 명령줄, 화학 결합과 루이스 구조 | XYZ, PDB, SDF, CIF 등 분자 구조를 저장·교환하는 파일 형식의 구조와 변환. |
| NumPy와 과학 계산 | NumPy and scientific computing | 파이썬 기초, 벡터와 행렬 | 배열 연산과 선형대수 함수로 수치 계산을 빠르고 간결하게 작성한다. |
| 파이썬 기초 | Python basics | — | 변수, 제어문, 함수, 모듈 등 계산화학 스크립트 작성을 위한 파이썬 기초. |

#### L2 중수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| ASE와 RDKit | ASE and RDKit | NumPy와 과학 계산, SMILES와 선형 표기법 | 파이썬에서 원자 구조와 분자 그래프를 생성·변환·분석하는 대표 라이브러리. |
| 양자화학 프로그램 사용 | Using quantum chemistry programs | 첫 계산: 입력부터 해석까지, 기저 집합 | 주요 분자 양자화학 프로그램의 특징과 입력 형식, 작업 유형별 사용법. |

#### L3 고수

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 계산 방법 벤치마킹 | Benchmarking computational methods | 교환–상관 범함수와 야곱의 사다리, MP2·CI·CC 개요, 확률과 통계 | 고정밀 기준값과 통계 지표로 방법과 기저 조합의 정확도를 체계적으로 평가한다. |
| HPC와 작업 스케줄러 | HPC clusters and job schedulers | 양자화학 프로그램 사용 | 계산 클러스터의 구조와 작업 제출, 자원 요청, 모니터링 방법. |
| MD 프로그램 사용 | Using molecular dynamics engines | 분자동역학, HPC와 작업 스케줄러 | 생체분자·재료용 MD 프로그램으로 계를 준비하고 시뮬레이션을 실행·분석한다. |
| 방법·기저 선택 전략 | Choosing methods and basis sets | 계산 방법 벤치마킹, 기저 집합 중첩 오차와 완전 기저 외삽 | 목표 성질, 계의 크기, 비용을 고려해 적절한 방법과 기저를 고르는 지침. |
| 병렬 계산 기초 | Fundamentals of parallel computing | HPC와 작업 스케줄러 | 공유·분산 메모리 병렬화와 확장성, 계산 프로그램의 병렬 설정 요령. |
| 주기계 프로그램 사용 | Using periodic DFT programs | 주기계 DFT 계산, HPC와 작업 스케줄러 | 평면파 코드의 입력 구성, 수렴 매개변수 점검, 결과 후처리 방법. |
| 재현성과 데이터 관리 | Reproducibility and data management | 워크플로 자동화 | 입력, 출력, 소프트웨어 환경을 기록·보관해 계산을 재현 가능하고 공유 가능하게 만든다. |
| 워크플로 자동화 | Workflow automation | ASE와 RDKit, HPC와 작업 스케줄러 | 계산의 생성, 제출, 수집, 분석을 스크립트와 워크플로 도구로 자동화한다. |

#### L4 전문가

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 오차 분석 | Error analysis | 계산 방법 벤치마킹 | 방법, 기저, 모형, 통계 오차의 원천을 구분하고 결과의 불확실성을 추정한다. |
| 계산 연구 설계 | Designing computational studies | 오차 분석, 방법·기저 선택 전략 | 연구 질문에 맞는 모형, 방법, 검증 계획을 세우고 계산 자원을 배분한다. |
| 계산 결과 보고와 논문 작성 | Reporting computational results | 계산 연구 설계, 재현성과 데이터 관리 | 재현에 필요한 계산 세부를 빠짐없이 보고하고 결과를 설득력 있게 제시한다. |

#### L5 교수·방법론 개발자

| 개념 | 영어 | 선수 개념 | 요약 |
|---|---|---|---|
| 방법 구현과 코드 개발 | Method implementation and scientific software development | 분자 적분 계산 알고리즘, 병렬 계산 기초 | 새 이론을 효율적이고 검증 가능한 코드로 구현하고 기존 프로그램에 통합한다. |

## 추천 교재

- 양자화학 입문: McQuarrie & Simon, *Physical Chemistry: A Molecular Approach*; Atkins & Friedman, *Molecular Quantum Mechanics*
- 전자구조 이론: Szabo & Ostlund, *Modern Quantum Chemistry*; Helgaker, Jørgensen & Olsen, *Molecular Electronic-Structure Theory*
- 계산화학 전반: Jensen, *Introduction to Computational Chemistry*; Cramer, *Essentials of Computational Chemistry*
- 밀도범함수 이론: Koch & Holthausen, *A Chemist's Guide to Density Functional Theory*; Parr & Yang, *Density-Functional Theory of Atoms and Molecules*
- 분자 시뮬레이션: Frenkel & Smit, *Understanding Molecular Simulation*; Allen & Tildesley, *Computer Simulation of Liquids*; Tuckerman, *Statistical Mechanics: Theory and Molecular Simulation*
- 고체 전자구조: Martin, *Electronic Structure: Basic Theory and Practical Methods*
- 물리유기화학: Anslyn & Dougherty, *Modern Physical Organic Chemistry*
- 무기화학·군론: Cotton, *Chemical Applications of Group Theory*
- 통계역학: McQuarrie, *Statistical Mechanics*
