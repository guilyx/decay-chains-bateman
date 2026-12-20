import './style.css';
import { type Method, METHODS, label, lambdaOf, simulate, timeGrid } from './bateman';
import { type ChainPreset, PRESETS } from './chains';
import { AbundanceChart } from './chart';
import { type Comparison, compare, maxRelDiff } from './compare';
import { DAY, HOUR, YEAR, formatCount, formatDuration } from './format';
import type { Rk4Request, Rk4Response } from './rk4.worker';

const N0 = 1e8;
const POINTS = 200;
const SPANS = [HOUR, DAY, 2 * DAY, 10 * DAY, 30 * DAY, YEAR, 100 * YEAR, 1e4 * YEAR];
const METHOD_NAMES: Record<Method, string> = {
  auto: 'auto',
  closed: 'closed form',
  expm: 'matrix exp.',
  rk4: 'RK4',
};
const SLIDER = { min: -3, max: 12 }; // log10 seconds

interface State {
  chain: ChainPreset;
  span: number;
  method: Method;
  floor: number;
  halfLives: number[];
}

const $ = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} missing from index.html`);
  return e;
};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtMs = (ms: number) =>
  ms < 1 ? '< 1 ms' : ms < 1000 ? `${ms.toFixed(0)} ms` : `${(ms / 1000).toFixed(1)} s`;
const fmtDiff = (d: number) => (d === 0 ? '0' : d < 1e-15 ? '< 10⁻¹⁵' : formatCount(d));

// ---- state <-> URL hash ---------------------------------------------------

function defaults(chain: ChainPreset = PRESETS[0]!): State {
  return {
    chain,
    span: chain.span,
    method: 'auto',
    floor: 1,
    halfLives: chain.chain.map((n) => n.halfLife),
  };
}

function readHash(): State {
  const p = new URLSearchParams(location.hash.slice(1));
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

function writeHash(s: State): void {
  const p = new URLSearchParams({ c: s.chain.id, span: String(s.span), m: s.method });
  if (s.floor !== 1) p.set('f', '1e-12');
  if (s.halfLives.some((v, i) => v !== s.chain.chain[i]!.halfLife)) {
    p.set('hl', s.halfLives.map((v) => Number(v.toPrecision(4))).join(','));
  }
  history.replaceState(null, '', `#${p.toString()}`);
}

// ---- controls -------------------------------------------------------------

let state = readHash();
const chart = new AbundanceChart($('chart'));
const worker = new Worker(new URL('./rk4.worker.ts', import.meta.url), { type: 'module' });
let rk4Cache: { key: string; rows: number[][]; ms: number } | null = null;
let rk4Running: string | null = null;
let requestId = 0;

const chainSel = $('chain') as HTMLSelectElement;
for (const c of PRESETS) chainSel.add(new Option(c.title, c.id));
chainSel.addEventListener('change', () => {
  state = defaults(PRESETS.find((c) => c.id === chainSel.value));
  buildHalfLives();
  update();
});

const spanSel = $('span') as HTMLSelectElement;
function buildSpans(): void {
  const spans = [...new Set([...SPANS, state.span])].sort((a, b) => a - b);
  spanSel.replaceChildren(...spans.map((s) => new Option(formatDuration(s), String(s))));
  spanSel.value = String(state.span);
}
spanSel.addEventListener('change', () => {
  state.span = Number(spanSel.value);
  update();
});

const methodBox = $('method');
for (const m of METHODS) {
  const id = `m-${m}`;
  methodBox.insertAdjacentHTML(
    'beforeend',
    `<input type="radio" name="method" id="${id}" value="${m}"><label for="${id}">${METHOD_NAMES[m]}</label>`,
  );
}
methodBox.addEventListener('change', (e) => {
  state.method = (e.target as HTMLInputElement).value as Method;
  update();
});

const floorSel = $('floor') as HTMLSelectElement;
floorSel.addEventListener('change', () => {
  state.floor = Number(floorSel.value);
  update();
});

