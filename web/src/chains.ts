// The chain files are shared with the C++ CLI: one source of truth.
import radon from '../../radon222.txt?raw';
import textbook from '../../chains/textbook.txt?raw';
import equal from '../../chains/equal.txt?raw';
import { type Nucleus, parseChain } from './bateman';

export interface ChainPreset {
  id: string;
  title: string;
  blurb: string;
  file: string;
  chain: Nucleus[];
  /** default time span, seconds */
  span: number;
}

const YEAR = 365.25 * 86400;

export const PRESETS: readonly ChainPreset[] = [
  {
    id: 'radon',
    title: 'Radon-222 → lead-206',
    blurb:
      'The tail of the uranium series. Radon (3.8 d) feeds three short-lived daughters that settle into transient equilibrium within an hour, then Pb-210 (22 y) holds most of the atoms for decades.',
    file: 'radon222.txt',
    chain: parseChain(radon),
    span: 100 * YEAR,
  },
  {
    id: 'textbook',
    title: 'Textbook: 10 h → 5 h → stable',
    blurb:
      'Small enough to do by hand: after 10 hours, half the parent is left, a quarter is daughter and a quarter has reached the end.',
    file: 'chains/textbook.txt',
    chain: parseChain(textbook),
    span: 10 * 86400,
  },
  {
    id: 'equal',
    title: 'Equal half-lives',
    blurb:
      'Three members with the same half-life. Bateman’s formula divides by λj − λi = 0; the matrix exponential and RK4 don’t care.',
    file: 'chains/equal.txt',
    chain: parseChain(equal),
    span: 2 * 86400,
  },
];
