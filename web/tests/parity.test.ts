// The TypeScript port must reproduce the C++ CLI (the reference implementation).
// Fixtures come from `npm run fixtures`, which runs ../build/release/bateman;
// CI regenerates them and fails if they drift from the committed copies.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Method, lambdaOf, label, parseChain, simulate } from '../src/bateman';

const root = fileURLToPath(new URL('../../', import.meta.url));
const chainFile = (p: string) => parseChain(readFileSync(root + p, 'utf8'));

function fixture(name: string) {
  const [header = '', ...lines] = readFileSync(
    fileURLToPath(new URL(`./fixtures/${name}.csv`, import.meta.url)),
    'utf8',
  )
    .trim()
    .split('\n');
  const rows = lines.map((l) => l.split(',').map(Number));
  return {
    labels: header.split(',').slice(1),
    times: rows.map((r) => r[0] ?? NaN),
    values: rows.map((r) => r.slice(1)),
  };
}

/** Same number up to `rel`, or both below `floor` atoms (rounding noise). */
function close(got: number, want: number, rel: number, floor = 0) {
  if (Math.abs(got) <= floor && Math.abs(want) <= floor) return true;
  return Math.abs(got - want) <= rel * Math.abs(want) + Number.MIN_VALUE;
}

const cases: [string, string, Method, number, number][] = [
  // fixture, chain file, method, relative tolerance, noise floor in atoms.
  // expm and RK4 use only + - * / (and log2 for the step count), which IEEE 754
  // rounds the same everywhere: they must be bit-identical to the C++.
  ['radon-expm', 'radon222.txt', 'expm', 0, 0],
  ['radon-rk4', 'radon222.txt', 'rk4', 0, 0],
  ['equal-expm', 'chains/equal.txt', 'expm', 0, 0],
  ['equal-rk4', 'chains/equal.txt', 'rk4', 0, 0],
  // The closed form calls exp(), and JS Math.exp and C's exp may differ in the
  // last bit. Below ~1e-6 atoms the closed form is rounding noise anyway.
  ['radon-auto', 'radon222.txt', 'auto', 1e-13, 1e-6],
  ['radon-closed', 'radon222.txt', 'closed', 1e-13, 1e-6],
  ['textbook-auto', 'chains/textbook.txt', 'auto', 1e-13, 1e-6],
];

describe('parity with the C++ CLI', () => {
  it.each(cases)('%s', (name, file, method, rel, floor) => {
    const chain = chainFile(file);
    const fx = fixture(name);
    expect(chain.map(label)).toEqual(fx.labels);
    const rows = simulate(chain.map(lambdaOf), 1e8, fx.times, method);
    let worst = 0;
    for (const [r, row] of rows.entries()) {
      for (const [i, v] of row.entries()) {
        const want = fx.values[r]?.[i] ?? NaN;
        if (!close(v, want, rel, floor)) {
          expect.fail(`t=${fx.times[r]} ${fx.labels[i]}: ${method} gave ${v}, C++ ${want}`);
        }
        if (want > 1) worst = Math.max(worst, Math.abs(v - want) / want);
      }
    }
    expect(worst).toBeLessThanOrEqual(rel);
  });
});