function buildHalfLives(): void {
  const box = $('halflives');
  box.replaceChildren();
  state.chain.chain.forEach((n, i) => {
    const row = document.createElement('div');
    row.className = 'hl';
    const name = escapeHtml(label(n));
    if (n.halfLife === 0) {
      row.innerHTML = `<span class="hl-name">${name}</span><span class="hl-val stable">stable</span>`;
    } else {
      const id = `hl-${i}`;
      row.innerHTML = `<label class="hl-name" for="${id}">${name}</label>
        <output class="hl-val" for="${id}"></output>
        <input type="range" id="${id}" min="${SLIDER.min}" max="${SLIDER.max}" step="0.01">`;
      const input = row.querySelector('input')!;
      input.addEventListener('input', () => {
        state.halfLives[i] = 10 ** Number(input.value);
        syncHalfLife(i);
        update();
      });
    }
    box.append(row);
  });
  state.halfLives.forEach((_, i) => {
    syncHalfLife(i);
  });
}

function syncHalfLife(i: number): void {
  const input = document.getElementById(`hl-${i}`) as HTMLInputElement | null;
  if (!input) return;
  const v = state.halfLives[i]!;
  input.value = String(Math.log10(v));
  const text = formatDuration(v);
  input.setAttribute('aria-valuetext', text);
  const out = input.parentElement?.querySelector('output');
  if (out) out.textContent = text;
}

$('reset').addEventListener('click', () => {
  state.halfLives = state.chain.chain.map((n) => n.halfLife);
  buildHalfLives();
  update();
});

// ---- theme ----------------------------------------------------------------

$('theme').addEventListener('click', () => {
  const root = document.documentElement;
  const dark =
    root.dataset.theme === 'dark' ||
    (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('bateman-theme', root.dataset.theme);
  } catch {
    /* private mode: the toggle still works for this visit */
  }
});

// ---- RK4 in a worker --------------------------------------------------------

worker.onmessage = (e: MessageEvent<Rk4Response>) => {
  if (e.data.id !== requestId || rk4Running === null) return;
  rk4Cache = { key: rk4Running, rows: e.data.rows, ms: e.data.ms };
  rk4Running = null;
  update();
};

function runRk4(key: string, lambdas: number[], times: number[]): void {
  rk4Running = key;
  requestId++;
  const msg: Rk4Request = { id: requestId, lambdas, n0: N0, times };
  worker.postMessage(msg);
  update();
}

// ---- render -----------------------------------------------------------------

// Slider drags fire many input events per frame: draw at most once per frame.
let pending = false;
function update(): void {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    render();
  });
}

function render(): void {
  writeHash(state);
  chainSel.value = state.chain.id;
  buildSpans();
  floorSel.value = String(state.floor);
  (document.getElementById(`m-${state.method}`) as HTMLInputElement).checked = true;
  $('blurb').textContent = state.chain.blurb;

  const lambdas = state.chain.chain.map((n, i) =>
    lambdaOf({ ...n, halfLife: state.halfLives[i]! }),
  );
  const times = timeGrid({ tMax: state.span, points: POINTS });
  const key = `${lambdas.join()}|${state.span}`;
  const cmp = compare(lambdas, N0, times);

  let rk4: { rows: number[][]; ms: number } | null = rk4Cache?.key === key ? rk4Cache : null;
  if (!rk4 && cmp.rk4.live) {
    const t = performance.now();
    rk4 = { rows: simulate(lambdas, N0, times, 'rk4'), ms: performance.now() - t };
    rk4Cache = { key, ...rk4 };
  }

  const autoRows = simulate(lambdas, N0, times, 'auto');
  const rows: Record<Method, number[][] | null> = {
    auto: autoRows,
    closed: cmp.closed.rows,
    expm: cmp.expm.rows,
    rk4: rk4?.rows ?? null,
  };
  drawChart(rows[state.method], times, cmp, key, lambdas);
  drawCompare(cmp, rows, rk4?.ms ?? null, key, lambdas);
  drawTable(rows[state.method], times);
}

function drawChart(
  rows: number[][] | null,
  times: number[],
  cmp: Comparison,
  key: string,
  lambdas: number[],
): void {
  const msg = $('chart').querySelector('.chart-msg');
  msg?.remove();
  const labels = state.chain.chain.map(label);
  chart.update({
    times,
    floor: state.floor,
    series: labels.map((l, i) => ({ label: l, values: rows ? rows.map((r) => r[i] ?? NaN) : [] })),
  });
  if (rows) return;
  const box = document.createElement('div');
  box.className = 'chart-msg';
  if (state.method === 'closed') {
    box.innerHTML = `<p><b>The closed form can’t solve this chain.</b> Two decay constants are equal, so
      Bateman’s formula divides by zero. Pick <i>matrix exp.</i> or <i>RK4</i>.</p>`;
  } else {
    const running = rk4Running === key;
    box.innerHTML = `<p><b>RK4 needs ${formatCount(cmp.rk4.steps)} steps here.</b> The fastest member forces
      a tiny step (h·λ<sub>max</sub> ≤ 0.1) over the whole span: the problem is <i>stiff</i>.</p>
      <button type="button" class="btn" ${running ? 'disabled' : ''}>${running ? 'Running…' : 'Run it anyway'}</button>`;
    box.querySelector('button')?.addEventListener('click', () => {
      runRk4(key, lambdas, times);
    });
  }
  $('chart').append(box);
}

