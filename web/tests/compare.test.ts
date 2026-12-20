import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lambdaOf, parseChain, simulate, timeGrid } from '../src/bateman';
import { compare, maxRelDiff } from '../src/compare';

const chain = (p: string) =>
  parseChain(readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), 'utf8')).map(
    lambdaOf,
  );

describe('compare', () => {
  it('radon over 100 years: auto mixes both, RK4 is too long to run live', () => {
    const l = chain('radon222.txt');
    const times = timeGrid({ tMax: 100 * 365.25 * 86400, points: 120 });
    const c = compare(l, 1e8, times);
    expect(c.closed.rows).not.toBeNull();
    expect(c.closed.worstCancellation).toBeGreaterThan(1e4);
    expect(c.auto.expmAt).toBeGreaterThan(0);
    expect(c.auto.closedAt).toBeGreaterThan(0);
    expect(c.rk4.live).toBe(false);
    expect(maxRelDiff(c.closed.rows ?? [], c.expm.rows ?? [])).toBeLessThan(1e-6);
  });

  it('equal half-lives: the closed form refuses, auto uses the matrix exponential', () => {
    const l = chain('chains/equal.txt');
    const c = compare(l, 1e8, timeGrid({ tMax: 86400, points: 50 }));
    expect(c.closed.rows).toBeNull();
    expect(c.closed.error).toBe('divides by zero');
    expect(c.auto.closedAt).toBe(0);
    expect(c.rk4.live).toBe(true);
  });

  it('maxRelDiff ignores counts below the floor', () => {
    expect(maxRelDiff([[1, 0.5]], [[1, 0.1]])).toBe(0);
    expect(maxRelDiff([[2]], [[4]])).toBe(0.5);
  });

  it('rk4 agrees with the matrix exponential on the textbook chain', () => {
    const l = chain('chains/textbook.txt');
    const times = timeGrid({ tMax: 10 * 86400, points: 60 });
    const c = compare(l, 1e8, times);
    expect(maxRelDiff(simulate(l, 1e8, times, 'rk4'), c.expm.rows ?? [])).toBeLessThan(1e-6);
  });
});
