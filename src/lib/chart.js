// Pure chart -> SVG string for Describe Image items. Every content string goes through esc(); no DOM needed.
// chart = { type: 'bar'|'line'|'pie'|'table'|'process', title, labels:[], values:[], unit?, steps?:[] }
// Colours come from the design tokens (CSS variables resolve inside inline SVG).
export const CHART_TYPES = ['bar', 'line', 'pie', 'table', 'process'];
const W = 320;
const SLICE_COLORS = ['var(--brand-soft)', 'var(--cta)', 'var(--flame)', 'var(--ok)', 'var(--brand)', 'var(--muted)'];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const fmt = (v, unit) => `${Math.round(num(v) * 100) / 100}${unit ? ` ${unit}`.replace(/^ %$/, '%') : ''}`;
const r1 = (n) => Math.round(n * 10) / 10;

/** Short label for the x axis so it fits: wraps nothing, trims long text. */
const short = (s, n = 11) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

function frame(chart, height, inner, desc) {
  const id = `c${Math.abs([...String(chart.title)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7))}`;
  return `<svg class="chart chart-${esc(chart.type)}" role="img" viewBox="0 0 ${W} ${height}" width="100%" aria-labelledby="${id}t ${id}d" xmlns="http://www.w3.org/2000/svg">`
    + `<title id="${id}t">${esc(chart.title)}</title><desc id="${id}d">${esc(desc)}</desc>`
    + `<rect width="${W}" height="${height}" rx="12" fill="var(--bg)"/>`
    + `<text x="${W / 2}" y="20" text-anchor="middle" font-size="13" font-weight="700" fill="var(--text)">${esc(chart.title)}</text>`
    + `${inner}</svg>`;
}

/** Plain-text description of the chart (also sent to the marker so it knows what the image showed). */
export function chartText(chart) {
  if (!chart) return '';
  const { type, title, labels = [], values = [], unit = '', steps = [] } = chart;
  if (type === 'process') return `Process diagram "${title}": ${steps.map((s, i) => `${i + 1}. ${s}`).join('; ')}`;
  const pairs = labels.map((l, i) => `${l} ${fmt(values[i], unit)}`).join('; ');
  return `${type === 'table' ? 'Table' : `${type[0].toUpperCase()}${type.slice(1)} chart`} "${title}": ${pairs}`;
}

function bar(chart) {
  const { labels = [], values = [], unit } = chart;
  const n = Math.max(values.length, 1), top = 38, base = 190, ph = base - top;
  const max = Math.max(...values.map(num), 1);
  const slot = (W - 30) / n, bw = Math.min(44, slot * 0.6);
  const bars = values.map((v, i) => {
    const hgt = r1((Math.max(num(v), 0) / max) * ph), x = r1(15 + slot * i + (slot - bw) / 2);
    return `<g class="bar"><rect x="${x}" y="${r1(base - hgt)}" width="${r1(bw)}" height="${hgt}" rx="4" fill="var(--brand-soft)"/>`
      + `<text x="${r1(x + bw / 2)}" y="${r1(base - hgt - 5)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${esc(fmt(v, unit))}</text>`
      + `<text x="${r1(x + bw / 2)}" y="${base + 15}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(short(labels[i]))}</text></g>`;
  }).join('');
  return frame(chart, 212, `<line x1="12" y1="${base}" x2="${W - 12}" y2="${base}" stroke="var(--line)"/>${bars}`, chartText(chart));
}

function line(chart) {
  const { labels = [], values = [], unit } = chart;
  const n = values.length, top = 42, base = 184, ph = base - top;
  const max = Math.max(...values.map(num), 1), min = Math.min(...values.map(num), 0);
  const span = max - min || 1, step = n > 1 ? (W - 50) / (n - 1) : 0;
  const pts = values.map((v, i) => [r1(25 + step * i), r1(base - ((num(v) - min) / span) * ph)]);
  const path = pts.map((p) => p.join(',')).join(' ');
  const dots = pts.map((p, i) => `<g class="pt"><circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--cta)"/>`
    + `<text x="${p[0]}" y="${r1(p[1] - 9)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${esc(fmt(values[i], unit))}</text>`
    + `<text x="${p[0]}" y="${base + 16}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(short(labels[i], 9))}</text></g>`).join('');
  return frame(chart, 210, `<line x1="12" y1="${base}" x2="${W - 12}" y2="${base}" stroke="var(--line)"/><polyline points="${path}" fill="none" stroke="var(--brand-soft)" stroke-width="2.5"/>${dots}`, chartText(chart));
}

