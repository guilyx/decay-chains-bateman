// Explorer state and its URL-hash form. Pure, so scenes and tests can use it.
import { type Method, METHODS } from './bateman';
import { type ChainPreset, PRESETS } from './chains';

export interface State {
  chain: ChainPreset;
  /** seconds */
  span: number;
  method: Method;
  /** smallest count drawn, atoms */
  floor: number;
  /** seconds per member, 0 = stable */
  halfLives: number[];
}

export function defaults(chain: ChainPreset = PRESETS[0]!): State {
  return {
    chain,
    span: chain.span,
    method: 'auto',
    floor: 1,
    halfLives: chain.chain.map((n) => n.halfLife),
  };
}

export function fromHash(hash: string): State {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const chain = PRESETS.find((c) => c.id === p.get('c')) ?? PRESETS[0]!;
  const s = defaults(chain);
  const span = Number(p.get('span'));
  if (span > 0 && Number.isFinite(span)) s.span = span;
  const m = p.get('m');
  if (m && (METHODS as readonly string[]).includes(m)) s.method = m as Method;
  if (p.get('f') === '1e-12') s.floor = 1e-12;
  const hl = p.get('hl')?.split(',').map(Number);
  if (hl?.length === s.halfLives.length && hl.every((v) => Number.isFinite(v) && v >= 0)) {
    s.halfLives = s.halfLives.map((orig, i) => (orig === 0 ? 0 : hl[i]!));
  }
  return s;
}

export function toHash(s: State): string {
  const p = new URLSearchParams({ c: s.chain.id, span: String(s.span), m: s.method });
  if (s.floor !== 1) p.set('f', '1e-12');
  if (s.halfLives.some((v, i) => v !== s.chain.chain[i]!.halfLife)) {
    p.set('hl', s.halfLives.map((v) => Number(v.toPrecision(4))).join(','));
  }
  return `#${p.toString()}`;
}
