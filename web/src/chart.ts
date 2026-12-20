// Log-log abundance chart in plain SVG: one line per nuclide, a direct label
// at each peak, and a crosshair you can drive with the mouse or the arrow keys.
import { TIME_TICKS, formatCount, formatDuration, superscript } from './format';

export interface Series {
  label: string;
  values: number[];
}

export interface ChartData {
  times: number[];
  series: Series[];
  /** values below this are not drawn (log axis) */
  floor: number;
}

const NS = 'http://www.w3.org/2000/svg';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const M = { top: 18, right: 64, bottom: 36, left: 56 };

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

export class AbundanceChart {
  private readonly svg: SVGSVGElement;
  private readonly tip: HTMLDivElement;
  private data: ChartData | null = null;
  private index = -1; // crosshair position in data.times
  private w = 800;
  private h = 420;
  private x: (t: number) => number = () => 0;
  private y: (v: number) => number = () => 0;

  constructor(private readonly host: HTMLElement) {
    this.svg = el('svg', { class: 'chart-svg', role: 'img' });
    this.svg.setAttribute('tabindex', '0');
    this.tip = document.createElement('div');
    this.tip.className = 'chart-tip';
    this.tip.hidden = true;
    host.append(this.svg, this.tip);

    new ResizeObserver(() => {
      this.render();
    }).observe(host);
    this.svg.addEventListener('pointermove', (e) => {
      this.pointTo(e.clientX);
    });
    this.svg.addEventListener('pointerleave', () => {
      this.setIndex(-1);
    });
    this.svg.addEventListener('keydown', (e) => {
      this.onKey(e);
    });
    this.svg.addEventListener('blur', () => {
      this.setIndex(-1);
    });
  }

  update(data: ChartData): void {
    this.data = data;
    if (this.index >= data.times.length) this.index = -1;
    this.render();
  }

  private render(): void {
    const data = this.data;
    if (!data) return;
    const rect = this.host.getBoundingClientRect();
    this.w = Math.max(300, Math.round(rect.width));
    this.h = Math.round(Math.min(460, Math.max(280, this.w * 0.55)));
    const { w, h } = this;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.setAttribute('width', String(w));
    this.svg.setAttribute('height', String(h));
    this.svg.replaceChildren();

    const ts = data.times.filter((t) => t > 0);
    const t0 = ts[0] ?? 1;
    const t1 = ts.at(-1) ?? 10;
    let vmax = data.floor * 10;
    for (const s of data.series)
      for (const v of s.values) if (Number.isFinite(v)) vmax = Math.max(vmax, v);
    const y0 = Math.floor(Math.log10(data.floor));
    const y1 = Math.ceil(Math.log10(vmax * 1.5));
    const lx0 = Math.log10(t0);
    const lx1 = Math.log10(t1);
    const pw = w - M.left - M.right;
    const ph = h - M.top - M.bottom;
    this.x = (t) => M.left + ((Math.log10(t) - lx0) / (lx1 - lx0)) * pw;
    this.y = (v) => M.top + (1 - (Math.log10(v) - y0) / (y1 - y0)) * ph;

    // Grid and axes
    const grid = el('g', { class: 'grid' }, this.svg);
    const ystep = Math.max(1, Math.ceil((y1 - y0) / 8));
    for (let k = y0; k <= y1; k += ystep) {
      const yy = this.y(10 ** k);
      el('line', { x1: M.left, x2: w - M.right, y1: yy, y2: yy }, grid);
      const tx = el(
        'text',
        { x: M.left - 8, y: yy + 4, class: 'tick', 'text-anchor': 'end' },
        grid,
      );
      tx.textContent = `10${superscript(k)}`;
    }
    const ticks = TIME_TICKS.filter(([t]) => t >= t0 && t <= t1 * 1.0001);
    const keep = ticks.filter((_, i) => i % Math.ceil(ticks.length / Math.max(2, pw / 70)) === 0);
    for (const [t, name] of keep) {
      const xx = this.x(t);
      el('line', { x1: xx, x2: xx, y1: M.top, y2: h - M.bottom }, grid);
      const tx = el(
        'text',
        { x: xx, y: h - M.bottom + 18, class: 'tick', 'text-anchor': 'middle' },
        grid,
      );
      tx.textContent = name;
    }
    el('rect', { x: M.left, y: M.top, width: pw, height: ph, class: 'frame' }, this.svg);

    // Lines
    const plot = el('g', { class: 'lines' }, this.svg);
    const placed: [number, number][] = [];
    data.series.forEach((s, i) => {
      let d = '';
      let pen = false;
      let peak = -1;
      let peakV = 0;
      data.times.forEach((t, k) => {
        const v = s.values[k] ?? NaN;
        if (t > 0 && Number.isFinite(v) && v >= data.floor) {
          d += `${pen ? 'L' : 'M'}${this.x(t).toFixed(1)},${this.y(v).toFixed(1)}`;
          pen = true;
          if (v > peakV) {
            peakV = v;
            peak = k;
          }
        } else pen = false;
      });
      if (!d) return;
      el('path', { d, class: `line s${i}` }, plot);
      const pt = data.times[peak] ?? t1;
      let lx = this.x(pt) + 4;
      let ly = this.y(peakV) - 7;
      // Nudge down when two labels would overlap.
      while (placed.some(([px, py]) => Math.abs(px - lx) < 64 && Math.abs(py - ly) < 13)) ly += 14;
      lx = Math.min(lx, w - M.right - 4);
      placed.push([lx, ly]);
      const tx = el('text', { x: lx, y: Math.max(M.top + 10, ly), class: 'direct' }, plot);
      tx.textContent = s.label;
    });

    const last = data.series.length;
    this.svg.setAttribute(
      'aria-label',
      `Atoms of ${last} nuclides from ${formatDuration(t0)} to ${formatDuration(t1)}, log scales. Focus and use the arrow keys to read values.`,
    );
    this.drawCrosshair();
  }

