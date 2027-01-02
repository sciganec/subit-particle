// Оптичні ілюзії в дусі Ешера: неможливі куби та нескінченна спіраль. Чисті функції, перевіряє scripts/trit/test.mjs.
import { board, pixelMap } from './hex.mjs';

// Куби: шестикутна клітина ділиться на три ромби (0 — верхній, 1 — правий, 2 — лівий).
export function cubeMap(R, size) {
  const b = board(R), cell = pixelMap(b, size), face = new Uint8Array(size * size), edge = new Uint8Array(size * size);
  const width = size / (2 * R + 1), s = width / Math.sqrt(3);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const k = py * size + px, i = cell[k];
    if (i < 0) continue;
    const [q, r] = b.cells[i], dx = px + 0.5 - size / 2 - width * (q + r / 2), dy = py + 0.5 - size / 2 - 1.5 * s * r;
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 150 + 360) % 360;
    face[k] = (angle / 120) | 0;
    // тонке ребро між гранями та між кубами
    const toSeam = Math.hypot(dx, dy) * Math.sin((Math.min(angle % 120, 120 - (angle % 120)) * Math.PI) / 180);
    const toSide = width / 2 - Math.max(Math.abs(dx), Math.abs(dx / 2 + (dy * Math.sqrt(3)) / 2), Math.abs(dx / 2 - (dy * Math.sqrt(3)) / 2));
    edge[k] = toSeam < 0.7 || toSide < 0.7 ? 1 : 0;
  }
  return { cell, face, edge };
}

// Спіраль: конформне загортання площини поля в кільця (лог-полярні координати). A і B цілі, тому шва на колі немає.
// Повертає для пікселя точку (u, v) у повторах поля та відстань від центру (0…1).
export function spiralMap(size, A, B) {
  const u = new Float32Array(size * size), v = new Float32Array(size * size), radius = new Float32Array(size * size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const k = py * size + px, x = px + 0.5 - size / 2, y = py + 0.5 - size / 2, r = Math.hypot(x, y), L = Math.log(r), t = Math.atan2(y, x);
    u[k] = (B * L + A * t) / (2 * Math.PI); v[k] = (B * t - A * L) / (2 * Math.PI); radius[k] = (2 * r) / size;
  }
  return { u, v, radius, A, B };
}

// Кадр спіралі: source — RGBA поля n×n, zoom — пройдена відстань у натуральному логарифмі (нескінченне падіння).
export function spiralFrame(map, source, n, zoom, out) {
  const { u, v, radius, A, B } = map, du = (B * zoom) / (2 * Math.PI), dv = (-A * zoom) / (2 * Math.PI);
  for (let k = 0; k < u.length; k++) {
    const x = (((u[k] + du) % 1) + 1) % 1, y = (((v[k] + dv) % 1) + 1) % 1, i = (Math.min(n - 1, (y * n) | 0) * n + Math.min(n - 1, (x * n) | 0)) * 4;
    // у самому центрі візерунок дрібніший за піксель, тому він гасне
    const light = Math.min(1, radius[k] * 7), o = k * 4;
    out[o] = source[i] * light; out[o + 1] = source[i + 1] * light; out[o + 2] = source[i + 2] * light; out[o + 3] = 255;
  }
  return out;
}

// Риби, що змикаються без щілин. Верхній і нижній контури — це одна крива H (±), нечетно-симетрична через пів довжини,
// тому сусідні ряди, зсунуті на пів риби, точно доповнюють один одного. Лівий і правий краї — та сама виїмка хвоста.
export const FISH = {
  // knots: відхилення висоти від середньої на першій половині довжини; fork: глибина хвоста; tall: стиснення рядів
  fish: { knots: [[0, 0.24], [0.12, 0.02], [0.24, -0.32], [0.32, -0.32], [0.42, -0.08]], fork: 0.18, tall: 2 },
};
function curve(knots) {
  const u = [...knots.map((k) => k[0]), ...knots.map((k) => k[0] + 0.5)], v = [...knots.map((k) => k[1]), ...knots.map((k) => -k[1])], m = u.length;
  const U = (i) => u[(i + m) % m] + Math.floor(i / m), V = (i) => v[(i + m) % m], slope = (i) => (V(i + 1) - V(i - 1)) / (U(i + 1) - U(i - 1));
  const table = new Float32Array(2048);
  for (let s = 0, i = 0; s < table.length; s++) {
    const x = s / table.length;
    while (U(i + 1) <= x) i++;
    const w = U(i + 1) - U(i), t = (x - U(i)) / w, t2 = t * t, t3 = t2 * t;
    table[s] = (2 * t3 - 3 * t2 + 1) * V(i) + (t3 - 2 * t2 + t) * w * slope(i) + (3 * t2 - 2 * t3) * V(i + 1) + (t3 - t2) * w * slope(i + 1);
  }
  return table;
}
const curves = new Map();

