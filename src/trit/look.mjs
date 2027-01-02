// Палітри та безпека показу. Чисті функції, щоб їх перевіряв scripts/trit/test.mjs.
import { ART, grainAt, paint } from './art.mjs';
export const PALETTES = {
  calm: [[214, 128, 156], [185, 155, 70], [59, 181, 161], [132, 155, 227]],
  lagoon: [[74, 180, 148], [53, 175, 201], [118, 159, 227], [179, 139, 210]],
  ember: [[218, 123, 170], [228, 125, 109], [213, 140, 59], [177, 160, 46]],
  twilight: [[226, 217, 226], [98, 118, 186], [47, 20, 54], [178, 86, 82]],
  night: [[16, 18, 36], [255, 214, 140], [224, 96, 110], [106, 62, 140]],
  jewel: [[168, 22, 60], [236, 172, 40], [16, 122, 94], [30, 62, 148]],
  frost: [[236, 244, 250], [134, 188, 224], [52, 104, 172], [22, 38, 86]],
  autumn: [[245, 214, 150], [214, 112, 44], [140, 40, 36], [58, 66, 40]],
  phase: [[92, 200, 192], [230, 180, 85], [180, 140, 255], [28, 36, 52]],
  mono: [[235, 235, 235], [165, 165, 165], [95, 95, 95], [20, 20, 20]],
  contrast: [[230, 60, 60], [240, 220, 60], [50, 120, 240], [10, 10, 10]],
  dusk: [[255, 209, 140], [224, 96, 110], [106, 62, 140], [20, 16, 40]],
  ocean: [[210, 244, 240], [70, 190, 200], [30, 100, 160], [8, 24, 48]],
};
// Кольори довгого циклу: L відтінків по колу між чотирма кольорами палітри.
export const wheel = (pal, L) => Array.from({ length: L }, (_, i) => {
  const t = (i * 4) / L, a = pal[t | 0], b = pal[((t | 0) + 1) % 4];
  return a.map((v, k) => Math.round(v + (b[k] - v) * (t % 1)));
});
// Відносна яскравість за WCAG.
export const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// Рівнояскрава палітра: жодна пара кольорів не відрізняється на 10 % яскравості, тобто не дає спалаху.
export const even = (pal) => { const l = pal.map(luminance); return Math.max(...l) - Math.min(...l) < 0.1; };
// Найшвидше клітина блимає, коли чергує два стани: спалах за два такти. 6 тактів/с = не більше 3 спалахів/с.
export const SAFE_RATE = 6;
// Рельєф міняє яскравість разом із фазою, тому з ним обмеження діє для будь-якої палітри.
export const effectiveRate = (speed, palette, view, limit, shaded = false) =>
  (!limit || (!shaded && ['0', '1', '2'].includes(view) && even(PALETTES[palette])) ? speed : Math.min(speed, SAFE_RATE));

// Калейдоскоп лише для показу: folds = 1 (ні), 2 (ліво-право), 4 (обидві осі), 8 (ще й діагональ).
// Повертає точку поля (u, v), яку видно в точці екрана (x, y); max = n - 1 для клітин, n для неперервних координат.
export function fold(x, y, max, folds) {
  let u = x, v = y;
  if (folds >= 2) u = Math.min(u, max - u);
  if (folds >= 4) v = Math.min(v, max - v);
  if (folds >= 8 && u > v) [u, v] = [v, u];
  return [u, v];
}
export function foldMap(n, folds) {
  const map = new Int32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [u, v] = fold(x, y, n - 1, folds); map[y * n + x] = v * n + u; }
  return map;
}

// Рельєф: світло зліва згори. Повертає множник яскравості для кожної клітини. Фази спершу згладжуються
// (середнє векторів на колі по 5×5), інакше дрібні сходинки дають штрихування.
export function lightMap(phases, n, L, wall = false) {
  const edge = (i) => (wall ? Math.max(0, Math.min(n - 1, i)) : (i + n) % n);
  // розмиття 5×5 двома проходами: по рядках, тоді по стовпцях
  const blur = (src) => {
    const row = new Float64Array(n * n), out = new Float64Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let d = -2; d <= 2; d++) row[y * n + x] += src[y * n + edge(x + d)] / 5;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let d = -2; d <= 2; d++) out[y * n + x] += row[edge(y + d) * n + x] / 5;
    return out;
  };
  const c = blur(Float64Array.from(phases, (v) => Math.cos((2 * Math.PI * v) / L))), s = blur(Float64Array.from(phases, (v) => Math.sin((2 * Math.PI * v) / L)));
  const light = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = edge(y + 1) * n + edge(x + 1), b = edge(y - 1) * n + edge(x - 1);
    // кут від точки внизу праворуч до точки вгорі ліворуч; де напрям невиразний, світло рівне
    const turn = Math.atan2(s[b] * c[a] - c[b] * s[a], c[b] * c[a] + s[b] * s[a]);
    const sure = Math.min(1, 2 * Math.min(Math.hypot(c[a], s[a]), Math.hypot(c[b], s[b])));
    light[y * n + x] = 1 + 0.3 * sure * Math.max(-1, Math.min(1, (turn * 4) / Math.PI));
  }
  return light;
}

