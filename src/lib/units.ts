/**
 * Energy and length unit conversion (WP-205). CODATA 2018 recommended values.
 * Pure module: safe in the browser and in tests.
 */

/** 1 hartree in each energy unit (CODATA 2018). */
export const HARTREE_IN_EV = 27.211386245988;
export const HARTREE_IN_KCAL_PER_MOL = 627.5094740631;
export const HARTREE_IN_KJ_PER_MOL = 2625.4996394799;
export const HARTREE_IN_WAVENUMBER = 219474.6313632; // cm⁻¹
/** Boltzmann constant in hartree per kelvin (CODATA 2018). */
export const BOLTZMANN_IN_HARTREE_PER_K = 3.166811563e-6;
/** 1 eV in kJ/mol and kcal/mol (CODATA 2018). */
export const EV_IN_KJ_PER_MOL = 96.48533212;
export const EV_IN_KCAL_PER_MOL = 23.060547831;
/** Thermochemical calorie: 1 kcal = 4.184 kJ (exact by definition). */
export const KJ_PER_KCAL = 4.184;
/** 1 bohr in ångström (CODATA 2018). */
export const BOHR_IN_ANGSTROM = 0.529177210903;

export type EnergyUnit = 'Ha' | 'eV' | 'kcal/mol' | 'kJ/mol' | 'cm-1' | 'K';
export type LengthUnit = 'bohr' | 'Å' | 'pm' | 'nm';

export const ENERGY_UNITS: readonly EnergyUnit[] = ['Ha', 'eV', 'kcal/mol', 'kJ/mol', 'cm-1', 'K'];
export const LENGTH_UNITS: readonly LengthUnit[] = ['bohr', 'Å', 'pm', 'nm'];

/** Display labels (cm⁻¹ with a Unicode superscript; K means the temperature E/k_B). */
export const UNIT_LABELS: Record<EnergyUnit | LengthUnit, string> = {
  Ha: 'Ha',
  eV: 'eV',
  'kcal/mol': 'kcal/mol',
  'kJ/mol': 'kJ/mol',
  'cm-1': 'cm⁻¹',
  K: 'K',
  bohr: 'bohr',
  'Å': 'Å',
  pm: 'pm',
  nm: 'nm',
};

/** How many of each unit make 1 Ha. "K" is the temperature T with k_B·T = E. */
const PER_HARTREE: Record<EnergyUnit, number> = {
  Ha: 1,
  eV: HARTREE_IN_EV,
  'kcal/mol': HARTREE_IN_KCAL_PER_MOL,
  'kJ/mol': HARTREE_IN_KJ_PER_MOL,
  'cm-1': HARTREE_IN_WAVENUMBER,
  K: 1 / BOLTZMANN_IN_HARTREE_PER_K,
};

/** How many of each unit make 1 bohr. */
const PER_BOHR: Record<LengthUnit, number> = {
  bohr: 1,
  'Å': BOHR_IN_ANGSTROM,
  pm: BOHR_IN_ANGSTROM * 100,
  nm: BOHR_IN_ANGSTROM / 10,
};

export function isEnergyUnit(u: string): u is EnergyUnit {
  return (ENERGY_UNITS as readonly string[]).includes(u);
}
export function isLengthUnit(u: string): u is LengthUnit {
  return (LENGTH_UNITS as readonly string[]).includes(u);
}

/** Convert an energy (or the equivalent temperature for "K") between units. */
export function convertEnergy(value: number, from: EnergyUnit, to: EnergyUnit): number {
  if (!(from in PER_HARTREE) || !(to in PER_HARTREE)) throw new Error(`알 수 없는 에너지 단위: ${from} → ${to}`);
  if (from === to) return value;
  return (value / PER_HARTREE[from]) * PER_HARTREE[to];
}

/** Convert a length between units. */
export function convertLength(value: number, from: LengthUnit, to: LengthUnit): number {
  if (!(from in PER_BOHR) || !(to in PER_BOHR)) throw new Error(`알 수 없는 길이 단위: ${from} → ${to}`);
  if (from === to) return value;
  return (value / PER_BOHR[from]) * PER_BOHR[to];
}

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

/**
 * Format with `digits` significant digits (default 6). Values with 1e-3 <= |x| < 1e6 use plain decimals
 * (e.g. "627.509"); others use "1.23457×10⁻⁵". Negative numbers use U+2212. Non-finite → "—".
 */
export function formatSig(x: number, digits = 6): string {
  if (!Number.isFinite(x)) return '—';
  if (x === 0) return '0';
  const sign = x < 0 ? '−' : '';
  const a = Math.abs(x);
  const [mant, expStr] = a.toExponential(digits - 1).split('e');
  const exp = Number(expStr);
  if (exp >= -3 && exp < 6) return sign + a.toPrecision(digits);
  const sup = String(exp)
    .split('')
    .map((ch) => SUPERSCRIPT[ch] ?? ch)
    .join('');
  return `${sign}${mant}×10${sup}`;
}

/** Parse user input: accepts "1.5", "-2", "1e-3", "1,5" (comma as decimal point), Unicode minus. NaN if invalid. */
export function parseNumber(text: string): number {
  const t = text.trim().replace(/−/g, '-').replace(/,/g, '.').replace(/\s+/g, '');
  if (t === '' || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return Number.NaN;
  return Number(t);
}
