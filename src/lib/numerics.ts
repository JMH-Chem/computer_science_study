/** Pure numerical helpers shared by the visualization widgets. */

/** n! for a non-negative integer n (exact in double precision up to n = 18, then approximate). */
export function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`factorial: n must be a non-negative integer, got ${n}`);
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

/** `count` evenly spaced points from `start` to `stop`, both included. */
export function linspace(start: number, stop: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`linspace: count must be a positive integer, got ${count}`);
  if (count === 1) return [start];
  const step = (stop - start) / (count - 1);
  const out = new Array<number>(count);
  for (let i = 0; i < count; i++) out[i] = start + step * i;
  out[count - 1] = stop;
  return out;
}

/** Trapezoidal integral of samples `y` spaced by the constant step `dx`. */
export function trapz(y: ArrayLike<number>, dx: number): number {
  const n = y.length;
  if (n < 2) return 0;
  let s = 0;
  for (let i = 1; i < n - 1; i++) s += y[i];
  return dx * (s + 0.5 * (y[0] + y[n - 1]));
}

/** Physicists' Hermite polynomial H_n(x): H_0 = 1, H_1 = 2x, H_{n+1} = 2x H_n - 2n H_{n-1}. */
export function hermite(n: number, x: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`hermite: n must be a non-negative integer, got ${n}`);
  if (n === 0) return 1;
  let prev = 1;
  let cur = 2 * x;
  for (let k = 1; k < n; k++) {
    const next = 2 * x * cur - 2 * k * prev;
    prev = cur;
    cur = next;
  }
  return cur;
}

/** Associated (generalized) Laguerre polynomial L_n^(alpha)(x), via the three-term recurrence. */
export function assocLaguerre(n: number, alpha: number, x: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`assocLaguerre: n must be a non-negative integer, got ${n}`);
  if (n === 0) return 1;
  let prev = 1;
  let cur = 1 + alpha - x;
  for (let k = 1; k < n; k++) {
    const next = ((2 * k + 1 + alpha - x) * cur - (k + alpha) * prev) / (k + 1);
    prev = cur;
    cur = next;
  }
  return cur;
}

export interface EigenResult {
  /** Eigenvalues in ascending order. */
  values: number[];
  /** vectors[k] is the (orthonormal) eigenvector of values[k]; its largest-magnitude component is positive. */
  vectors: number[][];
}

/** Cyclic Jacobi eigen-solver for a real symmetric matrix. */
export function jacobiEigen(a: number[][]): EigenResult {
  const n = a.length;
  for (const row of a) if (row.length !== n) throw new RangeError('jacobiEigen: matrix must be square');
  const A = a.map((row) => row.slice());
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
    if (off < 1e-30) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p][q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => A[i][i] - A[j][j]);
  const values = order.map((i) => A[i][i]);
  const vectors = order.map((col) => {
    const v = V.map((row) => row[col]);
    let big = 0;
    for (let k = 1; k < n; k++) if (Math.abs(v[k]) > Math.abs(v[big]) + 1e-12) big = k;
    return v[big] < 0 ? v.map((x) => -x) : v;
  });
  return { values, vectors };
}