// Кадр: cols риб по ширині, shift — наскільки зграя пропливла (в довжинах риби). meta: зліва квадрати, праворуч риби.
// color(j, k) повертає колір риби [r, g, b].
export function fishFrame(size, { shape = 'fish', cols = 4, shift = 0, meta = false, color }, out = new Uint8ClampedArray(size * size * 4)) {
  const { knots, fork, tall } = FISH[shape];
  if (!curves.has(shape)) curves.set(shape, curve(knots));
  const table = curves.get(shape), h = (x) => table[((x - Math.floor(x)) * 2048) & 2047];
  const id = new Int32Array(size * size), colors = new Map(), step = (cols * tall) / size;
  const morph = (px) => { if (!meta) return 1; const t = Math.max(0, Math.min(1, (px / size - 0.08) / 0.72)); return t * t * (3 - 2 * t); };
  for (let px = 0; px < size; px++) {
    const m = morph(px), x = ((px + 0.5) / size) * cols - shift, notch = 0.5 + m * h(0);
    for (let py = 0; py < size; py++) {
      const y = (py + 0.5) * step;
      let j = Math.floor(y) - 2;
      while (y >= j + 0.5 + m * h(x - j / 2)) j++;
      const v = y - j, u = x - j / 2 - m * fork * Math.max(0, 1 - Math.abs(v) / notch), k = Math.floor(u), uu = x - j / 2 - k;
      const key = (j + 64) * 100000 + k + 50000, o = (py * size + px) * 4;
      id[py * size + px] = key;
      let c = colors.get(key);
      if (!c) { c = color(j, k); colors.set(key, c); }
      // око, зябра та промені хвоста зʼявляються, коли форма вже схожа на рибу
      const e = (v + 0.12) / tall, dark = c[0] + c[1] + c[2] < 240;
      const eye = (uu - 0.88) ** 2 + e * e < 0.0025 && (uu - 0.892) ** 2 + e * e > 0.0006;
      const gill = uu < 0.88 && Math.abs(Math.hypot(uu - 0.95, v / tall) - 0.2) < 0.009;
      const ray = uu > 0.13 && uu < 0.27 && (Math.abs(v) < 0.012 || Math.abs(Math.abs(v) - (0.32 - uu) * 1.6) < 0.014);
      const ink = m > 0.6 && (eye || gill || ray) ? Math.min(1, (m - 0.6) * 4) : 0, to = dark ? 226 : 24;
      out[o] = c[0] + (to - c[0]) * ink; out[o + 1] = c[1] + (to - c[1]) * ink; out[o + 2] = c[2] + (to - c[2]) * ink; out[o + 3] = 255;
    }
  }
  for (let py = 0; py < size - 1; py++) for (let px = 0; px < size - 1; px++) {
    const k = py * size + px;
    if (id[k] !== id[k + 1] || id[k] !== id[k + size]) { out[k * 4] = 10; out[k * 4 + 1] = 10; out[k * 4 + 2] = 16; }
  }
  return { data: out, id };
}

// Маленький автомат на торі зграї: риби — шестикутні клітини (сусіди в ряду та в двох сусідніх рядах).
export const SCHOOL = 12;
export function schoolTick(s) {
  const W = SCHOOL, near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  return s.map((v, i) => {
    const q = i % W, r = (i / W) | 0, want = (v + 1) % 3;
    let count = 0;
    for (const [dq, dr] of near) if (s[((r + dr + W) % W) * W + ((q + dq + W) % W)] === want) count++;
    return count >= 2 ? want : v;
  });
}
