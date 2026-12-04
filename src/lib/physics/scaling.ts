/**
 * Formal computational-cost scaling of electronic structure methods (WP-302a).
 * Pure module (no DOM access). These are formal textbook exponents; screening,
 * density fitting and local approximations lower the real cost.
 */

export type PolyMethodId = 'HF' | 'DFT' | 'MP2' | 'CCSD' | 'CCSDT';

export interface ScalingMethod {
  id: PolyMethodId;
  label: string;
  exponent: number;
}

export const SCALING_METHODS: readonly ScalingMethod[] = [
  { id: 'HF', label: 'HF', exponent: 4 },
  { id: 'DFT', label: 'DFT', exponent: 4 },
  { id: 'MP2', label: 'MP2', exponent: 5 },
  { id: 'CCSD', label: 'CCSD', exponent: 6 },
  { id: 'CCSDT', label: 'CCSD(T)', exponent: 7 },
];

export function exponentOf(method: PolyMethodId): number {
  const m = SCALING_METHODS.find((x) => x.id === method);
  if (!m) throw new Error(`unknown method ${method}`);
  return m.exponent;
}

/** Cost multiplier when the system size grows by `ratio` (cost ~ N^k): ratio^k. */
export function scalingFactor(method: PolyMethodId, ratio: number): number {
  return Math.pow(ratio, exponentOf(method));
}

/** log10 of the multiplier (for log-log plots). */
export function log10ScalingFactor(method: PolyMethodId, ratio: number): number {
  return exponentOf(method) * Math.log10(ratio);
}

/** Binomial coefficient C(n, k) as an exact BigInt (0 when k is out of range). */
export function binomial(n: number, k: number): bigint {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) return 0n;
  const kk = Math.min(k, n - k);
  let r = 1n;
  for (let i = 1; i <= kk; i++) r = (r * BigInt(n - kk + i)) / BigInt(i);
  return r;
}

/** Number of FCI determinants for M spatial orbitals: C(M, nAlpha) * C(M, nBeta). */
export function determinantCount(M: number, nAlpha: number, nBeta: number): bigint {
  return binomial(M, nAlpha) * binomial(M, nBeta);
}

/** log10 of a positive BigInt without overflow. */
export function log10Big(x: bigint): number {
  if (x <= 0n) return -Infinity;
  const s = x.toString();
  if (s.length <= 15) return Math.log10(Number(s));
  return s.length - 1 + Math.log10(Number(`${s.slice(0, 15)}`) / 1e14);
}

/** Split electrons into alpha/beta (alpha gets the extra one for odd N). */
export function spinSplit(nElectrons: number): { nAlpha: number; nBeta: number } {
  return { nAlpha: Math.ceil(nElectrons / 2), nBeta: Math.floor(nElectrons / 2) };
}

/** Scientific notation of a BigInt, e.g. 63504n -> "6.35×10⁴" (exact digits when below 1e6). */
export function formatBig(x: bigint): string {
  if (x < 1000000n) return x.toString();
  const s = x.toString();
  const exp = s.length - 1;
  const mant = `${s[0]}.${s.slice(1, 3)}`;
  return `${mant}×10${superscript(exp)}`;
}

/** "m×10^e" string from a log10 value. */
export function formatLog10(l: number): string {
  if (!isFinite(l)) return '0';
  if (l < 6) return Math.round(Math.pow(10, l)).toLocaleString('en-US');
  const e = Math.floor(l);
  const m = Math.pow(10, l - e);
  return `${m.toFixed(2)}×10${superscript(e)}`;
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export function superscript(n: number): string {
  return String(n).split('').map((c) => SUP[c] ?? c).join('');
}
