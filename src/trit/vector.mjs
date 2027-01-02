// Векторний контур поля: сітка класів S×S → замкнені петлі (заливка) та лінії меж (плотер, лазер).
// Чисті функції, щоб їх перевіряв scripts/trit/test.mjs.
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// Петлі кожного класу по сторонах квадратиків; клас лежить праворуч від напрямку обходу.
// Повертає Map: клас → список петель, петля — вершини [x, y] через одиничні кроки.
export function loops(cls, S) {
  const at = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? -1 : cls[y * S + x]);
  const W = S + 1, used = new Uint8Array(W * W * 4), out = new Map();
  // квадратик праворуч і ліворуч від кроку d з вершини (x, y)
  const right = [[0, 0], [-1, 0], [-1, -1], [0, -1]], left = [[0, -1], [0, 0], [-1, 0], [-1, -1]];
  const edge = (x, y, d, k) => at(x + right[d][0], y + right[d][1]) === k && at(x + left[d][0], y + left[d][1]) !== k;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let d0 = 0; d0 < 4; d0++) {
    const k = cls[y * S + x], sx = x + (d0 === 1 || d0 === 2), sy = y + (d0 === 2 || d0 === 3);
    if (used[(sy * W + sx) * 4 + d0] || !edge(sx, sy, d0, k)) continue;
    const loop = [];
    let px = sx, py = sy, d = d0;
    do {
      used[(py * W + px) * 4 + d] = 1; loop.push([px, py]);
      px += DIRS[d][0]; py += DIRS[d][1];
      // спершу праворуч, тоді прямо, тоді ліворуч: квадратики, що торкаються кутом, лишаються окремо
      d = [(d + 1) & 3, d, (d + 3) & 3].find((e) => edge(px, py, e, k));
    } while (px !== sx || py !== sy || d !== d0);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(loop);
  }
  return out;
}

// Межі між класами, кожна один раз: ламані між розгалуженнями та замкнені кільця.
export function chains(cls, S) {
  const W = S + 1, next = new Map();
  const join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!next.has(p)) next.set(p, []); next.get(p).push(q); } };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (x && cls[y * S + x] !== cls[y * S + x - 1]) join(y * W + x, (y + 1) * W + x);
    if (y && cls[y * S + x] !== cls[(y - 1) * S + x]) join(y * W + x, y * W + x + 1);
  }
  const used = new Set(), key = (a, b) => (a < b ? a * W * W + b : b * W * W + a), point = (v) => [v % W, (v / W) | 0], out = [];
  const walk = (start, to) => {
    const line = [point(start)];
    let a = start, b = to;
    for (;;) {
      used.add(key(a, b)); line.push(point(b));
      if (next.get(b).length !== 2 || b === start) break;
      const c = next.get(b).find((v) => !used.has(key(b, v)));
      if (c === undefined) break;
      a = b; b = c;
    }
    out.push({ points: line, closed: b === start && next.get(start).length === 2 });
  };
  for (const ends of [true, false]) for (const [v, list] of next) if (!ends || list.length !== 2) for (const u of list) if (!used.has(key(v, u))) walk(v, u);
  return out;
}

// Сходинки стають скосами: беруться середини одиничних кроків. Кінці ламаних і кути аркуша лишаються.
export function smooth(points, closed, S) {
  const out = [], n = points.length, last = closed ? n : n - 1;
  if (!closed) out.push(points[0]);
  for (let i = 0; i < last; i++) {
    const a = points[i], b = points[(i + 1) % n];
    if ((a[0] === 0 || a[0] === S) && (a[1] === 0 || a[1] === S) && (closed || i)) out.push(a);
    out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

// Спрощення Дугласа — Пекера.
export function simplify(points, closed, eps = 0.8) {
  if (points.length < 4) return points;
  const pts = closed ? [...points, points[0]] : points, keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [];
  if (closed) {
    let far = 0, best = -1;
    pts.forEach((p, i) => { const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2; if (d > best) { best = d; far = i; } });
    keep[far] = 1; stack.push([0, far], [far, pts.length - 1]);
  } else stack.push([0, pts.length - 1]);
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = dx * dx + dy * dy;
    let worst = eps * eps, at = -1;
    for (let i = a + 1; i < b; i++) {
      const t = len ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len)) : 0;
      const d = (pts[i][0] - ax - t * dx) ** 2 + (pts[i][1] - ay - t * dy) ** 2;
      if (d > worst) { worst = d; at = i; }
    }
    if (at >= 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out = pts.filter((_, i) => keep[i]);
  if (closed) out.pop();
  return out;
}

const path = (points, closed, S) => {
  const q = simplify(smooth(points, closed, S), closed);
  return `M${q.map((p) => p.join(' ')).join('L')}${closed ? 'Z' : ''}`;
};

// cls — кольори кожної точки, lines — класи, між якими проводяться лінії. fill: кольорові плями; інакше лише лінії.
export function svg({ cls, lines, S, colors, fill = true, lead = false }) {
  const parts = [`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 ${S} ${S}">`];
  // тонкий контур того самого кольору закриває щілини між сусідніми плямами
  if (fill) for (const [k, list] of loops(cls, S)) parts.push(`<path fill="rgb(${colors[k]})" stroke="rgb(${colors[k]})" stroke-width="0.8" fill-rule="evenodd" d="${list.map((l) => path(l, true, S)).join('')}"/>`);
  if (!fill || lead) parts.push(`<path fill="none" stroke="#111" stroke-width="${fill ? 1.4 : 0.7}" stroke-linecap="round" stroke-linejoin="round" d="${chains(lines, S).map((c) => path(c.closed ? c.points.slice(0, -1) : c.points, c.closed, S)).join('')}"/>`);
  parts.push('</svg>\n');
  return parts.join('\n');
}