function drawCompare(
  cmp: Comparison,
  rows: Record<Method, number[][] | null>,
  rk4Ms: number | null,
  key: string,
  lambdas: number[],
): void {
  const ref = cmp.expm.rows ?? [];
  const diff = (r: number[][] | null) => (r ? fmtDiff(maxRelDiff(r, ref)) : '—');
  const closedStatus = cmp.closed.error
    ? '<span class="bad">divides by zero: equal half-lives</span>'
    : cmp.closed.noisyTimes > 0
      ? `<span class="warn">cancels up to ×${formatCount(cmp.closed.worstCancellation)} while deep members are tiny</span>`
      : 'ok';
  const running = rk4Running === key;
  const rk4Status = rows.rk4
    ? `${formatCount(cmp.rk4.steps)} steps`
    : `<span class="warn">${formatCount(cmp.rk4.steps)} steps</span>
       <button type="button" class="btn small" id="run-rk4" ${running ? 'disabled' : ''}>${running ? 'Running…' : 'Run'}</button>`;
  $('compare').innerHTML = `
    <thead><tr><th scope="col">Solver</th><th scope="col">Status</th>
      <th scope="col">Max difference<span class="sub">vs matrix exp., counts &gt; 1</span></th>
      <th scope="col">Time</th></tr></thead>
    <tbody>
      <tr><th scope="row">Closed form<span class="sub">Bateman 1910</span></th><td>${closedStatus}</td>
        <td class="num" data-label="max diff">${diff(rows.closed)}</td><td class="num" data-label="time">${cmp.closed.rows ? fmtMs(cmp.closed.ms) : '—'}</td></tr>
      <tr><th scope="row">Matrix exponential<span class="sub">scaling and squaring</span></th><td>reference</td>
        <td class="num" data-label="max diff">0</td><td class="num" data-label="time">${fmtMs(cmp.expm.ms)}</td></tr>
      <tr><th scope="row">RK4<span class="sub">h·λ<sub>max</sub> ≤ 0.1</span></th><td>${rk4Status}</td>
        <td class="num" data-label="max diff">${diff(rows.rk4)}</td><td class="num" data-label="time">${rk4Ms === null ? '—' : fmtMs(rk4Ms)}</td></tr>
      <tr><th scope="row">auto<span class="sub">what the CLI uses</span></th>
        <td>closed form at ${cmp.auto.closedAt}, matrix exp. at ${cmp.auto.expmAt} of ${ref.length} times</td>
        <td class="num" data-label="max diff">${diff(rows.auto)}</td><td class="num" data-label="time">—</td></tr>
    </tbody>`;
  document.getElementById('run-rk4')?.addEventListener('click', () => {
    runRk4(key, lambdas, simulateTimes());
  });
  $('auto-note').textContent = `auto switched where it did because ${cmp.auto.reason}.`;
}

const simulateTimes = () => timeGrid({ tMax: state.span, points: POINTS });

function drawTable(rows: number[][] | null, times: number[]): void {
  const box = $('table');
  if (!rows) {
    box.innerHTML = '<p class="note">No values for this solver yet.</p>';
    return;
  }
  const labels = state.chain.chain.map((n) => escapeHtml(label(n)));
  const picks = Array.from({ length: 12 }, (_, k) => Math.round(1 + (k * (times.length - 2)) / 11));
  box.innerHTML = `<table class="data"><thead><tr><th scope="col">t</th>${labels
    .map((l) => `<th scope="col">${l}</th>`)
    .join('')}</tr></thead><tbody>${picks
    .map(
      (k) =>
        `<tr><th scope="row">${formatDuration(times[k]!)}</th>${(rows[k] ?? [])
          .map((v) => `<td class="num">${formatCount(v)}</td>`)
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}

buildHalfLives();
render();
addEventListener('hashchange', () => {
  // replaceState in writeHash doesn't fire this: only a pasted or edited URL does.
  state = readHash();
  buildHalfLives();
  render();
});
