// TypeScript port of the C++ solvers. The reference implementation is
// ../src/SolveBateman.cpp, ../src/NumericalMethod.cpp and ../src/Simulation.cpp;
// tests/parity.test.ts checks this file against the C++ CLI's own output.
// Keep the arithmetic in the same order as the C++, so results match to rounding.

export interface Nucleus {
  symbol: string;
  name: string;
  z: number;
  a: number;
  /** seconds, 0 = stable */
  halfLife: number;
}

export type Method = 'auto' | 'closed' | 'expm' | 'rk4';
export const METHODS: readonly Method[] = ['auto', 'closed', 'expm', 'rk4'];

export const CLOSED_FORM_MIN_GAP = 1e-3;
export const MAX_CANCELLATION = 1e4;
export const RK4_STEP_TIMES_LAMBDA = 0.1;
export const RK4_FLOOR = 1e-200;

export class ChainError extends Error {}
export class EqualDecayConstantsError extends Error {}

export const label = (n: Nucleus): string => (n.a > 0 ? `${n.symbol}-${n.a}` : n.symbol);
export const isStable = (n: Nucleus): boolean => n.halfLife <= 0;
export const lambdaOf = (n: Nucleus): number => (isStable(n) ? 0 : Math.LN2 / n.halfLife);

/** Parse a chain file in the CLI's format (see ../src/Reader.cpp). */
export function parseChain(text: string): Nucleus[] {
  const chain: Nucleus[] = [];
  text.split('\n').forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    const f = line.split(/\s+/);
    const [z, a, symbol, name, mode] = f;
    if (
      z === undefined ||
      a === undefined ||
      symbol === undefined ||
      name === undefined ||
      mode === undefined ||
      !/^-?\d+$/.test(z) ||
      !/^-?\d+$/.test(a)
    ) {
      throw new ChainError(`line ${lineNo}: expected Z A symbol name mode`);
    }
    let halfLife = 0;
    if (mode !== 'stable') {
      halfLife = Number(f[6]);
      if (f[5] === undefined || !Number.isFinite(halfLife) || !(halfLife > 0)) {
        throw new ChainError(`line ${lineNo}: expected energy and a positive half-life in seconds`);
      }
    }
    const last = chain.at(-1);
    if (last && isStable(last)) {
      throw new ChainError(`line ${lineNo}: nothing can follow a stable nuclide`);
    }
    chain.push({ symbol, name, z: Number(z), a: Number(a), halfLife });
  });
  if (chain.length === 0) throw new ChainError('empty decay chain');
  return chain;
}

export function minRelativeGap(lambdas: readonly number[]): number {
  let gap = 1;
  for (let i = 0; i < lambdas.length; i++) {
    for (let j = i + 1; j < lambdas.length; j++) {
      const li = lambdas[i] ?? 0;
      const lj = lambdas[j] ?? 0;
      const big = Math.max(Math.abs(li), Math.abs(lj));
      const g = big === 0 ? 0 : Math.abs(li - lj) / big;
      gap = Math.min(gap, g);
    }
  }
  return gap;
}

export interface ClosedForm {
  n: number[];
  /** max over members of sum|terms| / |sum| (1 = none, Infinity = exact cancellation at t = 0) */
  cancellation: number;
}

/** Bateman's 1910 closed form. Throws EqualDecayConstantsError when two λ are equal. */
export function closedFormDetailed(lambdas: readonly number[], n0: number, t: number): ClosedForm {
  if (minRelativeGap(lambdas) < 1e-12) {
    throw new EqualDecayConstantsError('Bateman closed form: two decay constants are equal');
  }
  const l = lambdas as number[];
  const n = l.length;
  const out: ClosedForm = { n: new Array<number>(n).fill(0), cancellation: 1 };
  let parentProduct = 1;
  for (let k = 0; k < n; k++) {
    let sum = 0;
    let sumAbs = 0;
    for (let i = 0; i <= k; i++) {
      let denom = 1;
      for (let j = 0; j <= k; j++) if (j !== i) denom *= l[j]! - l[i]!;
      const term = Math.exp(-l[i]! * t) / denom;
      sum += term;
      sumAbs += Math.abs(term);
    }
    if (sumAbs > 0) {
      out.cancellation = Math.max(out.cancellation, sum === 0 ? Infinity : sumAbs / Math.abs(sum));
    }
    out.n[k] = n0 * parentProduct * sum;
    parentProduct *= l[k]!;
  }
  return out;
}

export const closedForm = (lambdas: readonly number[], n0: number, t: number): number[] =>
  closedFormDetailed(lambdas, n0, t).n;

type Matrix = Float64Array<ArrayBuffer>; // n x n, row-major

function matMul(x: Matrix, y: Matrix, n: number): Matrix {
  const r = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const xik = x[i * n + k]!;
      if (xik !== 0) for (let j = 0; j < n; j++) r[i * n + j]! += xik * y[k * n + j]!;
    }
  }
  return r;
}

