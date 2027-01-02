// Живописні стилі друку (туш, акварель, золото) і симетричні мазки мандали. Чисті функції.
const PAPER = [244, 238, 226], INK = [28, 24, 22];
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Гладкий шум у −1…1, періодичний по полю: плитки з ним лишаються безшовними.
export function noise(x, y, n, cells, s) {
  const u = (x * cells) / n, v = (y * cells) / n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const at = (p, q) => hash(((p % cells) + cells) % cells, ((q % cells) + cells) % cells, s);
  const fa = a * a * (3 - 2 * a), fb = b * b * (3 - 2 * b);
  return 2 * ((at(i, j) * (1 - fa) + at(i + 1, j) * fa) * (1 - fb) + (at(i, j + 1) * (1 - fa) + at(i + 1, j + 1) * fa) * fb) - 1;
}
export const ART = ['ink', 'water', 'gold'];

// Колір точки (x, y) поля. at — неперервна фаза, piece — скельце (0…3), grain — зерно паперу −1…1 для пікселя.
export function paint(style, { x, y, n, at, piece, colors, grain }) {
  const L = colors.length, warp = { ink: 0.35, water: 1.1, gold: 0.2 }[style];
  const wx = x + warp * noise(x, y, n, 40, 1), wy = y + warp * noise(x, y, n, 40, 2), v = at(wx, wy), q = piece(v);
  // частка сусідів з іншого скельця на відстані r: 0 у глибині плями, більше 0 біля межі
  const border = (r) => [[r, 0], [-r, 0], [0, r], [0, -r]].filter(([dx, dy]) => piece(at(wx + dx, wy + dy)) !== q).length / 4;
  if (style === 'ink') {
    const width = 0.3 + 0.2 * noise(x, y, n, 24, 3);
    const wash = mix(PAPER, INK, [0, 0.1, 0.26, 0.5][q] * (1 + 0.35 * noise(x, y, n, 16, 4)));
    return mix(border(width) ? INK : wash, PAPER, 0.04 * (grain + 1)).map((c) => c + 5 * grain);
  }
  if (style === 'water') {
    const base = colors[Math.round(v) % L];
    const body = mix(PAPER, base, 0.68 + 0.11 * noise(x, y, n, 7, 5) + 0.06 * noise(x, y, n, 23, 8));
    // пігмент збирається на краю плями
    return mix(body, base.map((c) => c * 0.62), 0.9 * border(0.6)).map((c) => c + 9 * grain);
  }
  const ground = mix([12, 12, 20], colors[Math.round(v) % L], 0.3);
  if (!border(0.24)) return ground.map((c) => c + 4 * grain);
  const shine = (noise(x, y, n, 10, 6) + 1) / 2;
  return mix([170, 130, 50], [255, 232, 150], shine).map((c) => c + 10 * grain);
}
export const grainAt = (px, py) => 2 * hash(px, py, 7) - 1;

// Точки мазка мандали: (x, y) та його відображення; sym = 2, 4 або 8. Квадратне правило зберігає ці симетрії точно.
export function mirrored(x, y, n, sym) {
  const out = [[x, y], [n - 1 - x, y]];
  if (sym >= 4) out.push([x, n - 1 - y], [n - 1 - x, n - 1 - y]);
  if (sym >= 8) for (const [u, v] of out.slice()) out.push([v, u]);
  return out;
}
export const MANDALA = {
  waves: { name: 'Хвилі', rule: { r: 2, moore: true, threshold: [3, 3, 3], back: [5, 5, 5] } },
  crystal: { name: 'Кристал', rule: { r: 1, moore: true, gen: { b: '2', s: '345' } } },
  flower: { name: 'Квітка', rule: {} },
};
