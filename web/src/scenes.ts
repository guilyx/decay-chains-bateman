// "Show me" scenes: each sets the explorer into a state that makes one idea visible.
// tests/scenes.test.ts checks that what each caption claims is true of the numbers.
import type { Method } from './bateman';
import { PRESETS } from './chains';
import { DAY, HOUR, YEAR } from './format';
import { type State, defaults } from './state';

export interface Scene {
  id: string;
  /** button text */
  title: string;
  /** what to look at once it's set */
  caption: string;
  /** the LEARNING.md card that explains it */
  card: string;
  chain: string;
  span: number;
  method: Method;
  floor?: number;
  /** override half-lives (seconds), same length as the chain */
  halfLives?: number[];
}

export const SCENES: readonly Scene[] = [
  {
    id: 'transient',
    title: 'Transient equilibrium',
    caption:
      'After about an hour, Po\u2011218, Pb\u2011214 and Bi\u2011214 run parallel to Rn\u2011222: each is locked to its parent and fades on radon’s 3.8-day clock.',
    card: 'Transient vs secular equilibrium',
    chain: 'radon',
    span: 30 * DAY,
    method: 'auto',
  },
  {
    id: 'secular',
    title: 'Secular equilibrium',
    caption:
      'Pb\u2011210 lives 22 years. Bi\u2011210 and Po\u2011210 settle at a fixed fraction of it and stay parallel for decades.',
    card: 'Transient vs secular equilibrium',
    chain: 'radon',
    span: 100 * YEAR,
    method: 'auto',
  },
  {
    id: 'no-equilibrium',
    title: 'No equilibrium',
    caption:
      'Swap the textbook half-lives (parent 5 h, daughter 10 h): the parent is gone first and the daughter decays on its own clock.',
    card: 'Transient vs secular equilibrium',
    chain: 'textbook',
    span: 10 * DAY,
    method: 'auto',
    halfLives: [5 * HOUR, 10 * HOUR, 0],
  },
  {
    id: 'divide-by-zero',
    title: 'The formula dividing by zero',
    caption:
      'Three equal half-lives: Bateman’s formula divides by λj − λi = 0 and gives nothing. Pick matrix exp. or RK4 and the curves come back.',
    card: 'Why does the textbook Bateman formula break when two decay constants are equal?',
    chain: 'equal',
    span: 2 * DAY,
    method: 'closed',
  },
  {
    id: 'cancellation',
    title: 'Rounding noise',
    caption:
      'Closed form, drawn down to 10⁻¹² atoms: the deep members sit on a flat floor of rounding noise before they start rising. Switch to auto to see the fix.',
    card: 'Spot the problem: Pb-210 after 1 ms',
    chain: 'radon',
    span: DAY,
    method: 'closed',
    floor: 1e-12,
  },
  {
    id: 'stiffness',
    title: 'Stiffness',
    caption:
      'RK4 must take steps short enough for Po\u2011218 (3 min) across 100 years: over 10⁸ of them. That is what “stiff” means.',
    card: 'Why does RK4 need ~10⁸ steps for 100 years of radon?',
    chain: 'radon',
    span: 100 * YEAR,
    method: 'rk4',
  },
];

export function applyScene(scene: Scene): State {
  const chain = PRESETS.find((c) => c.id === scene.chain);
  if (!chain) throw new Error(`scene ${scene.id}: unknown chain ${scene.chain}`);
  const s = defaults(chain);
  s.span = scene.span;
  s.method = scene.method;
  s.floor = scene.floor ?? 1;
  if (scene.halfLives) {
    if (scene.halfLives.length !== s.halfLives.length) {
      throw new Error(
        `scene ${scene.id}: ${scene.halfLives.length} half-lives for ${s.halfLives.length} members`,
      );
    }
    s.halfLives = [...scene.halfLives];
  }
  return s;
}
