/**
 * Geometry-optimization algorithms for a general 2D function (pure functions, no I/O).
 * Used by the potential-energy-surface widget; every method returns the full path so that
 * a UI can replay it step by step.
 */

export type Vec2 = [number, number];
/** Symmetric 2x2 Hessian as [[fxx, fxy], [fxy, fyy]]. */
export type Mat2 = [[number, number], [number, number]];
/** One path sample: [x, y, energy, |gradient|]. */
export type PathPoint = [number, number, number, number];

export type EndKind = 'converged' | 'maxIter' | 'diverged';

export interface OptResult {
  path: PathPoint[];
  converged: boolean;
  /** Number of update steps taken (path.length - 1). */
  iterations: number;
  endKind: EndKind;
}

export type Fn2 = (x: number, y: number) => number;
export type Grad2 = (x: number, y: number) => Vec2;
export type Hess2 = (x: number, y: number) => Mat2;

/** Coordinates beyond this magnitude, or non-finite values, count as divergence. */
const DIVERGE_LIMIT = 50;

/** Eigenvalues of a symmetric 2x2 matrix, ascending. */
export function eigenvalues2x2(h: Mat2): [number, number] {
  const a = h[0][0];
  const b = h[0][1];
  const d = h[1][1];
  const mean = 0.5 * (a + d);
  const r = Math.hypot(0.5 * (a - d), b);
  return [mean - r, mean + r];
}

/** Classify a stationary point from Hessian eigenvalues. */
export function classifyEigenvalues(ev: [number, number], tol = 1e-9): 'minimum' | 'saddle' | 'maximum' | 'degenerate' {
  if (ev[0] > tol) return 'minimum';
  if (ev[1] < -tol) return 'maximum';
  if (ev[0] < -tol && ev[1] > tol) return 'saddle';
  return 'degenerate';
}

const norm = (g: Vec2) => Math.hypot(g[0], g[1]);

function makePoint(f: Fn2, grad: Grad2, x: number, y: number): PathPoint {
  return [x, y, f(x, y), norm(grad(x, y))];
}

function isBad(p: PathPoint): boolean {
  return (
    !Number.isFinite(p[0]) ||
    !Number.isFinite(p[1]) ||
    !Number.isFinite(p[2]) ||
    !Number.isFinite(p[3]) ||
    Math.abs(p[0]) > DIVERGE_LIMIT ||
    Math.abs(p[1]) > DIVERGE_LIMIT
  );
}

function finish(path: PathPoint[], gtol: number, diverged: boolean): OptResult {
  const last = path[path.length - 1];
  const converged = !diverged && last[3] < gtol;
  return {
    path,
    converged,
    iterations: path.length - 1,
    endKind: diverged ? 'diverged' : converged ? 'converged' : 'maxIter',
  };
}

export interface SteepestDescentOptions {
  /** Fixed step length (fixed mode) or the initial trial step (line-search mode). */
  step: number;
  maxIter?: number;
  gtol?: number;
  /** Use Armijo backtracking instead of a fixed step. */
  lineSearch?: boolean;
  /** Largest displacement per iteration in line-search mode. */
  maxMove?: number;
}

/** Armijo backtracking along direction d (|d| arbitrary); returns accepted alpha or 0. */
function backtrack(f: Fn2, x: number, y: number, e0: number, g: Vec2, d: Vec2, alpha0: number): number {
  const slope = g[0] * d[0] + g[1] * d[1];
  let alpha = alpha0;
  for (let k = 0; k < 60; k++) {
    const e = f(x + alpha * d[0], y + alpha * d[1]);
    if (Number.isFinite(e) && e <= e0 + 1e-4 * alpha * slope) return alpha;
    alpha *= 0.5;
  }
  return 0;
}

/** Steepest descent, either with a fixed step or with backtracking line search. */
export function steepestDescent(f: Fn2, grad: Grad2, start: Vec2, opts: SteepestDescentOptions): OptResult {
  const { step, maxIter = 3000, gtol = 1e-3, lineSearch = false, maxMove = 0.1 } = opts;
  let [x, y] = start;
  const path: PathPoint[] = [makePoint(f, grad, x, y)];
  let alphaPrev = step;
  let diverged = false;
  for (let it = 0; it < maxIter; it++) {
    const last = path[path.length - 1];
    if (last[3] < gtol) break;
    const g = grad(x, y);
    const gn = norm(g);
    let alpha = step;
    if (lineSearch) {
      const cap = maxMove / gn;
      const a0 = Math.min(alphaPrev * 2, cap);
      alpha = backtrack(f, x, y, last[2], g, [-g[0], -g[1]], a0);
      if (alpha === 0) break; // no progress possible
      alphaPrev = alpha;
    }
    x -= alpha * g[0];
    y -= alpha * g[1];
    const p = makePoint(f, grad, x, y);
    path.push(p);
    if (isBad(p)) {
      diverged = true;
      break;
    }
  }
  return finish(path, gtol, diverged);
}