// Свинцеві контури вітража: темна лінія там, де сусід праворуч або знизу належить до іншого скельця.
// Скелець завжди чотири: довгий цикл ділиться на чверті, інакше ліній було б стільки, що не видно кольору.
export const piece = (v, L) => Math.floor((v * 4) / L) & 3;
export function leadMap(phases, n, L, wall = false) {
  const edge = (i) => (wall ? Math.min(n - 1, i) : i % n), light = new Float32Array(n * n).fill(1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = piece(phases[y * n + x], L);
    if (piece(phases[y * n + edge(x + 1)], L) !== v || piece(phases[edge(y + 1) * n + x], L) !== v) light[y * n + x] = 0.22;
  }
  return light;
}

// Неперервна фаза поля: at(x, y) у клітинах. Спільна для постера та вектора.
export function sampler(phases, n, L, wall = false) {
  const cos = Float64Array.from(phases, (v) => Math.cos((2 * Math.PI * v) / L)), sin = Float64Array.from(phases, (v) => Math.sin((2 * Math.PI * v) / L));
  const edge = (i) => (wall ? Math.max(0, Math.min(n - 1, i)) : (i + n) % n);
  // неперервна фаза в точці (x, y), виміряній у клітинах
  // кубічний B-сплайн по 4×4 клітинах: він не лише інтерполює, а й заокруглює сходинки
  const spline = (t) => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, (t * t * t) / 6];
  const at = (x, y) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), wx = spline(x - 0.5 - x0), wy = spline(y - 0.5 - y0);
    let c = 0, s = 0;
    for (let dy = 0; dy < 4; dy++) {
      const row = edge(y0 + dy - 1) * n;
      for (let dx = 0; dx < 4; dx++) { const i = row + edge(x0 + dx - 1), w = wx[dx] * wy[dy]; c += w * cos[i]; s += w * sin[i]; }
    }
    // протилежні фази взаємно гасяться: тоді береться найближча клітина
    if (c * c + s * s < 1e-6) return phases[edge(Math.floor(y)) * n + edge(Math.floor(x))];
    return ((Math.atan2(s, c) * L) / (2 * Math.PI) + L) % L;
  };
  return { at, edge };
}

// Постер: фази поля збільшуються по колу (через вектори на колі), тож межі стають кривими, а не сходинками.
// colors — L кольорів по колу; gradient: кольори переливаються між фазами, інакше кожна точка має колір найближчої фази.
export function poster(phases, n, colors, { size, gradient = false, style = '', folds = 1, shaded = false, lead = false, wall = false }) {
  const L = colors.length, out = new Uint8ClampedArray(size * size * 4), { at, edge } = sampler(phases, n, L, wall);
  const lights = shaded ? lightMap(phases, n, L, wall) : null;
  const lightAt = (x, y) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    const v = (dx, dy) => lights[edge(y0 + dy) * n + edge(x0 + dx)];
    return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
  };
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const [x, y] = fold(((px + 0.5) * n) / size, ((py + 0.5) * n) / size, n, folds), v = at(x, y);
    if (ART.includes(style)) {
      const i = (py * size + px) * 4;
      out.set(paint(style, { x, y, n, at, piece: (q) => piece(q + 0.5, L), colors, grain: grainAt(px, py) }), i); out[i + 3] = 255;
      continue;
    }
    const i = (py * size + px) * 4, base = gradient ? v | 0 : Math.round(v) % L, t = gradient ? v - base : 0;
    const a = colors[base % L], b = colors[(base + 1) % L];
    let light = lights ? lightAt(x, y) : 1;
    // контур у постері тонкий і плавний: порівнюються точки неперервного поля по два боки
    // зсув на пів фази: інакше в рівній плямі похибка обчислення давала б хибні лінії
    const cut = (u, v) => piece(at(u, v) + 0.5, L);
    if (lead && (cut(x - 0.3, y) !== cut(x + 0.3, y) || cut(x, y - 0.3) !== cut(x, y + 0.3))) light *= 0.22;
    for (let k = 0; k < 3; k++) out[i + k] = (a[k] + (b[k] - a[k]) * t) * light;
    out[i + 3] = 255;
  }
  return out;
}

// Класи точок для вектора: color — колір (фаза), piece — скельце вітража.
export function classGrid(phases, n, L, { S = 512, folds = 1, wall = false } = {}) {
  const { at } = sampler(phases, n, L, wall), color = new Uint8Array(S * S), pieces = new Uint8Array(S * S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const [x, y] = fold(((px + 0.5) * n) / S, ((py + 0.5) * n) / S, n, folds), v = at(x, y);
    color[py * S + px] = Math.round(v) % L; pieces[py * S + px] = piece(v + 0.5, L);
  }
  return { color, pieces };
}