function pie(chart) {
  const { labels = [], values = [], unit } = chart;
  const vals = values.map((v) => Math.max(num(v), 0)), total = vals.reduce((a, b) => a + b, 0) || 1;
  const cx = 80, cy = 105, r = 62;
  let a0 = -Math.PI / 2;
  const slices = vals.map((v, i) => {
    const color = SLICE_COLORS[i % SLICE_COLORS.length], frac = v / total;
    let shape;
    if (frac >= 0.9999) shape = `<circle class="slice" cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;
    else {
      const a1 = a0 + frac * 2 * Math.PI, large = frac > 0.5 ? 1 : 0;
      shape = `<path class="slice" d="M${cx},${cy} L${r1(cx + r * Math.cos(a0))},${r1(cy + r * Math.sin(a0))} A${r},${r} 0 ${large} 1 ${r1(cx + r * Math.cos(a1))},${r1(cy + r * Math.sin(a1))} Z" fill="${color}" stroke="var(--bg)" stroke-width="1.5"/>`;
      a0 = a1;
    }
    return shape;
  }).join('');
  const legend = vals.map((v, i) => `<g class="key"><rect x="160" y="${42 + i * 22}" width="12" height="12" rx="3" fill="${SLICE_COLORS[i % SLICE_COLORS.length]}"/>`
    + `<text x="178" y="${52 + i * 22}" font-size="11" fill="var(--text)">${esc(short(labels[i], 16))}: ${esc(fmt(values[i], unit))}</text></g>`).join('');
  return frame(chart, Math.max(185, 52 + vals.length * 22 + 12), `${slices}${legend}`, chartText(chart));
}

function table(chart) {
  const { labels = [], values = [], unit } = chart;
  const rows = values.map((v, i) => `<g class="row"><rect x="14" y="${34 + i * 30}" width="${W - 28}" height="28" rx="6" fill="${i % 2 ? 'var(--surface-2)' : 'var(--surface)'}"/>`
    + `<text x="26" y="${52 + i * 30}" font-size="12" fill="var(--text)">${esc(labels[i])}</text>`
    + `<text x="${W - 26}" y="${52 + i * 30}" text-anchor="end" font-size="12" font-weight="700" fill="var(--cta)">${esc(fmt(v, unit))}</text></g>`).join('');
  return frame(chart, 44 + values.length * 30, rows, chartText(chart));
}

function process(chart) {
  const steps = chart.steps || [];
  const boxH = 30, gap = 20;
  const out = steps.map((s, i) => {
    const y = 34 + i * (boxH + gap);
    return `<g class="step"><rect x="30" y="${y}" width="${W - 60}" height="${boxH}" rx="10" fill="var(--surface)" stroke="var(--brand-soft)"/>`
      + `<text x="${W / 2}" y="${y + 19}" text-anchor="middle" font-size="12" fill="var(--text)">${i + 1}. ${esc(s)}</text></g>`
      + (i < steps.length - 1 ? `<path d="M${W / 2},${y + boxH + 3} v${gap - 8} m-4,-4 l4,4 l4,-4" fill="none" stroke="var(--cta)" stroke-width="2"/>` : '');
  }).join('');
  return frame(chart, 44 + steps.length * (boxH + gap) - gap, out, chartText(chart));
}

const BUILDERS = { bar, line, pie, table, process };

/** SVG markup for a chart object, or '' when the type is unknown. */
export function chartToSvg(chart) {
  const build = chart && BUILDERS[chart.type];
  return build ? build(chart) : '';
}
