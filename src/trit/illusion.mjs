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
