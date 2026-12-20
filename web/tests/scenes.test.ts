// Each "Show me" caption makes a claim about the numbers. Check it.
import { describe, expect, it } from 'vitest';
import {
  EqualDecayConstantsError,
  closedForm,
  closedFormDetailed,
  lambdaOf,
  rk4Steps,
  solve,
  timeGrid,
} from '../src/bateman';
import { SCENES, applyScene } from '../src/scenes';
import { fromHash, toHash } from '../src/state';

const scene = (id: string) => {
  const s = SCENES.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return applyScene(s);
};
const lambdas = (id: string) => {
  const s = scene(id);
  return s.chain.chain.map((n, i) => lambdaOf({ ...n, halfLife: s.halfLives[i]! }));
};

describe('scenes', () => {
  it('every scene applies and survives a trip through the URL', () => {
    for (const s of SCENES) {
      const state = applyScene(s);
      expect(toHash(fromHash(toHash(state)))).toBe(toHash(state));
    }
  });

  it('transient: after an hour each short-lived daughter tracks Rn-222 at λp/(λd−λp)', () => {
    const l = lambdas('transient');
    for (const t of [2 * 3600, 5 * 86400, 20 * 86400]) {
      const n = solve(l, 1e8, t);
      // Activity ratio daughter/parent for Po-218: λd/(λd−λp), just above 1.
      const ratio = (l[1]! * n[1]!) / (l[0]! * n[0]!);
      expect(Math.abs(ratio - l[1]! / (l[1]! - l[0]!))).toBeLessThan(1e-6);
    }
  });

  it('secular: Bi-210 / Pb-210 atoms stay at λPb/λBi for decades', () => {
    const l = lambdas('secular');
    const want = l[4]! / l[5]!;
    for (const years of [1, 10, 50, 100]) {
      const n = solve(l, 1e8, years * 365.25 * 86400);
      expect(Math.abs(n[5]! / n[4]! / want - 1)).toBeLessThan(1e-3);
    }
  });

  it('no equilibrium: the parent is gone first, then the daughter decays at its own rate', () => {
    const l = lambdas('no-equilibrium');
    const day = 86400;
    // The daughter/parent ratio grows like 2^(t / 10 h): ~290x after 3 days.
    const d3 = solve(l, 1e8, 3 * day);
    expect(d3[1]!).toBeGreaterThan(100 * d3[0]!);
    // By day 6 the parent's feed is negligible: the daughter decays at λ_d.
    const [a, b] = [solve(l, 1e8, 6 * day), solve(l, 1e8, 7 * day)];
    const rate = Math.log(a[1]! / b[1]!) / day;
    expect(Math.abs(rate / l[1]! - 1)).toBeLessThan(1e-3);
  });

  it('divide by zero: the closed form refuses the equal chain', () => {
    expect(() => closedForm(lambdas('divide-by-zero'), 1e8, 3600)).toThrow(
      EqualDecayConstantsError,
    );
  });

  it('rounding noise: the closed form cancels badly early on, on a flat floor', () => {
    const l = lambdas('cancellation');
    const early = closedFormDetailed(l, 1e8, 1e-3);
    expect(early.cancellation).toBeGreaterThan(1e4);
    // Pb-206 (stable end) should be ~1e-36 atoms at 1 ms; the closed form gives noise far above it.
    expect(Math.abs(early.n[7]!)).toBeGreaterThan(1e-12);
  });

  it('stiffness: RK4 needs over 10^8 steps for 100 years', () => {
    const s = scene('stiffness');
    expect(rk4Steps(lambdas('stiffness'), timeGrid({ tMax: s.span, points: 200 }))).toBeGreaterThan(
      1e8,
    );
  });
});