export interface NewtonOptions {
  maxIter?: number;
  gtol?: number;
  /** Largest step length; longer Newton steps are scaled down. */
  trustRadius?: number;
}

/**
 * Newton-Raphson on the gradient. Deliberately has no Hessian correction: it converges to the nearest
 * stationary point, which may be a saddle point. A singular Hessian falls back to a short gradient step.
 */
export function newtonRaphson(f: Fn2, grad: Grad2, hess: Hess2, start: Vec2, opts: NewtonOptions = {}): OptResult {
  const { maxIter = 200, gtol = 1e-6, trustRadius = 0.3 } = opts;
  let [x, y] = start;
  const path: PathPoint[] = [makePoint(f, grad, x, y)];
  let diverged = false;
  for (let it = 0; it < maxIter; it++) {
    if (path[path.length - 1][3] < gtol) break;
    const g = grad(x, y);
    const h = hess(x, y);
    const det = h[0][0] * h[1][1] - h[0][1] * h[0][1];
    let dx: number;
    let dy: number;
    if (Math.abs(det) < 1e-12) {
      const gn = norm(g);
      dx = (-g[0] / gn) * trustRadius;
      dy = (-g[1] / gn) * trustRadius;
    } else {
      dx = -(h[1][1] * g[0] - h[0][1] * g[1]) / det;
      dy = -(-h[0][1] * g[0] + h[0][0] * g[1]) / det;
    }
    const len = Math.hypot(dx, dy);
    if (len > trustRadius) {
      dx *= trustRadius / len;
      dy *= trustRadius / len;
    }
    x += dx;
    y += dy;
    const p = makePoint(f, grad, x, y);
    path.push(p);
    if (isBad(p)) {
      diverged = true;
      break;
    }
  }
  return finish(path, gtol, diverged);
}

export interface BfgsOptions {
  maxIter?: number;
  gtol?: number;
  /** Largest displacement per iteration. */
  maxMove?: number;
}

/** BFGS quasi-Newton with an inverse-Hessian update and Armijo backtracking (energy decreases monotonically). */
export function bfgs(f: Fn2, grad: Grad2, start: Vec2, opts: BfgsOptions = {}): OptResult {
  const { maxIter = 500, gtol = 1e-4, maxMove = 0.1 } = opts;
  let [x, y] = start;
  const path: PathPoint[] = [makePoint(f, grad, x, y)];
  // Inverse Hessian estimate, initially a small multiple of the identity.
  let hinv: Mat2 = [[1e-3, 0], [0, 1e-3]];
  let g = grad(x, y);
  let diverged = false;
  for (let it = 0; it < maxIter; it++) {
    if (path[path.length - 1][3] < gtol) break;
    let d: Vec2 = [-(hinv[0][0] * g[0] + hinv[0][1] * g[1]), -(hinv[0][1] * g[0] + hinv[1][1] * g[1])];
    if (d[0] * g[0] + d[1] * g[1] >= 0) {
      hinv = [[1e-3, 0], [0, 1e-3]];
      d = [-1e-3 * g[0], -1e-3 * g[1]];
    }
    const dn = norm(d);
    const a0 = Math.min(1, maxMove / dn);
    const alpha = backtrack(f, x, y, path[path.length - 1][2], g, d, a0);
    if (alpha === 0) break;
    const sx = alpha * d[0];
    const sy = alpha * d[1];
    x += sx;
    y += sy;
    const gNew = grad(x, y);
    const yv: Vec2 = [gNew[0] - g[0], gNew[1] - g[1]];
    const sy_ = sx * yv[0] + sy * yv[1];
    if (sy_ > 1e-12) {
      const rho = 1 / sy_;
      // H <- (I - rho s y^T) H (I - rho y s^T) + rho s s^T
      // L = I - rho s y^T
      const left: Mat2 = [
        [1 - rho * sx * yv[0], -rho * sx * yv[1]],
        [-rho * sy * yv[0], 1 - rho * sy * yv[1]],
      ];
      // H' = L H L^T + rho s s^T
      const t: Mat2 = [
        [left[0][0] * hinv[0][0] + left[0][1] * hinv[0][1], left[0][0] * hinv[0][1] + left[0][1] * hinv[1][1]],
        [left[1][0] * hinv[0][0] + left[1][1] * hinv[0][1], left[1][0] * hinv[0][1] + left[1][1] * hinv[1][1]],
      ];
      hinv = [
        [t[0][0] * left[0][0] + t[0][1] * left[0][1] + rho * sx * sx, t[0][0] * left[1][0] + t[0][1] * left[1][1] + rho * sx * sy],
        [t[1][0] * left[0][0] + t[1][1] * left[0][1] + rho * sx * sy, t[1][0] * left[1][0] + t[1][1] * left[1][1] + rho * sy * sy],
      ];
    }
    g = gNew;
    const p = makePoint(f, grad, x, y);
    path.push(p);
    if (isBad(p)) {
      diverged = true;
      break;
    }
  }
  return finish(path, gtol, diverged);
}
