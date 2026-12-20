// Number and time formatting for the UI. Pure, so it's unit-tested.

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86400;
export const YEAR = 365.25 * DAY;

const SUP: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};
export const superscript = (n: number): string =>
  String(n)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

/** 1.23 × 10⁸, or a plain number between 0.01 and 10 000. */
export function formatCount(n: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 0.01 && a < 1e4) return Number(n.toPrecision(3)).toString();
  const exp = Math.floor(Math.log10(a));
  const mant = n / 10 ** exp;
  const m = mant.toFixed(2);
  // 9.995 rounds up to 10.00: carry into the exponent.
  if (m === '10.00' || m === '-10.00') return `${n < 0 ? '-' : ''}1.00 × 10${superscript(exp + 1)}`;
  return `${m} × 10${superscript(exp)}`;
}

/** A duration in the unit a person would use: 180 s, 26 min, 3.82 d, 22.0 y. */
export function formatDuration(s: number): string {
  if (s <= 0) return '0 s';
  const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  if (s < 1e-3) return `${fmt(s * 1e6)} µs`;
  if (s < 1) return `${fmt(s * 1e3)} ms`;
  if (s < 2 * MINUTE) return `${fmt(s)} s`;
  if (s < 2 * HOUR) return `${fmt(s / MINUTE)} min`;
  if (s < 2 * DAY) return `${fmt(s / HOUR)} h`;
  if (s < YEAR) return `${fmt(s / DAY)} d`;
  if (s < 1e6 * YEAR) return `${fmt(s / YEAR)} y`;
  return `${formatCount(s / YEAR)} y`;
}

/** Tick marks for a log time axis, in human units. */
export const TIME_TICKS: readonly [number, string][] = [
  [1e-3, '1 ms'],
  [1, '1 s'],
  [MINUTE, '1 min'],
  [HOUR, '1 h'],
  [DAY, '1 d'],
  [30 * DAY, '1 mo'],
  [YEAR, '1 y'],
  [10 * YEAR, '10 y'],
  [100 * YEAR, '100 y'],
  [1000 * YEAR, '1000 y'],
  [1e4 * YEAR, '10⁴ y'],
  [1e5 * YEAR, '10⁵ y'],
];
