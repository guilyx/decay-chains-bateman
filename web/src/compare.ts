// Runs the solvers side by side and says how far each is from the others.
import {
  CLOSED_FORM_MIN_GAP,
  EqualDecayConstantsError,
  MAX_CANCELLATION,
  closedFormDetailed,
  minRelativeGap,
  rk4Steps,
  simulate,
} from './bateman';

/** RK4 runs live up to this many steps; above it, it waits for a click (in a worker). */
export const RK4_LIVE_STEPS = 4e6;

export interface SolverRun {
  rows: number[][] | null;
  ms: number;
  error?: string;
}

export interface Comparison {
  expm: SolverRun;
  closed: SolverRun & { worstCancellation: number; noisyTimes: number };
  auto: { closedAt: number; expmAt: number; reason: string };
  rk4: { steps: number; live: boolean };
}

/** Largest relative difference over counts above `floor` atoms (in the reference). */
export function maxRelDiff(a: number[][], ref: number[][], floor = 1): number {
  let worst = 0;
  for (const [r, row] of ref.entries()) {
    for (const [i, w] of row.entries()) {
      const v = a[r]?.[i];
      if (v !== undefined && w > floor) worst = Math.max(worst, Math.abs(v - w) / w);
    }
  }
  return worst;
}

function timed<T>(f: () => T): [T, number] {
  const t = performance.now();
  const out = f();
  return [out, performance.now() - t];
}

export function compare(lambdas: number[], n0: number, times: number[]): Comparison {
  const [expmRows, expmMs] = timed(() => simulate(lambdas, n0, times, 'expm'));

  let closed: Comparison['closed'];
  try {
    let worst = 1;
    let noisy = 0;
    const [rows, ms] = timed(() =>
      times.map((t) => {
        const c = closedFormDetailed(lambdas, n0, t);
        // t = 0 cancels exactly (Infinity): report the worst finite factor.
        if (Number.isFinite(c.cancellation)) worst = Math.max(worst, c.cancellation);
        if (c.cancellation > MAX_CANCELLATION) noisy++;
        return c.n;
      }),
    );
    closed = { rows, ms, worstCancellation: worst, noisyTimes: noisy };
  } catch (e) {
    if (!(e instanceof EqualDecayConstantsError)) throw e;
    closed = {
      rows: null,
      ms: 0,
      error: 'divides by zero',
      worstCancellation: Infinity,
      noisyTimes: times.length,
    };
  }

  const gapTooSmall = minRelativeGap(lambdas) < CLOSED_FORM_MIN_GAP;
  const expmAt = gapTooSmall ? times.length : closed.noisyTimes;
  const auto = {
    closedAt: times.length - expmAt,
    expmAt,
    reason: gapTooSmall
      ? 'two decay constants are within 0.1 %'
      : expmAt > 0
        ? 'the closed form cancels too much while deep members are still tiny'
        : 'the closed form is accurate everywhere',
  };

  const steps = rk4Steps(lambdas, times);
  return {
    expm: { rows: expmRows, ms: expmMs },
    closed,
    auto,
    rk4: { steps, live: steps <= RK4_LIVE_STEPS },
  };
}
