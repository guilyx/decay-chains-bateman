import { describe, expect, it } from 'vitest';
import { DAY, YEAR, formatCount, formatDuration, superscript } from '../src/format';

describe('formatCount', () => {
  it.each([
    [0, '0'],
    [1e8, '1.00 × 10⁸'],
    [209.418, '209'],
    [0.5, '0.5'],
    [9.086e-9, '9.09 × 10⁻⁹'],
    [9.999e7, '1.00 × 10⁸'],
  ])('%d -> %s', (n, s) => {
    expect(formatCount(n)).toBe(s);
  });
});

describe('formatDuration', () => {
  it.each([
    [180, '3.00 min'],
    [90, '90.0 s'],
    [1560, '26.0 min'],
    [3.8235 * DAY, '3.82 d'],
    [22 * YEAR, '22.0 y'],
    [1.41e17, '4.47 × 10⁹ y'],
    [1.64e-4, '164 µs'],
  ])('%d -> %s', (s, out) => {
    expect(formatDuration(s)).toBe(out);
  });
});

it('superscript', () => {
  expect(superscript(-12)).toBe('⁻¹²');
});