  private pointTo(clientX: number): void {
    const data = this.data;
    if (!data) return;
    const r = this.svg.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * this.w;
    let best = -1;
    let bestD = Infinity;
    data.times.forEach((t, k) => {
      if (t <= 0) return;
      const d = Math.abs(this.x(t) - px);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    this.setIndex(best);
  }

  private onKey(e: KeyboardEvent): void {
    const n = this.data?.times.length ?? 0;
    if (!n) return;
    const step = e.shiftKey ? 10 : 1;
    let i = this.index < 1 ? 1 : this.index;
    if (e.key === 'ArrowRight') i = Math.min(n - 1, i + step);
    else if (e.key === 'ArrowLeft') i = Math.max(1, i - step);
    else if (e.key === 'Home') i = 1;
    else if (e.key === 'End') i = n - 1;
    else if (e.key === 'Escape') i = -1;
    else return;
    e.preventDefault();
    this.setIndex(i);
  }

  private setIndex(i: number): void {
    if (i === this.index) return;
    this.index = i;
    this.drawCrosshair();
  }

  private drawCrosshair(): void {
    this.svg.querySelector('.cross')?.remove();
    const data = this.data;
    const t = data?.times[this.index];
    if (!data || t === undefined || t <= 0) {
      this.tip.hidden = true;
      return;
    }
    const g = el('g', { class: 'cross' }, this.svg);
    const xx = this.x(t);
    el('line', { x1: xx, x2: xx, y1: M.top, y2: this.h - M.bottom }, g);
    const rows: string[] = [];
    data.series.forEach((s, i) => {
      const v = s.values[this.index] ?? NaN;
      if (Number.isFinite(v) && v >= data.floor)
        el('circle', { cx: xx, cy: this.y(v), r: 4, class: `dot s${i}` }, g);
      rows.push(
        `<div class="tip-row"><i class="sw s${i}"></i><span>${escapeHtml(s.label)}</span><b>${formatCount(v)}</b></div>`,
      );
    });
    this.tip.innerHTML = `<div class="tip-t">t = ${formatDuration(t)}</div>${rows.join('')}`;
    this.tip.hidden = false;
    const flip = xx > this.w * 0.6;
    this.tip.style.left = flip ? '' : `${(xx / this.w) * 100}%`;
    this.tip.style.right = flip ? `${(1 - xx / this.w) * 100}%` : '';
    this.tip.classList.toggle('flip', flip);
  }
}
