/**
 * Jacob's ladder of DFT exchange-correlation functionals (WP-302a).
 * Textbook-level statements only: no benchmark numbers, years or person names.
 * Kept as a TS module (no YAML import plugin is installed).
 */

export interface LadderRung {
  /** 1 (bottom) to 5 (top). */
  rung: 1 | 2 | 3 | 4 | 5;
  name: string;
  nameEn: string;
  abbr: string;
  /** What the functional takes as input. */
  ingredient: string;
  /** Short symbolic form shown on the ladder. */
  ingredientShort: string;
  examples: string[];
  /** Variants of this rung (e.g. range-separated hybrids). */
  variantLabel?: string;
  variants?: string[];
  strengths: string;
  weaknesses: string;
  costNote: string;
}

export const LADDER_RUNGS: readonly LadderRung[] = [
  {
    rung: 1,
    name: '국소 밀도 근사',
    nameEn: 'local density approximation',
    abbr: 'LDA',
    ingredient: '각 지점의 전자 밀도 ρ만 사용합니다. 균일 전자 기체의 결과를 그 지점의 밀도에 그대로 적용합니다.',
    ingredientShort: 'ρ',
    examples: ['SVWN'],
    strengths: '가장 단순하고 계산이 저렴합니다. 밀도가 천천히 변하는 계에서는 이론적 근거가 분명합니다.',
    weaknesses: '분자는 밀도가 급하게 변하므로 결합 에너지를 대체로 과대평가하는 경향이 있고, 약한 상호작용은 제대로 다루지 못합니다.',
    costNote: '사다리에서 가장 저렴한 단계입니다.',
  },
  {
    rung: 2,
    name: '일반화 기울기 근사',
    nameEn: 'generalized gradient approximation',
    abbr: 'GGA',
    ingredient: '전자 밀도 ρ와 그 기울기 ∇ρ를 사용합니다. 밀도가 어디서 얼마나 빨리 변하는지를 반영합니다.',
    ingredientShort: 'ρ, ∇ρ',
    examples: ['PBE', 'BLYP'],
    strengths: 'LDA보다 분자의 기하 구조와 에너지가 대체로 개선되고, 비용은 크게 늘지 않아 큰 계에도 쓸 수 있습니다.',
    weaknesses: '자기상호작용 오차가 남아 있고, 반응 장벽이 낮게 나오는 경향이 있으며, 분산 상호작용은 담지 못합니다.',
    costNote: 'LDA와 비슷한 수준으로 저렴합니다.',
  },
  {
    rung: 3,
    name: '메타 일반화 기울기 근사',
    nameEn: 'meta-generalized gradient approximation',
    abbr: 'meta-GGA',
    ingredient: 'ρ, ∇ρ에 더해 운동 에너지 밀도 τ를 사용합니다. 점유 오비탈로 만든 양이지만 범함수에는 밀도처럼 국소적으로 들어갑니다.',
    ingredientShort: 'ρ, ∇ρ, τ',
    examples: ['TPSS', 'SCAN'],
    strengths: '정확한 교환을 섞지 않고도 GGA보다 다양한 성질을 더 균형 있게 기술하려는 설계입니다.',
    weaknesses: '자기상호작용 오차가 완전히 사라지지는 않으며, 수치 적분 격자에 민감한 경우가 있습니다.',
    costNote: 'GGA보다 약간 비싼 정도입니다.',
  },
  {
    rung: 4,
    name: '혼성 범함수',
    nameEn: 'hybrid functional',
    abbr: 'hybrid',
    ingredient: '앞 단계의 입력에 더해(메타 혼성 범함수는 τ도 사용하고, 일반 GGA 혼성은 τ 없이 ρ, ∇ρ만 씁니다), 점유 오비탈로 계산한 정확한 교환(하트리–폭 교환)의 일부를 섞습니다.',
    ingredientShort: 'ρ, ∇ρ, (τ), 점유 오비탈',
    examples: ['B3LYP', 'PBE0'],
    variantLabel: '범위 분리 혼성(range-separated hybrid)',
    variants: ['ωB97X-D', 'CAM-B3LYP'],
    strengths: '자기상호작용 오차를 줄여 화학에서 가장 널리 쓰이는 단계입니다. 범위 분리 혼성은 전자 사이 거리에 따라 정확한 교환의 비율을 바꿉니다.',
    weaknesses: '정확한 교환을 계산해야 해서 순수 범함수보다 비싸고, 주기적 계에서는 특히 부담이 큽니다. 분산 상호작용은 따로 보정해야 하는 경우가 많습니다.',
    costNote: '정확한 교환 항 때문에 GGA보다 뚜렷하게 비쌉니다.',
  },
  {
    rung: 5,
    name: '이중 혼성 범함수',
    nameEn: 'double-hybrid functional',
    abbr: 'double-hybrid',
    ingredient: '점유 오비탈에 더해 비점유(가상) 오비탈을 사용하는 섭동 상관(MP2형 항)을 일부 섞습니다.',
    ingredientShort: 'ρ, ∇ρ, 점유·비점유 오비탈',
    examples: ['B2PLYP'],
    strengths: '정확한 교환과 섭동 상관을 함께 써서, 잘 맞는 계에서는 혼성 범함수보다 더 정확한 결과를 기대할 수 있습니다.',
    weaknesses: '섭동 상관 항 때문에 기저 집합 의존성이 커지고, 큰 계에 적용하기 어렵습니다.',
    costNote: '형식적으로 MP2와 같은 수준의 비용이 들어 사다리에서 가장 비쌉니다.',
  },
];

export interface DispersionCorrection {
  name: string;
  nameEn: string;
  examples: string[];
  description: string;
}

/** Add-on correction, not a rung of the ladder. */
export const DISPERSION_CORRECTION: DispersionCorrection = {
  name: '분산 보정',
  nameEn: 'dispersion correction',
  examples: ['D3', 'D4'],
  description:
    '어느 단계의 범함수에도 덧붙일 수 있는 보정으로, 대부분의 범함수가 놓치는 장거리 분산 상호작용을 원자 쌍 항으로 더합니다. 사다리의 단계가 아니라 별도의 부가 항입니다.',
};

export const LADDER_CAUTION = '위로 갈수록 입력 정보와 비용이 늘어나지만, 모든 계와 성질에서 항상 더 정확한 것은 아닙니다.';
