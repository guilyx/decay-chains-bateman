// Hand-computed checks, the same ones as ../tests/test_bateman.cpp.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ChainError,
  EqualDecayConstantsError,
  closedForm,
  closedFormDetailed,
  lambdaOf,
  matrixExponential,
  parseChain,
  rk4Advance,
  rk4Steps,
  simulate,
  solve,
  timeGrid,
} from '../src/bateman';

const rel = (got: number, want: number) => Math.abs(got - want) / Math.abs(want);
const radon = () =>
  parseChain(readFileSync(fileURLToPath(new URL('../../radon222.txt', import.meta.url)), 'utf8'));
const rk4 = (l: number[], n0: number, t: number, steps: number) =>
  rk4Advance(
    l,
    l.map((_, i) => (i === 0 ? n0 : 0)),
    t,
    steps,
  );

describe('hand-computed', () => {
  it('10 h -> 5 h -> stable: 1/2, 1/4, 1/4 after 10 h, every solver', () => {
    const h = 3600;
    const l = [Math.LN2 / (10 * h), Math.LN2 / (5 * h), 0];
    for (const n of [
      closedForm(l, 1000, 10 * h),
      matrixExponential(l, 1000, 10 * h),
      solve(l, 1000, 10 * h),
      rk4(l, 1000, 10 * h, 2000),
    ]) {
      expect(rel(n[0]!, 500)).toBeLessThan(1e-9);
      expect(rel(n[1]!, 250)).toBeLessThan(1e-9);
      expect(rel(n[2]!, 250)).toBeLessThan(1e-9);
    }
  });

  it('equal decay constants: closed form throws, the others give λt e^-λt', () => {
    const l = [1e-3, 1e-3, 1e-3];
    expect(() => closedForm(l, 1, 1000)).toThrow(EqualDecayConstantsError);
    for (const n of [matrixExponential(l, 1, 1000), solve(l, 1, 1000), rk4(l, 1, 1000, 1000)]) {
      expect(rel(n[1]!, 1 / Math.E)).toBeLessThan(1e-12);
      expect(rel(n[2]!, 1 / (2 * Math.E))).toBeLessThan(1e-12);
    }
  });

  it('Rn-222 is half gone after 3.8235 days', () => {
    const l = radon().map(lambdaOf);
    expect(rel(solve(l, 1e8, 3.8235 * 86400)[0]!, 5e7)).toBeLessThan(1e-12);
  });

  it('early times: closed form cancels, solve() switches to the matrix exponential', () => {
    const l = radon().map(lambdaOf);
    const t = 1e-3;
    const pb210 = (1e8 * l[0]! * l[1]! * l[2]! * l[3]! * t ** 4) / 24;
    expect(closedFormDetailed(l, 1e8, t).cancellation).toBeGreaterThan(1e4);
    expect(rel(solve(l, 1e8, t)[4]!, pb210)).toBeLessThan(1e-6);
  });

  it('conserves atoms on the radon chain', () => {
    const l = radon().map(lambdaOf);
    for (const t of [0, 1, 3600, 86400, 3e6, 3e8, 3e9]) {
      const total = solve(l, 1e8, t).reduce((a, b) => a + b, 0);
      expect(rel(total, 1e8)).toBeLessThan(1e-12);
    }
  });
});

describe('chain files', () => {
  it('parses comments, stable, and A = 0 labels', () => {
    const c = parseChain('# x\n\n0 0 Parent P b- 0 10\n0 0 End E stable\n');
    expect(c.map((n) => n.halfLife)).toEqual([10, 0]);
  });
  it.each(['86 222 Rn\n', '86 222 Rn Radon a 5.59 -1\n', '1 1 A A stable\n1 1 B B a 0 1\n', '#\n'])(
    'rejects %j',
    (text) => {
      expect(() => parseChain(text)).toThrow(ChainError);
    },
  );
});

describe('grid and step count', () => {
  it('log grid is geometric', () => {
    const g = timeGrid({ tMax: 1e6, points: 7 });
    expect(g[0]).toBe(0);
    expect(rel(g[4]!, 1e3)).toBeLessThan(1e-12);
  });
  it('counts the ~1.2e8 RK4 steps 100 years of radon needs', () => {
    const l = radon().map(lambdaOf);
    const steps = rk4Steps(l, timeGrid({ tMax: 100 * 365.25 * 86400, points: 400 }));
    expect(steps).toBeGreaterThan(1.2e8);
    expect(steps).toBeLessThan(1.3e8);
  });
  it('simulate returns one row per time', () => {
    expect(simulate([1, 0], 1, [0, 1, 2], 'auto')).toHaveLength(3);
  });
});
