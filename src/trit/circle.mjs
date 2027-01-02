// Коло без краю: замощення {6,4} гіперболічної площини в диску Пуанкаре — шестикутники по чотири біля вершини.
// У кожному шість власних риб головами назовні. Чисті функції, перевіряє scripts/trit/test.mjs.
const P = 6, Q = 4, SECTOR = (2 * Math.PI) / P;
const D = Math.sqrt(Math.cos(Math.PI / Q) ** 2 - Math.sin(Math.PI / P) ** 2);
// сторона центрального шестикутника: дуга з центром (C, 0) радіуса RR, перпендикулярна до краю диска
const C = Math.cos(Math.PI / Q) / D, RR = Math.sin(Math.PI / P) / D;
export const EDGE = C - RR;

// Згортає точку диска в центральний сектор. Записує кроки в ops, щоб їх можна було повернути.
export function fold(x, y, ops) {
  let depth = 0, sector = 0, h = 0, path = 0; // path — відбиток кроків до останньої інверсії, тобто шестикутника
  const step = (op, code) => { ops?.push(op); h = (Math.imul(h, 31) + code) | 0; };
  for (let i = 0; i < 40; i++) {
    const k = Math.round(Math.atan2(y, x) / SECTOR);
    if (k) { const c = Math.cos(k * SECTOR), s = Math.sin(k * SECTOR), u = x * c + y * s; y = y * c - x * s; x = u; step(k, k + 8); }
    if (i === 0) sector = ((k % P) + P) % P;
    if (y < 0) { y = -y; step('m', 1); }
    const dx = x - C, d = dx * dx + y * y;
    if (d >= RR * RR - 1e-12) break;
    x = C + (dx * RR * RR) / d; y = (y * RR * RR) / d; depth++; step('i', 2); path = h;
  }
  return { x, y, depth, sector, path };
}
export function unfold(x, y, ops) {
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op === 'm') y = -y;
    else if (op === 'i') { const dx = x - C, d = dx * dx + y * y; x = C + (dx * RR * RR) / d; y = (y * RR * RR) / d; }
    else { const c = Math.cos(op * SECTOR), s = Math.sin(op * SECTOR), u = x * c - y * s; y = x * s + y * c; x = u; }
  }
  return [x, y];
}
const key = (x, y) => `${Math.round(x * 2000)},${Math.round(y * 2000)}`;

// Шестикутники від центру до радіуса limit та їхні сусіди.
export function tiles(limit = 0.985) {
  const list = [{ x: 0, y: 0, near: [] }], index = new Map([[key(0, 0), 0]]);
  for (let i = 0; i < list.length; i++) {
    const t = list[i], ops = [];
    fold(t.x, t.y, ops);
    for (let n = 0; n < P; n++) {
      const [x, y] = unfold(Math.cos(n * SECTOR) / C, Math.sin(n * SECTOR) / C, ops);
      let j = index.get(key(x, y));
      if (j === undefined) {
        if (Math.hypot(x, y) > limit) continue;
        j = list.length; index.set(key(x, y), j); list.push({ x, y, near: [] });
      }
      t.near.push(j);
    }
  }
  return { list, index };
}
// Триколірна хвиля по шестикутниках.
export const circleTick = ({ list }, s) => s.map((v, i) => (list[i].near.some((j) => s[j] === (v + 1) % 3) ? (v + 1) % 3 : v));

// Половина ширини риби (частка пів сектора) уздовж осі: 0 — центр шестикутника, 1 — середина сторони.
const BODY = [[0, 0], [0.04, 0.5], [0.16, 0.62], [0.22, 0.2], [0.3, 0.16], [0.48, 0.52], [0.68, 0.74], [0.84, 0.56], [1.01, 0]];
function width(t) {
  for (let i = 1; i < BODY.length; i++) if (t <= BODY[i][0]) { const [a, u] = BODY[i - 1], [b, v] = BODY[i], f = (t - a) / (b - a); return u + (v - u) * f * f * (3 - 2 * f); }
  return 0;
}

// Розмітка кадру: shift — зсув площини (гіперболічне перенесення), spin — поворот.
// kind: 0 тло, 1 риба, 2 контур, 3 поза диском; cell — номер у pairs [шестикутник, глибина, сектор].
export function circleMap(size, grid, { shift = 0, spin = 0 } = {}) {
  const a = Math.tanh(shift / 2), cs = Math.cos(spin), sn = Math.sin(spin), known = new Map(), ops = [], pairs = [];
  const kind = new Uint8Array(size * size).fill(3), cell = new Uint16Array(size * size), fade = new Float32Array(size * size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const u = ((px + 0.5) / size) * 2.04 - 1.02, v = ((py + 0.5) / size) * 2.04 - 1.02, rim = u * u + v * v, o = py * size + px;
    if (rim >= 0.996) continue;
    // Мебіусове перенесення (z + a) / (1 + a z), тоді поворот
    const x0 = u * cs - v * sn, y0 = u * sn + v * cs, nx = x0 + a, dx = 1 + a * x0, dy = a * y0, d = dx * dx + dy * dy;
    ops.length = 0;
    const f = fold((nx * dx + y0 * dy) / d, (y0 * dx - nx * dy) / d, ops), id = f.path * 8 + f.sector;
    let n = known.get(id);
    if (n === undefined) { const [cx, cy] = unfold(0, 0, ops); n = pairs.length; known.set(id, n); pairs.push([grid.index.get(key(cx, cy)) ?? -1, f.depth, f.sector]); }
    cell[o] = n;
    const t = Math.hypot(f.x, f.y) / EDGE, side = Math.atan2(f.y, f.x) / (SECTOR / 2), w = width(t);
    const eye = (t - 0.74) ** 2 + ((side - 0.34) * 0.4) ** 2;
    let c = side < w && !(eye < 0.0017 && eye > 0.00025) && !(t < 0.15 && side % 0.2 < 0.035) ? 1 : 0;
    // контур риби та оправа шестикутника
    if ((Math.abs(side - w) < 0.05 && t > 0.04 && t < 0.99) || Math.hypot(f.x - C, f.y) - RR < 0.006) c = 2;
    kind[o] = c; fade[o] = Math.min(1, (0.996 - rim) * 18);
  }
  return { size, kind, cell, fade, pairs };
}
const VOID = [6, 8, 12], INK = [10, 10, 16];
// color(tile, depth, sector) → [тло, риба]
export function circlePaint({ size, kind, cell, fade, pairs }, color, out = new Uint8ClampedArray(size * size * 4)) {
  const tones = pairs.map((p) => color(...p));
  for (let i = 0; i < kind.length; i++) {
    const k = kind[i], c = k === 3 ? VOID : k === 2 ? INK : tones[cell[i]][k], f = k === 3 ? 1 : fade[i], o = i * 4;
    for (let n = 0; n < 3; n++) out[o + n] = VOID[n] + (c[n] - VOID[n]) * f;
    out[o + 3] = 255;
  }
  return out;
}
export const circleFrame = (size, grid, { color, ...move }, out) => circlePaint(circleMap(size, grid, move), color, out);