/** exp(A t) n0 by scaling and squaring a Taylor series. Handles equal λ. */
export function matrixExponential(lambdas: readonly number[], n0: number, t: number): number[] {
  const l = lambdas as number[];
  const n = l.length;
  if (n === 0) return [];
  const m = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    m[i * n + i] = -l[i]! * t;
    if (i > 0) m[i * n + i - 1] = l[i - 1]! * t;
  }
  let norm = 0;
  for (let j = 0; j < n; j++) {
    let col = 0;
    for (let i = 0; i < n; i++) col += Math.abs(m[i * n + j]!);
    norm = Math.max(norm, col);
  }
  const s = norm > 0.5 ? Math.ceil(Math.log2(norm / 0.5)) : 0;
  const scale = 2 ** -s;
  for (let k = 0; k < m.length; k++) m[k]! *= scale;

  let e = new Float64Array(n * n);
  let term = new Float64Array(n * n);
  for (let i = 0; i < n; i++) e[i * n + i] = term[i * n + i] = 1;
  for (let k = 1; k <= 20; k++) {
    term = matMul(term, m, n);
    for (let q = 0; q < term.length; q++) {
      term[q]! /= k; // divide, like the C++: multiplying by 1/k rounds differently
      e[q]! += term[q]!;
    }
  }
  for (let k = 0; k < s; k++) e = matMul(e, e, n);

  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = n0 * Math.max(0, e[i * n]!);
  return out;
}

/** The program's default: closed form unless it can't be trusted. */
export function solve(lambdas: readonly number[], n0: number, t: number): number[] {
  if (minRelativeGap(lambdas) < CLOSED_FORM_MIN_GAP) return matrixExponential(lambdas, n0, t);
  const c = closedFormDetailed(lambdas, n0, t);
  if (c.cancellation > MAX_CANCELLATION) return matrixExponential(lambdas, n0, t);
  return c.n;
}

/** Advance state n by dt with `steps` RK4 steps of dN/dt = A N. Mutates and returns n. */
export function rk4Advance(lambdas: readonly number[], n: number[], dt: number, steps: number) {
  if (steps < 1) throw new RangeError('rk4: steps must be >= 1');
  const l = lambdas as number[];
  const m = n.length;
  const h = dt / steps;
  const k1 = new Float64Array(m);
  const k2 = new Float64Array(m);
  const k3 = new Float64Array(m);
  const k4 = new Float64Array(m);
  const y = new Float64Array(m);
  const deriv = (src: ArrayLike<number>, d: Float64Array) => {
    for (let i = 0; i < m; i++) {
      d[i] = -l[i]! * src[i]!;
      if (i > 0) d[i]! += l[i - 1]! * src[i - 1]!;
    }
  };
  for (let s = 0; s < steps; s++) {
    deriv(n, k1);
    for (let i = 0; i < m; i++) y[i] = n[i]! + (h / 2) * k1[i]!;
    deriv(y, k2);
    for (let i = 0; i < m; i++) y[i] = n[i]! + (h / 2) * k2[i]!;
    deriv(y, k3);
    for (let i = 0; i < m; i++) y[i] = n[i]! + h * k3[i]!;
    deriv(y, k4);
    for (let i = 0; i < m; i++) {
      n[i]! += (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
      if (Math.abs(n[i]!) < RK4_FLOOR) n[i] = 0;
    }
  }
  return n;
}

export interface TimeGrid {
  tMax: number;
  points: number;
  linear?: boolean;
}

/** t = 0, then `points` times up to tMax, log-spaced from min(1 s, tMax/points). */
export function timeGrid({ tMax, points, linear = false }: TimeGrid): number[] {
  if (!(tMax > 0) || points < 2) throw new RangeError('need tMax > 0 and points >= 2');
  const ts = [0];
  const t0 = Math.min(1, tMax / points);
  for (let k = 0; k < points; k++) {
    const f = k / (points - 1);
    ts.push(linear ? ((k + 1) * tMax) / points : t0 * Math.pow(tMax / t0, f));
  }
  return ts;
}

/** Total RK4 steps simulate() would take for these times. */
export function rk4Steps(lambdas: readonly number[], times: readonly number[]): number {
  const lambdaMax = Math.max(0, ...lambdas);
  let total = 0;
  let prev = 0;
  for (const t of times) {
    const dt = t - prev;
    if (dt > 0) total += Math.max(1, Math.ceil((dt * lambdaMax) / RK4_STEP_TIMES_LAMBDA));
    prev = t;
  }
  return total;
}

/** One row of abundances per time, like the CLI. */
export function simulate(
  lambdas: readonly number[],
  n0: number,
  times: readonly number[],
  method: Method,
): number[][] {
  const rows: number[][] = [];
  const lambdaMax = Math.max(0, ...lambdas);
  let state = lambdas.map((_, i) => (i === 0 ? n0 : 0));
  let prev = 0;
  for (const t of times) {
    switch (method) {
      case 'auto':
        rows.push(solve(lambdas, n0, t));
        break;
      case 'closed':
        rows.push(closedForm(lambdas, n0, t));
        break;
      case 'expm':
        rows.push(matrixExponential(lambdas, n0, t));
        break;
      case 'rk4': {
        const dt = t - prev;
        if (dt > 0) {
          const steps = Math.max(1, Math.ceil((dt * lambdaMax) / RK4_STEP_TIMES_LAMBDA));
          state = rk4Advance(lambdas, state, dt, steps);
        }
        rows.push([...state]);
        prev = t;
        break;
      }
    }
  }
  return rows;
}
