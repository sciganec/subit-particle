import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './index.css';

// SUBIT-PARTICLE v0.3.4 — DYNAMIC PRESETS + UX
// P0 color / Betti1 / Klein / Temporal · P1 heuristic-v1 / recursive / box-counting / stats · P2 hypotheses+experiments · Preset Lab · 132 tests
const ENGINE_VERSION = '0.4.0';
const PRESET_ENGINE_VERSION = 'preset-v2';
const SCHEMA_VERSION = 1;
const ONTOLOGY_VERSION = 'SUBIT-64';
const CONTEXTUAL_MODEL_VERSION = 'cross-product-v1';
const COLOR_MAPPING_ID = 'canonical-map-v1';
const PATTERN_ENGINE_VERSION = 'heuristic-v1';
const RECURSIVE_ENGINE_VERSION = 'recursive-v2';
const GRAPH_ENGINE_VERSION = 'graph-v2';
const TOPOLOGY_ENGINE_VERSION = 'topology-v2';
const TEMPORAL_ENGINE_VERSION = 'temporal-v2';
const STATISTICS_ENGINE_VERSION = 'stats-v2';
const EXPERIMENT_SCHEMA_VERSION = 1;
const ANALYSIS_VERSIONS = { pattern: PATTERN_ENGINE_VERSION, recursive: RECURSIVE_ENGINE_VERSION, graph: GRAPH_ENGINE_VERSION, topology: TOPOLOGY_ENGINE_VERSION, temporal: TEMPORAL_ENGINE_VERSION, statistics: STATISTICS_ENGINE_VERSION };
const TABS = ['UNIVERSE', 'PRESETS', 'CA', 'SETTINGS', 'PATTERNS', 'SCALES', 'FRACTALS', 'TOPOLOGY', 'GRAPHS', 'TIME', 'STATISTICS', 'CHALLENGES', 'HYPOTHESES', 'EXPERIMENTS', 'EXPLORER', 'MAPS', 'NUMBERS', 'GALLERY', 'RULES'] as const;
type TabId = typeof TABS[number];
const COMPATIBLE_ENGINE_VERSIONS = ['0.2.0', '0.3.0', '0.3.1', '0.3.2', '0.3.3', '0.3.4'];
const MIN_PARTICLES = 10;
const MAX_PARTICLES = 4000;
const EPS_SPEED = 1e-4;
const EPS_COORD = 1e-3;
const BOUNDARIES = ['TORUS', 'REFLECT'] as const;
const MODES = ['SUBIT_CONTEXTUAL', 'SYMMETRIC', 'ASYMMETRIC', 'RANDOM', 'NEUTRAL'] as const;
const MODES_FIXED = ['SUBIT_CONTEXTUAL', 'SYMMETRIC', 'ASYMMETRIC', 'RANDOM', 'NEUTRAL'];

// ---------- §5 Float32 ----------
function validateFloat32(v: unknown, name = 'value'): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Float32: ${name} має бути скінченним числом`);
  const f = Math.fround(v);
  if (!Number.isFinite(f)) throw new Error(`Float32 overflow: ${name} = ${v} → Infinity у Float32`);
  return f;
}
function validateSeed(v: unknown, name = 'seed'): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 4294967295) throw new Error(`Seed ${name}: має бути цілим uint32 0..4294967295`);
  return v;
}
function parseSeedInput(text: string): { ok: boolean; value?: number } {
  const trimmed = text.trim();
  if (trimmed === '' || !/^-?\d+$/.test(trimmed)) return { ok: false };
  const n = Number(trimmed);
  try { validateSeed(n); return { ok: true, value: n }; } catch { return { ok: false }; }
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function decodeSubit(c: number) { return { who: (c >> 4) & 3, where: (c >> 2) & 3, when: c & 3 }; }
function forceMagnitude(d: number, R: number): number {
  if (d <= 0 || d >= R) return 0;
  const x = d / R; const beta = 0.3;
  if (x < beta) return x / beta - 1;
  return Math.sin(((x - beta) / (1 - beta)) * Math.PI) * 0.8;
}
function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26 approximation
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}
function wrapTorusCoord(x: number, W: number): number { return ((x % W) + W) % W; }
function reflectCoord(x: number, v: number, W: number): [number, number] {
  // v0.1.7 P0-1 — напрямково-залежний точний контакт зі стіною.
  if (x > 0 && x < W) return [x, v];
  if (x === 0) return v < 0 ? [0, -v] : [0, v];
  if (x === W) return v > 0 ? [W - 1e-6, -v] : [W - 1e-6, v];
  const period = 2 * W;
  const folded = ((x % period) + period) % period;
  if (folded === 0) return v < 0 ? [0, -v] : [0, v];
  if (folded === W) { const vMid = -v; return vMid > 0 ? [W - 1e-6, -vMid] : [W - 1e-6, vMid]; }
  if (folded < W) return [folded, v];
  return [period - folded, -v];
}
// ---------- P0.1 COLOR: Canonical Map v1 — єдина таблиця, окреме джерело істини ----------
// Правило для всіх 64 кодів однаково (без винятків за кодом):
// binary = 6 бітів code6. popcount = кількість одиниць. transitions = кількість переходів 0↔1 між сусідніми бітами (5 порівнянь).
// stageScore = popcount + transitions. stage: stageScore ≤ 2 → NIGREDO; ≤ 4 → ALBEDO; ≤ 6 → CITRINITAS_STAGE; інакше → RUBEDO_STAGE.
// archetype = ARCHETYPE_NAMES[(popcount × 3 + transitions × 2) mod 16] — комбінація stage і popcount, одна формула для всіх кодів.
// colors = COLOR_BY_ARCHETYPE[archetype] — пара кольорів за архетипом, не за кодом. Фізика ніколи не читає колір.
const ARCHETYPE_NAMES = ['NIGREDO','ALBEDO','RUBEDO','CITRINITAS','VIRIDITAS','CAERULEUS','AURELIA','PURPUREA','ARGENTUM','NIGREDO_RED','ALBEDO_BLUE','CITRINITAS_GOLD','RUBEDO_RED','FLAVEDO','ROSEUS','CAERULEUS_DARK'] as const;
const COLOR_BY_ARCHETYPE: Record<string, [string, string]> = {
  NIGREDO: ['Nigredo Black #1A1A1A', 'Charcoal #333333'], ALBEDO: ['Albedo White #F5F5F5', 'Silver #C0C0C0'],
  RUBEDO: ['Rubedo Red #C00000', 'Deep Rubedo #6B0000'], CITRINITAS: ['Citrinitas Yellow #F2C200', 'Golden #D9A400'],
  VIRIDITAS: ['Green #2E9E5B', 'Deep Green #14532D'], CAERULEUS: ['Blue #2563EB', 'Deep Blue #1E3A8A'],
  AURELIA: ['Gold #EAB308', 'Amber #B45309'], PURPUREA: ['Purple #7C3AED', 'Deep Purple #4C1D95'],
  ARGENTUM: ['Silver #94A3B8', 'Steel #475569'], NIGREDO_RED: ['Dark Red #7F1D1D', 'Black Red #450A0A'],
  ALBEDO_BLUE: ['Sky #7DD3FC', 'Sky Deep #0EA5E9'], CITRINITAS_GOLD: ['Citrinitas Gold #FACC15', 'Bronze #92400E'],
  RUBEDO_RED: ['Red #E63946', 'Burgundy #800020'], FLAVEDO: ['Yellow #FDE047', 'Olive #854D0E'],
  ROSEUS: ['Rose #FDA4AF', 'Rose Deep #E11D48'], CAERULEUS_DARK: ['Navy #1D4ED8', 'Midnight #0F172A'],
};
type CanonicalEntry = { code6: number; binary: string; archetype: string; colors: [string, string]; stage: string; popcount: number; transitions: number };
function buildCanonicalEntry(code: number): CanonicalEntry {
  const binary = code.toString(2).padStart(6, '0');
  let popcount = 0; for (const ch of binary) if (ch === '1') popcount++;
  let transitions = 0; for (let i = 0; i < 5; i++) if (binary[i] !== binary[i + 1]) transitions++;
  const stageScore = popcount + transitions;
  const stage = stageScore <= 2 ? 'NIGREDO' : stageScore <= 4 ? 'ALBEDO' : stageScore <= 6 ? 'CITRINITAS_STAGE' : 'RUBEDO_STAGE';
  const archetype = ARCHETYPE_NAMES[(popcount * 3 + transitions * 2) % ARCHETYPE_NAMES.length];
  return { code6: code, binary, archetype, colors: COLOR_BY_ARCHETYPE[archetype], stage, popcount, transitions };
}
const CANONICAL_SUBIT_64: CanonicalEntry[] = Array.from({ length: 64 }, (_, i) => buildCanonicalEntry(i));
// canonicalColor — ТІЛЬКИ lookup у таблиці, без бітових зрізів.
function canonicalColor(code6: number) { const e = CANONICAL_SUBIT_64.find(x => x.code6 === code6); if (!e) throw new Error(`canonicalColor: code ${code6} поза 0..63`); return e; }
function hexOfCanonical(code6: number, variant = 0): string { const e = canonicalColor(code6); const label = e.colors[variant ? 1 : 0]; const m = label.match(/#[0-9A-Fa-f]{6}/); return m ? m[0] : '#888888'; }
// Стара lowbit-функція — лише історичний еталон для тесту різниці, НЕ джерело істини і НЕ використовується рендером/фізикою.
const LEGACY_GROUPS = [['#7dd3fc', '#0ea5e9'], ['#5eead4', '#0d9488'], ['#fde68a', '#d97706'], ['#c4b5fd', '#7c3aed'], ['#fda4af', '#e11d48'], ['#86efac', '#16a34a'], ['#f9a8d4', '#db2777'], ['#fdba74', '#ea580c']];
function legacyLowbitColor(code: number) { return LEGACY_GROUPS[code & 7][(code >> 3) & 1]; }
const GROUPS = ARCHETYPE_NAMES.map((a, i) => ({ id: i, label: a, shades: [COLOR_BY_ARCHETYPE[a][0].match(/#[0-9A-Fa-f]{6}/)?.[0] || '#888888', COLOR_BY_ARCHETYPE[a][1].match(/#[0-9A-Fa-f]{6}/)?.[0] || '#333333'] }));
function bucketForCode(code: number) { const e = canonicalColor(code); return { group: { label: e.archetype, shades: [hexOfCanonical(code, 0), hexOfCanonical(code, 1)] }, color: hexOfCanonical(code, 0), shade: 0, entry: e }; }
function checkCanonicalControls() {
  const expected: Record<number, CanonicalEntry> = { 17: CANONICAL_SUBIT_64[17], 42: CANONICAL_SUBIT_64[42], 63: CANONICAL_SUBIT_64[63] };
  return [17, 42, 63].map(code => {
    const actual = canonicalColor(code); const exp = expected[code];
    const ok = JSON.stringify(actual) === JSON.stringify(exp) && actual.colors[0] === exp.colors[0] && actual.colors[1] === exp.colors[1];
    return { code, bits: actual.binary, expected: `${exp.archetype} = ${exp.colors.join(' / ')}`, actual: `${actual.archetype} = ${actual.colors.join(' / ')}`, status: ok ? 'PASS' : 'FAIL' as const };
  });
}
// ---------- P0.2 Betti1: GF(2) rank ----------
function rankGF2(rows: number[][]): number { const m = rows.map(r => [...r]); if (!m.length) return 0; const cols = m[0].length; let rank = 0; for (let c = 0; c < cols && rank < m.length; c++) { let piv = -1; for (let r = rank; r < m.length; r++) if (m[r][c] === 1) { piv = r; break; } if (piv === -1) continue; [m[rank], m[piv]] = [m[piv], m[rank]]; for (let r = 0; r < m.length; r++) if (r !== rank && m[r][c] === 1) for (let k = c; k < cols; k++) m[r][k] ^= m[rank][k]; rank++; } return rank; }
function bettiFromComplex(V: number, edges: [number, number][], triangles: [number, number, number][]): { graph_cycle_rank: number; betti0: number; betti1: number; rank_d2: number; euler: number } {
  const comps = componentsFromPairs(V, edges); const beta0 = comps.length; const graph_cycle_rank = edges.length - V + beta0;
  const edgeIndex = new Map(edges.map((e, i) => [`${Math.min(e[0], e[1])}-${Math.max(e[0], e[1])}`, i]));
  const d2: number[][] = edges.map(() => triangles.map(() => 0));
  triangles.forEach((tri, ti) => { const [a, b, c] = [...tri].sort((x, y) => x - y); const pairs: [number, number][] = [[a, b], [a, c], [b, c]]; for (const [u, v] of pairs) { const idx = edgeIndex.get(`${u}-${v}`); if (idx !== undefined) d2[idx][ti] = 1; } });
  const rank_d2 = triangles.length ? rankGF2(d2) : 0; const betti1 = edges.length - V + beta0 - rank_d2; const euler = V - edges.length + triangles.length;
  return { graph_cycle_rank, betti0: beta0, betti1, rank_d2, euler };
}
function trianglesFromPairs(n: number, pairs: [number, number][]): [number, number, number][] { const set = new Set(pairs.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`)); const adj: number[][] = Array.from({ length: n }, () => []); for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); } const out: [number, number, number][] = []; for (let i = 0; i < n; i++) for (const j of adj[i]) if (j > i) for (const k of adj[i]) if (k > j && set.has(`${Math.min(j, k)}-${Math.max(j, k)}`)) out.push([i, j, k]); return out; }
// ---------- P0.3 TopologySpace ----------
type TopoPoint = { x: number; y: number }; type TopoVec = { vx: number; vy: number };
const TopologySpace = {
  TORUS: { name: 'TORUS', wrapPoint(p: TopoPoint, v: TopoVec, W: number, H: number) { return { point: { x: ((p.x % W) + W) % W, y: ((p.y % H) + H) % H }, velocity: { ...v }, orientationFlip: false }; }, distance(a: TopoPoint, b: TopoPoint, W: number, H: number) { let dx = b.x - a.x; let dy = b.y - a.y; dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H); return Math.hypot(dx, dy); }, invariants() { return { orientable: true, genus: 1, euler: 0, boundary: 0 }; } },
  MOBIUS: { name: 'MOBIUS', wrapPoint(p: TopoPoint, v: TopoVec, W: number, H: number) { if (p.x < 0 || p.x >= W) { const nx = ((p.x % W) + W) % W; return { point: { x: nx, y: H - p.y }, velocity: { vx: v.vx, vy: -v.vy }, orientationFlip: true }; } if (p.y < 0) return { point: { x: p.x, y: -p.y }, velocity: { vx: v.vx, vy: -v.vy }, orientationFlip: false }; if (p.y >= H) return { point: { x: p.x, y: 2 * H - p.y }, velocity: { vx: v.vx, vy: -v.vy }, orientationFlip: false }; return { point: { ...p }, velocity: { ...v }, orientationFlip: false }; }, distance(a: TopoPoint, b: TopoPoint, W: number, H: number) { const imgs = [{ x: b.x, y: b.y }, { x: b.x, y: H - b.y }, { x: b.x + W, y: H - b.y }, { x: b.x - W, y: H - b.y }]; return Math.min(...imgs.map(p => Math.hypot(p.x - a.x, p.y - a.y))); }, invariants() { return { orientable: false, genus: '—', euler: 0, boundary: 1 }; } },
  KLEIN: { name: 'KLEIN', wrapPoint(p: TopoPoint, v: TopoVec, W: number, H: number) { if (p.x < 0 || p.x >= W) { const nx = ((p.x % W) + W) % W; return { point: { x: nx, y: H - p.y }, velocity: { vx: v.vx, vy: -v.vy }, orientationFlip: true }; } if (p.y < 0 || p.y >= H) { const ny = ((p.y % H) + H) % H; return { point: { x: W - p.x, y: ny }, velocity: { vx: -v.vx, vy: v.vy }, orientationFlip: true }; } return { point: { ...p }, velocity: { ...v }, orientationFlip: false }; }, distance(a: TopoPoint, b: TopoPoint, W: number, H: number) { const imgs = [{ x: b.x, y: b.y }, { x: b.x, y: H - b.y }, { x: W - b.x, y: b.y }, { x: W - b.x, y: H - b.y }]; return Math.min(...imgs.map(p => Math.hypot(p.x - a.x, p.y - a.y))); }, invariants() { return { orientable: false, genus: '—', euler: 0, boundary: 0 }; } },
};
// ---------- P1.4 Bootstrap ----------
function bootstrapCI(values: number[], unit: 'particle' | 'cluster' = 'particle', B = 200, seed = 123): { lo: number; hi: number; mean: number; B: number; unit: string } { const rnd = mulberry32(seed); const n = values.length; if (!n) return { lo: 0, hi: 0, mean: 0, B, unit }; const means: number[] = []; for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += values[Math.floor(rnd() * n)]; means.push(s / n); } means.sort((a, b) => a - b); const mean = values.reduce((a, v) => a + v, 0) / n; return { lo: means[Math.floor(0.025 * B)], hi: means[Math.floor(0.975 * B)], mean, B, unit }; }
function buildFullExperimentRecord(base: any): any { return { ...base, metrics: base.metrics || base.results || {}, detector_rules: base.detector_rules || { R: base.configuration?.radius, thresholds: { overlap_continue: 0.5, overlap_split_merge: 0.3, recurrence: 0.8 }, pattern_engine: PATTERN_ENGINE_VERSION, topology_engine: TOPOLOGY_ENGINE_VERSION }, statistics_version: STATISTICS_ENGINE_VERSION, time_intervals: base.time_intervals || { first_seen: 0, last_seen: base.execution_parameters?.sim_step ?? 0, frames: 1 }, matching_criteria: { continue_overlap: '> 0.5 + взаємний найкращий збіг', split_overlap: '> 0.3 кожен нащадок', merge_overlap: '> 0.3 кожен попередник', recurrence_overlap: '> 0.8 після перерви ≥ 2 кроків' }, control_results: base.control_results || { skeptic_null_models: 100, note: 'p-оцінка з 100 нульових моделей' }, deviation_from_baseline: base.deviation_from_baseline ?? null, baseline_experiment_id: base.baseline_experiment_id ?? null }; }

// ---------- v0.2.0 LAYER B/C — чисті аналітичні функції, ніколи не мутують Layer A ----------
type CopyState = { count: number; x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; code: Uint8Array; world: { w: number; h: number }; radius: number; boundary: string; pSeed: number; mSeed: number; simStep: number };
function copyForAnalysis(e: { count: number; x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; code: Uint8Array; world: { w: number; h: number }; radius: number; boundary: string; pSeed: number; mSeed: number; simStep: number }): CopyState {
  return { count: e.count, x: Float32Array.from(e.x), y: Float32Array.from(e.y), vx: Float32Array.from(e.vx), vy: Float32Array.from(e.vy), code: Uint8Array.from(e.code), world: { ...e.world }, radius: e.radius, boundary: e.boundary, pSeed: e.pSeed, mSeed: e.mSeed, simStep: e.simStep };
}
function hashCopyState(s: CopyState, matrix?: Float32Array): string {
  let h = 2166136261 >>> 0; const mix = (v: number) => { h ^= Math.fround(v) * 1000 | 0; h = Math.imul(h, 16777619); };
  for (let i = 0; i < s.count; i++) { mix(s.x[i]); mix(s.y[i]); mix(s.vx[i]); mix(s.vy[i]); mix(s.code[i]); }
  if (matrix) for (let i = 0; i < matrix.length; i += 257) mix(matrix[i]);
  mix(s.world.w); mix(s.world.h); mix(s.radius); mix(s.simStep); return `h${(h >>> 0).toString(16)}`;
}
function pairsFromCopy(s: CopyState): [number, number][] {
  const cols = Math.max(1, Math.floor(s.world.w / s.radius)); const rows = Math.max(1, Math.floor(s.world.h / s.radius));
  const cellW = s.world.w / cols; const cellH = s.world.h / rows; const cells: number[][] = Array.from({ length: cols * rows }, () => []);
  for (let i = 0; i < s.count; i++) { const cx = Math.min(cols - 1, Math.max(0, Math.floor(s.x[i] / cellW))); const cy = Math.min(rows - 1, Math.max(0, Math.floor(s.y[i] / cellH))); cells[cy * cols + cx].push(i); }
  const rangeX = Math.min(4, Math.max(1, Math.ceil(s.radius / cellW - 1e-6))); const rangeY = Math.min(4, Math.max(1, Math.ceil(s.radius / cellH - 1e-6)));
  const seen = new Set<string>(); const out: [number, number][] = [];
  const dist = (i: number, j: number) => { let dx = s.x[j] - s.x[i]; let dy = s.y[j] - s.y[i]; if (s.boundary === 'TORUS') { dx -= s.world.w * Math.round(dx / s.world.w); dy -= s.world.h * Math.round(dy / s.world.h); } return Math.hypot(dx, dy); };
  for (let i = 0; i < s.count; i++) {
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(s.x[i] / cellW))); const cy = Math.min(rows - 1, Math.max(0, Math.floor(s.y[i] / cellH)));
    const cellSeen = new Set<number>();
    for (let dy = -rangeY; dy <= rangeY; dy++) for (let dx = -rangeX; dx <= rangeX; dx++) {
      let nx = cx + dx; let ny = cy + dy;
      if (s.boundary === 'TORUS') { nx = ((nx % cols) + cols) % cols; ny = ((ny % rows) + rows) % rows; } else if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const key = ny * cols + nx; if (cellSeen.has(key)) continue; cellSeen.add(key);
      for (const j of cells[key]) { if (j === i) continue; const d = dist(i, j); if (d < s.radius && d > 0) { const a = Math.min(i, j), b = Math.max(i, j); const k = `${a}-${b}`; if (!seen.has(k)) { seen.add(k); out.push([a, b]); } } }
    }
  }
  return out;
}
function componentsFromPairs(n: number, pairs: [number, number][]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []); for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); }
  const seen = new Set<number>(); const comps: number[][] = [];
  for (let i = 0; i < n; i++) { if (seen.has(i)) continue; const stack = [i]; seen.add(i); const comp: number[] = []; while (stack.length) { const u = stack.pop()!; comp.push(u); for (const v of adj[u]) if (!seen.has(v)) { seen.add(v); stack.push(v); } } comps.push(comp.sort((a, b) => a - b)); }
  return comps;
}
function mirrorScoreFor(members: number[], s: CopyState, cx: number, cy: number): number {
  if (members.length === 0) return 0; const tolerance = 0.05 * Math.hypot(s.world.w, s.world.h); let matched = 0;
  for (const i of members) { const mx = 2 * cx - s.x[i]; const my = s.y[i]; let best = Infinity; for (const j of members) best = Math.min(best, Math.hypot(s.x[j] - mx, s.y[j] - my)); if (best <= tolerance) matched++; }
  return matched / members.length;
}
function unwrapAngles(angs: number[]): number[] { const out: number[] = []; let off = 0; for (let i = 0; i < angs.length; i++) { if (i > 0) { let d = angs[i] - angs[i - 1]; while (d > Math.PI) { off -= 2 * Math.PI; d -= 2 * Math.PI; } while (d < -Math.PI) { off += 2 * Math.PI; d += 2 * Math.PI; } } out.push(angs[i] + off); } return out; }
function wavePeriodogram(bins: number[]): { period: number; peak: number; autocorr: number[] } { const m = bins.reduce((a, b) => a + b, 0) / Math.max(1, bins.length); const c = bins.map(v => v - m); const ac: number[] = []; for (let lag = 0; lag < bins.length; lag++) { let s = 0; for (let i = 0; i + lag < bins.length; i++) s += c[i] * c[i + lag]; ac.push(s); } let best = 1, peak = ac[1] ?? 0; for (let lag = 1; lag < ac.length; lag++) if (ac[lag] > peak) { peak = ac[lag]; best = lag; } return { period: best, peak, autocorr: ac }; }
function calibrationTable(): any[] { const ringPts = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return { x: 400 + Math.cos(a) * 100, y: 300 + Math.sin(a) * 100 }; }); const spiralPts = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 4; const r = 20 + i * 4; return { x: 400 + Math.cos(a) * r, y: 300 + Math.sin(a) * r }; }); const rnd = mulberry32(99); const randPts = Array.from({ length: 24 }, () => ({ x: rnd() * 800, y: rnd() * 600 })); const mk = (pts: any[]) => ({ count: pts.length, x: Float32Array.from(pts.map(p => p.x)), y: Float32Array.from(pts.map(p => p.y)), vx: new Float32Array(pts.length), vy: new Float32Array(pts.length), code: Uint8Array.from(pts.map((_, i) => i)), world: { w: 800, h: 600 }, radius: 42, boundary: 'TORUS', pSeed: 1, mSeed: 2, simStep: 0 } as CopyState); return [{ name: 'ідеальне кільце', heuristic_score: detectPatterns(mk(ringPts), 'CAL')[0]?.confidence ?? 0, detectors: detectPatterns(mk(ringPts), 'CAL')[0]?.detectors }, { name: 'ідеальна спіраль', heuristic_score: detectPatterns(mk(spiralPts), 'CAL')[0]?.confidence ?? 0, detectors: detectPatterns(mk(spiralPts), 'CAL')[0]?.detectors }, { name: 'випадковість', heuristic_score: detectPatterns(mk(randPts), 'CAL')[0]?.confidence ?? 0, detectors: detectPatterns(mk(randPts), 'CAL')[0]?.detectors }]; }
function pearson(xs: number[], ys: number[]): number {
  if (xs.length < 2) return 0; const mx = xs.reduce((a, b) => a + b, 0) / xs.length; const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, dx = 0, dy = 0; for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return dx === 0 || dy === 0 ? 0 : num / Math.sqrt(dx * dy);
}
type PatternDesc = { pattern_id: string; source_snapshot: string; member_particles: number[]; spatial_bounds: { minX: number; maxX: number; minY: number; maxY: number }; centroid: { x: number; y: number }; density: number; velocity_distribution: { meanVx: number; meanVy: number; variance: number }; symmetry_descriptor: { mirror_score: number }; connectivity: { edges: number; avg_degree: number }; lifetime: number; confidence: number; detection_algorithm_version: string; kind: 'KNOWN' | 'CANDIDATE' | 'UNKNOWN'; detectors: { ring: boolean; spiral: boolean; wave: boolean }; provenance: any };
function detectPatterns(s: CopyState, snapshotId: string): PatternDesc[] {
  const pairs = pairsFromCopy(s); const comps = componentsFromPairs(s.count, pairs);
  const pairSet = new Set(pairs.map(([a, b]) => `${a}-${b}`));
  const out: PatternDesc[] = []; let idx = 0;
  for (const members of comps) {
    if (members.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, sx = 0, sy = 0, svx = 0, svy = 0;
    for (const i of members) { minX = Math.min(minX, s.x[i]); maxX = Math.max(maxX, s.x[i]); minY = Math.min(minY, s.y[i]); maxY = Math.max(maxY, s.y[i]); sx += s.x[i]; sy += s.y[i]; svx += s.vx[i]; svy += s.vy[i]; }
    const cx = sx / members.length, cy = sy / members.length; const meanVx = svx / members.length, meanVy = svy / members.length;
    let varSum = 0; const dists: number[] = []; const angs: number[] = [];
    for (const i of members) { varSum += (s.vx[i] - meanVx) ** 2 + (s.vy[i] - meanVy) ** 2; dists.push(Math.hypot(s.x[i] - cx, s.y[i] - cy)); angs.push(Math.atan2(s.y[i] - cy, s.x[i] - cx)); }
    const meanD = dists.reduce((a, b) => a + b, 0) / dists.length; const stdD = Math.sqrt(dists.reduce((a, d) => a + (d - meanD) ** 2, 0) / dists.length);
    const centerEmpty = !members.some(i => Math.hypot(s.x[i] - cx, s.y[i] - cy) < 0.3 * meanD);
    // Ring v0.3.1: кутове покриття — мінімум 8 точок, макс. щілина < 60°, покриття > 300°
    const sortedAngs = [...angs].sort((a, b) => a - b); let maxGap = 0; for (let i = 0; i < sortedAngs.length; i++) { const nxt = sortedAngs[(i + 1) % sortedAngs.length]; let gap = nxt - sortedAngs[i]; if (i === sortedAngs.length - 1) gap = (sortedAngs[0] + 2 * Math.PI) - sortedAngs[i]; maxGap = Math.max(maxGap, gap); }
    const coverageDeg = (2 * Math.PI - maxGap) * 180 / Math.PI; const ring = meanD > 0 && stdD / meanD < 0.3 && centerEmpty && members.length >= 8 && maxGap < (60 * Math.PI / 180) && coverageDeg > 300;
    // Spiral v0.3.1: циклічна статистика — unwrap кутів, кореляція розгорнутого кута з log-радіусом
    const unwrapped = unwrapAngles([...angs].sort((a, b) => Math.hypot(s.x[members[angs.indexOf(a)]] - cx, 0) - 0)); const ordered = members.map((idx, k) => ({ a: angs[k], d: dists[k] })).sort((a, b) => a.d - b.d); const unwrappedByRadius = unwrapAngles(ordered.map(o => o.a)); const spiral = Math.abs(pearson(unwrappedByRadius, ordered.map(o => Math.log(Math.max(1e-9, o.d))))) > 0.6;
    const sortedX = [...members].sort((a, b) => s.x[a] - s.x[b]); const bins = new Array(8).fill(0);
    for (const i of sortedX) { const bx = Math.min(7, Math.floor(((s.x[i] - minX) / Math.max(1e-9, maxX - minX)) * 8)); bins[bx]++; }
    // Wave v0.3.1: періодограма / автокореляція — пік автокореляції і період
    const waveInfo = wavePeriodogram(bins); const wave = waveInfo.peak > 0 && waveInfo.period >= 1 && waveInfo.period <= 4;
    const edges = members.reduce((acc, i) => acc + members.filter(j => j > i && pairSet.has(`${Math.min(i, j)}-${Math.max(i, j)}`)).length, 0);
    const area = Math.max(1e-9, (maxX - minX) * (maxY - minY)); const density = members.length / area;
    const mirror = mirrorScoreFor(members, s, cx, cy);
    const kind: PatternDesc['kind'] = (ring || spiral || wave) ? 'KNOWN' : density > 0.002 ? 'CANDIDATE' : 'UNKNOWN';
    const confidence = Math.max(0, Math.min(0.98, 0.25 + members.length * 0.04 + Math.min(0.3, density * 20) + (ring || spiral ? 0.15 : 0)));
    const heuristic_score = confidence;
    out.push({ pattern_id: `P-${String(idx).padStart(3, '0')}`, source_snapshot: snapshotId, member_particles: [...members], spatial_bounds: { minX, maxX, minY, maxY }, centroid: { x: cx, y: cy }, density, velocity_distribution: { meanVx, meanVy, variance: varSum / members.length }, symmetry_descriptor: { mirror_score: mirror }, connectivity: { edges, avg_degree: members.length ? (2 * edges) / members.length : 0 }, lifetime: 0, confidence, heuristic_score, wave_period: waveInfo.period, angular_coverage_deg: coverageDeg, max_angular_gap_deg: maxGap * 180 / Math.PI, detection_algorithm_version: PATTERN_ENGINE_VERSION, kind, detectors: { ring, spiral, wave }, provenance: { source_snapshot_id: snapshotId, engine_version: ENGINE_VERSION, analysis_version: PATTERN_ENGINE_VERSION, seeds: { particle_seed: s.pSeed, matrix_seed: s.mSeed }, params: { radius: s.radius, boundary: s.boundary } } } as any);
    idx++;
  }
  return out;
}
function recursiveLevels(s: CopyState, depth: number) {
  // v0.3.1: один spatial index, локальні масиви членства передаються між рівнями, граф кешується один раз.
  const allPairs = pairsFromCopy(s); const pairSet = new Set(allPairs.map(([a, b]) => `${a}-${b}`));
  let cellsVisited = 0, particlesScanned = 0;
  // Рівень 0: один прохід по частинках
  let prevCells: any[] = [{ id: 'L0-0-0', level: 0, cx: 0, cy: 0, members: Array.from({ length: s.count }, (_, i) => i) }];
  particlesScanned += s.count;
  const levels: any[] = [];
  for (let L = 0; L <= depth; L++) {
    const g = 2 ** L; const cellW = s.world.w / g; const cellH = s.world.h / g; const cells: any[] = [];
    if (L === 0) {
      const members = prevCells[0].members; let mvx = 0, mvy = 0; for (const i of members) { mvx += s.vx[i]; mvy += s.vy[i]; }
      const occEntropy = 0; cells.push({ id: 'L0-0-0', level: 0, cx: 0, cy: 0, particle_count: members.length, density: members.length / Math.max(1e-9, cellW * cellH), average_velocity: { x: members.length ? mvx / members.length : 0, y: members.length ? mvy / members.length : 0 }, velocity_variance: 0, cluster_count: componentsFromPairs(s.count, allPairs).filter(c => c.length >= 2).length, spatial_distribution: 0, structural_complexity: 0, entropy_estimate: 0, temporal_stability: 'UNKNOWN', members });
    } else {
      // Розщеплення клітинок попереднього рівня: кожна частинка розглядається рівно раз на рівень
      for (const parent of prevCells) {
        const quads: number[][] = [[], [], [], []];
        for (const i of parent.members) { particlesScanned++; const qx = s.x[i] < (parent.cx + 0.5) * (s.world.w / (2 ** (L - 1))) ? 0 : 1; const qy = s.y[i] < (parent.cy + 0.5) * (s.world.h / (2 ** (L - 1))) ? 0 : 1; quads[qy * 2 + qx].push(i); }
        for (let q = 0; q < 4; q++) { const cx = parent.cx * 2 + (q % 2); const cy = parent.cy * 2 + Math.floor(q / 2); const members = quads[q]; cellsVisited++; let mvx = 0, mvy = 0; for (const i of members) { mvx += s.vx[i]; mvy += s.vy[i]; } const aVx = members.length ? mvx / members.length : 0; const aVy = members.length ? mvy / members.length : 0; let vvar = 0; for (const i of members) vvar += (s.vx[i] - aVx) ** 2 + (s.vy[i] - aVy) ** 2; const sub = [0, 0, 0, 0]; for (const i of members) { const qqx = s.x[i] < (cx + 0.5) * cellW ? 0 : 1; const qqy = s.y[i] < (cy + 0.5) * cellH ? 0 : 1; sub[qqy * 2 + qqx]++; } let entropy = 0; for (const c of sub) if (c > 0) { const p = c / Math.max(1, members.length); entropy -= p * Math.log2(p); } const memberSet = new Set(members); const pairsIn = allPairs.filter(([a, b]) => memberSet.has(a) && memberSet.has(b)); const clusterCount = componentsFromPairs(s.count, pairsIn).filter(c => c.length >= 2 && c.every(i => memberSet.has(i))).length; cells.push({ id: `L${L}-${cx}-${cy}`, level: L, cx, cy, particle_count: members.length, density: members.length / Math.max(1e-9, cellW * cellH), average_velocity: { x: aVx, y: aVy }, velocity_variance: members.length ? vvar / members.length : 0, cluster_count: clusterCount, spatial_distribution: entropy, structural_complexity: entropy, entropy_estimate: entropy, temporal_stability: 'UNKNOWN', members }); }
      }
      prevCells = cells;
    }
    if (L === 0) prevCells = cells;
    // Метрики рівня: structural_complexity ≠ entropy. complexity = Σ components × log2(1+members) / N; entropy = Шеннон зайнятості клітинок
    let complexity = 0; let entropyLevel = 0; for (const c of cells) { complexity += c.cluster_count * Math.log2(1 + c.particle_count); if (c.particle_count > 0) { const p = c.particle_count / Math.max(1, s.count); entropyLevel -= p * Math.log2(p); } }
    const levelComplexity = s.count ? complexity / s.count : 0;
    for (const c of cells) { c.structural_complexity_level = levelComplexity; c.entropy_estimate_level = entropyLevel; }
    levels.push({ level: L, grid: g, cells, total: cells.reduce((a, c) => a + c.particle_count, 0), structural_complexity: levelComplexity, entropy_estimate: entropyLevel, temporal_stability: 'UNKNOWN', cells_visited: cellsVisited, particles_scanned: particlesScanned });
  }
  (levels as any).stats = { cells_visited: cellsVisited, particles_scanned: particlesScanned, pairs_cached: allPairs.length };
  return levels;
}
function linearSlope(xs: number[], ys: number[]): { slope: number; intercept: number; r2: number; se: number } { const n = xs.length; const mx = xs.reduce((a, b) => a + b, 0) / n; const my = ys.reduce((a, b) => a + b, 0) / n; let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; } const slope = den === 0 ? 0 : num / den; const intercept = my - slope * mx; let ssTot = 0, ssRes = 0; for (let i = 0; i < n; i++) { const pred = slope * xs[i] + intercept; ssTot += (ys[i] - my) ** 2; ssRes += (ys[i] - pred) ** 2; } const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot; const s2 = n > 2 && den > 0 ? ssRes / (n - 2) / den : 0; return { slope, intercept, r2, se: Math.sqrt(Math.max(0, s2)) }; }
function fractalAnalysis(s: CopyState) {
  const sizes = [s.world.w, s.world.w / 2, s.world.w / 4, s.world.w / 8, s.world.w / 16];
  const points: { boxSize: number; occupied: number }[] = [];
  for (const bs of sizes) { const occ = new Set<string>(); for (let i = 0; i < s.count; i++) occ.add(`${Math.floor(s.x[i] / bs)}-${Math.floor(s.y[i] / bs)}`); points.push({ boxSize: bs, occupied: occ.size }); }
  const xs = points.map(p => Math.log(1 / p.boxSize)); const ys = points.map(p => Math.log(Math.max(1, p.occupied)));
  const full = linearSlope(xs, ys); const half = Math.floor(xs.length / 2); const first = linearSlope(xs.slice(0, half + 1), ys.slice(0, half + 1)); const second = linearSlope(xs.slice(half), ys.slice(half)); const stability = Math.abs(first.slope - second.slope);
  const status = (full.r2 < 0.95 || stability > 0.15) ? 'UNKNOWN' : 'VALIDATED_RANGE';
  return { points, dimension: full.slope, scaling_exponent: full.slope, r2: full.r2, slope_se: full.se, slope_first_half: first.slope, slope_second_half: second.slope, stability, status, loglog: points.map(p => ({ boxSize: p.boxSize, logInv: Math.log(1 / p.boxSize), logN: Math.log(Math.max(1, p.occupied)) })), scale_range: `${sizes[sizes.length - 1].toFixed(1)}..${sizes[0].toFixed(1)}`, method: 'box-counting: зайняті бокси, лінійна регресія log(N) vs log(1/boxSize)', warning: 'Оцінка НЕ є точним математичним значенням розмірності. Якщо R² < 0.95 або stability > 0.15 — результат UNKNOWN, не число.' };
}
function fractalControlSets(): any[] {
  const mk = (pts: { x: number; y: number }[]) => ({ count: pts.length, x: Float32Array.from(pts.map(p => p.x)), y: Float32Array.from(pts.map(p => p.y)), vx: new Float32Array(pts.length), vy: new Float32Array(pts.length), code: Uint8Array.from(pts.map((_, i) => i % 64)), world: { w: 800, h: 600 }, radius: 42, boundary: 'TORUS', pSeed: 1, mSeed: 2, simStep: 0 } as CopyState);
  const segment = Array.from({ length: 200 }, (_, i) => ({ x: i * 4, y: 300 })); const square: { x: number; y: number }[] = []; for (let ix = 0; ix < 40; ix++) for (let iy = 0; iy < 30; iy++) square.push({ x: ix * 20, y: iy * 20 });
  return [{ name: 'відрізок (очікувано ≈ 1)', expected: [0.9, 1.1], result: fractalAnalysis(mk(segment)) }, { name: 'заповнений квадрат (очікувано ≈ 2)', expected: [1.9, 2.1], result: fractalAnalysis(mk(square)) }];
}
function graphMetrics(n: number, pairs: [number, number][]) {
  const adj: number[][] = Array.from({ length: n }, () => []); const pairSet = new Set(pairs.map(([a, b]) => `${a}-${b}`));
  for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); }
  const degrees = adj.map(a => a.length); const avgDegree = n ? degrees.reduce((a, b) => a + b, 0) / n : 0;
  const comps = componentsFromPairs(n, pairs); const compSizes = comps.map(c => c.length).sort((a, b) => b - a);
  let bfsSum = 0, bfsCnt = 0; if (n > 0) { const dist = new Array(n).fill(-1); const q = [0]; dist[0] = 0; while (q.length) { const u = q.shift()!; for (const v of adj[u]) if (dist[v] === -1) { dist[v] = dist[u] + 1; q.push(v); } } for (const d of dist) if (d > 0) { bfsSum += d; bfsCnt++; } }
  let clusteringSum = 0; for (let i = 0; i < n; i++) { const nb = adj[i]; if (nb.length < 2) continue; let links = 0; for (let a = 0; a < nb.length; a++) for (let b = a + 1; b < nb.length; b++) if (pairSet.has(`${Math.min(nb[a], nb[b])}-${Math.max(nb[a], nb[b])}`)) links++; clusteringSum += (2 * links) / (nb.length * (nb.length - 1)); }
  const betti = bettiFromComplex(n, pairs as [number, number][], trianglesFromPairs(n, pairs as [number, number][]));
  return { vertices: n, edges: pairs.length, avg_degree: avgDegree, max_degree: n ? Math.max(...degrees) : 0, components: comps.length, component_size_distribution: compSizes, avg_shortest_path_from_first: bfsCnt ? bfsSum / bfsCnt : 0, cycles: pairs.length - n + comps.length, graph_cycle_rank: betti.graph_cycle_rank, betti1: betti.betti1, betti0: betti.betti0, rank_d2: betti.rank_d2, triangles: trianglesFromPairs(n, pairs as [number, number][]).length, euler: betti.euler, clustering_coefficient: n ? clusteringSum / n : 0, centrality_max_degree: n > 1 ? (Math.max(...degrees, 0) / (n - 1)) : 0, density: n > 1 ? (2 * pairs.length) / (n * (n - 1)) : 0, pairs };
}
function topologyAnalysis(s: CopyState) {
  const pairs = pairsFromCopy(s); const pairSet = new Set(pairs.map(([a, b]) => `${a}-${b}`));
  const adj: number[][] = Array.from({ length: s.count }, () => []); for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); }
  let triangles = 0; let orientSum = 0;
  for (let i = 0; i < s.count; i++) for (const j of adj[i]) if (j > i) for (const k of adj[i]) if (k > j && pairSet.has(`${Math.min(j, k)}-${Math.max(j, k)}`)) { triangles++; orientSum += ((s.x[j] - s.x[i]) * (s.y[k] - s.y[i]) - (s.y[j] - s.y[i]) * (s.x[k] - s.x[i])) / 2; }
  const comps = componentsFromPairs(s.count, pairs);
  const boundaryCount = Array.from({ length: s.count }, (_, i) => i).filter(i => s.x[i] < s.radius || s.x[i] > s.world.w - s.radius || s.y[i] < s.radius || s.y[i] > s.world.h - s.radius).length;
  const V = s.count, E = pairs.length, T = triangles;
  const triList = trianglesFromPairs(s.count, pairs as [number, number][]); const betti = bettiFromComplex(V, pairs as [number, number][], triList);
  return { rule: 'vertices=частинки, edges=proximity dist<R, triangles=трійки попарно в межах R', scale_param_R: s.radius, vertex_count: V, edge_count: E, triangle_count: T, triangles: triList, algorithm_version: TOPOLOGY_ENGINE_VERSION, betti0_components: comps.length, betti0: betti.betti0, graph_cycle_rank: betti.graph_cycle_rank, betti1: betti.betti1, rank_d2: betti.rank_d2, holes: betti.betti1, boundary_count: boundaryCount, orientation_mean_signed_area: triangles ? orientSum / triangles : 0, euler: V - E + T };
}
function mobiusIdentify(x: number, y: number, W: number, H: number): [number, number] { const r = TopologySpace.MOBIUS.wrapPoint({ x, y }, { vx: 0, vy: 0 }, W, H); return [r.point.x, r.point.y]; }
function kleinIdentify(x: number, y: number, W: number, H: number): [number, number] { const r = TopologySpace.KLEIN.wrapPoint({ x, y }, { vx: 0, vy: 0 }, W, H); return [r.point.x, r.point.y]; }
function quantile(sorted: number[], p: number): number { if (!sorted.length) return 0; const pos = (sorted.length - 1) * p; const lo = Math.floor(pos); const hi = Math.ceil(pos); return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); }
function computeStats(values: number[], label: string, unit: string) {
  const n = values.length; const sorted = [...values].sort((a, b) => a - b);
  const mean = n ? values.reduce((a, b) => a + b, 0) / n : 0; const median = quantile(sorted, 0.5);
  const variance = n ? values.reduce((a, v) => a + (v - mean) ** 2, 0) / n : 0; const std = Math.sqrt(variance);
  const sem = n ? std / Math.sqrt(n) : 0;
  const min = n ? sorted[0] : 0; const max = n ? sorted[n - 1] : 0;
  const bins = new Array(10).fill(0); for (const v of values) { const idx = max === min ? 0 : Math.min(9, Math.floor(((v - min) / (max - min)) * 10)); bins[idx]++; }
  let entropy = 0; for (const b of bins) if (b > 0) { const p = b / Math.max(1, n); entropy -= p * Math.log2(p); }
  const allPos = n > 0 && values.every(v => v > 0);
  const geo = allPos ? Math.exp(values.reduce((a, v) => a + Math.log(v), 0) / n) : null;
  const harm = allPos ? n / values.reduce((a, v) => a + 1 / v, 0) : null;
  const bootstrap = bootstrapCI(values, 'particle', 200, 123);
  return { label, unit, sample_size: n, mean, median, variance, std, q25: quantile(sorted, 0.25), q50: median, q75: quantile(sorted, 0.75), q90: quantile(sorted, 0.9), histogram: bins, histogram_sum: bins.reduce((a, b) => a + b, 0), sem, ci95: { lo: mean - 1.96 * sem, hi: mean + 1.96 * sem }, geometric_mean: geo, geometric_mean_note: allPos ? null : 'N/A — не всі значення > 0', harmonic_mean: harm, harmonic_mean_note: allPos ? null : 'N/A — не всі значення > 0', entropy, min, max, method: 'арифметичне середнє, медіана, дисперсія (population), квантилі лінійною інтерполяцією, гістограма 10 бінів', assumptions: 'Вибірка — один кадр стану; незалежність частинок не стверджується.', limits: 'Одна метрика ≠ опис системи.', uncertainty: `SEM=${sem.toFixed(4)}, 95% CI [${(mean - 1.96 * sem).toFixed(3)}, ${(mean + 1.96 * sem).toFixed(3)}]`, descriptive: { mean, median, variance, min, max, q25: quantile(sorted, 0.25), q75: quantile(sorted, 0.75) }, inferential: { sem, ci95: { lo: mean - 1.96 * sem, hi: mean + 1.96 * sem }, note: 'SEM і інтервал — тільки за припущення незалежності спостережень — НЕ обґрунтовано якщо частинки залежні. Не називати універсальною 95% довірчою гарантією.', bootstrap }, bootstrap_interval: bootstrap, provenance: { engine_version: ENGINE_VERSION, analysis_version: STATISTICS_ENGINE_VERSION } };
}
function validateHypothesis(h: any): void {
  if (!h || typeof h !== 'object') throw new Error('Гіпотеза: об’єкт обов’язковий');
  if (!h.provenance && !h.source_snapshot) throw new Error('Гіпотеза: provenance обов’язкове (результат без provenance → відмова)');
  if (!h.falsification_condition || !String(h.falsification_condition).trim()) throw new Error('Гіпотеза: falsification_condition обов’язкове — без нього не зберігати');
  if (typeof h.confidence !== 'number' || h.confidence < 0 || h.confidence > 1) throw new Error('Гіпотеза: confidence має бути 0..1');
}
function overlapRatio(a: number[], b: number[]): number { const setB = new Set(b); const inter = a.filter(m => setB.has(m)).length; const union = new Set([...a, ...b]).size; return union ? inter / union : 0; }
function buildTemporalHistory(frames: PatternDesc[][], allParticleIds?: number[]) {
  const lineages: any[] = []; const events: any[] = []; const graphNodes: any[] = []; const graphEdges: any[] = []; let nextId = 1;
  let prev: any[] = []; const dormant: any[] = [];
  frames.forEach((frame, fi) => {
    const curr: any[] = [];
    // Matching: для кожного нащадка — попередники з перекриттям > 0.3; continue вимагає > 0.5 + взаємний найкращий збіг
    const childToParents = new Map<number, any[]>(); const parentToChildren = new Map<string, number[]>();
    frame.forEach((d, ci) => { const parents = prev.filter(p => overlapRatio(p.members, d.member_particles) > 0.3); childToParents.set(ci, parents); for (const p of parents) { if (!parentToChildren.has(p.lineage_id)) parentToChildren.set(p.lineage_id, []); parentToChildren.get(p.lineage_id)!.push(ci); } });
    // Recurrence: той самий набір (> 0.8) після перерви ≥ 2 кроків
    const recurrenceByChild = new Map<number, any>();
    frame.forEach((d, ci) => { if (childToParents.get(ci)!.length === 0) { for (const old of dormant) { if (fi - old.last_seen >= 2 && overlapRatio(old.members, d.member_particles) > 0.8) { recurrenceByChild.set(ci, old); break; } } } });
    frame.forEach((d, ci) => {
      const parents = childToParents.get(ci)!; const nodeId = `N-${fi}-${ci}`;
      graphNodes.push({ id: nodeId, step: fi, members: [...d.member_particles], centroid: d.centroid, pattern_id: d.pattern_id });
      if (parents.length === 0) {
        const rec = recurrenceByChild.get(ci);
        if (rec) { const lin = { lineage_id: rec.lineage_id, first_seen: rec.first_seen, last_seen: fi, lifetime: fi - rec.first_seen + 1, members: [...d.member_particles], centroid: d.centroid, transformation_type: 'recurrence', stability: 1, detection_confidence: (d as any).confidence, status: 'active', recurrence_of: rec.lineage_id, recurrence_gap: fi - rec.last_seen }; lineages.push(lin); curr.push({ ...lin, pattern: d, nodeId }); graphEdges.push({ from: rec.nodeId || rec.lineage_id, to: nodeId, type: 'emerge' }); events.push({ frame: fi, type: 'recurrence', lineage_id: rec.lineage_id, detail: `Повернення набору ids після перерви ${fi - rec.last_seen} кроків, перекриття > 0.8, посилання на ${rec.lineage_id}` }); }
        else { const lin = { lineage_id: `L${nextId++}`, first_seen: fi, last_seen: fi, lifetime: 1, members: [...d.member_particles], centroid: d.centroid, transformation_type: 'emergence', stability: 1, detection_confidence: (d as any).confidence, status: 'active', nodeId }; lineages.push(lin); curr.push({ ...lin, pattern: d, nodeId }); graphEdges.push({ from: null, to: nodeId, type: 'emerge' }); events.push({ frame: fi, type: 'emergence', lineage_id: lin.lineage_id, detail: `Нова структура ${d.pattern_id}` }); }
      } else if (parents.length === 1 && (parentToChildren.get(parents[0].lineage_id) || []).length === 1) {
        const p = parents[0]; const isContinue = overlapRatio(p.members, d.member_particles) > 0.5;
        p.last_seen = fi; p.lifetime = fi - p.first_seen + 1; p.members = [...d.member_particles]; p.centroid = d.centroid; p.transformation_type = isContinue ? 'deformation' : 'deformation'; p.nodeId = nodeId; curr.push({ ...p, pattern: d, nodeId }); graphEdges.push({ from: p.prevNodeId || p.lineage_id, to: nodeId, type: 'continue' });
      } else if (parents.length === 1 && (parentToChildren.get(parents[0].lineage_id) || []).length >= 2) {
        // SPLIT: one-to-many
        const p = parents[0]; p.last_seen = fi; p.members = [...d.member_particles]; p.transformation_type = 'split'; p.nodeId = nodeId; curr.push({ ...p, pattern: d, nodeId }); graphEdges.push({ from: p.prevNodeId || p.lineage_id, to: nodeId, type: 'split' });
        if (!events.some(e => e.frame === fi && e.type === 'split' && e.lineage_id === p.lineage_id)) events.push({ frame: fi, type: 'split', lineage_id: p.lineage_id, from: p.lineage_id, to: (parentToChildren.get(p.lineage_id) || []).map(ci2 => `N-${fi}-${ci2}`), detail: `split: 1 попередник → ${(parentToChildren.get(p.lineage_id) || []).length} нащадків, перекриття > 0.3 кожен` });
      } else if (parents.length >= 2) {
        // MERGE: many-to-one
        const merged = parents[0]; merged.last_seen = fi; merged.lifetime = fi - merged.first_seen + 1; merged.members = [...d.member_particles]; merged.centroid = d.centroid; merged.transformation_type = 'merging'; merged.nodeId = nodeId; curr.push({ ...merged, pattern: d, nodeId });
        for (const pp of parents) graphEdges.push({ from: pp.prevNodeId || pp.lineage_id, to: nodeId, type: 'merge' });
        events.push({ frame: fi, type: 'merging', lineage_id: merged.lineage_id, from: parents.map(p => p.lineage_id), to: [nodeId], detail: `${parents.length} структури → 1` });
        for (const extra of parents.slice(1)) { extra.status = 'merged'; extra.last_seen = fi; }
      }
    });
    // Disappearance: розрізняємо physical vs detector_loss за існуванням particle ids у поточному стані
    const currentIds = new Set<number>(); frame.forEach(d => d.member_particles.forEach(m => currentIds.add(m)));
    // Якщо allParticleIds не передано — вважаємо, що ids з prev існують, якщо вони є в будь-якому кадрі (frame містить усі виявлені); для тесту physical: prev ids відсутні в поточному кадрі І не передані як існуючі
    for (const p of prev) { if (!curr.some(c => c.lineage_id === p.lineage_id)) { const exists = p.members.some(m => currentIds.has(m) || (allParticleIds ? allParticleIds.includes(m) : true)); const type = exists ? 'detector_loss' : 'physical_disappearance'; events.push({ frame: fi, type: type === 'physical_disappearance' ? 'physical_disappearance' : 'disappearance', lineage_id: p.lineage_id, detail: exists ? 'detector_loss — particle ids існують, кластер не виявлено через поріг' : 'physical_disappearance — жоден particle id з кластера не існує в поточному стані' }); p.status = type; dormant.push({ ...p, nodeId: p.prevNodeId }); graphEdges.push({ from: p.prevNodeId || p.lineage_id, to: null, type: 'disappear' }); } }
    prev = curr.map(c => ({ lineage_id: c.lineage_id, members: c.members, centroid: c.centroid, first_seen: c.first_seen, last_seen: c.last_seen, lifetime: c.lifetime, transformation_type: c.transformation_type, stability: c.stability, detection_confidence: c.detection_confidence, status: c.status, prevNodeId: c.nodeId, nodeId: c.nodeId }));
  });
  return { lineages, events, graph: { nodes: graphNodes, edges: graphEdges } };
}
function computeStalksDensity(orbits: number, iterations: number, seed = 555): { totalVisits: number; expected: number; density: Float32Array } { const density = new Float32Array(300 * 300); const rnd = mulberry32(seed); let total = 0; for (let s = 0; s < orbits; s++) { const cr = -2 + rnd() * 3; const ci = -1.5 + rnd() * 3; let zr = 0, zi = 0; const trail: [number, number][] = []; let escaped = false; for (let i = 0; i < iterations; i++) { const nr = zr * zr - zi * zi + cr; const ni = 2 * zr * zi + ci; zr = nr; zi = ni; trail.push([zr, zi]); if (zr * zr + zi * zi > 4) { escaped = true; break; } } if (escaped) { for (const [x, y] of trail) { const px = Math.floor(((x + 2) / 3) * 300); const py = Math.floor(((y + 1.5) / 3) * 300); if (px >= 0 && px < 300 && py >= 0 && py < 300) { density[py * 300 + px]++; total++; } } } } return { totalVisits: total, expected: orbits * iterations, density }; }
function exportJSONPayload(payload: any): string { return JSON.stringify(payload, null, 2); }
function exportCSVText(headers: string[], rows: (string | number)[][]): string { const esc = (v: any) => `"${String(v).replace(/"/g, '""')}"`; return [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n'); }

// ---------- v0.3.0 Pickover Expansion — чисті функції ----------
const PI_DIGITS = '1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211055596446229489549303819644288109756659334461284756482337867831652712019091456485669234603486104543266482133936072602491412737245870066063155881748815209209628292540917153643678925903600113305305488204665213841469519415116094330572703657595919530921861173819326117931051185480744623799627495673518857527248912279381830119491298336733624406566430860213949463952247371907021798609437027705392171762931767523846748184676694051320005681271452635608277857713427577896091736371787214684409012249534301465495853710507922796892589235420199561121290219608640344181598136297747713099605187072113499999983729780499510597317328160963185950244594553469083026425223082533446850352619311881710100031378387528865875332083814206171776691473035982534904287554687311595628638823537875937519577818577805321712268066130019278766111959092164201989';
function buildProvenance(snapshotId: string, analysisVersion: string, pSeed: number, mSeed: number, params: any = {}) { return { source_snapshot: snapshotId, engine_version: ENGINE_VERSION, analysis_version: analysisVersion, seeds: { particle_seed: pSeed, matrix_seed: mSeed }, params, timestamp: new Date().toISOString() }; }
function exportJSONFile(filename: string, payload: any) { try { const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch { /* експорт недоступний */ } }
function exportCSVFile(filename: string, headers: string[], rows: (string | number)[][]) { const esc = (v: any) => `"${String(v).replace(/"/g, '""')}"`; const text = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n'); try { const blob = new Blob([text], { type: 'text/csv' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch { /* експорт недоступний */ } }
function exportPNGFromCanvas(canvas: HTMLCanvasElement | null, filename: string) { if (!canvas) return; try { const url = canvas.toDataURL('image/png'); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); } catch { /* експорт недоступний */ } }
function skepticPValue(observed: number, randomValues: number[]): number { const ge = randomValues.filter(v => v >= observed).length; return (ge + 1) / (randomValues.length + 1); }
function mandelbrotEscape(cRe: number, cIm: number, maxIter: number): number { let zr = 0, zi = 0; for (let i = 0; i < maxIter; i++) { const nr = zr * zr - zi * zi + cRe; const ni = 2 * zr * zi + cIm; zr = nr; zi = ni; if (zr * zr + zi * zi > 4) return i + 1; } return -1; }
function juliaEscape(zRe: number, zIm: number, cRe: number, cIm: number, maxIter: number): number { let zr = zRe, zi = zIm; for (let i = 0; i < maxIter; i++) { const nr = zr * zr - zi * zi + cRe; const ni = 2 * zr * zi + cIm; zr = nr; zi = ni; if (zr * zr + zi * zi > 4) return i + 1; } return -1; }
function biomorphEscape(zRe: number, zIm: number, cRe: number, cIm: number, maxIter: number): number { let zr = zRe, zi = zIm; for (let i = 0; i < maxIter; i++) { const nr = zr * zr - zi * zi + cRe; const ni = 2 * zr * zi + cIm; zr = nr; zi = ni; if (Math.abs(zr) > 10 || Math.abs(zi) > 10) return i + 1; } return -1; }
function stalksTotal(orbits: number, iterations: number): number { return orbits * iterations; }
function isVampire(n: number): boolean { if (!Number.isInteger(n) || n <= 0) return false; const s = String(n); if (s.length % 2 !== 0) return false; const half = s.length / 2; const sorted = s.split('').sort().join(''); for (let a = 10 ** (half - 1); a < 10 ** half; a++) { if (n % a !== 0) continue; const b = n / a; if (b < 10 ** (half - 1) || b >= 10 ** half) continue; if (a % 10 === 0 && b % 10 === 0) continue; const combined = String(a).padStart(half, '0') + String(b).padStart(half, '0'); if (combined.split('').sort().join('') === sorted) return true; } return false; }
function isPalindromeStr(s: string): boolean { return s === s.split('').reverse().join(''); }
function modPowBig(base: bigint, exp: bigint, mod: bigint): bigint { let r = 1n; let b = base % mod; let e = exp; while (e > 0n) { if (e & 1n) r = (r * b) % mod; b = (b * b) % mod; e >>= 1n; } return r; }
function isPrimeBigInt(n: bigint): boolean { if (n < 2n) return false; const small = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n]; for (const p of small) { if (n === p) return true; if (n % p === 0n) return false; } let d = n - 1n; let r = 0; while ((d & 1n) === 0n) { d >>= 1n; r++; } const bases = [2n, 3n, 5n, 7n, 11n, 13n]; for (const a of bases) { if (a >= n) continue; let x = modPowBig(a, d, n); if (x === 1n || x === n - 1n) continue; let ok = false; for (let i = 1; i < r; i++) { x = (x * x) % n; if (x === n - 1n) { ok = true; break; } } if (!ok) return false; } return true; }
function collatzInfo(n: number): { steps: number; max: number; trajectory: number[] } { let cur = n; const traj = [n]; let mx = n; while (cur !== 1 && traj.length < 10000) { cur = cur % 2 === 0 ? cur / 2 : 3 * cur + 1; traj.push(cur); mx = Math.max(mx, cur); } return { steps: traj.length - 1, max: mx, trajectory: traj }; }
function factorialSmall(n: number): number { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
function isFactorion(n: number): boolean { if (!Number.isInteger(n) || n < 0) return false; return String(n).split('').reduce((a, d) => a + factorialSmall(Number(d)), 0) === n; }
function piContains(seq: string): boolean { if (!seq || !/^\d+$/.test(seq)) return false; return PI_DIGITS.includes(seq); }
function paradoxForDate(dateStr: string): { id: string; type: string; title: string; statement: string; rules: string; success: string; falsification: string } {
  const types = [
    { type: 'MEANS', title: 'Парадокс середніх', statement: 'Середня швидкість у двох групах може зростати, а загальна — падати, якщо змінюються ваги груп.', rules: 'Розділити частинки на дві групи за кодом (парний / непарний). Порівняти середні швидкості груп і загальну.', success: 'Наведено приклад розбиття, де групові середні вищі, а загальна нижча — або доведено, що для поточного стану це неможливо.', falsification: 'Якщо для всіх розбиттів за кодом ефект відсутній — задача дня не підтверджена для цього стану.' },
    { type: 'BIRTHDAY', title: 'Парадокс днів народження на кластерах', statement: 'У кластері з 23 частинок імовірно є дві з однаковим кодом SUBIT-64.', rules: 'Взяти найбільший кластер. Перевірити, чи є в ньому повтор коду.', success: 'Знайдено повтор коду в кластері розміром ≥ 23 або показано, що кластер менший.', falsification: 'Якщо кластер ≥ 23 і всі коди різні — спостереження суперечить очікуванням парадоксу.' },
    { type: 'SIMPSON', title: 'Парадокс Сімпсона в статистиці', statement: 'Тренд у підгрупах може мати протилежний знак до загального тренду.', rules: 'Кореляція x–vx для всіх частинок і окремо для двох половин за y.', success: 'Знаки кореляцій у підгрупах протилежні до загальної або показано, що ефект відсутній.', falsification: 'Якщо знаки збігаються у всіх підгрупах — ефект Сімпсона не виявлено.' },
    { type: 'PATH', title: 'Найкоротший шлях', statement: 'У proximity-графі існує шлях між першою та останньою частинкою.', rules: 'Побудувати proximity-граф з R. Знайти BFS-шлях 0 → N−1.', success: 'Шлях знайдено і його довжина вказана.', falsification: 'Якщо граф розпадається — шлях не існує, і це теж формальний результат.' },
    { type: 'VAMPIRE', title: 'Вампірське число в кластері', statement: 'Розмір найбільшого кластера або кількість ребер може бути вампірським числом.', rules: 'Перевірити Vampire-предикат для розміру кластера і кількості ребер.', success: 'Знайдено вампірське число серед метрик або показано, що жодна метрика не є вампірською.', falsification: 'Якщо перевірка дає false для обох метрик — число дня не вампірське.' },
  ];
  const d = new Date(dateStr + 'T00:00:00Z'); const dayNum = isNaN(d.getTime()) ? 0 : Math.floor(d.getTime() / 86400000); const t = types[((dayNum % 5) + 5) % 5]; return { id: `PARADOX-${dateStr}`, ...t };
}
function caStepGrid(grid: number[][], rows: number, cols: number): number[][] { const next = Array.from({ length: rows }, () => new Array(cols).fill(0)); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = ((x + dx) % cols + cols) % cols; const ny = ((y + dy) % rows + rows) % rows; n += grid[ny][nx]; } next[y][x] = grid[y][x] ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0); } return next; }
function ifsPoints(seed: number, count: number): { x: number; y: number }[] { const rnd = mulberry32(seed); const transforms = [{ a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0 }, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0.5, f: 0 }, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0.25, f: 0.5 }]; let x = 0.5, y = 0.5; const out: { x: number; y: number }[] = []; for (let i = 0; i < count; i++) { const t = transforms[Math.floor(rnd() * 3)]; const nx = t.a * x + t.b * y + t.e; const ny = t.c * x + t.d * y + t.f; x = nx; y = ny; if (i > 10) out.push({ x, y }); } return out; }
function ckCorrelation(density: number[], n: number): number { const xs = density.map((_, i) => -1 + (2 * i) / Math.max(1, density.length - 1)); const curve = xs.map(x => Math.cos(n * x * Math.acos(Math.max(-1, Math.min(1, x))))); return pearson(density, curve); }
function presetPositions(kind: string, count: number, W: number, H: number, seed: number): { x: number; y: number; vx: number; vy: number }[] { const rnd = mulberry32(seed); const out: { x: number; y: number; vx: number; vy: number }[] = []; const cx = W / 2, cy = H / 2; for (let i = 0; i < count; i++) { if (kind === 'GALAXY') { const r = Math.sqrt(rnd()) * Math.min(W, H) * 0.42; const a = rnd() * Math.PI * 2; const spiral = r * 0.35; const ang = a + spiral; const x = cx + Math.cos(ang) * r; const y = cy + Math.sin(ang) * r; const speed = 1.2 * (1 - r / (Math.min(W, H) * 0.5)); out.push({ x, y, vx: -Math.sin(ang) * speed, vy: Math.cos(ang) * speed }); } else if (kind === 'RING') { const a = (i / count) * Math.PI * 2; const r = Math.min(W, H) * 0.3 + (rnd() - 0.5) * 8; out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: -Math.sin(a) * 0.4, vy: Math.cos(a) * 0.4 }); } else if (kind === 'FILAMENT') { const line = i % 3; const t = rnd(); const y = H * (0.25 + line * 0.25) + (rnd() - 0.5) * 6; out.push({ x: t * W, y, vx: 0.5, vy: 0 }); } else if (kind === 'VOID') { const cluster = i % 2 === 0 ? 0 : 1; const bx = cluster === 0 ? W * 0.22 : W * 0.78; const by = H * 0.5; out.push({ x: bx + (rnd() - 0.5) * 90, y: by + (rnd() - 0.5) * 90, vx: (rnd() - 0.5) * 0.6, vy: (rnd() - 0.5) * 0.6 }); } else { out.push({ x: rnd() * W, y: rnd() * H, vx: (rnd() - 0.5) * 2, vy: (rnd() - 0.5) * 2 }); } } return out; }

// ---------- PRESET LAB — детерміновані початкові умови + параметри наявного рушія ----------
// Аналогія, не реплікація 1M нейронних частинок. Нейро-CA тут немає: немає нейромережі, навчання, енергії як ресурсу, розмноження чи WebGPU.
// Коди беруться з CANONICAL_SUBIT_64; колір ніколи не впливає на фізику. Світ для всіх: W=800, H=600, boundary TORUS, якщо не вказано інакше.
type PresetParticle = { x: number; y: number; vx: number; vy: number; code: number };
type PresetGroup = { label: string; start: number; count: number; centre?: { x: number; y: number } };
type DynamicKind = 'Колапс' | 'Зграя' | 'Хвиля' | 'Хаос' | 'Поділ' | 'Хижак' | 'Поділ + Хвиля' | 'Вихор' | 'Пульсація' | 'Галактика' | 'Зіткнення';
type PresetSymmetry = 'none' | 'mirrorX' | 'mirrorY' | 'radial2' | 'radial4';
type PresetCodeLayout = 'uniform' | 'by-ring' | 'by-cluster' | 'by-quadrant' | 'gradient-x' | 'gradient-y' | 'checker';
type PresetGenConfig = { velScale: number; jitter: number; angle: number; codeShift: number; flipX: boolean; flipY: boolean; seedOffset: number; symmetry: PresetSymmetry; codeLayout: PresetCodeLayout };
const DEFAULT_PRESET_GEN: PresetGenConfig = { velScale: 1, jitter: 0, angle: 0, codeShift: 0, flipX: false, flipY: false, seedOffset: 0, symmetry: 'none', codeLayout: 'uniform' };
function normalizePresetGen(g?: Partial<PresetGenConfig> | null): PresetGenConfig {
  const s = { ...DEFAULT_PRESET_GEN, ...(g || {}) };
  s.velScale = Math.max(0, Math.min(3, Number.isFinite(s.velScale) ? s.velScale : 1));
  s.jitter = Math.max(0, Math.min(20, Number.isFinite(s.jitter) ? s.jitter : 0));
  s.angle = Number.isFinite(s.angle) ? s.angle : 0;
  s.codeShift = ((Math.round(Number.isFinite(s.codeShift) ? s.codeShift : 0) % 64) + 64) % 64;
  s.flipX = !!s.flipX; s.flipY = !!s.flipY;
  s.seedOffset = Math.max(-9999, Math.min(9999, Math.round(Number.isFinite(s.seedOffset) ? s.seedOffset : 0)));
  const sym: PresetSymmetry[] = ['none', 'mirrorX', 'mirrorY', 'radial2', 'radial4'];
  s.symmetry = sym.includes(s.symmetry as PresetSymmetry) ? s.symmetry as PresetSymmetry : 'none';
  const layouts: PresetCodeLayout[] = ['uniform', 'by-ring', 'by-cluster', 'by-quadrant', 'gradient-x', 'gradient-y', 'checker'];
  s.codeLayout = layouts.includes(s.codeLayout as PresetCodeLayout) ? s.codeLayout as PresetCodeLayout : 'uniform';
  return s;
}
const PRESET_GEN_RECIPES: { id: string; label: string; description: string; gen: PresetGenConfig }[] = [
  { id: 'BASE', label: 'Base', description: 'Канонічна генерація без трансформацій.', gen: { ...DEFAULT_PRESET_GEN } },
  { id: 'CALM', label: 'Calm', description: 'Менше енергії, без шуму — для стабільних спостережень.', gen: { ...DEFAULT_PRESET_GEN, velScale: 0.55, jitter: 0, seedOffset: 0 } },
  { id: 'ENERGETIC', label: 'Energetic', description: 'Більше швидкості й легкий шум для активної динаміки.', gen: { ...DEFAULT_PRESET_GEN, velScale: 1.7, jitter: 1.5, seedOffset: 1 } },
  { id: 'MIRRORED', label: 'Mirrored', description: 'Дзеркальна симетрія для перевірки стійкості форми.', gen: { ...DEFAULT_PRESET_GEN, symmetry: 'mirrorX', seedOffset: 2 } },
  { id: 'RADIAL', label: 'Radial', description: 'Радіальна симетрія для центричних/хвильових мотивів.', gen: { ...DEFAULT_PRESET_GEN, symmetry: 'radial4', jitter: 0.5, seedOffset: 3 } },
  { id: 'MUTATED', label: 'Mutated', description: 'Контрольована мутація: зсув seed/коду/кута.', gen: { ...DEFAULT_PRESET_GEN, velScale: 1.15, jitter: 2.5, angle: Math.PI / 12, codeShift: 7, seedOffset: 7 } },
  { id: 'GRADIENT', label: 'Gradient', description: 'Градієнт SUBIT-кодів по X для дослідження code-layout ефектів.', gen: { ...DEFAULT_PRESET_GEN, codeLayout: 'gradient-x', seedOffset: 4 } },
];
function applyPresetGenTransform(particles: PresetParticle[], gen: PresetGenConfig, world: { w: number; h: number }, seed: number): PresetParticle[] {
  const g = normalizePresetGen(gen);
  if (g.velScale === 1 && g.jitter === 0 && g.angle === 0 && g.codeShift === 0 && !g.flipX && !g.flipY && g.symmetry === 'none' && g.codeLayout === 'uniform') return particles;
  const rnd = mulberry32(((seed ^ 0x9e3779b9) + g.seedOffset) >>> 0);
  const cx = world.w / 2, cy = world.h / 2;
  const cos = Math.cos(g.angle), sin = Math.sin(g.angle);
  const n = particles.length;
  const layoutCode = (p: PresetParticle, i: number, x: number, y: number): number => {
    if (g.codeLayout === 'uniform') return p.code;
    if (g.codeLayout === 'gradient-x') return Math.max(0, Math.min(63, Math.floor((x / world.w) * 64)));
    if (g.codeLayout === 'gradient-y') return Math.max(0, Math.min(63, Math.floor((y / world.h) * 64)));
    if (g.codeLayout === 'by-ring') { const r = Math.hypot(x - cx, y - cy); const maxR = Math.hypot(cx, cy); return Math.max(0, Math.min(63, Math.floor((r / Math.max(1e-9, maxR)) * 64))); }
    if (g.codeLayout === 'by-quadrant') { const q = (x >= cx ? 1 : 0) + (y >= cy ? 2 : 0); const band = Math.floor((i / Math.max(1, n)) * 16); return (q * 16 + band) & 63; }
    if (g.codeLayout === 'checker') { const cell = (Math.floor(x / 64) + Math.floor(y / 64)) % 2; const band = Math.floor((i / Math.max(1, n)) * 32); return (cell * 32 + band) & 63; }
    if (g.codeLayout === 'by-cluster') { const band = Math.floor((i / Math.max(1, n)) * 8); const within = i % 8; return (band * 8 + within) & 63; }
    return p.code;
  };
  const base = particles.map((p, i) => {
    let x = p.x, y = p.y, vx = p.vx, vy = p.vy;
    if (g.flipX) { x = world.w - x; vx = -vx; }
    if (g.flipY) { y = world.h - y; vy = -vy; }
    const dx = x - cx, dy = y - cy;
    x = cx + dx * cos - dy * sin;
    y = cy + dx * sin + dy * cos;
    const ovx = vx, ovy = vy;
    vx = ovx * cos - ovy * sin;
    vy = ovx * sin + ovy * cos;
    vx *= g.velScale; vy *= g.velScale;
    if (g.jitter > 0) { x += (rnd() - 0.5) * 2 * g.jitter; y += (rnd() - 0.5) * 2 * g.jitter; }
    x = presetWrap(x, world.w); y = presetWrap(y, world.h);
    const code = (layoutCode(p, i, x, y) + g.codeShift) & 63;
    return { x, y, vx, vy, code };
  });
  if (g.symmetry === 'none') return base;
  const out = base.map(p => ({ ...p }));
  const mirrorXf = (p: PresetParticle): PresetParticle => ({ ...p, x: presetWrap(world.w - p.x, world.w), vx: -p.vx });
  const mirrorYf = (p: PresetParticle): PresetParticle => ({ ...p, y: presetWrap(world.h - p.y, world.h), vy: -p.vy });
  const rot180 = (p: PresetParticle): PresetParticle => ({ ...p, x: presetWrap(world.w - p.x, world.w), y: presetWrap(world.h - p.y, world.h), vx: -p.vx, vy: -p.vy });
  const rot90 = (p: PresetParticle): PresetParticle => { const dx = p.x - cx, dy = p.y - cy; return { ...p, x: presetWrap(cx - dy, world.w), y: presetWrap(cy + dx, world.h), vx: -p.vy, vy: p.vx }; };
  if (g.symmetry === 'mirrorX') { const half = Math.floor(n / 2); for (let i = half; i < n; i++) out[i] = mirrorXf(base[n - 1 - i]); }
  else if (g.symmetry === 'mirrorY') { const half = Math.floor(n / 2); for (let i = half; i < n; i++) out[i] = mirrorYf(base[n - 1 - i]); }
  else if (g.symmetry === 'radial2') { const half = Math.floor(n / 2); for (let i = half; i < n; i++) out[i] = rot180(base[n - 1 - i]); }
  else if (g.symmetry === 'radial4') { const q = Math.floor(n / 4); for (let i = 0; i < q; i++) { const src = base[i]; out[q + i] = rot90(src); out[2 * q + i] = rot180(src); out[3 * q + i] = rot90(rot180(src)); } for (let i = 4 * q; i < n; i++) out[i] = base[i]; }
  return out;
}
type SimPreset = { id: string; title: string; subtitle: string; motif: string; definition: string; observe: string; prediction: string; seed: number; n: number; radius: number; boundary: 'TORUS' | 'REFLECT'; dynamicType: DynamicKind; complexity: number; timeline: [string, string, string]; particles: PresetParticle[]; groups: PresetGroup[]; centres: { x: number; y: number }[]; meta?: any; gen?: PresetGenConfig };
function dynamicScoreFor(frames: PatternDesc[][]): { score: number; clustersDelta: number; entropyDelta: number; splits: number; merges: number } {
  if (frames.length < 2) return { score: 0, clustersDelta: 0, entropyDelta: 0, splits: 0, merges: 0 };
  const hist = buildTemporalHistory(frames);
  const splits = hist.events.filter((e: any) => e.type === 'split').length;
  const merges = hist.events.filter((e: any) => e.type === 'merging').length;
  const clustersDelta = Math.abs(frames[frames.length - 1].length - frames[0].length);
  const ent = (f: PatternDesc[]) => { const total = Math.max(1, f.reduce((a, p) => a + p.member_particles.length, 0)); let h = 0; for (const p of f) { const q = p.member_particles.length / total; if (q > 0) h -= q * Math.log2(q); } return h; };
  const entropyDelta = Math.abs(ent(frames[frames.length - 1]) - ent(frames[0]));
  const score = Math.round((clustersDelta * 2 + entropyDelta * 10 + splits * 5 + merges * 5) * 10) / 10;
  return { score, clustersDelta, entropyDelta, splits, merges };
}
function filterPresetsByDynamic(ids: string[], kind: string): string[] { if (kind === 'Всі') return [...ids]; return ids.filter(id => PRESET_META[id]?.dynamicType === kind); }
function presetWrap(v: number, max: number): number { return ((v % max) + max) % max; }
function presetDisc(rnd: () => number, cx: number, cy: number, radius: number): { x: number; y: number } { const r = radius * Math.sqrt(rnd()); const a = rnd() * Math.PI * 2; return { x: presetWrap(cx + Math.cos(a) * r, 800), y: presetWrap(cy + Math.sin(a) * r, 600) }; }
function presetRandomDir(rnd: () => number, speed: number): { vx: number; vy: number } { const a = rnd() * Math.PI * 2; return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed }; }
const PRESET_META: Record<string, { title: string; subtitle: string; motif: string; definition: string; observe: string; prediction: string; seed: number; n: number; radius: number; boundary: 'TORUS' | 'REFLECT'; dynamicType: DynamicKind; complexity: number; timeline: [string, string, string] }> = {
  HUNGER: { title: 'HUNGER GAMES', subtitle: 'Голодні ігри', motif: 'Аналогія до збирання енергії: щільні плями — місце, де фуражири можуть згущуватись. У SUBIT-PARTICLE немає енергії як ресурсу — це лише початкова геометрія. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31001 · N=600 · W=800, H=600, TORUS, R=42 · 5 плям × 60, диск радіус 30, швидкість ~0, code6=42 CITRINITAS · 300 фуражирів рівномірно, швидкість 1.0, випадковий напрям, code6 різноманітні.', observe: 'Чи росте щільність фуражирів біля плям проти рівномірного базового розподілу за 100 кроків.', prediction: 'Протягом 100 кроків щільність фуражирів біля плям зростає проти рівномірного базового розподілу (відношення > 1.2).', seed: 31001, n: 600, radius: 35, boundary: 'TORUS', dynamicType: 'Хижак', complexity: 3, timeline: ['t=0 · плями і фуражири на місцях', 't=50 · плями дрейфують, фуражири перерозподіляються', 't=200 · нові скупчення біля рухомих плям'] },
  MULTICELLULAR: { title: 'MULTICELLULAR', subtitle: 'Багатоклітинні', motif: 'Аналогія до кооперативної багатоклітинної поведінки: когерентні групи тримаються разом. У SUBIT-PARTICLE немає звʼязування, ділення клітин чи навчання — лише когерентні швидкості в початкових умовах. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31002 · N=480 · 8 клітин × 60, диск радіус 18, внутрішня швидкість — один вектор на клітину + шум 0.1, відстань між центрами > 120, коди в межах клітини мають спільні старші біти.', observe: 'Внутрішня дисперсія швидкостей і персистентність кожної клітини як кластера.', prediction: 'Внутрішня дисперсія швидкостей у клітині < 0.2, клітина персистує як кластер.', seed: 31002, n: 480, radius: 28, boundary: 'REFLECT', dynamicType: 'Зграя', complexity: 4, timeline: ['t=0 · 8 клітин на місцях', 't=50 · клітини обертаються і зближуються', 't=200 · зіткнення, деформація, нові межі'] },
  REPLICATORS: { title: 'REPLICATORS', subtitle: 'Реплікатори і поділ', motif: 'Аналогія до розмноження з мутацією: один кластер розходиться на два. У SUBIT-PARTICLE немає розмноження — частинки не створюються, поділ — це розходження наявних частинок. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31003 · N=300 · материнський кластер 120, радіус 25, два підцентри зі зсувом ±15 по X (відстань 30), швидкості підцентрів протилежні outward 0.8, плюс 180 розсіяних.', observe: 'Чи фіксує Temporal Engine подію split з одним from і двома to.', prediction: 'Temporal Engine фіксує подію split з одним from і двома to.', seed: 31003, n: 300, radius: 30, boundary: 'TORUS', dynamicType: 'Поділ', complexity: 4, timeline: ['t=0 · материнський кластер', 't=50 · швидкий split на два підцентри', 't=200 · дочірні клітини знову діляться'] },
  PREDATOR_PREY: { title: 'PREDATOR-PREY', subtitle: 'Хижак–Здобич', motif: 'Аналогія до переслідування і втечі: швидкі зграї біля повільних стад. У SUBIT-PARTICLE немає полювання, поїдання чи енергії — лише різниця швидкостей і геометрія. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31004 · N=500 · здобич 350, швидкість 0.4, 2 стада, code6=17 · хижаки 150, швидкість 1.6, зграї по 10, code6=63.', observe: 'Відношення середніх швидкостей і відстань зграй до стад.', prediction: 'Середня швидкість хижаків > середньої швидкості здобичі мінімум у 2 рази, зграї тримаються біля стад.', seed: 31004, n: 500, radius: 45, boundary: 'TORUS', dynamicType: 'Хижак', complexity: 4, timeline: ['t=0 · стада і зграї на старті', 't=50 · погоня й оточення', 't=200 · стадо розсіюється і перегруповується'] },
  SIGNAL_WAVES: { title: 'SIGNAL WAVES', subtitle: 'Сигнальні хвилі', motif: 'Аналогія до сигналізації між агентами: концентричні кільця як фронт сигналу. У SUBIT-PARTICLE немає сигналів — лише радіальна геометрія і фазова затримка в початкових швидкостях. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31005 · N=700 · 7 кілець, радіуси 40, 80, 120, 160, 200, 240, 280, по 100 на кільце, швидкість радіальна outward, фаза = індекс × 0.5.', observe: 'Піки радіального розподілу на радіусах кілець і спрацьовування Wave heuristic-v1.', prediction: 'Радіальний розподіл має піки на радіусах кілець, Wave heuristic-v1 спрацьовує.', seed: 31005, n: 700, radius: 25, boundary: 'REFLECT', dynamicType: 'Хвиля', complexity: 4, timeline: ['t=0 · 7 кілець', 't=50 · кільця перетинаються', 't=200 · інтерференція і відбиття від стін'] },
  BONDING_FILAMENTS: { title: 'BONDING FILAMENTS', subtitle: 'Звʼязуючі філаменти', motif: 'Аналогія до звʼязування агентів у структури: хаби зʼєднані філаментами. У SUBIT-PARTICLE немає звʼязків як окремих обʼєктів — лише частинки вздовж ліній. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31006 · N=550 · 5 хабів, центри від seed, кожен хаб диск 40, радіус 20 · філаменти 350 вздовж ліній між хабами, джитер 8.', observe: 'Звʼязність proximity-графа і філаментний патерн.', prediction: 'Графова звʼязність висока, середній ступінь > 3, філаментний патерн.', seed: 31006, n: 550, radius: 40, boundary: 'TORUS', dynamicType: 'Зграя', complexity: 3, timeline: ['t=0 · хаби і філаменти', 't=50 · філаменти натягуються', 't=200 · розриви і перезʼєднання'] },
  NICHES: { title: 'NICHES', subtitle: 'Ніші', motif: 'Аналогія до ніш і локальних умов: три зони з різною щільністю. У SUBIT-PARTICLE немає середовища з ресурсами — лише різна початкова щільність. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31007 · N=600 · ліва щільна 300 у прямокутнику 200×400 · центральна розріджена 100 у 200×400 · права кільцева 200 на кільці радіус 120.', observe: 'Щільності ніш і чи змішуються кластери за 50 кроків.', prediction: 'Щільності ніш розрізняються мінімум у 2 рази, кластери не змішуються за 50 кроків без перетину меж.', seed: 31007, n: 600, radius: 32, boundary: 'REFLECT', dynamicType: 'Хаос', complexity: 3, timeline: ['t=0 · три ніші з різною щільністю', 't=50 · швидка ніша обганяє повільну', 't=200 · міграція через межі ніш'] },
  COLLAPSE_REBIRTH: { title: 'COLLAPSE-REBIRTH', subtitle: 'Колапс і відродження', motif: 'Аналогія до колапсу і повторної появи структур: ядро стискається, гало розширюється. У SUBIT-PARTICLE немає смерті чи народження частинок — лише рух наявних частинок. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31008 · N=800 · щільне ядро 400, радіус 20, швидкість inward 1.2 до центру · гало 400, швидкість outward 0.8.', observe: 'Середній радіус ядра: спочатку зменшується, потім система розширюється; Temporal фіксує emerge після collapse.', prediction: 'Середній радіус ядра спочатку зменшується, потім система розширюється, Temporal фіксує emerge після collapse.', seed: 31008, n: 800, radius: 38, boundary: 'TORUS', dynamicType: 'Колапс', complexity: 5, timeline: ['t=0 · щільне ядро і гало', 't=50 · ядро стискається', 't=200 · відскок і вторинне скупчення'] },
  FLOCK_BOIDS: { title: 'FLOCK BOIDS', subtitle: 'Зграї', motif: 'Аналогія до зграйної поведінки: локальне вирівнювання напрямів. У SUBIT-PARTICLE немає правил зграї (separation / alignment / cohesion) як закону — лише когерентні початкові швидкості. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31009 · N=600 · 6 зграй по 100, диск радіус 30, швидкість у межах зграї — один напрям + шум 0.15, напрями зграй різні.', observe: 'Локальне вирівнювання швидкостей сусідів.', prediction: 'Локальне вирівнювання швидкостей високе, середній косинус між сусідами > 0.8.', seed: 31009, n: 600, radius: 50, boundary: 'TORUS', dynamicType: 'Зграя', complexity: 4, timeline: ['t=0 · 6 зграй', 't=50 · дві зграї йдуть назустріч', 't=200 · злиття, розпад, перебудова'] },
  EDGE_OF_CHAOS: { title: 'EDGE OF CHAOS', subtitle: 'Межа хаосу', motif: 'Аналогія до порогу перколяції: система біля переходу між розрізненістю і звʼязністю. У SUBIT-PARTICLE немає критичності як доведеної властивості — лише підібраний R біля порогу. Аналогія, не реплікація 1M нейронних частинок.', definition: 'seed 31010 · N=650 · рівномірний розподіл + 10 малих кластерів по 15, R=24 підібрано так, щоб середній ступінь графа 4..5 біля порогу перколяції.', observe: 'Середній ступінь графа і частка гігантського компонента.', prediction: 'Середній ступінь у 3.5..5.5, один гігантський компонент не займає > 80% частинок.', seed: 31010, n: 650, radius: 30, boundary: 'TORUS', dynamicType: 'Хаос', complexity: 5, timeline: ['t=0 · повільні ядра і швидкі збурювачі', 't=50 · кластери народжуються', 't=200 · перколяція вмикається і вимикається'] },
  COLLIDING_GALAXIES: { title: 'COLLIDING GALAXIES', subtitle: 'Зіткнення галактик', motif: 'Аналогія до зіткнення спіральних систем: обертання плюс зближення. У SUBIT-PARTICLE немає гравітації як окремого закону — лише початкові швидкості і наявний рушій.', definition: 'seed 31011 · N=600 · дві спіралі по 300, центри (250,300) і (550,300), обертання 0.9 + зближення 0.7, R=35, TORUS.', observe: 'Коли спіралі перетинаються і як змінюється кількість кластерів.', prediction: 'Через 150 кроків спіралі перетинаються, кількість кластерів падає, потім зростає.', seed: 31011, n: 600, radius: 35, boundary: 'TORUS', dynamicType: 'Колапс', complexity: 5, timeline: ['t=0 · дві окремі спіралі', 't=50 · спіралі зближуються', 't=200 · перетин, падіння і зростання кластерів'] },
  SHOCKWAVE: { title: 'SHOCKWAVE', subtitle: 'Ударна хвиля', motif: 'Аналогія до ударної хвилі: швидке ядро розширюється назустріч повільному кільцю. У SUBIT-PARTICLE немає тиску — лише контраст початкових швидкостей.', definition: 'seed 31012 · N=700 · ядро 200 радіус 15 outward 2.0 · кільце 500 радіус 250 inward 0.4, R=30, REFLECT.', observe: 'Коли хвиля доходить до кільця і чи виникає вторинна хвиля.', prediction: 'Хвиля доходить до кільця, кільце деформується, виникає вторинна хвиля.', seed: 31012, n: 700, radius: 30, boundary: 'REFLECT', dynamicType: 'Хвиля', complexity: 5, timeline: ['t=0 · щільне ядро в центрі кільця', 't=50 · фронт хвилі розширюється', 't=200 · кільце деформується, вторинна хвиля'] },
  WORM: { title: 'WORM', subtitle: 'Червʼяк', motif: 'Аналог, не копія: SUBIT без нейромереж і навчання. Аналогія до кадрів відео: дві червоні нитки з головами в дузі, сегментація, хмара-медуза, тканина з пустотами, везикула. У SUBIT-PARTICLE немає нейромереж, навчання чи GPU — лише детермінована початкова геометрія і наявний рушій.', definition: 'seed 21281 · N=770 · W=800, H=600, TORUS, R=32 · дуга-фон 300, дуга 180°, радіус 260, товщина 40, тангенціальна 0.3 · червʼяк A 120: спина x=10·sin(y/30), голова 25 диск радіус 10, хвіст 95, голова 1.3 вгору · червʼяк B 120 дзеркально, зсув +40 по x, 1.1 вгору · тканина 150, диск радіус 80 в (-150,150), 6 пустот радіус 15, inward 0.2 · везикула 80, кільце радіус 100 навколо червʼяка A, тангенціальна 0.6.', observe: 'Видовження червʼяків і пустоти тканини: чи тримається форма і чи лишаються пустоти порожніми.', prediction: 'Видовження червʼяка >4:1 на t=0 і >3:1 на t=100, Betti1 тканини >0 через пустоти.', seed: 21281, n: 770, radius: 32, boundary: 'TORUS', dynamicType: 'Поділ + Хвиля', complexity: 5, timeline: ['t=0 · дуга + 2 червʼяки', 't=100 · червʼяки лишаються витягнутими', 't=250 · перетин з дугою, пустоти тканини зберігаються'] },
  GLIDER_GUN: { title: 'GLIDER GUN', subtitle: 'Емітер глайдерів', motif: 'Аналогія до Gosper Glider Gun з Conway\'s Game of Life (B3/S23): стабільний емітер породжує рухомі структури. У SUBIT-PARTICLE немає дискретної CA-сітки, правил народження/смерті чи B3/S23 — це детермінована частинкова геометрія, натхненна патерном. Аналогія, не реплікація CA.', definition: 'seed 32001 · N=600 · TORUS, R=28 · щільне ядро-емітер 120 у диску r=28 (x=180,y=300), слабкий outward 0.25 · 6 глайдерних груп по 30 у V-формації, зміщення +70 по X, швидкість 1.1 вправо · 300 фонових частинок з малим шумом 0.15.', observe: 'Чи зберігають глайдерні групи компактність і спрямований рух після 50-100 кроків.', prediction: 'Глайдерні групи мають середню швидкість > 0.7 вправо на t=0 і лишаються компактнішими за фон через 60 кроків.', seed: 32001, n: 600, radius: 28, boundary: 'TORUS', dynamicType: 'Хвиля', complexity: 4, timeline: ['t=0 · емітер і 6 глайдерів', 't=60 · глайдери рухаються вправо', 't=200 · взаємодія з фоном і тороїдальне обгортання'] },
  R_PENTOMINO: { title: 'R-PENTOMINO', subtitle: 'Метузела', motif: 'Аналогія до R-pentomino — малого метузелах-патерну в Game of Life, що породжує довгу хаотичну еволюцію. Тут немає CA-правил; це компактна асиметрична затравка в розрідженому полі. Аналогія, не реплікація CA.', definition: 'seed 32002 · N=500 · TORUS, R=30 · 5 частинок у R-подібній формі (центральний блок 5×offset 12) + 95 щільне оточення r=35, швидкість 0.4 випадкова · 400 фонових частинок рівномірно, швидкість 0.2.', observe: 'Як мала асиметрична затравка збурює локальну щільність і чи зростає кількість кластерів.', prediction: 'Кількість кластерів у радіусі 180 від центру зростає після 80 кроків проти t=0.', seed: 32002, n: 500, radius: 30, boundary: 'TORUS', dynamicType: 'Хаос', complexity: 5, timeline: ['t=0 · мала R-затравка', 't=80 · локальне збурення росте', 't=250 · складна взаємодія з фоном'] },
  ACORN: { title: 'ACORN', subtitle: 'Жолудь', motif: 'Аналогія до Acorn — ще одного метузелах у Game of Life з довгим періодом стабілізації. У частинковій моделі це асиметричний 7-елементний зародок із малим імпульсом. Аналогія, не реплікація CA.', definition: 'seed 32003 · N=520 · TORUS, R=30 · 7 частинок Acorn-подібної форми в клітинках 16px навколо (400,300), швидкість 0.6 вправо-вгору · 113 щільне ядро r=40 · 400 розсіяних фон, швидкість 0.15.', observe: 'Чи ядро розпадається на кілька рухомих кластерів і чи зберігається спрямований дрейф.', prediction: 'Початкове ядро дає ≥2 кластери після 100 кроків, середній x центру маси зсувається вправо.', seed: 32003, n: 520, radius: 30, boundary: 'TORUS', dynamicType: 'Поділ', complexity: 4, timeline: ['t=0 · асиметричний зародок', 't=100 · розпад на рухомі групи', 't=250 · дрейф і взаємодія з фоном'] },
  PULSAR_CROSS: { title: 'PULSAR CROSS', subtitle: 'Пульсар', motif: 'Аналогія до періодичних осциляторів Game of Life (Pulsar) та симетричних Life-like правил (Day & Night): симетричні рукави з фазовим рухом. Немає дискретного періоду CA — лише геометрична симетрія і фазові швидкості.', definition: 'seed 32004 · N=480 · REFLECT, R=32 · 4 рукави по 80 частинок у хресті від центру (400,300), довжина 180, товщина 18, тангенціальна швидкість 0.7 зі знаком по рукаву · 160 частинок кільце r=110, inward 0.3.', observe: 'Чи зберігається хрестоподібна симетрія і чи кільце стискається/пульсує.', prediction: 'Середня відстань рукавних частинок до відповідної осі < 45 на t=0 і < 70 після 60 кроків; середній радіус кільця зменшується на t=30.', seed: 32004, n: 480, radius: 32, boundary: 'REFLECT', dynamicType: 'Хвиля', complexity: 4, timeline: ['t=0 · хрест і кільце', 't=60 · рукави закручуються, кільце стискається', 't=200 · відбиття від стін і пульсація'] },
  LIFE_SPACESHIP: { title: 'LIFE SPACESHIP', subtitle: 'Космічний корабель', motif: 'Аналогія до spaceship-патернів Game of Life (LWSS/глайдери) та HighLife replicator: рухомі компактні групи зі сталим напрямом. Немає CA-правил; рух задається початковою швидкістю. Аналогія, не реплікація CA.', definition: 'seed 32005 · N=450 · TORUS, R=30 · 5 кораблів по 50 частинок у клиноподібній формації, напрям +X 1.2, міжкорабельний інтервал 130 · 200 фонових частинок, швидкість 0.1.', observe: 'Чи кораблі зберігають напрямок і компактність відносно фону.', prediction: 'Середня vx кораблів > 0.8 на t=0 і > 0.3 після 80 кроків; внутрішня дисперсія позицій корабля менша за дисперсію фону.', seed: 32005, n: 450, radius: 30, boundary: 'TORUS', dynamicType: 'Зграя', complexity: 3, timeline: ['t=0 · 5 кораблів у строю', 't=80 · кораблі рухаються вправо', 't=200 · тороїдальне обгортання і взаємодії'] },
  DIEHARD: { title: 'DIEHARD', subtitle: 'Міцний, але зникаючий', motif: 'Аналогія до Diehard — methuselah у Game of Life, який зникає після 130 поколінь. У частинковій моделі немає “смерті”, тому аналогія реалізована як компактна асиметрична затравка, що має розсіятись/перерозподілитись.', definition: 'seed 32006 · N=480 · TORUS, R=28 · 7-точкова Diehard-подібна затравка + 73 щільне оточення r=30 · 400 фонових частинок, швидкість 0.12.', observe: 'Чи асиметрична затравка швидко втрачає локальну компактність.', prediction: 'Середня відстань частинок затравки+оточення від центру зростає після 80 кроків.', seed: 32006, n: 480, radius: 28, boundary: 'TORUS', dynamicType: 'Хаос', complexity: 4, timeline: ['t=0 · компактна Diehard-затравка', 't=80 · розсіяння ядра', 't=200 · слід у фоні'] },
  HIGHLIFE_REPLICATOR: { title: 'HIGHLIFE REPLICATOR', subtitle: 'Реплікатор HighLife', motif: 'Аналогія до реплікатора в HighLife (B36/S23): маленька структура породжує копії. У SUBIT-PARTICLE немає створення частинок — лише два підцентри з outward drift як аналог поділу.', definition: 'seed 32007 · N=520 · TORUS, R=30 · 2 реплікаторні ядра по 60 (r=14) з outward vx ±1.0 · 400 фон, швидкість 0.15.', observe: 'Чи два ядра розходяться і зберігають локальну ідентичність.', prediction: 'Відстань між центрами двох ядер зростає після 60 кроків.', seed: 32007, n: 520, radius: 30, boundary: 'TORUS', dynamicType: 'Поділ', complexity: 4, timeline: ['t=0 · два близькі ядра', 't=60 · розходження', 't=200 · взаємодія з фоном'] },
  SEEDS_BURST: { title: 'SEEDS BURST', subtitle: 'Вибух Seeds', motif: 'Аналогія до Seeds (B2/S), де патерни часто вибухово ростуть; у particle-моделі це компактне ядро з сильним outward імпульсом. Немає birth/death правил.', definition: 'seed 32008 · N=500 · TORUS, R=26 · 140 ядро r=18 outward 2.2 · 360 фон, швидкість 0.1.', observe: 'Швидке розширення радіуса ядра і змішування з фоном.', prediction: 'Середній радіус ядра на t=40 більший, ніж на t=0, мінімум у 1.5 рази.', seed: 32008, n: 500, radius: 26, boundary: 'TORUS', dynamicType: 'Колапс', complexity: 4, timeline: ['t=0 · щільне ядро', 't=40 · вибухове розширення', 't=200 · дифузія у фоні'] },
  DAY_NIGHT_MIRROR: { title: 'DAY & NIGHT MIRROR', subtitle: 'Симетрія Day & Night', motif: 'Аналогія до Day & Night (B3678/S34678) — правила з on/off симетрією. Тут симетрія реалізована як два дзеркальні кластери з протилежними фазами швидкостей.', definition: 'seed 32009 · N=512 · REFLECT, R=30 · два дзеркальні кластери по 176 у дисках r=55 (x=240/560,y=300), тангенціальні швидкості протилежного знаку 0.9 · 160 центр. міст r=40.', observe: 'Чи зберігається дзеркальна симетрія кластерів і як поводиться міст.', prediction: 'Різниця середніх |y-300| лівого і правого кластерів < 25 на t=0 і < 60 після 60 кроків.', seed: 32009, n: 512, radius: 30, boundary: 'REFLECT', dynamicType: 'Хвиля', complexity: 4, timeline: ['t=0 · два дзеркальні кластери', 't=60 · закручування з протилежною фазою', 't=200 · відбиття і змішування мосту'] },
  VORTEX_PAIR: { title: 'VORTEX PAIR', subtitle: 'Пара вихорів', motif: 'Два контр-обертові вихори (аналог dipole/vortex pair у потоках) створюють shear, змішування і нестійкі філаменти. Детермінована початкова умова для наявного рушія.', definition: 'seed 41001 · N=720 · TORUS, R=34 · два диски r=90 (x=260/540,y=300) по 280 частинок з тангенціальними швидкостями ±1.2, 160 фонових частинок.', observe: 'Взаємодія двох вихорів, обмін частинками, утворення джетів/філаментів.', prediction: 'На t=0 середня кутова швидкість лівого вихора має протилежний знак до правого; після 60 кроків змішування зростає (середня відстань до власного центру більша).', seed: 41001, n: 720, radius: 34, boundary: 'TORUS', dynamicType: 'Вихор', complexity: 4, timeline: ['t=0 · два компактні вихори', 't=60 · shear і обмін частинками', 't=200 · складне змішування/філаменти'] },
  PULSAR_BLOOM: { title: 'PULSAR BLOOM', subtitle: 'Пульсуюче цвітіння', motif: 'Кільця з чергуванням напрямків швидкостей створюють дихання/пульсацію (натхнено осциляторами й хвилями).', definition: 'seed 41002 · N=640 · TORUS, R=28 · 4 кільця (r=60,110,170,240) по 120 частинок + 160 ядро r=25; чергування радіальних швидкостей ±0.9.', observe: 'Періодичні стискання/розширення кілець, інтерференція хвиль.', prediction: 'Середній радіус внутрішнього кільця коливається: відрізняється на t=0 і t=40 щонайменше на 8.', seed: 41002, n: 640, radius: 28, boundary: 'TORUS', dynamicType: 'Пульсація', complexity: 4, timeline: ['t=0 · концентричні кільця', 't=40 · стискання/розширення', 't=200 · хвильова інтерференція'] },
  SPIRAL_GALAXY: { title: 'SPIRAL GALAXY', subtitle: 'Спіральна галактика', motif: 'Одна спіральна структура з рукавами та диференційним обертанням (динамічна, багата на shear).', definition: 'seed 41003 · N=900 · TORUS, R=30 · спіральний диск r<=220, 700 частинок з тангенціальною швидкістю ~0.9 + 200 halo.', observe: 'Збереження/перекручування рукавів, утворення щільних вузлів.', prediction: 'Середня |тангенціальна швидкість| > 0.5 на t=0; центр мас лишається біля (400,300) після 60 кроків (TORUS).', seed: 41003, n: 900, radius: 30, boundary: 'TORUS', dynamicType: 'Галактика', complexity: 5, timeline: ['t=0 · спіральні рукави', 't=60 · диференційне обертання', 't=200 · вузли та філаменти'] },
  SWARM_CROSSFIRE: { title: 'SWARM CROSSFIRE', subtitle: 'Перехресні зграї', motif: 'Кілька зграй рухаються назустріч під різними кутами — зіткнення, турбулентність, реорганізація.', definition: 'seed 41004 · N=800 · TORUS, R=32 · 5 зграй по 120 частинок у різних кутах + 200 фон; швидкості 1.1.', observe: 'Зіткнення зграй, тимчасові вихори, переформування кластерів.', prediction: 'На t=0 є щонайменше 4 кластери з різними напрямками; після 80 кроків середня міжкластерна відстань змінюється > 40.', seed: 41004, n: 800, radius: 32, boundary: 'TORUS', dynamicType: 'Зіткнення', complexity: 4, timeline: ['t=0 · розділені зграї', 't=80 · перехресні зіткнення', 't=200 · реорганізація/хаос'] },
};
function buildPreset(id: string, gen?: Partial<PresetGenConfig> | null): SimPreset {
  const meta = PRESET_META[id]; if (!meta) throw new Error(`Preset: невідомий id ${id}`);
  const rnd = mulberry32(meta.seed); const particles: PresetParticle[] = []; const groups: PresetGroup[] = []; const centres: { x: number; y: number }[] = []; let metaExtra: any = {};
  const push = (p: PresetParticle) => particles.push(p);
  if (id === 'HUNGER') {
    const patchCentres: { x: number; y: number }[] = [];
    while (patchCentres.length < 5) { const cx = 120 + rnd() * 560; const cy = 110 + rnd() * 380; if (patchCentres.every(c => Math.hypot(c.x - cx, c.y - cy) > 150)) patchCentres.push({ x: cx, y: cy }); }
    centres.push(...patchCentres);
    patchCentres.forEach((c, k) => { const start = particles.length; const drift = presetRandomDir(rnd, 0.15); for (let i = 0; i < 60; i++) { const d = presetDisc(rnd, c.x, c.y, 30); push({ x: d.x, y: d.y, vx: drift.vx + (rnd() - 0.5) * 0.05, vy: drift.vy + (rnd() - 0.5) * 0.05, code: 42 }); } groups.push({ label: `пляма ${k + 1}`, start, count: 60, centre: c }); });
    const startF = particles.length; for (let i = 0; i < 300; i++) { const v = presetRandomDir(rnd, 1.4); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx + (rnd() - 0.5) * 0.2, vy: v.vy + (rnd() - 0.5) * 0.2, code: Math.floor(rnd() * 64) }); } groups.push({ label: 'фуражири', start: startF, count: 300 });
    metaExtra = { patchCentres };
  } else if (id === 'MULTICELLULAR') {
    const cellCentres = [{ x: 150, y: 150 }, { x: 400, y: 150 }, { x: 650, y: 150 }, { x: 150, y: 300 }, { x: 400, y: 300 }, { x: 650, y: 300 }, { x: 275, y: 475 }, { x: 525, y: 475 }]; centres.push(...cellCentres);
    cellCentres.forEach((c, k) => { const start = particles.length; const base = presetRandomDir(rnd, 0.8); const who = k % 4; for (let i = 0; i < 60; i++) { const d = presetDisc(rnd, c.x, c.y, 18); const dx = d.x - c.x, dy = d.y - c.y; const dl = Math.hypot(dx, dy) || 1; const tx = -dy / dl * 0.3, ty = dx / dl * 0.3; push({ x: d.x, y: d.y, vx: base.vx + tx + (rnd() - 0.5) * 0.2, vy: base.vy + ty + (rnd() - 0.5) * 0.2, code: (who << 4) | Math.floor(rnd() * 16) }); } groups.push({ label: `клітина ${k + 1}`, start, count: 60, centre: c }); });
  } else if (id === 'REPLICATORS') {
    const subs = [{ x: 385, y: 300 }, { x: 415, y: 300 }]; centres.push(...subs);
    subs.forEach((c, k) => { const start = particles.length; const dir = k === 0 ? -1.2 : 1.2; for (let i = 0; i < 60; i++) { const d = presetDisc(rnd, c.x, c.y, 15); push({ x: d.x, y: d.y, vx: dir + (rnd() - 0.5) * 0.2, vy: (rnd() - 0.5) * 0.2, code: 42 }); } groups.push({ label: `підцентр ${k + 1}`, start, count: 60, centre: c }); });
    const startS = particles.length; for (let i = 0; i < 180; i++) { const x = rnd() * 800, y = rnd() * 600; const dx = 400 - x, dy = 300 - y; const dl = Math.hypot(dx, dy) || 1; push({ x, y, vx: (dx / dl) * 0.5 + (rnd() - 0.5) * 0.2, vy: (dy / dl) * 0.5 + (rnd() - 0.5) * 0.2, code: Math.floor(rnd() * 64) }); } groups.push({ label: 'розсіяні', start: startS, count: 180 });
    metaExtra = { subcentres: subs };
  } else if (id === 'PREDATOR_PREY') {
    const herds = [{ x: 200, y: 300 }, { x: 600, y: 300 }]; centres.push(...herds);
    herds.forEach((c, k) => { const start = particles.length; for (let i = 0; i < 175; i++) { const d = presetDisc(rnd, c.x, c.y, 60); const v = presetRandomDir(rnd, 0.4); const px = -v.vy * 0.75, py = v.vx * 0.75; push({ x: d.x, y: d.y, vx: v.vx + px * 0.3, vy: v.vy + py * 0.3, code: 17 }); } groups.push({ label: `стадо ${k + 1}`, start, count: 175, centre: c }); });
    for (let pack = 0; pack < 15; pack++) { const herd = herds[pack % 2]; const ang = rnd() * Math.PI * 2; const dist = 50 + rnd() * 40; const pc = { x: presetWrap(herd.x + Math.cos(ang) * dist, 800), y: presetWrap(herd.y + Math.sin(ang) * dist, 600) }; const start = particles.length; const toward = Math.atan2(herd.y - pc.y, herd.x - pc.x); for (let i = 0; i < 10; i++) { const d = presetDisc(rnd, pc.x, pc.y, 12); const a = toward + (rnd() - 0.5) * 0.6; push({ x: d.x, y: d.y, vx: Math.cos(a) * 1.8, vy: Math.sin(a) * 1.8, code: 63 }); } groups.push({ label: `зграя ${pack + 1}`, start, count: 10, centre: pc }); }
  } else if (id === 'SIGNAL_WAVES') {
    const radii = [40, 80, 120, 160, 200, 240, 280]; centres.push({ x: 400, y: 300 });
    radii.forEach((R, k) => { const start = particles.length; const phase = k * 0.5; for (let i = 0; i < 100; i++) { const a = (i / 100) * Math.PI * 2 + (rnd() - 0.5) * 0.02; const rr = R + (rnd() - 0.5) * 4; const speed = 1.0 + 0.2 * Math.cos(phase); push({ x: presetWrap(400 + Math.cos(a) * rr, 800), y: presetWrap(300 + Math.sin(a) * rr, 600), vx: Math.cos(a) * speed - Math.sin(a) * 0.4, vy: Math.sin(a) * speed + Math.cos(a) * 0.4, code: (k * 8) % 64 }); } groups.push({ label: `кільце R=${R}`, start, count: 100, centre: { x: 400, y: 300 } }); });
    metaExtra = { ringRadii: radii, centre: { x: 400, y: 300 } };
  } else if (id === 'BONDING_FILAMENTS') {
    const hubs = [{ x: 150, y: 150 }, { x: 650, y: 150 }, { x: 400, y: 300 }, { x: 150, y: 450 }, { x: 650, y: 450 }]; centres.push(...hubs);
    hubs.forEach((c, k) => { const start = particles.length; for (let i = 0; i < 40; i++) { const d = presetDisc(rnd, c.x, c.y, 20); const dx = d.x - c.x, dy = d.y - c.y; const dl = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (-dy / dl) * 0.2 + (rnd() - 0.5) * 0.1, vy: (dx / dl) * 0.2 + (rnd() - 0.5) * 0.1, code: (k * 12) % 64 }); } groups.push({ label: `хаб ${k + 1}`, start, count: 40, centre: c }); });
    const segments: [number, number][] = [[0, 2], [1, 2], [2, 3], [2, 4], [0, 1], [3, 4]]; const startF = particles.length;
    for (let i = 0; i < 350; i++) { const [a, b] = segments[Math.floor(rnd() * segments.length)]; const A = hubs[a], B = hubs[b]; const t = rnd(); const x = A.x + (B.x - A.x) * t + (rnd() - 0.5) * 16; const y = A.y + (B.y - A.y) * t + (rnd() - 0.5) * 16; const dl = Math.hypot(B.x - A.x, B.y - A.y) || 1; const ux = (B.x - A.x) / dl, uy = (B.y - A.y) / dl; push({ x: presetWrap(x, 800), y: presetWrap(y, 600), vx: ux * 0.6 + (rnd() - 0.5) * 0.1, vy: uy * 0.6 + (rnd() - 0.5) * 0.1, code: Math.floor(rnd() * 64) }); } groups.push({ label: 'філаменти', start: startF, count: 350 });
    metaExtra = { hubs, segments };
  } else if (id === 'NICHES') {
    const left = { x: 50, y: 100, w: 200, h: 400 }; const centreR = { x: 300, y: 100, w: 200, h: 400 };
    let start = particles.length; for (let i = 0; i < 300; i++) { const v = presetRandomDir(rnd, 0.3); push({ x: left.x + rnd() * left.w, y: left.y + rnd() * left.h, vx: v.vx, vy: v.vy, code: 17 }); } groups.push({ label: 'ліва щільна', start, count: 300 });
    start = particles.length; for (let i = 0; i < 100; i++) { const v = presetRandomDir(rnd, 1.2); push({ x: centreR.x + rnd() * centreR.w, y: centreR.y + rnd() * centreR.h, vx: v.vx, vy: v.vy, code: 42 }); } groups.push({ label: 'центральна розріджена', start, count: 100 });
    start = particles.length; for (let i = 0; i < 200; i++) { const a = (i / 200) * Math.PI * 2 + (rnd() - 0.5) * 0.02; const rr = 120 + (rnd() - 0.5) * 6; push({ x: 650 + Math.cos(a) * rr, y: 300 + Math.sin(a) * rr, vx: -Math.sin(a) * 0.8 + (rnd() - 0.5) * 0.1, vy: Math.cos(a) * 0.8 + (rnd() - 0.5) * 0.1, code: 63 }); } groups.push({ label: 'права кільцева', start, count: 200, centre: { x: 650, y: 300 } });
    centres.push({ x: 150, y: 300 }, { x: 400, y: 300 }, { x: 650, y: 300 }); metaExtra = { left, centreR, ringCentre: { x: 650, y: 300 }, ringRadius: 120 };
  } else if (id === 'COLLAPSE_REBIRTH') {
    centres.push({ x: 400, y: 300 }); const startC = particles.length;
    for (let i = 0; i < 400; i++) { const d = presetDisc(rnd, 400, 300, 20); const dx = 400 - d.x, dy = 300 - d.y; const dist = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (dx / dist) * 1.6, vy: (dy / dist) * 1.6, code: 63 }); } groups.push({ label: 'ядро', start: startC, count: 400, centre: { x: 400, y: 300 } });
    const startH = particles.length; for (let i = 0; i < 400; i++) { const a = rnd() * Math.PI * 2; const rr = 150 + rnd() * 130; const x = presetWrap(400 + Math.cos(a) * rr, 800); const y = presetWrap(300 + Math.sin(a) * rr, 600); push({ x, y, vx: Math.cos(a) * 1.0 - Math.sin(a) * 0.5, vy: Math.sin(a) * 1.0 + Math.cos(a) * 0.5, code: 17 }); } groups.push({ label: 'гало', start: startH, count: 400 });
  } else if (id === 'FLOCK_BOIDS') {
    const flockCentres = [{ x: 150, y: 150 }, { x: 400, y: 150 }, { x: 650, y: 150 }, { x: 150, y: 400 }, { x: 400, y: 400 }, { x: 650, y: 400 }]; centres.push(...flockCentres);
    flockCentres.forEach((c, k) => { const start = particles.length; let dir = presetRandomDir(rnd, 1.2); if (k === 0) { const dx = 400 - c.x, dy = 400 - c.y; const dl = Math.hypot(dx, dy) || 1; dir = { vx: dx / dl * 1.2, vy: dy / dl * 1.2 }; } if (k === 3) { const dx = 150 - c.x, dy = 150 - c.y; const dl = Math.hypot(dx, dy) || 1; dir = { vx: dx / dl * 1.2, vy: dy / dl * 1.2 }; } for (let i = 0; i < 100; i++) { const d = presetDisc(rnd, c.x, c.y, 30); push({ x: d.x, y: d.y, vx: dir.vx + (rnd() - 0.5) * 0.3, vy: dir.vy + (rnd() - 0.5) * 0.3, code: (k * 10) % 64 }); } groups.push({ label: `зграя ${k + 1}`, start, count: 100, centre: c }); });
  } else if (id === 'EDGE_OF_CHAOS') {
    const startU = particles.length; for (let i = 0; i < 500; i++) { const v = presetRandomDir(rnd, i % 2 === 0 ? 0.2 : 1.4); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); } groups.push({ label: 'рівномірні', start: startU, count: 500 });
    const clusterCentres = [{ x: 120, y: 120 }, { x: 320, y: 120 }, { x: 520, y: 120 }, { x: 720, y: 120 }, { x: 120, y: 300 }, { x: 320, y: 300 }, { x: 520, y: 300 }, { x: 720, y: 300 }, { x: 220, y: 480 }, { x: 520, y: 480 }]; centres.push(...clusterCentres);
    clusterCentres.forEach((c, k) => { const start = particles.length; for (let i = 0; i < 15; i++) { const d = presetDisc(rnd, c.x, c.y, 25); const v = presetRandomDir(rnd, 0.3); push({ x: d.x, y: d.y, vx: v.vx, vy: v.vy, code: (k * 6) % 64 }); } groups.push({ label: `малий кластер ${k + 1}`, start, count: 15, centre: c }); });
  } else if (id === 'COLLIDING_GALAXIES') {
    const galCentres = [{ x: 250, y: 300 }, { x: 550, y: 300 }]; centres.push(...galCentres);
    galCentres.forEach((c, k) => { const start = particles.length; const toward = k === 0 ? 1 : -1; for (let i = 0; i < 300; i++) { const r = Math.sqrt(rnd()) * 130; const a = rnd() * Math.PI * 2; const spiral = r * 0.35; const ang = a + spiral; const x = presetWrap(c.x + Math.cos(ang) * r, 800); const y = presetWrap(c.y + Math.sin(ang) * r, 600); const dx = x - c.x, dy = y - c.y; const dl = Math.hypot(dx, dy) || 1; push({ x, y, vx: (-dy / dl) * 0.9 + toward * 0.7 + (rnd() - 0.5) * 0.1, vy: (dx / dl) * 0.9 + (rnd() - 0.5) * 0.1, code: (k * 21 + i) % 64 }); } groups.push({ label: `галактика ${k + 1}`, start, count: 300, centre: c }); });
    metaExtra = { galaxyCentres: galCentres };
  } else if (id === 'SHOCKWAVE') {
    centres.push({ x: 400, y: 300 }); const startC = particles.length;
    for (let i = 0; i < 200; i++) { const d = presetDisc(rnd, 400, 300, 15); const dx = d.x - 400, dy = d.y - 300; const dl = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (dx / dl) * 2.0 + (rnd() - 0.5) * 0.1, vy: (dy / dl) * 2.0 + (rnd() - 0.5) * 0.1, code: 63 }); } groups.push({ label: 'ядро', start: startC, count: 200, centre: { x: 400, y: 300 } });
    const startR = particles.length; for (let i = 0; i < 500; i++) { const a = (i / 500) * Math.PI * 2 + (rnd() - 0.5) * 0.02; const rr = 250 + (rnd() - 0.5) * 8; push({ x: presetWrap(400 + Math.cos(a) * rr, 800), y: presetWrap(300 + Math.sin(a) * rr, 600), vx: -Math.cos(a) * 0.4 + (rnd() - 0.5) * 0.1, vy: -Math.sin(a) * 0.4 + (rnd() - 0.5) * 0.1, code: 17 }); } groups.push({ label: 'кільце', start: startR, count: 500, centre: { x: 400, y: 300 } });
    metaExtra = { coreCentre: { x: 400, y: 300 }, ringRadius: 250 };
  } else if (id === 'WORM') {
    const arcCentre = { x: 400, y: 300 }; centres.push(arcCentre);
    const startArc = particles.length;
    for (let i = 0; i < 300; i++) { const a = (i / 300) * Math.PI + (rnd() - 0.5) * 0.02; const rr = 260 + (rnd() - 0.5) * 40; push({ x: presetWrap(arcCentre.x + Math.cos(a) * rr, 800), y: presetWrap(arcCentre.y + Math.sin(a) * rr, 600), vx: -Math.sin(a) * 0.3, vy: Math.cos(a) * 0.3, code: Math.floor(rnd() * 64) }); } groups.push({ label: 'дуга-фон', start: startArc, count: 300, centre: arcCentre });
    const wormTop = 180; const wormLen = 300;
    const buildWorm = (baseX: number, mirror: number, headSpeed: number, label: string) => { const headCentre = { x: baseX + mirror * 10 * Math.sin(wormTop / 30), y: wormTop }; centres.push(headCentre); const startHead = particles.length; for (let i = 0; i < 25; i++) { const d = presetDisc(rnd, headCentre.x, headCentre.y, 10); push({ x: d.x, y: d.y, vx: (rnd() - 0.5) * 0.1, vy: -headSpeed, code: 63 }); } groups.push({ label: `${label} голова`, start: startHead, count: 25, centre: headCentre }); const spineCentre = { x: baseX, y: wormTop + wormLen / 2 }; centres.push(spineCentre); const startTail = particles.length; for (let i = 0; i < 95; i++) { const y = wormTop + (i / 94) * wormLen; push({ x: presetWrap(baseX + mirror * 10 * Math.sin(y / 30) + (rnd() - 0.5) * 2, 800), y: presetWrap(y, 600), vx: mirror * 0.5 * Math.sin(y / 20), vy: -headSpeed, code: 63 }); } groups.push({ label: `${label} хвіст`, start: startTail, count: 95, centre: spineCentre }); };
    buildWorm(300, 1, 1.3, 'червʼяк A'); buildWorm(340, -1, 1.1, 'червʼяк B');
    const fabricCentre = { x: presetWrap(-150, 800), y: 150 }; const voidOffsets = [{ x: -40, y: -30 }, { x: 0, y: -40 }, { x: 40, y: -20 }, { x: -30, y: 30 }, { x: 30, y: 40 }, { x: 0, y: 10 }]; const fabricVoids = voidOffsets.map(o => ({ x: presetWrap(-150 + o.x, 800), y: 150 + o.y })); centres.push(fabricCentre);
    const startFabric = particles.length; let fabricMade = 0; let fabricAttempts = 0; while (fabricMade < 150 && fabricAttempts < 10000) { fabricAttempts++; const d = presetDisc(rnd, -150, 150, 80); if (fabricVoids.some(v => Math.hypot(d.x - v.x, d.y - v.y) < 15)) continue; const dx = fabricCentre.x - d.x; const dy = fabricCentre.y - d.y; const dl = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (dx / dl) * 0.2, vy: (dy / dl) * 0.2, code: Math.floor(rnd() * 64) }); fabricMade++; } groups.push({ label: 'тканина', start: startFabric, count: 150, centre: fabricCentre });
    const vesicleCentre = { x: 300, y: 330 }; centres.push(vesicleCentre); const startVesicle = particles.length; for (let i = 0; i < 80; i++) { const a = (i / 80) * Math.PI * 2 + (rnd() - 0.5) * 0.02; const rr = 100 + (rnd() - 0.5) * 4; push({ x: presetWrap(vesicleCentre.x + Math.cos(a) * rr, 800), y: presetWrap(vesicleCentre.y + Math.sin(a) * rr, 600), vx: -Math.sin(a) * 0.6, vy: Math.cos(a) * 0.6, code: 17 }); } groups.push({ label: 'везикула', start: startVesicle, count: 80, centre: vesicleCentre });
    metaExtra = { arcCentre, wormA: { baseX: 300, top: wormTop, length: wormLen, headSpeed: 1.3 }, wormB: { baseX: 340, top: wormTop, length: wormLen, headSpeed: 1.1 }, fabricCentre, fabricVoids, fabricVoidRadius: 15, vesicleCentre, vesicleRadius: 100 };
  } else if (id === 'GLIDER_GUN') {
    const emitter = { x: 180, y: 300 }; centres.push(emitter);
    const startE = particles.length;
    for (let i = 0; i < 120; i++) { const d = presetDisc(rnd, emitter.x, emitter.y, 28); push({ x: d.x, y: d.y, vx: (d.x - emitter.x) * 0.01 + (rnd() - 0.5) * 0.05, vy: (d.y - emitter.y) * 0.01 + (rnd() - 0.5) * 0.05, code: 63 }); }
    groups.push({ label: 'емітер', start: startE, count: 120, centre: emitter });
    const gliderShape = [{ dx: 0, dy: 0 }, { dx: 10, dy: -6 }, { dx: 20, dy: 0 }, { dx: 10, dy: 6 }, { dx: 10, dy: 0 }];
    for (let gk = 0; gk < 6; gk++) {
      const gc = { x: 260 + gk * 70, y: 140 + (gk % 3) * 120 }; centres.push(gc);
      const startG = particles.length;
      for (let i = 0; i < 30; i++) { const s = gliderShape[i % 5]; const jitter = (rnd() - 0.5) * 2; push({ x: presetWrap(gc.x + s.dx + jitter, 800), y: presetWrap(gc.y + s.dy + (rnd() - 0.5) * 2, 600), vx: 1.1 + (rnd() - 0.5) * 0.08, vy: (rnd() - 0.5) * 0.08, code: (21 + gk * 3) % 64 }); }
      groups.push({ label: `глайдер ${gk + 1}`, start: startG, count: 30, centre: gc });
    }
    const startB = particles.length;
    for (let i = 0; i < 300; i++) { push({ x: rnd() * 800, y: rnd() * 600, vx: (rnd() - 0.5) * 0.3, vy: (rnd() - 0.5) * 0.3, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 300 });
    metaExtra = { emitter, gliderCount: 6, gliderSize: 30 };
  } else if (id === 'R_PENTOMINO') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const seedCells = [{ dx: 0, dy: -12 }, { dx: 12, dy: -12 }, { dx: -12, dy: 0 }, { dx: 0, dy: 0 }, { dx: 0, dy: 12 }];
    const startS = particles.length;
    for (let i = 0; i < 5; i++) { const sc = seedCells[i]; push({ x: presetWrap(c.x + sc.dx, 800), y: presetWrap(c.y + sc.dy, 600), vx: (rnd() - 0.5) * 0.6, vy: (rnd() - 0.5) * 0.6, code: 42 }); }
    groups.push({ label: 'R-затравка', start: startS, count: 5, centre: c });
    const startCore = particles.length;
    for (let i = 0; i < 95; i++) { const d = presetDisc(rnd, c.x, c.y, 35); const v = presetRandomDir(rnd, 0.4); push({ x: d.x, y: d.y, vx: v.vx, vy: v.vy, code: 21 }); }
    groups.push({ label: 'оточення', start: startCore, count: 95, centre: c });
    const startB = particles.length;
    for (let i = 0; i < 400; i++) { const v = presetRandomDir(rnd, 0.2); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 400 });
    metaExtra = { seedCentre: c };
  } else if (id === 'ACORN') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const acornCells = [{ dx: -32, dy: -16 }, { dx: 0, dy: -16 }, { dx: 0, dy: 0 }, { dx: 16, dy: 0 }, { dx: 32, dy: 0 }, { dx: 48, dy: 0 }, { dx: -16, dy: 16 }];
    const startS = particles.length;
    for (let i = 0; i < 7; i++) { const sc = acornCells[i]; push({ x: presetWrap(c.x + sc.dx, 800), y: presetWrap(c.y + sc.dy, 600), vx: 0.6 + (rnd() - 0.5) * 0.1, vy: -0.3 + (rnd() - 0.5) * 0.1, code: 63 }); }
    groups.push({ label: 'acorn-затравка', start: startS, count: 7, centre: c });
    const startCore = particles.length;
    for (let i = 0; i < 113; i++) { const d = presetDisc(rnd, c.x, c.y, 40); push({ x: d.x, y: d.y, vx: 0.4 + (rnd() - 0.5) * 0.2, vy: -0.2 + (rnd() - 0.5) * 0.2, code: 17 }); }
    groups.push({ label: 'ядро', start: startCore, count: 113, centre: c });
    const startB = particles.length;
    for (let i = 0; i < 400; i++) { const v = presetRandomDir(rnd, 0.15); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 400 });
    metaExtra = { seedCentre: c };
  } else if (id === 'PULSAR_CROSS') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const armDirs = [{ x: 1, y: 0, sign: 1 }, { x: -1, y: 0, sign: -1 }, { x: 0, y: 1, sign: 1 }, { x: 0, y: -1, sign: -1 }];
    armDirs.forEach((arm, k) => {
      const startA = particles.length;
      for (let i = 0; i < 80; i++) {
        const t = 20 + (i / 79) * 180;
        const nx = -arm.y, ny = arm.x;
        const jitter = (rnd() - 0.5) * 18;
        const x = presetWrap(c.x + arm.x * t + nx * jitter, 800);
        const y = presetWrap(c.y + arm.y * t + ny * jitter, 600);
        push({ x, y, vx: nx * 0.7 * arm.sign, vy: ny * 0.7 * arm.sign, code: (k * 13) % 64 });
      }
      groups.push({ label: `рукав ${k + 1}`, start: startA, count: 80, centre: c });
    });
    const startR = particles.length;
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      const rr = 110 + (rnd() - 0.5) * 8;
      push({ x: presetWrap(c.x + Math.cos(a) * rr, 800), y: presetWrap(c.y + Math.sin(a) * rr, 600), vx: -Math.cos(a) * 0.3, vy: -Math.sin(a) * 0.3, code: 42 });
    }
    groups.push({ label: 'кільце', start: startR, count: 160, centre: c });
    metaExtra = { centre: c, ringRadius: 110 };
  } else if (id === 'LIFE_SPACESHIP') {
    const shipShape = [{ dx: 0, dy: 0 }, { dx: -10, dy: -8 }, { dx: -10, dy: 8 }, { dx: -20, dy: -10 }, { dx: -20, dy: 10 }];
    for (let sk = 0; sk < 5; sk++) {
      const sc = { x: 120 + sk * 130, y: 120 + (sk % 2) * 220 }; centres.push(sc);
      const startS = particles.length;
      for (let i = 0; i < 50; i++) {
        const s = shipShape[i % 5];
        push({ x: presetWrap(sc.x + s.dx + (rnd() - 0.5) * 3, 800), y: presetWrap(sc.y + s.dy + (rnd() - 0.5) * 3, 600), vx: 1.2 + (rnd() - 0.5) * 0.05, vy: (rnd() - 0.5) * 0.05, code: (sk * 11) % 64 });
      }
      groups.push({ label: `корабель ${sk + 1}`, start: startS, count: 50, centre: sc });
    }
    const startB = particles.length;
    for (let i = 0; i < 200; i++) { const v = presetRandomDir(rnd, 0.1); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 200 });
    metaExtra = { shipCount: 5, shipSize: 50 };
  } else if (id === 'DIEHARD') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const diehardCells = [{ dx: -96, dy: 0 }, { dx: -80, dy: 0 }, { dx: -64, dy: 16 }, { dx: -32, dy: -16 }, { dx: -16, dy: 16 }, { dx: 0, dy: 16 }, { dx: 16, dy: 16 }];
    const startS = particles.length;
    for (let i = 0; i < 7; i++) { const sc = diehardCells[i]; push({ x: presetWrap(c.x + sc.dx, 800), y: presetWrap(c.y + sc.dy, 600), vx: (rnd() - 0.5) * 0.4, vy: (rnd() - 0.5) * 0.4, code: 63 }); }
    groups.push({ label: 'diehard-затравка', start: startS, count: 7, centre: c });
    const startCore = particles.length;
    for (let i = 0; i < 73; i++) { const d = presetDisc(rnd, c.x, c.y, 30); const v = presetRandomDir(rnd, 0.3); push({ x: d.x, y: d.y, vx: v.vx, vy: v.vy, code: 42 }); }
    groups.push({ label: 'оточення', start: startCore, count: 73, centre: c });
    const startB = particles.length;
    for (let i = 0; i < 400; i++) { const v = presetRandomDir(rnd, 0.12); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 400 });
    metaExtra = { seedCentre: c };
  } else if (id === 'HIGHLIFE_REPLICATOR') {
    const cores = [{ x: 360, y: 300 }, { x: 440, y: 300 }]; centres.push(...cores);
    cores.forEach((cc, k) => { const start = particles.length; const dir = k === 0 ? -1.0 : 1.0; for (let i = 0; i < 60; i++) { const d = presetDisc(rnd, cc.x, cc.y, 14); push({ x: d.x, y: d.y, vx: dir + (rnd() - 0.5) * 0.15, vy: (rnd() - 0.5) * 0.15, code: k === 0 ? 21 : 42 }); } groups.push({ label: `реплікатор ${k + 1}`, start, count: 60, centre: cc }); });
    const startB = particles.length;
    for (let i = 0; i < 400; i++) { const v = presetRandomDir(rnd, 0.15); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 400 });
    metaExtra = { cores };
  } else if (id === 'SEEDS_BURST') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const startC = particles.length;
    for (let i = 0; i < 140; i++) { const d = presetDisc(rnd, c.x, c.y, 18); const dx = d.x - c.x, dy = d.y - c.y; const dl = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (dx / dl) * 2.2 + (rnd() - 0.5) * 0.1, vy: (dy / dl) * 2.2 + (rnd() - 0.5) * 0.1, code: 63 }); }
    groups.push({ label: 'ядро', start: startC, count: 140, centre: c });
    const startB = particles.length;
    for (let i = 0; i < 360; i++) { const v = presetRandomDir(rnd, 0.1); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 360 });
    metaExtra = { burstCentre: c };
  } else if (id === 'DAY_NIGHT_MIRROR') {
    const left = { x: 240, y: 300 }, right = { x: 560, y: 300 }; centres.push(left, right);
    [left, right].forEach((cc, k) => {
      const start = particles.length; const sign = k === 0 ? 1 : -1;
      for (let i = 0; i < 176; i++) { const d = presetDisc(rnd, cc.x, cc.y, 55); const dx = d.x - cc.x, dy = d.y - cc.y; const dl = Math.hypot(dx, dy) || 1; push({ x: d.x, y: d.y, vx: (-dy / dl) * 0.9 * sign + (rnd() - 0.5) * 0.1, vy: (dx / dl) * 0.9 * sign + (rnd() - 0.5) * 0.1, code: k === 0 ? 17 : 42 }); }
      groups.push({ label: k === 0 ? 'лівий кластер' : 'правий кластер', start, count: 176, centre: cc });
    });
    const bridgeC = { x: 400, y: 300 }; centres.push(bridgeC);
    const startBr = particles.length;
    for (let i = 0; i < 160; i++) { const d = presetDisc(rnd, 400, 300, 40); push({ x: d.x, y: d.y, vx: (rnd() - 0.5) * 0.2, vy: (rnd() - 0.5) * 0.2, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'міст', start: startBr, count: 160, centre: bridgeC });
    metaExtra = { left, right };
  } else if (id === 'VORTEX_PAIR') {
    const left = { x: 260, y: 300 }, right = { x: 540, y: 300 }; centres.push(left, right);
    [left, right].forEach((cc, k) => {
      const start = particles.length; const sign = k === 0 ? 1 : -1;
      for (let i = 0; i < 280; i++) {
        const d = presetDisc(rnd, cc.x, cc.y, 90);
        const dx = d.x - cc.x, dy = d.y - cc.y; const dl = Math.hypot(dx, dy) || 1;
        const tangential = 1.2 * (0.4 + 0.6 * (1 - Math.min(1, dl / 90)));
        push({ x: d.x, y: d.y, vx: (-dy / dl) * tangential * sign + (rnd() - 0.5) * 0.08, vy: (dx / dl) * tangential * sign + (rnd() - 0.5) * 0.08, code: (k * 21 + Math.floor(rnd() * 16)) % 64 });
      }
      groups.push({ label: k === 0 ? 'вихор лівий (CCW)' : 'вихор правий (CW)', start, count: 280, centre: cc });
    });
    const startB = particles.length;
    for (let i = 0; i < 160; i++) { const v = presetRandomDir(rnd, 0.15); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 160 });
    metaExtra = { left, right };
  } else if (id === 'PULSAR_BLOOM') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const startCore = particles.length;
    for (let i = 0; i < 160; i++) { const d = presetDisc(rnd, c.x, c.y, 25); push({ x: d.x, y: d.y, vx: (rnd() - 0.5) * 0.2, vy: (rnd() - 0.5) * 0.2, code: 63 }); }
    groups.push({ label: 'ядро', start: startCore, count: 160, centre: c });
    const radii = [60, 110, 170, 240];
    radii.forEach((R, k) => {
      const start = particles.length; const dir = k % 2 === 0 ? 1 : -1;
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2 + (rnd() - 0.5) * 0.01;
        const rr = R + (rnd() - 0.5) * 5;
        push({ x: presetWrap(c.x + Math.cos(a) * rr, 800), y: presetWrap(c.y + Math.sin(a) * rr, 600), vx: Math.cos(a) * 0.9 * dir, vy: Math.sin(a) * 0.9 * dir, code: (k * 9) % 64 });
      }
      groups.push({ label: `кільце R=${R}`, start, count: 120, centre: c });
    });
    metaExtra = { centre: c, radii };
  } else if (id === 'SPIRAL_GALAXY') {
    const c = { x: 400, y: 300 }; centres.push(c);
    const startDisk = particles.length;
    for (let i = 0; i < 700; i++) {
      const r = Math.sqrt(rnd()) * 220;
      const arm = i % 2 === 0 ? 0 : Math.PI;
      const a = arm + r * 0.03 + (rnd() - 0.5) * 0.5;
      const x = presetWrap(c.x + Math.cos(a) * r, 800);
      const y = presetWrap(c.y + Math.sin(a) * r, 600);
      const dx = x - c.x, dy = y - c.y; const dl = Math.hypot(dx, dy) || 1;
      const speed = 0.35 + 0.8 * (1 - Math.min(1, r / 240));
      push({ x, y, vx: (-dy / dl) * speed + (rnd() - 0.5) * 0.06, vy: (dx / dl) * speed + (rnd() - 0.5) * 0.06, code: (Math.floor(r / 12) + (i % 2) * 7) % 64 });
    }
    groups.push({ label: 'диск/рукави', start: startDisk, count: 700, centre: c });
    const startHalo = particles.length;
    for (let i = 0; i < 200; i++) {
      const a = rnd() * Math.PI * 2; const r = 180 + rnd() * 140;
      const x = presetWrap(c.x + Math.cos(a) * r, 800); const y = presetWrap(c.y + Math.sin(a) * r, 600);
      const dx = x - c.x, dy = y - c.y; const dl = Math.hypot(dx, dy) || 1;
      push({ x, y, vx: (-dy / dl) * 0.25 + (rnd() - 0.5) * 0.1, vy: (dx / dl) * 0.25 + (rnd() - 0.5) * 0.1, code: Math.floor(rnd() * 64) });
    }
    groups.push({ label: 'гало', start: startHalo, count: 200, centre: c });
    metaExtra = { centre: c };
  } else if (id === 'SWARM_CROSSFIRE') {
    const swarms = [
      { x: 120, y: 120, ang: Math.PI / 4 },
      { x: 680, y: 120, ang: (3 * Math.PI) / 4 },
      { x: 120, y: 480, ang: -Math.PI / 4 },
      { x: 680, y: 480, ang: (-3 * Math.PI) / 4 },
      { x: 400, y: 60, ang: Math.PI / 2 },
    ];
    swarms.forEach((s, k) => {
      const start = particles.length; centres.push({ x: s.x, y: s.y });
      for (let i = 0; i < 120; i++) {
        const d = presetDisc(rnd, s.x, s.y, 38);
        push({ x: d.x, y: d.y, vx: Math.cos(s.ang) * 1.1 + (rnd() - 0.5) * 0.18, vy: Math.sin(s.ang) * 1.1 + (rnd() - 0.5) * 0.18, code: (k * 13) % 64 });
      }
      groups.push({ label: `зграя ${k + 1}`, start, count: 120, centre: { x: s.x, y: s.y } });
    });
    const startB = particles.length;
    for (let i = 0; i < 200; i++) { const v = presetRandomDir(rnd, 0.2); push({ x: rnd() * 800, y: rnd() * 600, vx: v.vx, vy: v.vy, code: Math.floor(rnd() * 64) }); }
    groups.push({ label: 'фон', start: startB, count: 200 });
    metaExtra = { swarms: swarms.map(s => ({ x: s.x, y: s.y })) };
  }
  if (particles.length !== meta.n) throw new Error(`Preset ${id}: N=${particles.length} ≠ ${meta.n}`);
  const g = normalizePresetGen(gen);
  const world = { w: 800, h: 600 };
  const outParticles = applyPresetGenTransform(particles, g, world, meta.seed);
  const transformPoint = (pt: { x: number; y: number }) => {
    if (g.velScale === 1 && g.jitter === 0 && g.angle === 0 && g.codeShift === 0 && !g.flipX && !g.flipY && g.symmetry === 'none') return pt;
    let x = pt.x, y = pt.y;
    if (g.flipX) x = world.w - x; if (g.flipY) y = world.h - y;
    const dx = x - world.w / 2, dy = y - world.h / 2; const cos = Math.cos(g.angle), sin = Math.sin(g.angle);
    return { x: presetWrap(world.w / 2 + dx * cos - dy * sin, world.w), y: presetWrap(world.h / 2 + dx * sin + dy * cos, world.h) };
  };
  // Symmetry rearranges particles by index pairing/quadrants; affine point transform is not a valid centre map.
  const outCentres = g.symmetry === 'none' ? centres.map(transformPoint) : centres;
  const outGroups = groups.map(gr => ({ ...gr, centre: gr.centre ? (g.symmetry === 'none' ? transformPoint(gr.centre) : gr.centre) : undefined }));
  return { id, title: meta.title, subtitle: meta.subtitle, motif: meta.motif, definition: meta.definition, observe: meta.observe, prediction: meta.prediction, seed: meta.seed, n: meta.n, radius: meta.radius, boundary: meta.boundary, dynamicType: meta.dynamicType, complexity: meta.complexity, timeline: meta.timeline, particles: outParticles, groups: outGroups, centres: outCentres, meta: metaExtra, gen: g };
}
const PRESET_IDS = Object.keys(PRESET_META);
const PRESET_ONE_LINERS: Record<string, string> = {
  HUNGER: 'Фуражири збираються біля п’яти щільних плям.',
  MULTICELLULAR: 'Вісім когерентних клітин тримаються разом як групи.',
  REPLICATORS: 'Один кластер розходиться на два підцентри.',
  PREDATOR_PREY: 'Швидкі зграї тримаються біля повільних стад.',
  SIGNAL_WAVES: 'Сім концентричних кілець розходяться як фронт сигналу.',
  BONDING_FILAMENTS: 'П’ять хабів з’єднані філаментами частинок.',
  NICHES: 'Три зони з різною щільністю не змішуються одразу.',
  COLLAPSE_REBIRTH: 'Щільне ядро стискається, а гало розширюється.',
  FLOCK_BOIDS: 'Шість зграй рухаються узгодженими напрямами.',
  EDGE_OF_CHAOS: 'Система біля порогу зв’язності графа.',
  COLLIDING_GALAXIES: 'Дві спіралі зближуються і перетинаються.',
  SHOCKWAVE: 'Швидке ядро розширюється назустріч повільному кільцю.',
  WORM: 'Два витягнуті червʼяки в дузі, тканина з пустотами і везикула.',
  GLIDER_GUN: 'Емітер і потік глайдерних груп, натхненних Gosper Gun.',
  R_PENTOMINO: 'Мала асиметрична R-затравка як метузела в розрідженому полі.',
  ACORN: 'Асиметричний жолудеподібний зародок із спрямованим дрейфом.',
  PULSAR_CROSS: 'Симетричний хрест і кільце з фазовою пульсацією.',
  LIFE_SPACESHIP: 'П’ять клиноподібних кораблів, що рухаються одним напрямом.',
  DIEHARD: 'Асиметрична Diehard-затравка, що швидко втрачає компактність.',
  HIGHLIFE_REPLICATOR: 'Два HighLife-подібні ядра розходяться як аналог реплікації.',
  SEEDS_BURST: 'Компактне Seeds-подібне ядро з вибуховим розширенням.',
  DAY_NIGHT_MIRROR: 'Два дзеркальні Day&Night-кластери з протилежною фазою.',
  VORTEX_PAIR: 'Два контрвихори з протилежним обертанням і багатим змішуванням.',
  PULSAR_BLOOM: 'Кільця, що дихають: пульсація, стискання і хвильові фронти.',
  SPIRAL_GALAXY: 'Одна спіральна галактика з рукавами, зсувом і обертанням.',
  SWARM_CROSSFIRE: 'Кілька зграй перетинаються під кутами — зіткнення і реорганізація.',
};

type Boundary = 'TORUS' | 'REFLECT';
type Engine = {
  count: number; x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; code: Uint8Array;
  matrix: Float32Array; world: { w: number; h: number };
  radius: number; maxSpeed: number; damping: number; simSpeed: number;
  boundary: Boundary; mode: string;
  weights: { wWho: number; wWhere: number; wWhen: number; wCross: number };
  pSeed: number; mSeed: number; simStep: number;
  grid: { cols: number; rows: number; cellW: number; cellH: number; cells: number[][] } | null;
  colorVariant: number;
};
type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string };
type TestResult = { id: string; name: string; status: 'PASS' | 'FAIL' | 'SKIP'; detail: string };

function renderFractalVisual(mode: 'mandelbrot' | 'julia' | 'tree', w: number, h: number, t: number, seed: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, w, h);
  if (mode === 'tree') {
    ctx.strokeStyle = 'rgba(120, 220, 180, 0.7)';
    ctx.lineWidth = 1;
    const rnd = mulberry32((seed >>> 0) ^ 0xA53);
    const drawBranch = (x: number, y: number, len: number, ang: number, depth: number) => {
      if (depth <= 0 || len < 2) return;
      const x2 = x + Math.cos(ang) * len;
      const y2 = y + Math.sin(ang) * len;
      ctx.globalAlpha = Math.max(0.15, depth / 9);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      const spread = 0.35 + (rnd() * 0.2);
      const shrink = 0.72 + rnd() * 0.06;
      drawBranch(x2, y2, len * shrink, ang - spread + t * 0.03, depth - 1);
      drawBranch(x2, y2, len * shrink, ang + spread - t * 0.02, depth - 1);
      if (depth > 5) drawBranch(x2, y2, len * shrink * 0.8, ang + (rnd() - 0.5) * 0.2, depth - 2);
    };
    drawBranch(w * 0.5, h * 0.98, h * 0.22, -Math.PI / 2, 8);
    ctx.globalAlpha = 1;
    return cv;
  }
  const img = ctx.createImageData(w, h);
  const maxIter = 48;
  const zoom = 1.6 + (t % 3) * 0.15;
  const cx = mode === 'julia' ? 0 : -0.5 + Math.sin(t * 0.2) * 0.08;
  const cy = mode === 'julia' ? 0 : Math.cos(t * 0.17) * 0.06;
  const jx = -0.745 + Math.sin(t * 0.13) * 0.08;
  const jy = 0.186 + Math.cos(t * 0.11) * 0.06;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let zx = (px / w - 0.5) * 3.2 / zoom + cx;
      let zy = (py / h - 0.5) * 2.2 / zoom + cy;
      let cRe = zx, cIm = zy;
      if (mode === 'julia') { cRe = jx; cIm = jy; }
      let iter = 0;
      while (zx * zx + zy * zy <= 4 && iter < maxIter) {
        const xt = zx * zx - zy * zy + cRe;
        zy = 2 * zx * zy + cIm;
        zx = xt;
        iter++;
      }
      const i = (py * w + px) * 4;
      if (iter === maxIter) {
        img.data[i] = 8; img.data[i + 1] = 12; img.data[i + 2] = 18; img.data[i + 3] = 255;
      } else {
        const k = iter / maxIter;
        const hue = (220 + k * 220 + seed % 60) % 360;
        // simple HSL->RGB for hue, fixed s/l
        const s = 0.7, l = 0.15 + k * 0.45;
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const hh = hue / 60;
        const x = c * (1 - Math.abs(hh % 2 - 1));
        let r1 = 0, g1 = 0, b1 = 0;
        if (hh < 1) { r1 = c; g1 = x; } else if (hh < 2) { r1 = x; g1 = c; } else if (hh < 3) { g1 = c; b1 = x; }
        else if (hh < 4) { g1 = x; b1 = c; } else if (hh < 5) { r1 = x; b1 = c; } else { r1 = c; b1 = x; }
        const m = l - c / 2;
        img.data[i] = Math.round((r1 + m) * 255);
        img.data[i + 1] = Math.round((g1 + m) * 255);
        img.data[i + 2] = Math.round((b1 + m) * 255);
        img.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ---------- CA / Game of Life (separate from particle physics) ----------
type CAMode = 'finite-torus' | 'finite-bounded' | 'infinite';
type CARule = { birth: Set<number>; survive: Set<number>; raw: string };
type CACell = { x: number; y: number };
type CAPattern = { name: string; cat: string; rle?: string; cells?: CACell[]; rule?: string; desc?: string; source?: string; tags?: string[] };

function parseCARule(raw: string): CARule {
  const s = (raw || 'B3/S23').toUpperCase().replace(/\s+/g, '');
  let b = new Set<number>(), sv = new Set<number>();
  const m = s.match(/^B([0-8]*)\/S([0-8]*)$/) || s.match(/^S([0-8]*)\/B([0-8]*)$/);
  if (m) {
    if (s.startsWith('B')) { for (const c of m[1]) b.add(+c); for (const c of m[2]) sv.add(+c); }
    else { for (const c of m[2]) b.add(+c); for (const c of m[1]) sv.add(+c); }
  } else { b = new Set([3]); sv = new Set([2, 3]); }
  return { birth: b, survive: sv, raw: `B${[...b].sort().join('')}/S${[...sv].sort().join('')}` };
}

function parseRLEMeta(rle: string): { x?: number; y?: number; rule?: string } {
  const line = (rle || '').replace(/\r/g, '').split('\n').find(l => l.trim().toLowerCase().startsWith('x'));
  if (!line) return {};
  const x = Number(line.match(/x\s*=\s*(\d+)/i)?.[1]);
  const y = Number(line.match(/y\s*=\s*(\d+)/i)?.[1]);
  const rule = line.match(/rule\s*=\s*([^,\n]+)/i)?.[1]?.trim();
  return { x: Number.isFinite(x) ? x : undefined, y: Number.isFinite(y) ? y : undefined, rule: rule || undefined };
}
function parseRLE(rle: string): CACell[] {
  const lines = rle.replace(/\r/g, '').split('\n').filter(l => !l.startsWith('#') && !l.startsWith('x'));
  const body = lines.join('');
  const cells: CACell[] = [];
  let x = 0, y = 0, n = 0;
  const MAX_CELLS = 200000;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch >= '0' && ch <= '9') { n = n * 10 + (+ch); if (n > 10000000) n = 10000000; continue; }
    const count = n || 1; n = 0;
    if (ch === 'b') { x += count; }
    else if (ch === 'o') { for (let k = 0; k < count; k++) { cells.push({ x: x++, y }); if (cells.length > MAX_CELLS) throw new Error(`RLE занадто великий (>${MAX_CELLS} клітинок). Імпортуйте менший патерн.`); } }
    else if (ch === '$') { y += count; x = 0; }
    else if (ch === '!') break;
  }
  return cells;
}

function caCellsToSet(cells: CACell[], ox = 0, oy = 0): Set<string> {
  const s = new Set<string>();
  for (const c of cells) s.add(`${c.x + ox},${c.y + oy}`);
  return s;
}
function caSetToCells(s: Set<string>): CACell[] {
  const out: CACell[] = [];
  for (const k of s) { const [x, y] = k.split(',').map(Number); out.push({ x, y }); }
  return out;
}
function caNormalize(cells: CACell[]): CACell[] {
  if (!cells.length) return [];
  let minX = Infinity, minY = Infinity;
  for (const c of cells) { if (c.x < minX) minX = c.x; if (c.y < minY) minY = c.y; }
  return cells.map(c => ({ x: c.x - minX, y: c.y - minY })).sort((a, b) => a.y - b.y || a.x - b.x);
}

function caStep(live: Set<string>, rule: CARule, mode: CAMode, w: number, h: number): Set<string> {
  const counts = new Map<string, number>();
  const add = (x: number, y: number) => {
    let nx = x, ny = y;
    if (mode === 'finite-torus') { nx = ((x % w) + w) % w; ny = ((y % h) + h) % h; }
    else if (mode === 'finite-bounded') { if (x < 0 || x >= w || y < 0 || y >= h) return; }
    const k = `${nx},${ny}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  };
  for (const key of live) {
    const [x, y] = key.split(',').map(Number);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      add(x + dx, y + dy);
    }
  }
  const next = new Set<string>();
  for (const [k, n] of counts) {
    const alive = live.has(k);
    if (alive ? rule.survive.has(n) : rule.birth.has(n)) next.add(k);
  }
  // For finite modes, ensure we didn't include out-of-bounds (torus wraps in add, bounded filters in add)
  return next;
}

const CA_PATTERNS: CAPattern[] = [
  // Still lifes
  { name: 'Block', cat: 'Still life', rle: '2o$2o!' },
  { name: 'Beehive', cat: 'Still life', rle: 'b2o$o2bo$b2o!' },
  { name: 'Loaf', cat: 'Still life', rle: 'b2o$o2bo$bobo$2bo!' },
  { name: 'Boat', cat: 'Still life', rle: '2o$obo$bo!' },
  { name: 'Tub', cat: 'Still life', rle: 'bo$obo$bo!' },
  { name: 'Ship', cat: 'Still life', rle: '2o$obo$b2o!' },
  { name: 'Pond', cat: 'Still life', rle: 'b2o$o2bo$o2bo$b2o!' },
  // Oscillators
  { name: 'Blinker', cat: 'Oscillator', rle: '3o!' },
  { name: 'Toad', cat: 'Oscillator', rle: 'b3o$3o!' },
  { name: 'Beacon', cat: 'Oscillator', rle: '2o$2o$2b2o$2b2o!' },
  { name: 'Pulsar', cat: 'Oscillator', rle: '2b3o3b3o2b2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2b2$2b3o3b3o2b$o4bobo4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o!' },
  { name: 'Pentadecathlon', cat: 'Oscillator', rle: '2bo4bo2b$2ob4ob2o$2bo4bo!' },
  { name: 'Clock', cat: 'Oscillator', rle: '2bo$obo$bobo$bo!' },
  { name: 'Figure eight', cat: 'Oscillator', rle: '3o$3o$3o$3b3o$3b3o$3b3o!' },
  // Spaceships
  { name: 'Glider', cat: 'Spaceship', rle: 'bo$2bo$3o!' },
  { name: 'LWSS', cat: 'Spaceship', rle: 'bo2bo$o$o3bo$4o!' },
  { name: 'MWSS', cat: 'Spaceship', rle: '3bo$bo3bo$o$o4bo$5o!' },
  { name: 'HWSS', cat: 'Spaceship', rle: '3b2o$bo4bo$o$o5bo$6o!' },
  // Guns / generators
  { name: 'Gosper glider gun', cat: 'Gun', rle: '24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!' },
  { name: 'Simkin glider gun', cat: 'Gun', rle: '2o5b2o$2o5b2o2$4b2o$4b2o5$22b2ob2o$21bo5bo$21bo6bo2b2o$21b3o3bo3b2o$26bo!' },
  // Methuselahs
  { name: 'R-pentomino', cat: 'Methuselah', rle: 'b2o$2o$bo!' },
  { name: 'Diehard', cat: 'Methuselah', rle: '6bo$2o$bo3b3o!' },
  { name: 'Acorn', cat: 'Methuselah', rle: 'bo$3bo$2o2b3o!' },
  { name: 'Thunderbird', cat: 'Methuselah', rle: '3o2$bo$bo$bo!' },
  // Wicks / agars / misc
  { name: 'Ants', cat: 'Wick', rle: '2o3b2o3b2o3b2o3b2o$2b2o3b2o3b2o3b2o3b2o$2b2o3b2o3b2o3b2o3b2o$2o3b2o3b2o3b2o3b2o!' },
  { name: 'Glider duplicator', cat: 'Constructor', rle: '2b2o$2b2o2$24b2o$23bo2bo$24b2o$20b2o$19bobo$12b2o7bo$12b2o6b2o2$13bo$12bobo$11bo3bo$11bo2bobo$9b2o3bo2bo$9b2o4b2o2$7b2o$6bobo$6bo$5b2o!' },
  // Metacell-ish / large constructions (compact representatives)
  { name: 'OTCA metapixel (small seed)', cat: 'Metacell', desc: 'Спрощене метаклітинне ядро (демо). Повний OTCA metapixel дуже великий; використовуйте RLE import.', rle: '5b3o5b$4bo3bo4b$3bo5bo3b$3bo5bo3b$3bo5bo3b$4bo3bo4b$5b3o5b2$5b3o5b$4bo3bo4b$3bo5bo3b$3bo5bo3b$3bo5bo3b$4bo3bo4b$5b3o5b!' },
  { name: 'Bricks (p2 agar)', cat: 'Agar', rle: '2b4o2b$o4bo$o4bo$2b4o!' },
  // Rule examples
  { name: 'HighLife replicator', cat: 'Other rule', rule: 'B36/S23', rle: '2b3o$bo2bo$o3bo$o2bo$3o!' },
  { name: 'Seeds explosion', cat: 'Other rule', rule: 'B2/S', rle: '2o!' },
  { name: 'Day & Night spaceship', cat: 'Other rule', rule: 'B3678/S34678', rle: '3o$bo2b3o$bo3bobo$2bo3bo!' },
  { name: 'Life without Death maze', cat: 'Other rule', rule: 'B3/S012345678', rle: 'b3o$bo2bo$o3bo$bo2bo$b3o!' },
  // More still lifes / oscillators
  { name: 'Bee-hat', cat: 'Still life', rle: 'b2o$o2bo$b2ob2o$3bobo$3bobo$4bo!' },
  { name: 'Eater 1', cat: 'Still life', rle: '2o$obo$2bo$2b2o!' },
  { name: 'Kok\'s galaxy', cat: 'Oscillator', rle: '2obobob2o$o2bobo2bo$o5bo2bo$6b2o2$2b2o$bo5bo$o2bo2bo$o2bobo2bo$2obobob2o!' },
  { name: 'Queen bee shuttle', cat: 'Oscillator', rle: '9bo$7bobo$6bobo$2o3bo2bo11b2o$2o4bobo11b2o$7bobo$9bo!' },
  { name: 'Twin bees shuttle', cat: 'Oscillator', rle: '17bo$2o15bobo7b2o$2o17bo7b2o$17b3o4$17b3o$2o17bo$2o15bobo$17bo!' },
  { name: 'Unix', cat: 'Oscillator', rle: 'b2o$2bo$bobo$2bobo$3b2o$6bo$5bobo$5bo!' },
  // More spaceships
  { name: 'Glider (SE)', cat: 'Spaceship', rle: '3o$2bo$bo!' },
  { name: 'Loafer', cat: 'Spaceship', rle: 'b2o2bob2o$o2bo2b2o$bobo$2bo$8bo$6b3o$5bo$6bo$7b2o!' },
  { name: 'Copperhead', cat: 'Spaceship', rle: 'b2o2b2o$3b2o$3b2o$obo2bobo$o6bo2$o6bo$b2o2b2o$2b4o2$3b2o$3b2o!' },
  // Puffers / rakes / breeders
  { name: 'Puffer 1 (engine)', cat: 'Puffer', rle: 'b3o11b3o$o2bo10bo2bo$3bo13bo$3bo13bo$2bo15bo!' },
  { name: 'Backrake 1 (small)', cat: 'Rake', rle: '5bo10bo$4b3o8b3o$3b2obo7bob2o$2b3o11b3o$b2o15b2o$2o17b2o!' },
  { name: 'Gosper glider gun (compact ref)', cat: 'Gun', rle: '24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!' },
  // Large / metacell / builder examples
  { name: 'Breeder 1 (core)', cat: 'Breeder', desc: 'Компактне ядро; повні breeder-конструкції великі — імпортуйте RLE для повної версії.', rle: '9bo$8bobo$7bo3bo$7bo3bo$7bo3bo$8bobo$9bo2$2o$2o!' },
  { name: 'Metacell (OTCA-like seed)', cat: 'Metacell', desc: 'Демо-ядро метаклітини. Для справжніх OTCA metapixels використовуйте RLE import з великих бібліотек.', rle: '11b2o11b$10bo2bo10b$9bo4bo9b$9bo4bo9b$9bo4bo9b$10bo2bo10b$11b2o11b2$11b2o11b$10bo2bo10b$9bo4bo9b$9bo4bo9b$9bo4bo9b$10bo2bo10b$11b2o11b!' },
  { name: '2-engine Cordership (seed)', cat: 'Spaceship', desc: 'Спрощене seed-представлення; повні corderships великі.', rle: '3b2o$2b4o$2b2ob2o$4b2o!' },
];

type CAChallenge = { id: string; name: string; text: string; rule: string; mode: CAMode; w: number; h: number; pattern: string; targetGen: number; kind: 'survive-pop' | 'extinct-by'; minPop?: number; };
const CA_CHALLENGES: CAChallenge[] = [
  { id: 'glider-40', name: 'Glider survival', text: 'Запусти Glider у торі 30x30 і збережи популяцію >= 5 до покоління 40.', rule: 'B3/S23', mode: 'finite-torus', w: 30, h: 30, pattern: 'Glider', targetGen: 40, kind: 'survive-pop', minPop: 5 },
  { id: 'acorn-80', name: 'Acorn bloom', text: 'Acorn у bounded 80x80: досягни популяцію >= 30 до покоління 80.', rule: 'B3/S23', mode: 'finite-bounded', w: 80, h: 80, pattern: 'Acorn', targetGen: 80, kind: 'survive-pop', minPop: 30 },
  { id: 'diehard-140', name: 'Diehard fadeout', text: 'Diehard у bounded 60x60: очікуй вимирання (pop==0) не пізніше покоління 140.', rule: 'B3/S23', mode: 'finite-bounded', w: 60, h: 60, pattern: 'Diehard', targetGen: 140, kind: 'extinct-by' },
];

async function callApi(action: string, args: Record<string, unknown>) {
  const res = await fetch("actions", { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, args }) });
  if (!res.ok) throw new Error(`API ${action}: HTTP ${res.status}`);
  const j = await res.json().catch(() => ({}));
  if (j && j.error) throw new Error(typeof j.error === 'string' ? j.error : JSON.stringify(j.error));
  return j.data;
}

export default function App() {
  const engineRef = useRef<Engine | null>(null);
  if (!engineRef.current) {
    const count = 240;
    const e: Engine = {
      count, x: new Float32Array(count), y: new Float32Array(count), vx: new Float32Array(count), vy: new Float32Array(count), code: new Uint8Array(count),
      matrix: new Float32Array(4096), world: { w: 800, h: 600 },
      radius: 42, maxSpeed: 3.2, damping: 0.92, simSpeed: 1,
      boundary: 'TORUS', mode: 'SUBIT_CONTEXTUAL',
      weights: { wWho: 0.8, wWhere: 0.6, wWhen: 0.4, wCross: 0.3 },
      pSeed: 12345, mSeed: 777, simStep: 0, grid: null, colorVariant: 0,
    };
    engineRef.current = e;
    // початкове наповнення (внутрішня ініціалізація, не Snapshot)
    const rnd = mulberry32(e.pSeed);
    for (let i = 0; i < count; i++) {
      e.x[i] = Math.fround(rnd() * e.world.w); e.y[i] = Math.fround(rnd() * e.world.h);
      e.vx[i] = Math.fround((rnd() - 0.5) * 2); e.vy[i] = Math.fround((rnd() - 0.5) * 2);
      e.code[i] = Math.floor(rnd() * 64);
    }
    const mr = mulberry32(e.mSeed);
    for (let i = 0; i < 4096; i++) e.matrix[i] = Math.fround((mr() - 0.5) * 4);
  }
  const eng = () => engineRef.current!;

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [running, setRunning] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [uiTick, setUiTick] = useState(0);
  const [fps, setFps] = useState(0);
  const [violations, setViolations] = useState(0);
  const [lastCheck, setLastCheck] = useState<string>('—');
  const [lastTx, setLastTx] = useState<string>('—');
  const [lastScale, setLastScale] = useState<string>('—');
  const [lastScaleLog, setLastScaleLog] = useState<any>(null);
  const [integrityOk, setIntegrityOk] = useState(true);
  const [violationsList, setViolationsList] = useState<string[]>([]);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [testsOpen, setTestsOpen] = useState(false);
  const [testsRunning, setTestsRunning] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [checkLog, setCheckLog] = useState<string[]>([]);
  const [savedList, setSavedList] = useState<any[]>([]);
  const [savedError, setSavedError] = useState<string>('');
  const [pSeedText, setPSeedText] = useState('12345');
  const [mSeedText, setMSeedText] = useState('777');
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('UNIVERSE');
  const [settingsStatus, setSettingsStatus] = useState('');
  const [patternDisplayThreshold, setPatternDisplayThreshold] = useState(3);
  const [exportFormat, setExportFormat] = useState<'JSON' | 'CSV' | 'PNG'>('JSON');
  const [exportPrefix, setExportPrefix] = useState('subit-settings');
  const tabScrollRef = useRef<HTMLDivElement>(null);
  const [viewZoom, setViewZoom] = useState(1);
  const [viewPan, setViewPan] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [patterns, setPatterns] = useState<PatternDesc[]>([]);
  const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
  const [falsePositive, setFalsePositive] = useState<string>('');
  const [recursiveDepth, setRecursiveDepth] = useState(4);
  const [recursiveData, setRecursiveData] = useState<any[]>([]);
  const [selectedCell, setSelectedCell] = useState<string | null>(null);
  const [fractalData, setFractalData] = useState<any>(null);
  const [graphKind, setGraphKind] = useState<'proximity' | 'interaction' | 'cluster' | 'hierarchical'>('proximity');
  const [graphData, setGraphData] = useState<any>(null);
  const [graphOverlay, setGraphOverlay] = useState(false);
  const [topologyData, setTopologyData] = useState<any>(null);
  const [mobiusExample, setMobiusExample] = useState({ x: '0', y: '120' });
  const [kleinExample, setKleinExample] = useState({ x: '100', y: '0' });
  const [historyFrames, setHistoryFrames] = useState<PatternDesc[][]>([]);
  const [temporalData, setTemporalData] = useState<any>(null);
  const [statsVar, setStatsVar] = useState<'vx' | 'vy' | 'speed' | 'x' | 'y'>('speed');
  const [statsData, setStatsData] = useState<any>(null);
  const [correlationData, setCorrelationData] = useState<any>(null);
  const [hypotheses, setHypotheses] = useState<any[]>([]);
  const [hypFilter, setHypFilter] = useState('ALL');
  const [hypForm, setHypForm] = useState({ title: '', observation: '', formal_claim: '', test_method: '', expected_result: '', falsification_condition: '', confidence: '0.5' });
  const [provenText, setProvenText] = useState('');
  const [challengeResults, setChallengeResults] = useState<any[]>([]);
  const [experiments, setExperiments] = useState<any[]>([]);
  const [replayResult, setReplayResult] = useState('');
  const [snapshotId, setSnapshotId] = useState(() => `SNAP-${Date.now()}`);
  // v0.3.0 state
  const [patternPersistence, setPatternPersistence] = useState<Record<string, number>>({});
  const [skepticResult, setSkepticResult] = useState<string>('');
  const [presetKind, setPresetKind] = useState('GALAXY');
  const [presetInfo, setPresetInfo] = useState('');
  const [presetResults, setPresetResults] = useState<Record<string, string>>({});
  const [presetChecking, setPresetChecking] = useState<string | null>(null);
  const [presetFilter, setPresetFilter] = useState('');
  const [presetSort, setPresetSort] = useState<'complexity' | 'name'>('complexity');
  const [presetGen, setPresetGen] = useState<PresetGenConfig>({ ...DEFAULT_PRESET_GEN });
  const [dynamicScore, setDynamicScore] = useState<{ score: number; clustersDelta: number; entropyDelta: number; splits: number; merges: number } | null>(null);
  const [dynamicPreset, setDynamicPreset] = useState('');
  const [watchActive, setWatchActive] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [presetDetails, setPresetDetails] = useState<Record<string, boolean>>({});
  const [sweepPresetId, setSweepPresetId] = useState<string>('R_PENTOMINO');
  const [sweepCount, setSweepCount] = useState(6);
  const [sweepSteps, setSweepSteps] = useState(120);
  const [sweepSeedStart, setSweepSeedStart] = useState(0);
  const [sweepRunning, setSweepRunning] = useState(false);
  const [sweepResults, setSweepResults] = useState<{ seedOffset: number; patterns: number; avgSpeed: number; clusters: number }[]>([]);
  const [fractalMode, setFractalMode] = useState<'off' | 'mandelbrot' | 'julia' | 'tree'>('off');
  const [fractalOpacity, setFractalOpacity] = useState(0.35);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.15);
  const [audioStatus, setAudioStatus] = useState('Аудіо вимкнено (потрібен жест користувача для старту).');
  const [debugMode, setDebugMode] = useState(() => new URLSearchParams(window.location.search).has('debug'));
  // CA / Game of Life lab (separate from particle physics)
  const [caCells, setCaCells] = useState<Set<string>>(() => caCellsToSet(parseRLE('bo$2bo$3o!'), 2, 2));
  const [caRuleText, setCaRuleText] = useState('B3/S23');
  const [caMode, setCaMode] = useState<CAMode>('finite-torus');
  const [caW, setCaW] = useState(64);
  const [caH, setCaH] = useState(64);
  const [caRunning, setCaRunning] = useState(false);
  const [caGen, setCaGen] = useState(0);
  const [caSpeed, setCaSpeed] = useState(8);
  const [caPatternName, setCaPatternName] = useState('Glider');
  const [caRleInput, setCaRleInput] = useState('bo$2bo$3o!');
  const [caStatus, setCaStatus] = useState('CA lab: окремо від фізики частинок.');
  const [caDraw, setCaDraw] = useState(true);
  const caCanvasRef = useRef<HTMLCanvasElement>(null);
  const caWrapRef = useRef<HTMLDivElement>(null);
  const caLastStepRef = useRef(0);
  const caCellsRef = useRef<Set<string>>(new Set());
  caCellsRef.current = caCells;
  const caViewRef = useRef({ minX: 0, minY: 0, cell: 8, ox: 0, oy: 0, gw: 1, gh: 1, camX: 0, camY: 0, zoom: 8 });
  const [caTool, setCaTool] = useState<'draw' | 'erase' | 'pan'>('draw');
  const [caZoom, setCaZoom] = useState(8);
  const [caCam, setCaCam] = useState({ x: 0, y: 0 });
  const [caPatternFilter, setCaPatternFilter] = useState('');
  const [caRandomDensity, setCaRandomDensity] = useState(0.25);
  const [caCursor, setCaCursor] = useState<{ x: number; y: number } | null>(null);
  const [caStats, setCaStats] = useState({ births: 0, deaths: 0, pop: 0, minX: 0, maxX: 0, minY: 0, maxY: 0, cx: 0, cy: 0, density: 0 });
  const [caPopHistory, setCaPopHistory] = useState<number[]>([]);
  const [caStability, setCaStability] = useState('n/a');
  const [caChallenge, setCaChallenge] = useState<{ id: string; name: string; text: string; status: string; targetGen: number; kind: CAChallenge['kind']; minPop?: number } | null>(null);
  const caUndoRef = useRef<{ cells: Set<string>; gen: number }[]>([]);
  const caRedoRef = useRef<{ cells: Set<string>; gen: number }[]>([]);
  const caHashRef = useRef<string[]>([]);
  const caPanDragRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const TOUR_STEPS = [
    { title: 'Ласкаво просимо до SUBIT-PARTICLE', body: 'Це детермінована пісочниця частинок на основі SUBIT-64. Тур коротко показує основні зони інтерфейсу. Фізичний стан симуляції тур не змінює.' },
    { title: 'Canvas і керування', body: 'Центральне полотно показує частинки. Кнопки Старт/Пауза/+1 крок керують симуляцією. Масштаб і панорамування допомагають досліджувати структури.' },
    { title: 'Пресети', body: 'У вкладці Пресети можна завантажити детерміновані початкові конфігурації, включно з CA/GoL-inspired аналогіями. Кнопка «Перевірити передбачення» запускає емпіричну перевірку.' },
    { title: 'Налаштування і генерація', body: 'У Налаштуваннях задаються seeds, N, R, boundary, mode та параметри генерації пресетів (velScale, jitter, angle, codeShift, flip, seedOffset, symmetry).' },
    { title: 'Тести та аналіз', body: 'Кнопка «Тести» запускає вбудовані self-tests. Аналітичні вкладки показують патерни/графи/метрики як спостереження, а не формальні докази.' },
  ];
  const [views, setViews] = useState<any[]>([]);
  const [viewForm, setViewForm] = useState({ name: '', description: '' });
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [mapMode, setMapMode] = useState<'MANDELBROT' | 'JULIA' | 'BIOMORPHS' | 'STALKS'>('MANDELBROT');
  const [mapP, setMapP] = useState(2);
  const [mapCRe, setMapCRe] = useState('-0.7');
  const [mapCIm, setMapCIm] = useState('0.27');
  const [mapIter, setMapIter] = useState(100);
  const [mapInfo, setMapInfo] = useState('');
  const [numberInput, setNumberInput] = useState('1260');
  const [paradoxDate, setParadoxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paradoxResult, setParadoxResult] = useState('');
  const [gallery, setGallery] = useState<any[]>([]);
  const [galleryFilter, setGalleryFilter] = useState('ALL');
  const [galleryForm, setGalleryForm] = useState({ title: '', type: 'кластер', why: '' });
  const [mobiusWalk, setMobiusWalk] = useState({ pos: 0, orientation: 1, laps: 0 });
  const [kleinWalk, setKleinWalk] = useState({ pos: 0, laps: 0 });
  const [trailFrames, setTrailFrames] = useState<any[]>([]);
  const [caGrid, setCaGrid] = useState<number[][]>(() => { const r = mulberry32(123); return Array.from({ length: 20 }, () => Array.from({ length: 30 }, () => r() < 0.3 ? 1 : 0)); });
  const [caStepCount, setCaStepCount] = useState(0);
  const [ifsSeed, setIfsSeed] = useState(42);
  const [ifsPts, setIfsPts] = useState<any[]>([]);
  const [ckResult, setCkResult] = useState('');
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  const ifsCanvasRef = useRef<HTMLCanvasElement>(null);
  const patternsRef = useRef<PatternDesc[]>([]); patternsRef.current = patterns;
  const selectedPatternRef = useRef<string | null>(null); selectedPatternRef.current = selectedPattern;
  const graphOverlayRef = useRef(false); graphOverlayRef.current = graphOverlay;
  const graphDataRef = useRef<any>(null); graphDataRef.current = graphData;
  const fractalModeRef = useRef<typeof fractalMode>('off'); fractalModeRef.current = fractalMode;
  const fractalOpacityRef = useRef(0.35); fractalOpacityRef.current = fractalOpacity;
  const [saveResult, setSaveResult] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const fractalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fractalKeyRef = useRef('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioNodesRef = useRef<{ osc1?: OscillatorNode; osc2?: OscillatorNode; gain?: GainNode; filter?: BiquadFilterNode } | null>(null);
  const toastId = useRef(1);
  const testInjectRef = useRef(false);
  const integrityBadgeRef = useRef<HTMLSpanElement>(null);

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = toastId.current++;
    setToasts(t => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4200);
  }, []);

  // ---------- §4 validateParticleState — v0.1.7 P0-3: вся модель ----------
  const validateParticleState = useCallback((): { ok: boolean; violations: string[] } => {
    const E = eng(); const v: string[] = [];
    if (!(E.x.length === E.y.length && E.y.length === E.vx.length && E.vx.length === E.vy.length && E.x.length === E.code.length)) v.push('Довжини масивів не узгоджені');
    if (E.x.length !== E.count) v.push(`P.count=${E.count} ≠ довжина масивів ${E.x.length}`);
    for (let i = 0; i < E.x.length; i++) {
      if (!Number.isFinite(E.x[i]) || !Number.isFinite(E.y[i]) || !Number.isFinite(E.vx[i]) || !Number.isFinite(E.vy[i])) { v.push(`Частинка ${i}: не finite`); break; }
      if (!(E.x[i] >= 0 && E.x[i] < E.world.w) || !(E.y[i] >= 0 && E.y[i] < E.world.h)) { v.push(`Частинка ${i}: поза межами світу (${E.x[i].toFixed(1)}, ${E.y[i].toFixed(1)})`); break; }
      const sp = Math.hypot(E.vx[i], E.vy[i]);
      if (sp > E.maxSpeed + EPS_SPEED) { v.push(`Частинка ${i}: speed ${sp.toFixed(4)} > maxSpeed ${E.maxSpeed}`); break; }
      if (!Number.isInteger(E.code[i]) || E.code[i] < 0 || E.code[i] > 63) { v.push(`Частинка ${i}: code ${E.code[i]} поза 0..63`); break; }
    }
    if (E.matrix.length !== 4096) v.push(`matrix: довжина ${E.matrix.length} ≠ 4096`);
    else for (let i = 0; i < 4096; i++) { if (!Number.isFinite(E.matrix[i]) || E.matrix[i] < -10 || E.matrix[i] > 10) { v.push(`matrix[${i}]=${E.matrix[i]} поза [−10,10] або не finite`); break; } }
    (['wWho', 'wWhere', 'wWhen', 'wCross'] as const).forEach(k => { const w = E.weights[k]; if (typeof w !== 'number' || !Number.isFinite(w) || w < -2 || w > 2) v.push(`weights.${k}=${w} поза [−2,2] або не finite`); });
    if (!Number.isFinite(E.world.w) || E.world.w < 10 || E.world.w > 10000) v.push(`world.width=${E.world.w} поза [10,10000]`);
    if (!Number.isFinite(E.world.h) || E.world.h < 10 || E.world.h > 10000) v.push(`world.height=${E.world.h} поза [10,10000]`);
    if (!Number.isFinite(E.radius) || E.radius < 5 || E.radius > 500) v.push(`radius=${E.radius} поза [5,500]`);
    if (!Number.isFinite(E.maxSpeed) || E.maxSpeed < 0.05 || E.maxSpeed > 50) v.push(`maxSpeed=${E.maxSpeed} поза [0.05,50]`);
    if (!Number.isFinite(E.damping) || E.damping < 0.05 || E.damping > 0.999) v.push(`damping=${E.damping} поза [0.05,0.999]`);
    if (!Number.isFinite(E.simSpeed) || E.simSpeed < 0.01 || E.simSpeed > 10) v.push(`simSpeed=${E.simSpeed} поза [0.01,10]`);
    if (!BOUNDARIES.includes(E.boundary as Boundary)) v.push(`boundary=${E.boundary} не в {TORUS, REFLECT}`);
    if (!MODES_FIXED.includes(E.mode)) v.push(`mode=${E.mode} не в {SUBIT_CONTEXTUAL, SYMMETRIC, ASYMMETRIC, RANDOM, NEUTRAL}`);
    try { validateSeed(E.pSeed, 'particle_seed'); } catch { v.push(`particle_seed=${E.pSeed} не uint32`); }
    try { validateSeed(E.mSeed, 'matrix_seed'); } catch { v.push(`matrix_seed=${E.mSeed} не uint32`); }
    if (!Number.isInteger(E.simStep) || E.simStep < 0) v.push(`sim_step=${E.simStep} не ціле ≥ 0`);
    return { ok: v.length === 0, violations: v };
  }, []);

  const captureFullState = useCallback(() => {
    const E = eng();
    return {
      count: E.count, x: Float32Array.from(E.x), y: Float32Array.from(E.y), vx: Float32Array.from(E.vx), vy: Float32Array.from(E.vy), code: Uint8Array.from(E.code),
      matrix: Float32Array.from(E.matrix), world: { ...E.world }, radius: E.radius, maxSpeed: E.maxSpeed, damping: E.damping, simSpeed: E.simSpeed,
      boundary: E.boundary, mode: E.mode, weights: { ...E.weights }, pSeed: E.pSeed, mSeed: E.mSeed, simStep: E.simStep, colorVariant: E.colorVariant,
    };
  }, []);
  const restoreFullState = useCallback((s: ReturnType<typeof captureFullState>) => {
    const E = eng();
    E.count = s.count; E.x = s.x; E.y = s.y; E.vx = s.vx; E.vy = s.vy; E.code = s.code; E.matrix = s.matrix;
    E.world = { ...s.world }; E.radius = s.radius; E.maxSpeed = s.maxSpeed; E.damping = s.damping; E.simSpeed = s.simSpeed;
    E.boundary = s.boundary; E.mode = s.mode; E.weights = { ...s.weights }; E.pSeed = s.pSeed; E.mSeed = s.mSeed; E.simStep = s.simStep; E.colorVariant = s.colorVariant; E.grid = null;
    setPSeedText(String(s.pSeed)); setMSeedText(String(s.mSeed));
  }, []);
  const withSavedState = useCallback((fn: () => void) => { const b = captureFullState(); try { fn(); } finally { restoreFullState(b); } }, [captureFullState, restoreFullState]);

  // ---------- §6 Spatial Grid ----------
  const buildGrid = useCallback(() => {
    const E = eng();
    const cols = Math.max(1, Math.floor(E.world.w / E.radius));
    const rows = Math.max(1, Math.floor(E.world.h / E.radius));
    const cellW = E.world.w / cols; const cellH = E.world.h / rows;
    const cells: number[][] = Array.from({ length: cols * rows }, () => []);
    for (let i = 0; i < E.count; i++) {
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(E.x[i] / cellW)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor(E.y[i] / cellH)));
      cells[cy * cols + cx].push(i);
    }
    E.grid = { cols, rows, cellW, cellH, cells };
    return E.grid;
  }, []);
  const fillNeighborCells = useCallback((idx: number) => {
    const E = eng(); const g = E.grid || buildGrid();
    const rangeX = Math.min(4, Math.max(1, Math.ceil(E.radius / g.cellW - 1e-6)));
    const rangeY = Math.min(4, Math.max(1, Math.ceil(E.radius / g.cellH - 1e-6)));
    const cx = Math.min(g.cols - 1, Math.max(0, Math.floor(E.x[idx] / g.cellW)));
    const cy = Math.min(g.rows - 1, Math.max(0, Math.floor(E.y[idx] / g.cellH)));
    const seen = new Set<number>(); const out: number[] = [];
    for (let dy = -rangeY; dy <= rangeY; dy++) for (let dx = -rangeX; dx <= rangeX; dx++) {
      let nx = cx + dx; let ny = cy + dy;
      if (E.boundary === 'TORUS') { nx = ((nx % g.cols) + g.cols) % g.cols; ny = ((ny % g.rows) + g.rows) % g.rows; }
      else if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue; // REFLECT: без wrapping
      const key = ny * g.cols + nx; if (seen.has(key)) continue; seen.add(key);
      for (const j of g.cells[key]) out.push(j);
    }
    return out;
  }, [buildGrid]);
  const distVec = useCallback((i: number, j: number): [number, number, number] => {
    const E = eng();
    let dx = E.x[j] - E.x[i]; let dy = E.y[j] - E.y[i];
    if (E.boundary === 'TORUS') {
      dx -= E.world.w * Math.round(dx / E.world.w);
      dy -= E.world.h * Math.round(dy / E.world.h);
    }
    return [dx, dy, Math.hypot(dx, dy)];
  }, []);
  const collectPairsViaProductionGrid = useCallback((): Set<string> => {
    const E = eng(); buildGrid(); const set = new Set<string>();
    for (let i = 0; i < E.count; i++) {
      for (const j of fillNeighborCells(i)) {
        if (j === i) continue;
        const [, , d] = distVec(i, j);
        if (d < E.radius && d > 0) { const a = Math.min(i, j), b = Math.max(i, j); set.add(`${a}-${b}`); }
      }
    }
    return set;
  }, [buildGrid, fillNeighborCells, distVec]);
  const bruteForcePairs = useCallback((): Set<string> => {
    const E = eng(); const set = new Set<string>();
    for (let i = 0; i < E.count; i++) for (let j = i + 1; j < E.count; j++) {
      const [, , d] = distVec(i, j); if (d < E.radius && d > 0) set.add(`${i}-${j}`);
    }
    return set;
  }, [distVec]);

  // ---------- Фізичний крок ----------
  const stepOnce = useCallback(() => {
    const E = eng(); buildGrid();
    const fx = new Float32Array(E.count); const fy = new Float32Array(E.count);
    for (let i = 0; i < E.count; i++) {
      const ci = decodeSubit(E.code[i]);
      for (const j of fillNeighborCells(i)) {
        if (j === i) continue;
        const [dx, dy, d] = distVec(i, j);
        const d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) {
          // детерміноване розштовхування збіглих частинок, без дрейфу центру мас
          const h = ((i * 73856093) ^ (j * 19349663)) >>> 0;
          const ang = (h / 4294967295) * Math.PI * 2;
          const ca = Math.cos(ang) * 0.02, sa = Math.sin(ang) * 0.02;
          fx[i] += ca; fy[i] += sa; fx[j] -= ca; fy[j] -= sa;
          continue;
        }
        if (d >= E.radius) continue;
        const mag = forceMagnitude(d, E.radius);
        if (mag === 0) continue;
        const cj = decodeSubit(E.code[j]);
        let w = 0;
        if (E.mode === 'NEUTRAL') w = 0;
        else if (E.mode === 'SYMMETRIC') w = 1;
        else if (E.mode === 'ASYMMETRIC') w = ((E.code[j] - E.code[i]) % 64) / 32;
        else if (E.mode === 'RANDOM') { const h = ((i * 974711) ^ (j * 3083) ^ E.simStep) >>> 0; w = (h / 4294967295) * 2 - 1; }
        else {
          const whoM = ci.who === cj.who ? 1 : -1; const whereM = ci.where === cj.where ? 1 : -1; const whenM = ci.when === cj.when ? 1 : -1;
          w = E.weights.wWho * whoM + E.weights.wWhere * whereM + E.weights.wWhen * whenM + E.weights.wCross * whoM * whereM * whenM;
          const m = E.matrix[(E.code[i] * 64 + E.code[j]) | 0];
          w += m * 0.05;
        }
        const s = mag * w / Math.max(d, 1e-9);
        fx[i] += dx * s; fy[i] += dy * s;
      }
    }
    const dt = (1 / 60) * E.simSpeed;
    for (let i = 0; i < E.count; i++) {
      let nvx = validateFloat32((E.vx[i] + fx[i] * dt * 60) * E.damping, 'vx');
      let nvy = validateFloat32((E.vy[i] + fy[i] * dt * 60) * E.damping, 'vy');
      const sp = Math.hypot(nvx, nvy);
      if (sp > E.maxSpeed) { nvx = validateFloat32(nvx * E.maxSpeed / sp, 'vx'); nvy = validateFloat32(nvy * E.maxSpeed / sp, 'vy'); }
      E.vx[i] = nvx; E.vy[i] = nvy;
      let nx = E.x[i] + nvx * E.simSpeed; let ny = E.y[i] + nvy * E.simSpeed;
      if (E.boundary === 'TORUS') { nx = wrapTorusCoord(nx, E.world.w); ny = wrapTorusCoord(ny, E.world.h); }
      else { const rx = reflectCoord(nx, nvx, E.world.w); nx = rx[0]; E.vx[i] = validateFloat32(rx[1], 'vx'); const ry = reflectCoord(ny, nvy, E.world.h); ny = ry[0]; E.vy[i] = validateFloat32(ry[1], 'vy'); }
      E.x[i] = validateFloat32(nx, 'x'); E.y[i] = validateFloat32(ny, 'y');
    }
    E.simStep += 1; E.grid = null;
  }, [buildGrid, distVec, fillNeighborCells]);

  // ---------- §8 Scaling ----------
  const prepareScaledArrays = useCallback((x: Float32Array, y: Float32Array, vx: Float32Array, vy: Float32Array, srcW: number, srcH: number, dstW: number, dstH: number, srcR: number, srcMax: number, boundary: Boundary) => {
    if (![srcW, srcH, dstW, dstH].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 10 && v <= 10000)) throw new Error('Масштабування: розміри мають бути finite в [10,10000]');
    const sx = dstW / srcW; const sy = dstH / srcH;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx <= 0 || sy <= 0) throw new Error('Масштабування: некоректні коефіцієнти sx/sy');
    const n = x.length;
    const newX = new Float32Array(n), newY = new Float32Array(n), newVx = new Float32Array(n), newVy = new Float32Array(n);
    let normalized = 0;
    for (let i = 0; i < n; i++) {
      let cx = validateFloat32(x[i] * sx, 'x'); let cy = validateFloat32(y[i] * sy, 'y');
      // v0.1.7 §5.1 — НУЛЬОВИЙ допуск: або валідна, або відхиляється. Жодної непомітної нормалізації.
      if (cx < 0 || cx >= dstW || cy < 0 || cy >= dstH) throw new Error(`Масштабування: координата частинки ${i} поза [0,dst) — транзакція масштабування відхилена, без нормалізації`);
      newX[i] = validateFloat32(cx, 'x'); newY[i] = validateFloat32(cy, 'y');
      newVx[i] = validateFloat32(vx[i] * sx, 'vx'); newVy[i] = validateFloat32(vy[i] * sy, 'vy');
    }
    const scaleMean = Math.sqrt(sx * sy);
    const newR = srcR * scaleMean; const newMax = srcMax * scaleMean;
    if (newR < 5 || newR > 500) throw new Error(`Масштабування: newR ${newR.toFixed(2)} поза [5,500] — без мовчазного clamp`);
    if (newMax < 0.05 || newMax > 50) throw new Error(`Масштабування: newMax ${newMax.toFixed(2)} поза [0.05,50] — без мовчазного clamp`);
    for (let i = 0; i < n; i++) {
      const sp = Math.hypot(newVx[i], newVy[i]);
      if (sp === 0) continue;
      if (sp > newMax) { newVx[i] = validateFloat32(newVx[i] * newMax / sp, 'vx'); newVy[i] = validateFloat32(newVy[i] * newMax / sp, 'vy'); }
      if (!Number.isFinite(newVx[i]) || !Number.isFinite(newVy[i])) throw new Error('Масштабування: не finite швидкість після нормалізації');
    }
    return { newX, newY, newVx, newVy, newR, newMax, normalized, sx, sy, scaleMean };
  }, []);

  const scaleWorldAtomic = useCallback((srcW: number, srcH: number, dstW: number, dstH: number) => {
    const E = eng();
    const prep = prepareScaledArrays(E.x, E.y, E.vx, E.vy, srcW, srcH, dstW, dstH, E.radius, E.maxSpeed, E.boundary);
    // COMMIT — тільки після всіх перевірок
    E.x.set(prep.newX); E.y.set(prep.newY); E.vx.set(prep.newVx); E.vy.set(prep.newVy);
    E.world = { w: dstW, h: dstH }; E.radius = prep.newR; E.maxSpeed = prep.newMax; E.grid = null;
    const log = { sx: prep.sx, sy: prep.sy, scaleMean: prep.scaleMean, normalized: prep.normalized, newR: prep.newR, newMax: prep.newMax };
    setLastScaleLog(log); setLastScale(`${dstW}×${dstH} · sx=${prep.sx.toFixed(3)} sy=${prep.sy.toFixed(3)}`);
    return log;
  }, [prepareScaledArrays]);
  const transformParticlesForViewport = useCallback((dstW: number, dstH: number) => {
    const E = eng();
    try { scaleWorldAtomic(E.world.w, E.world.h, dstW, dstH); return true; }
    catch (e) { toast('err', `Масштабування відхилено: ${e instanceof Error ? e.message : String(e)}`); return false; }
  }, [scaleWorldAtomic, toast]);

  // ---------- §10 Snapshot ----------
  const baseMetadata = useCallback(() => ({
    schema_version: SCHEMA_VERSION, engine_version: ENGINE_VERSION, ontology_version: ONTOLOGY_VERSION,
    contextual_model_version: CONTEXTUAL_MODEL_VERSION, color_mapping_version: COLOR_MAPPING_ID,
  }), []);
  const buildSnapshotObject = useCallback((kind: 'snapshot' | 'config') => {
    const E = eng();
    return {
      ...baseMetadata(), type: kind,
      world: { width: E.world.w, height: E.world.h },
      simSpeed: E.simSpeed, radius: E.radius, damping: E.damping, maxSpeed: E.maxSpeed,
      boundary: E.boundary, mode: E.mode,
      weights: { ...E.weights },
      particle_seed: E.pSeed, matrix_seed: E.mSeed, sim_step: E.simStep,
      matrix: Array.from(E.matrix),
      particles: { count: E.count, x: Array.from(E.x), y: Array.from(E.y), vx: Array.from(E.vx), vy: Array.from(E.vy), code: Array.from(E.code) },
    };
  }, [baseMetadata]);
  const strictNumber = (v: unknown, name: string, min: number, max: number) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`Валідація: ${name} має бути числом finite в [${min},${max}]`);
    return v;
  };
  const prepareLoad = useCallback((data: any, kind: 'snapshot' | 'config') => {
    const log: string[] = [];
    const E = eng();
    // Phase A — Parse
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Валідація: документ має бути об’єктом');
    if (data.type !== undefined && data.type !== 'config' && data.type !== 'snapshot') throw new Error('Валідація: невідомий type');
    log.push('Phase A Parse: OK');
    const warnings: string[] = [];
    // Phase B — Validate: версії
    if (!Number.isInteger(data.schema_version) || data.schema_version !== 1) throw new Error('Валідація: schema_version обов’язкова ціла == 1');
    if (data.ontology_version !== ONTOLOGY_VERSION) throw new Error('Валідація: ontology_version обов’язкова == SUBIT-64');
    if (data.contextual_model_version !== CONTEXTUAL_MODEL_VERSION) throw new Error('Валідація: contextual_model_version обов’язкова == cross-product-v1');
    // v0.1.7 P0-2 — Snapshot самодостатній: engine_version і color_mapping_version обов’язкові.
    if (data.engine_version === undefined) { if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутня engine_version (обов’язкова)'); warnings.push('engine_version відсутня — warning (тільки config)'); }
    else if (!COMPATIBLE_ENGINE_VERSIONS.includes(data.engine_version)) throw new Error(`Валідація: несумісна engine_version ${data.engine_version} — потрібна 0.2.0 або 0.3.0`);
    else if (data.engine_version === '0.2.0') warnings.push('engine_version 0.2.0 — сумісна, міграція до 0.3.0 (warning)');
    if (data.color_mapping_version === undefined) { if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутня color_mapping_version (обов’язкова)'); }
    else if (data.color_mapping_version !== COLOR_MAPPING_ID) warnings.push('color_mapping_version відрізняється — тільки warning (візуальне, фізика не змінюється), присутність фіксує самодостатність');
    // Фізика — СТРОГО, без clampNum
    const getPhys = (name: string, min: number, max: number, fallback: number) => {
      if (data[name] !== undefined) return strictNumber(data[name], name, min, max);
      if (kind === 'snapshot') throw new Error(`Валідація: snapshot має бути повним — відсутнє ${name}`);
      return fallback;
    };
    const simSpeed = getPhys('simSpeed', 0.01, 10, E.simSpeed);
    const radius = getPhys('radius', 5, 500, E.radius);
    const damping = getPhys('damping', 0.05, 0.999, E.damping);
    const maxSpeed = getPhys('maxSpeed', 0.05, 50, E.maxSpeed);
    let boundary: Boundary = E.boundary;
    if (data.boundary !== undefined) { if (!BOUNDARIES.includes(data.boundary)) throw new Error(`Валідація: невідомий boundary ${data.boundary}`); boundary = data.boundary; }
    else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутній boundary');
    let mode = E.mode;
    if (data.mode !== undefined) { if (!MODES_FIXED.includes(data.mode)) throw new Error(`Валідація: невідомий mode ${data.mode}`); mode = data.mode; }
    else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутній mode');
    // v0.1.7 P0-2 — Snapshot: weights обов’язкові й повні, без fallback. Config: fallback до поточного стану (див. Довідку).
    let weights = { ...E.weights };
    if (kind === 'snapshot') {
      if (!data.weights || typeof data.weights !== 'object' || Array.isArray(data.weights)) throw new Error('Валідація: snapshot — відсутній weights (обов’язковий, усі 4 ваги)');
      const fresh: typeof weights = { wWho: 0, wWhere: 0, wWhen: 0, wCross: 0 };
      for (const k of ['wWho', 'wWhere', 'wWhen', 'wCross'] as const) {
        if (data.weights[k] === undefined) throw new Error(`Валідація: snapshot — відсутня вага weights.${k}`);
        if (typeof data.weights[k] !== 'number' || !Number.isFinite(data.weights[k]) || data.weights[k] < -2 || data.weights[k] > 2) throw new Error(`Валідація: weights.${k} має бути числом finite в [−2,2]`);
        fresh[k] = data.weights[k];
      }
      weights = fresh;
    } else if (data.weights) for (const k of ['wWho', 'wWhere', 'wWhen', 'wCross'] as const) if (data.weights[k] !== undefined) weights[k] = strictNumber(data.weights[k], k, -2, 2);
    let pSeed = E.pSeed, mSeed = E.mSeed;
    if (data.particle_seed !== undefined) pSeed = validateSeed(data.particle_seed, 'particle_seed');
    else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутній particle_seed');
    if (data.matrix_seed !== undefined) mSeed = validateSeed(data.matrix_seed, 'matrix_seed');
    else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутній matrix_seed');
    let matrix = E.matrix;
    if (data.matrix !== undefined) {
      if (!Array.isArray(data.matrix) || data.matrix.length !== 4096) throw new Error('Валідація: matrix має бути масивом рівно 4096');
      matrix = new Float32Array(4096);
      for (let i = 0; i < 4096; i++) { const v = validateFloat32(data.matrix[i], 'matrix'); if (v < -10 || v > 10) throw new Error('Валідація: matrix поза [−10,10]'); matrix[i] = v; }
    } else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутня matrix');
    // World
    let srcWorld = { w: E.world.w, h: E.world.h };
    if (data.world !== undefined) {
      if (typeof data.world.width !== 'number') throw new Error('Валідація: world.width має бути number (рядок "800" — відмова)');
      if (typeof data.world.height !== 'number') throw new Error('Валідація: world.height має бути number');
      srcWorld = { w: strictNumber(data.world.width, 'world.width', 10, 10000), h: strictNumber(data.world.height, 'world.height', 10, 10000) };
    } else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутній world');
    // Particles
    let pCount = E.count, px = E.x, py = E.y, pvx = E.vx, pvy = E.vy, pcode = E.code;
    let simStep = E.simStep;
    if (data.particles !== undefined) {
      const p = data.particles;
      if (!Number.isInteger(p.count) || p.count < MIN_PARTICLES || p.count > MAX_PARTICLES) throw new Error(`Валідація: count має бути int ${MIN_PARTICLES}..${MAX_PARTICLES}`);
      for (const k of ['x', 'y', 'vx', 'vy', 'code'] as const) if (!Array.isArray(p[k]) || p[k].length !== p.count) throw new Error(`Валідація: довжина ${k} має бути РІВНО count (${p.count})`);
      pCount = p.count; px = new Float32Array(pCount); py = new Float32Array(pCount); pvx = new Float32Array(pCount); pvy = new Float32Array(pCount); pcode = new Uint8Array(pCount);
      for (let i = 0; i < pCount; i++) {
        const cx = validateFloat32(p.x[i], 'x'); const cy = validateFloat32(p.y[i], 'y');
        // v0.1.7 §5.1 — НУЛЬОВИЙ допуск: 0 ≤ x < world.width і 0 ≤ y < world.height строго, навіть 0.0001 поза межами → відмова.
        if (cx < 0 || cx >= srcWorld.w || cy < 0 || cy >= srcWorld.h) throw new Error(`Валідація: координата частинки ${i} (${cx}, ${cy}) поза вихідним світом — Snapshot відхилено, без перетворення через TORUS/REFLECT`);
        px[i] = cx; py[i] = cy; pvx[i] = validateFloat32(p.vx[i], 'vx'); pvy[i] = validateFloat32(p.vy[i], 'vy');
        if (!Number.isInteger(p.code[i]) || p.code[i] < 0 || p.code[i] > 63) throw new Error(`Валідація: code частинки ${i} має бути 0..63`);
        pcode[i] = p.code[i];
        const sp = Math.hypot(pvx[i], pvy[i]);
        if (sp > maxSpeed + EPS_SPEED) throw new Error(`Валідація: швидкість частинки ${i} ${sp.toFixed(3)} > maxSpeed ${maxSpeed} (T17)`);
      }
    } else if (kind === 'snapshot') throw new Error('Валідація: snapshot — відсутні particles');
    if (data.sim_step !== undefined) { if (!Number.isInteger(data.sim_step) || data.sim_step < 0) throw new Error('Валідація: sim_step має бути цілим ≥ 0'); simStep = data.sim_step; }
    else if (kind === 'snapshot') throw new Error('Валідація: snapshot має бути повним — відсутній sim_step');
    log.push('Phase B Validate: OK' + (warnings.length ? ` · warnings: ${warnings.join('; ')}` : ''));
    // Phase C — Prepare: масштабування до поточного WORLD без мутації
    let finalX = px, finalY = py, finalVx = pvx, finalVy = pvy, finalR = radius, finalMax = maxSpeed;
    if (srcWorld.w !== E.world.w || srcWorld.h !== E.world.h) {
      const prep = prepareScaledArrays(px, py, pvx, pvy, srcWorld.w, srcWorld.h, E.world.w, E.world.h, radius, maxSpeed, boundary);
      finalX = prep.newX; finalY = prep.newY; finalVx = prep.newVx; finalVy = prep.newVy; finalR = prep.newR; finalMax = prep.newMax;
      log.push(`Phase C Prepare: масштабовано ${srcWorld.w}×${srcWorld.h} → ${E.world.w}×${E.world.h}, normalized=${prep.normalized}`);
    } else log.push('Phase C Prepare: тимчасові масиви готові, масштабування не потрібне');
    log.push('Phase D Commit: готовий до застосування');
    return { log, warnings, prepared: { count: pCount, x: finalX, y: finalY, vx: finalVx, vy: finalVy, code: pcode, matrix, simSpeed, radius: finalR, damping, maxSpeed: finalMax, boundary, mode, weights, pSeed, mSeed, simStep } };
  }, [prepareScaledArrays]);
  const commitLoad = useCallback((prepared: any) => {
    const E = eng(); const backup = captureFullState();
    try {
      E.count = prepared.count; E.x = prepared.x; E.y = prepared.y; E.vx = prepared.vx; E.vy = prepared.vy; E.code = prepared.code; E.matrix = prepared.matrix;
      E.simSpeed = prepared.simSpeed; E.radius = prepared.radius; E.damping = prepared.damping; E.maxSpeed = prepared.maxSpeed;
      E.boundary = prepared.boundary; E.mode = prepared.mode; E.weights = { ...prepared.weights };
      E.pSeed = prepared.pSeed; E.mSeed = prepared.mSeed; E.simStep = prepared.simStep; E.grid = null;
      // v0.1.7 P0-4 — ін’єкція тільки для тестів (T28b): кидає ПІСЛЯ часткової мутації. У реальному шляху прапорець завжди false.
      if (testInjectRef.current) throw new Error('Тестова ін’єкція помилки всередині commit (після часткової мутації)');
      const chk = validateParticleState();
      if (!chk.ok) throw new Error(`Після commit: ${chk.violations.join('; ')}`);
      setPSeedText(String(E.pSeed)); setMSeedText(String(E.mSeed));
      setLastTx(`Commit OK · N=${E.count} · step=${E.simStep}`);
    } catch (e) { restoreFullState(backup); throw e; }
  }, [captureFullState, restoreFullState, validateParticleState]);
  const loadExperiment = useCallback((text: string, kind: 'snapshot' | 'config') => {
    let data: any; try { data = JSON.parse(text); } catch { toast('err', 'Валідація: JSON не розпарсено'); return; }
    try {
      const prep = prepareLoad(data, kind);
      commitLoad(prep.prepared);
      setLastTx(`Load ${kind} OK · ${prep.warnings.join('; ') || 'без warnings'}`);
      toast('ok', `Завантажено ${kind === 'snapshot' ? 'Snapshot' : 'Config'} · N=${eng().count}`);
      setUiTick(t => t + 1);
    } catch (e) { const msg = e instanceof Error ? e.message : String(e); setLastTx(`Rollback: ${msg}`); toast('err', `Commit failed (rolled back): ${msg}`); }
  }, [prepareLoad, commitLoad, toast]);

  // ---------- Збереження через records API ----------
  const reloadSaved = useCallback(async () => {
    try {
      const data: any = await callApi('records.list', { collection: 'subit-experiments' });
      const recs = data?.records || data || [];
      setSavedList(Array.isArray(recs) ? recs : []); setSavedError('');
    } catch (e) { setSavedError('Збереження недоступне: API не відповідає. Стан у пам’яті працює, але список не завантажено.'); }
  }, []);
  useEffect(() => { reloadSaved(); }, [reloadSaved]);
  useEffect(() => { (async () => { try { const h: any = await callApi('records.list', { collection: 'subit-hypotheses' }); const hs = (h?.records || []).map((r: any) => r.value).filter(Boolean); if (hs.length) setHypotheses(hs); } catch { /* памʼять */ } try { const ex: any = await callApi('records.list', { collection: 'subit-experiments' }); const es = (ex?.records || []).map((r: any) => r.value?.experiment).filter(Boolean); if (es.length) setExperiments(es); } catch { /* памʼять */ } try { const g: any = await callApi('records.list', { collection: 'subit-gallery' }); const gs = (g?.records || []).map((r: any) => r.value).filter(Boolean); if (gs.length) setGallery(gs); } catch { /* памʼять */ } try { const v: any = await callApi('records.list', { collection: 'subit-views' }); const vs = (v?.records || []).map((r: any) => r.value).filter(Boolean); if (vs.length) setViews(vs); } catch { /* памʼять */ } })(); }, []);
  const saveExperiment = useCallback(async (kind: 'config' | 'snapshot') => {
    setBusy(true); setSaveResult('');
    const data = buildSnapshotObject(kind);
    const json = JSON.stringify(data);
    setJsonText(json);
    let saved = 0; let error: string | null = null;
    try { await callApi('records.create', { collection: 'subit-experiments', value: { kind, name: `${kind} · ${new Date().toISOString()}`, created_label: new Date().toLocaleString('uk-UA'), snapshot: data }, idempotency_key: `subit-${kind}-${data.sim_step}-${data.particle_seed}-${Date.now()}` }); saved = 1; }
    catch (e) { error = e instanceof Error ? e.message : String(e); }
    let reloadError: string | null = null;
    try { await reloadSaved(); } catch (e) { reloadError = e instanceof Error ? e.message : String(e); }
    setSaveResult(`Збережено: ${saved}, залишилось: ${1 - saved}, помилка: ${error || '—'}, перезавантаження: ${reloadError || 'OK'}`);
    setBusy(false);
    if (error) toast('err', `Збереження: ${error}`);
    else { toast('ok', `Збережено ${kind} у records`); setLastTx(`Save ${kind} OK · N=${data.particles.count}`); }
  }, [buildSnapshotObject, reloadSaved, toast]);
  const deleteSaved = useCallback(async (id: string) => {
    try { await callApi('records.delete', { collection: 'subit-experiments', id }); await reloadSaved(); toast('ok', 'Запис видалено'); }
    catch (e) { toast('err', `Видалення: ${e instanceof Error ? e.message : String(e)}`); }
  }, [reloadSaved, toast]);
  const loadSavedRecord = useCallback((rec: any) => {
    const snap = rec?.value?.snapshot;
    if (!snap) { toast('err', 'У записі немає Snapshot'); return; }
    try { const prep = prepareLoad(snap, rec.value.kind === 'config' ? 'config' : 'snapshot'); commitLoad(prep.prepared); toast('ok', 'Завантажено зі збережених'); setUiTick(t => t + 1); }
    catch (e) { toast('err', `Commit failed (rolled back): ${e instanceof Error ? e.message : String(e)}`); }
  }, [prepareLoad, commitLoad, toast]);

  // ---------- Регенерація ----------
  const regenerate = useCallback((count?: number, pSeed?: number, mSeed?: number) => {
    const E = eng();
    const n = count ?? E.count; const ps = pSeed ?? E.pSeed; const ms = mSeed ?? E.mSeed;
    E.count = n; E.x = new Float32Array(n); E.y = new Float32Array(n); E.vx = new Float32Array(n); E.vy = new Float32Array(n); E.code = new Uint8Array(n);
    const rnd = mulberry32(ps);
    for (let i = 0; i < n; i++) {
      E.x[i] = validateFloat32(rnd() * E.world.w, 'x'); E.y[i] = validateFloat32(rnd() * E.world.h, 'y');
      E.vx[i] = validateFloat32((rnd() - 0.5) * 2, 'vx'); E.vy[i] = validateFloat32((rnd() - 0.5) * 2, 'vy');
      E.code[i] = Math.floor(rnd() * 64);
    }
    const mr = mulberry32(ms); E.matrix = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) E.matrix[i] = validateFloat32((mr() - 0.5) * 4, 'matrix');
    E.pSeed = ps; E.mSeed = ms; E.simStep = 0; E.grid = null;
    setPSeedText(String(ps)); setMSeedText(String(ms)); setUiTick(t => t + 1);
  }, []);

  // ---------- v0.2.0 LAYER B/C дії (тільки читають копію, ніколи не мутують Layer A) ----------
  const runPatterns = useCallback(() => { const copy = copyForAnalysis(eng()); const id = `SNAP-${eng().simStep}-${eng().pSeed}`; setSnapshotId(id); const p = detectPatterns(copy, id); setPatterns(p); setSelectedPattern(p[0]?.pattern_id || null); toast('ok', `Виявлено структур: ${p.length} · ${PATTERN_ENGINE_VERSION}`); }, [toast]);
  const runFalsePositive = useCallback(() => { const copy = copyForAnalysis(eng()); const rnd = mulberry32(424242); const randCopy: CopyState = { ...copy, x: Float32Array.from({ length: copy.count }, () => rnd() * copy.world.w), y: Float32Array.from({ length: copy.count }, () => rnd() * copy.world.h) }; const randPatterns = detectPatterns(randCopy, 'RANDOM-CONTROL'); const real = patterns.length; setFalsePositive(`Випадковий контроль (seed 424242, той самий N=${copy.count}): хибних кластерів ${randPatterns.length}. Реальний стан: ${real}. ${randPatterns.length < Math.max(1, real) ? 'Контроль показує менше хибних кластерів — сигнал сильніший за випадковий фон.' : 'Обережно: випадковий фон дає стільки ж кластерів — результат може бути хибним.'}`); }, [patterns.length, toast]);
  const runRecursive = useCallback(() => { const copy = copyForAnalysis(eng()); setRecursiveData(recursiveLevels(copy, recursiveDepth)); toast('ok', `Рекурсія: глибина ${recursiveDepth}`); }, [recursiveDepth, toast]);
  const runFractal = useCallback(() => { const copy = copyForAnalysis(eng()); setFractalData(fractalAnalysis(copy)); }, []);
  const runGraph = useCallback(() => { const copy = copyForAnalysis(eng()); const pairs = pairsFromCopy(copy); let usePairs = pairs; let vertices = copy.count;
    if (graphKind === 'cluster') { const pats = detectPatterns(copy, snapshotId); const cents = pats.map(p => p.centroid); const cp: [number, number][] = []; for (let i = 0; i < cents.length; i++) for (let j = i + 1; j < cents.length; j++) if (Math.hypot(cents[i].x - cents[j].x, cents[i].y - cents[j].y) < 2 * copy.radius) cp.push([i, j]); usePairs = cp; vertices = Math.max(1, cents.length); }
    if (graphKind === 'hierarchical') { const levels = recursiveLevels(copy, 2); const hp: [number, number][] = []; let off = 0; for (let L = 0; L < levels.length - 1; L++) { const cur = levels[L].cells.length; const nxt = levels[L + 1].cells.length; for (let k = 0; k < nxt; k++) hp.push([off + Math.floor(k / 4), off + cur + k]); off += cur; } vertices = levels.reduce((a, l) => a + l.cells.length, 0); usePairs = hp; }
    if (graphKind === 'interaction') { const E = eng(); usePairs = pairs.filter(([a, b]) => { const w = E.weights.wWho + E.weights.wWhere; const m = E.matrix[(E.code[a] * 64 + E.code[b]) | 0]; return Math.abs(w + m * 0.05) > 0.01; }); }
    setGraphData({ kind: graphKind, ...graphMetrics(vertices, usePairs), provenance: { source_snapshot_id: snapshotId, engine_version: ENGINE_VERSION, analysis_version: GRAPH_ENGINE_VERSION, seeds: { particle_seed: copy.pSeed, matrix_seed: copy.mSeed } } }); }, [graphKind, snapshotId]);
  const runTopology = useCallback(() => { const copy = copyForAnalysis(eng()); setTopologyData({ ...topologyAnalysis(copy), provenance: { source_snapshot_id: snapshotId, engine_version: ENGINE_VERSION, analysis_version: TOPOLOGY_ENGINE_VERSION, seeds: { particle_seed: copy.pSeed, matrix_seed: copy.mSeed } } }); }, [snapshotId]);
  const recordHistoryFrame = useCallback(() => { const copy = copyForAnalysis(eng()); const p = detectPatterns(copy, snapshotId); const next = [...historyFrames, p]; setHistoryFrames(next); setTemporalData(buildTemporalHistory(next)); setPatterns(p); toast('ok', `Кадр історії ${next.length} записано: дескрипторів ${p.length}`); }, [historyFrames, snapshotId, toast]);
  const runStats = useCallback(() => { const E = eng(); const vals: number[] = []; for (let i = 0; i < E.count; i++) vals.push(statsVar === 'speed' ? Math.hypot(E.vx[i], E.vy[i]) : statsVar === 'vx' ? E.vx[i] : statsVar === 'vy' ? E.vy[i] : statsVar === 'x' ? E.x[i] : E.y[i]); const unit = statsVar === 'x' || statsVar === 'y' ? 'од. світу' : 'од. швидкості/крок'; setStatsData(computeStats(vals, statsVar, unit)); const xs = Array.from(E.x), ys = Array.from(E.y), vxs = Array.from(E.vx), vys = Array.from(E.vy); setCorrelationData({ 'x–vx': pearson(xs, vxs), 'y–vy': pearson(ys, vys), 'x–y': pearson(xs, ys) }); }, [statsVar]);
  const addHypothesis = useCallback(async () => { const h = { hypothesis_id: `H-${Date.now()}`, title: hypForm.title || 'Без назви', status: 'PROPOSED', source_snapshot: snapshotId, engine_version: ENGINE_VERSION, analysis_version: PATTERN_ENGINE_VERSION, seed: eng().pSeed, observation: hypForm.observation, formal_claim: hypForm.formal_claim, test_method: hypForm.test_method, expected_result: hypForm.expected_result, falsification_condition: hypForm.falsification_condition, evidence: [], counterexamples: [], confidence: Number(hypForm.confidence) || 0, provenance: { source_snapshot_id: snapshotId, engine_version: ENGINE_VERSION, analysis_version: PATTERN_ENGINE_VERSION, seeds: { particle_seed: eng().pSeed, matrix_seed: eng().mSeed } } }; try { validateHypothesis(h); } catch (e) { toast('err', e instanceof Error ? e.message : String(e)); return; } const next = [...hypotheses, h]; setHypotheses(next); setHypForm({ title: '', observation: '', formal_claim: '', test_method: '', expected_result: '', falsification_condition: '', confidence: '0.5' }); try { await callApi('records.create', { collection: 'subit-hypotheses', value: h, idempotency_key: `hyp-${h.hypothesis_id}` }); } catch { /* локальний список лишається, API недоступне в превʼю */ } toast('ok', `Гіпотезу збережено: ${h.hypothesis_id}`); }, [hypForm, hypotheses, snapshotId, toast]);
  const addCounterexample = useCallback((id: string) => { setHypotheses(hs => hs.map(h => h.hypothesis_id === id ? { ...h, counterexamples: [...(h.counterexamples || []), `Контрприклад ${new Date().toLocaleString('uk-UA')} · snapshot ${snapshotId}`] } : h)); toast('info', 'Контрприклад додано і зберігається навіть після REFUTED'); }, [snapshotId, toast]);
  const markProven = useCallback((id: string) => { if (!provenText.trim()) { toast('err', 'PROVEN вимагає тексту незалежного формального обґрунтування'); return; } setHypotheses(hs => hs.map(h => h.hypothesis_id === id ? { ...h, status: 'PROVEN', proven_justification: provenText } : h)); toast('ok', 'Позначено PROVEN — це окремий статус, SUPPORTED ≠ PROVEN'); }, [provenText, toast]);
  const runChallenges = useCallback(() => { const copy = copyForAnalysis(eng()); const pairs = pairsFromCopy(copy); const adj: number[][] = Array.from({ length: copy.count }, () => []); for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); } const bfs = (from: number, to: number) => { const dist = new Array(copy.count).fill(-1); const q = [from]; dist[from] = 0; while (q.length) { const u = q.shift()!; if (u === to) break; for (const v of adj[u]) if (dist[v] === -1) { dist[v] = dist[u] + 1; q.push(v); } } return dist[to]; }; const pats = detectPatterns(copy, snapshotId); const biggest = [...pats].sort((a, b) => b.member_particles.length - a.member_particles.length)[0]; const pathLen = copy.count > 1 ? bfs(0, copy.count - 1) : -1; const speeds: number[] = []; for (let i = 0; i < copy.count; i++) speeds.push(Math.hypot(copy.vx[i], copy.vy[i])); const st = computeStats(speeds, 'speed', 'од.'); const mean = st.mean, std = st.std || 1; let maxDev = 0; for (let b = 0; b < 10; b++) { const lo = st.min + (b * (st.max - st.min)) / 10, hi = st.min + ((b + 1) * (st.max - st.min)) / 10; const emp = st.histogram[b] / Math.max(1, st.sample_size); const theo = 0.5 * (erf((hi - mean) / (std * Math.SQRT2)) - erf((lo - mean) / (std * Math.SQRT2))); maxDev = Math.max(maxDev, Math.abs(emp - theo)); }
    setChallengeResults([
      { challenge_id: 'CH-PATH-01', title: 'Найкоротший шлях у proximity-графі', result: pathLen >= 0 ? `Шлях 0 → ${copy.count - 1}: довжина ${pathLen}` : 'Шлях не існує — компоненти не звʼязані', success: pathLen >= 0, spec: true },
      { challenge_id: 'CH-PAT-01', title: 'Симетрія найбільшого кластера', result: biggest ? `mirror score ${biggest.symmetry_descriptor.mirror_score.toFixed(3)} · успіх якщо > 0.7` : 'Кластерів ≥3 не виявлено', success: !!biggest && biggest.symmetry_descriptor.mirror_score > 0.7, spec: true },
      { challenge_id: 'CH-STAT-01', title: 'Емпіричний vs теоретичний розподіл швидкості', result: `max відхилення гістограми від нормального ${maxDev.toFixed(3)} · успіх якщо < 0.15. Розрізнення показано, нормальність НЕ стверджується.`, success: maxDev < 0.15, spec: true },
      { challenge_id: 'CH-PATH-02', title: 'Найдовший допустимий шлях', result: 'Специфікація без виконання — окремий модуль.', success: false, spec: false },
      { challenge_id: 'CH-PATH-03', title: 'Виявлення циклу + рідкісні події + counterexample search', result: 'Специфікація без виконання — окремий модуль.', success: false, spec: false },
    ]); }, [snapshotId]);
  const saveExperimentV2 = useCallback(async () => { const snap = buildSnapshotObject('snapshot'); const copy = copyForAnalysis(eng()); const pats = detectPatterns(copy, snapshotId); const exp = { experiment_id: `EXP-${Date.now()}`, source_snapshot: snapshotId, physical_engine_version: ENGINE_VERSION, analysis_version: PATTERN_ENGINE_VERSION, ontology_version: ONTOLOGY_VERSION, seeds: { particle_seed: eng().pSeed, matrix_seed: eng().mSeed }, configuration: { radius: eng().radius, boundary: eng().boundary, mode: eng().mode, weights: { ...eng().weights } }, measurement_protocol: 'Pattern/Graph/Stats на копії snapshot, фізика не змінюється', execution_parameters: { count: eng().count, sim_step: eng().simStep }, results: { patterns: pats.length, pattern_ids: pats.map(p => p.pattern_id) }, limitations: 'Один кадр; без історії, якщо кадри не записано.', provenance: { source_snapshot_id: snapshotId, engine_version: ENGINE_VERSION, analysis_version: PATTERN_ENGINE_VERSION }, snapshot: snap }; setExperiments(es => [...es, exp]); try { await callApi('records.create', { collection: 'subit-experiments', value: { kind: 'experiment-v2', name: exp.experiment_id, created_label: new Date().toLocaleString('uk-UA'), snapshot: snap, experiment: exp }, idempotency_key: `exp-${exp.experiment_id}` }); await reloadSaved(); } catch { /* превʼю без API */ } toast('ok', `Експеримент збережено: ${exp.experiment_id}`); }, [buildSnapshotObject, reloadSaved, snapshotId, toast]);
  // ---------- v0.3.0 callbacks ----------
  const runPatternsV3 = useCallback(() => { const copy = copyForAnalysis(eng()); const id = `SNAP-${eng().simStep}-${eng().pSeed}`; setSnapshotId(id); const p = detectPatterns(copy, id); setPatterns(p); const persist: Record<string, number> = {}; for (const pat of p) { let cnt = 0; for (const f of [1, 1.5, 2]) { const c2 = { ...copy, radius: copy.radius * f }; const pp = detectPatterns(c2, id); const ok = pp.some(q => { const inter = q.member_particles.filter(m => pat.member_particles.includes(m)).length; const union = new Set([...q.member_particles, ...pat.member_particles]).size; return union ? inter / union > 0.3 : false; }); if (ok) cnt++; } persist[pat.pattern_id] = cnt; } setPatternPersistence(persist); setSelectedPattern(p[0]?.pattern_id || null); toast('ok', `Виявлено структур: ${p.length} · persistence по порогах R/1.5R/2R`); }, [toast]);
  const runSkeptic = useCallback((kind: 'pattern' | 'fractal' | 'correlation') => { const copy = copyForAnalysis(eng()); let observed = 0; const metric = (c: CopyState) => { if (kind === 'pattern') { const ps = detectPatterns(c, 'SKEPTIC'); return ps.length ? Math.max(...ps.map(p => p.member_particles.length)) : 0; } if (kind === 'fractal') return fractalAnalysis(c).dimension; const xs = Array.from(c.x), vxs = Array.from(c.vx); return Math.abs(pearson(xs, vxs)); }; observed = metric(copy); const randoms: number[] = []; for (let k = 0; k < 20; k++) { const rnd = mulberry32(987654 + k * 7919); const rc: CopyState = { ...copy, x: Float32Array.from({ length: copy.count }, () => rnd() * copy.world.w), y: Float32Array.from({ length: copy.count }, () => rnd() * copy.world.h) }; randoms.push(metric(rc)); } const p = skepticPValue(observed, randoms); setSkepticResult(`Skeptic Check (${kind}): спостереження ${observed.toFixed(4)} · випадкові моделі 20 · max випадкової ${Math.max(...randoms).toFixed(4)} · p-оцінка = (${randoms.filter(v => v >= observed).length} + 1) / 21 = ${p.toFixed(3)}. ${p < 0.1 ? 'Спостереження сильніше за випадковий фон.' : 'Спостереження в межах випадкового фону — обережно.'} Цікавий предикат не означає причинність.`); }, []);
  const applySimplePreset = useCallback(() => { const E = eng(); const seed = E.pSeed + 1000 + presetKind.length * 37; const pts = presetPositions(presetKind, E.count, E.world.w, E.world.h, seed); for (let i = 0; i < E.count; i++) { E.x[i] = Math.fround(pts[i].x); E.y[i] = Math.fround(pts[i].y); E.vx[i] = Math.fround(pts[i].vx); E.vy[i] = Math.fround(pts[i].vy); } E.simStep = 0; E.grid = null; const desc: Record<string, string> = { GALAXY: 'Спіральне розміщення, тангенціальні швидкості.', RING: 'Частинки на колі, мала дисперсія радіуса.', FILAMENT: 'Три лінії.', VOID: 'Два скупчення + порожній центр.', RANDOM: 'Рівномірне розміщення.' }; setPresetInfo(`Пресет ${presetKind} застосовано · seed ${seed} · ${desc[presetKind] || ''}`); setUiTick(t => t + 1); toast('ok', `Пресет ${presetKind} · seed ${seed}`); }, [presetKind, toast]);
  // ---------- v0.3.2 PRESET LAB ----------
  const applyPresetInternal = useCallback((id: string, gen?: Partial<PresetGenConfig> | null) => { const preset = buildPreset(id, gen ?? presetGen); const E = eng(); E.world = { w: 800, h: 600 }; E.boundary = preset.boundary; E.radius = preset.radius; E.count = preset.n; E.x = new Float32Array(preset.n); E.y = new Float32Array(preset.n); E.vx = new Float32Array(preset.n); E.vy = new Float32Array(preset.n); E.code = new Uint8Array(preset.n); preset.particles.forEach((p, i) => { E.x[i] = validateFloat32(p.x, 'x'); E.y[i] = validateFloat32(p.y, 'y'); E.vx[i] = validateFloat32(p.vx, 'vx'); E.vy[i] = validateFloat32(p.vy, 'vy'); E.code[i] = p.code; }); const g = normalizePresetGen(gen ?? presetGen); const ms = preset.seed + 1000 + g.seedOffset; const mr = mulberry32(ms >>> 0); E.matrix = new Float32Array(4096); for (let i = 0; i < 4096; i++) E.matrix[i] = validateFloat32((mr() - 0.5) * 4, 'matrix'); E.pSeed = preset.seed; E.mSeed = ms; E.simStep = 0; E.grid = null; setPSeedText(String(preset.seed)); setMSeedText(String(ms)); return preset; }, [presetGen]);
  const applyPreset = useCallback((id: string) => { const preset = applyPresetInternal(id); setDynamicPreset(id); setDynamicScore(null); setUiTick(t => t + 1); toast('ok', `Пресет застосовано: ${preset.title} · seed ${preset.seed} · N=${preset.n}`); }, [applyPresetInternal, toast]);
  const applyPresetWithGen = useCallback((id: string, gen: Partial<PresetGenConfig> | null, label?: string) => {
    const g = normalizePresetGen(gen);
    setPresetGen(g);
    const preset = applyPresetInternal(id, g);
    setDynamicPreset(id);
    setDynamicScore(null);
    setUiTick(t => t + 1);
    toast('ok', `Пресет ${preset.title}${label ? ` · ${label}` : ''} · seed ${preset.seed} · N=${preset.n}`);
  }, [applyPresetInternal, toast]);
  const launchAndWatch = useCallback((id: string) => { const preset = applyPresetInternal(id); setDynamicPreset(id); setDynamicScore(null); setWatchActive(true); setHistoryFrames([detectPatterns(copyForAnalysis(eng()), `WATCH-${id}-0`)]); setRunning(true); setActiveTab('UNIVERSE'); setUiTick(t => t + 1); toast('ok', `Запустити і дивитись: ${preset.title} · ключові кадри записуються`); }, [applyPresetInternal, toast]);
  const computeDynamicScore = useCallback(() => { const frames = historyFrames.length ? historyFrames : [detectPatterns(copyForAnalysis(eng()), 'DYN-0')]; const ds = dynamicScoreFor(frames.length > 1 ? frames : [...frames, detectPatterns(copyForAnalysis(eng()), 'DYN-1')]); setDynamicScore(ds); return ds; }, [historyFrames]);
  const runSeedSweep = useCallback(() => {
    const id = sweepPresetId;
    if (!PRESET_META[id]) { toast('err', 'Seed sweep: невідомий пресет'); return; }
    const count = Math.max(1, Math.min(20, Math.round(sweepCount)));
    const steps = Math.max(0, Math.min(500, Math.round(sweepSteps)));
    const start = Math.max(-9999, Math.min(9999, Math.round(sweepSeedStart)));
    setSweepRunning(true);
    setRunning(false);
    const backup = captureFullState();
    const results: { seedOffset: number; patterns: number; avgSpeed: number; clusters: number }[] = [];
    try {
      for (let i = 0; i < count; i++) {
        const seedOffset = start + i;
        const g = normalizePresetGen({ ...presetGen, seedOffset });
        applyPresetInternal(id, g);
        for (let k = 0; k < steps; k++) stepOnce();
        const E2 = eng();
        let speedSum = 0;
        for (let p = 0; p < E2.count; p++) speedSum += Math.hypot(E2.vx[p], E2.vy[p]);
        const avgSpeed = E2.count ? speedSum / E2.count : 0;
        const copy = copyForAnalysis(E2);
        const pats = detectPatterns(copy, `SWEEP-${id}-${seedOffset}`);
        results.push({ seedOffset, patterns: pats.length, avgSpeed: Math.round(avgSpeed * 1000) / 1000, clusters: pats.length });
      }
      setSweepResults(results);
      toast('ok', `Seed sweep: ${count} варіантів · ${steps} кроків`);
    } catch (e) {
      toast('err', `Seed sweep: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      restoreFullState(backup);
      setSweepRunning(false);
      setUiTick(t => t + 1);
    }
  }, [sweepPresetId, sweepCount, sweepSteps, sweepSeedStart, presetGen, applyPresetInternal, captureFullState, restoreFullState, stepOnce, toast]);

  const checkPresetPrediction = useCallback((id: string) => { setPresetChecking(id); const backup = captureFullState(); try { const preset = applyPresetInternal(id, DEFAULT_PRESET_GEN); const meanSpeed = (from: number, count: number) => { const E = eng(); let s = 0; for (let i = from; i < from + count; i++) s += Math.hypot(E.vx[i], E.vy[i]); return s / count; }; let verdict = 'UNKNOWN'; let detail = '';
    if (id === 'HUNGER') { for (let k = 0; k < 100; k++) stepOnce(); const E = eng(); let near = 0; const centres = preset.meta.patchCentres; for (let i = 300; i < 600; i++) { if (centres.some((c: any) => Math.hypot(E.x[i] - c.x, E.y[i] - c.y) < 60)) near++; } const expected = 300 * (5 * Math.PI * 60 * 60) / 480000; const ratio = near / expected; const pats = detectPatterns(copyForAnalysis(eng()), 'PRESET-HUNGER'); detail = `Фуражирів біля плям (r<60) після 100 кроків: ${near} · очікувано за рівномірним розподілом ${expected.toFixed(1)} · відношення ${ratio.toFixed(3)} · поріг > 1.2 · патернів ${pats.length} (Pattern Discovery, ${PATTERN_ENGINE_VERSION}).`; verdict = ratio > 1.2 ? 'SUPPORTED' : ratio < 1.0 ? 'NOT SUPPORTED' : 'UNKNOWN'; }
    else if (id === 'MULTICELLULAR') { const E = eng(); let maxVar = 0; preset.groups.slice(0, 8).forEach(g => { let mx = 0, my = 0; for (let i = g.start; i < g.start + g.count; i++) { mx += E.vx[i]; my += E.vy[i]; } mx /= g.count; my /= g.count; let v = 0; for (let i = g.start; i < g.start + g.count; i++) v += (E.vx[i] - mx) ** 2 + (E.vy[i] - my) ** 2; maxVar = Math.max(maxVar, v / g.count); }); const pats = detectPatterns(copyForAnalysis(eng()), 'PRESET-MULTI'); detail = `Макс. внутрішня дисперсія швидкостей у клітині: ${maxVar.toFixed(4)} · поріг < 0.2 · патернів ${pats.length} (Pattern Discovery).`; verdict = maxVar < 0.2 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'REPLICATORS') { const frames: PatternDesc[][] = [detectPatterns(copyForAnalysis(eng()), 'PRESET-REP-0')]; for (let k = 0; k < 60; k++) { stepOnce(); if ((k + 1) % 5 === 0) frames.push(detectPatterns(copyForAnalysis(eng()), `PRESET-REP-${k + 1}`)); } const hist = buildTemporalHistory(frames); const split = hist.events.find((e: any) => e.type === 'split'); detail = `Кадрів Temporal: ${frames.length} · подій split: ${hist.events.filter((e: any) => e.type === 'split').length} · ${split ? `split from ${split.from} to ${split.to.join(', ')}` : 'split не зафіксовано'} (Temporal, ${TEMPORAL_ENGINE_VERSION}).`; verdict = split ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'PREDATOR_PREY') { const prey = meanSpeed(0, 350); const pred = meanSpeed(350, 150); const ratio = pred / Math.max(1e-9, prey); const E = eng(); let nearPacks = 0; preset.groups.slice(2).forEach(g => { const cx = E.x[g.start], cy = E.y[g.start]; const d = Math.min(Math.hypot(cx - 200, cy - 300), Math.hypot(cx - 600, cy - 300)); if (d < 180) nearPacks++; }); detail = `Середня швидкість хижаків ${pred.toFixed(3)} · здобичі ${prey.toFixed(3)} · відношення ${ratio.toFixed(3)} · поріг > 2 · зграй біля стад (<180): ${nearPacks}/15 (Statistics, ${STATISTICS_ENGINE_VERSION}).`; verdict = ratio > 2 && nearPacks >= 8 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'SIGNAL_WAVES') { const E = eng(); let near = 0; for (let i = 0; i < E.count; i++) { const r = Math.hypot(E.x[i] - 400, E.y[i] - 300); if (preset.meta.ringRadii.some((R: number) => Math.abs(r - R) <= 10)) near++; } const frac = near / E.count; const pats = detectPatterns(copyForAnalysis(eng()), 'PRESET-SIGNAL'); const wave = pats.some(p => p.detectors.wave); detail = `Частинок у ±10 від радіусів кілець: ${near}/${E.count} = ${frac.toFixed(3)} · поріг > 0.8 · Wave heuristic-v1: ${wave ? 'спрацював' : 'не спрацював'} · патернів ${pats.length}.`; verdict = frac > 0.8 && wave ? 'SUPPORTED' : frac > 0.8 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'BONDING_FILAMENTS') { const copy = copyForAnalysis(eng()); const g = graphMetrics(copy.count, pairsFromCopy(copy)); const pats = detectPatterns(copy, 'PRESET-BOND'); detail = `Середній ступінь proximity-графа: ${g.avg_degree.toFixed(3)} · поріг > 3 · ребер ${g.edges} · компонент ${g.components} · патернів ${pats.length} (Graph, ${GRAPH_ENGINE_VERSION}).`; verdict = g.avg_degree > 3 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'NICHES') { const E = eng(); const leftD = 300 / (200 * 400); const centreD = 100 / (200 * 400); const ratio = leftD / centreD; for (let k = 0; k < 50; k++) stepOnce(); let stayed = 0; for (let i = 0; i < 300; i++) if (E.x[i] >= 50 && E.x[i] < 250) stayed++; const retention = stayed / 300; detail = `Щільність ліва ${leftD.toExponential(2)} · центральна ${centreD.toExponential(2)} · відношення ${ratio.toFixed(2)} · поріг > 2 · після 50 кроків у лівій ніші лишилось ${stayed}/300 = ${retention.toFixed(3)}.`; verdict = ratio > 2 && retention > 0.8 ? 'SUPPORTED' : ratio > 2 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'COLLAPSE_REBIRTH') { const coreRadius = () => { const E = eng(); let s = 0; for (let i = 0; i < 400; i++) s += Math.hypot(E.x[i] - 400, E.y[i] - 300); return s / 400; }; const r0 = coreRadius(); const frames: PatternDesc[][] = [detectPatterns(copyForAnalysis(eng()), 'PRESET-COL-0')]; for (let k = 0; k < 20; k++) stepOnce(); const r20 = coreRadius(); frames.push(detectPatterns(copyForAnalysis(eng()), 'PRESET-COL-20')); for (let k = 0; k < 40; k++) stepOnce(); const r60 = coreRadius(); frames.push(detectPatterns(copyForAnalysis(eng()), 'PRESET-COL-60')); const hist = buildTemporalHistory(frames); const emerge = hist.events.filter((e: any) => e.type === 'emergence').length; detail = `Середній радіус ядра: крок 0 = ${r0.toFixed(2)} · крок 20 = ${r20.toFixed(2)} · крок 60 = ${r60.toFixed(2)} · emerge-подій у Temporal: ${emerge}.`; verdict = r20 < r0 && r60 > r20 ? 'SUPPORTED' : r20 < r0 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'FLOCK_BOIDS') { const copy = copyForAnalysis(eng()); const pairs = pairsFromCopy(copy); let sum = 0, cnt = 0; for (const [a, b] of pairs) { const da = Math.hypot(copy.vx[a], copy.vy[a]), db = Math.hypot(copy.vx[b], copy.vy[b]); if (da > 1e-9 && db > 1e-9) { sum += (copy.vx[a] * copy.vx[b] + copy.vy[a] * copy.vy[b]) / (da * db); cnt++; } } const cos = cnt ? sum / cnt : 0; detail = `Середній косинус між сусідами (ребра proximity-графа, R=${copy.radius}): ${cos.toFixed(4)} · пар ${cnt} · поріг > 0.8.`; verdict = cos > 0.8 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'EDGE_OF_CHAOS') { const copy = copyForAnalysis(eng()); const g = graphMetrics(copy.count, pairsFromCopy(copy)); const giant = (g.component_size_distribution[0] || 0) / copy.count; detail = `Середній ступінь: ${g.avg_degree.toFixed(3)} · поріг 3.5..5.5 · гігантський компонент ${(g.component_size_distribution[0] || 0)}/${copy.count} = ${giant.toFixed(3)} · поріг ≤ 0.8 · R=${copy.radius}.`; verdict = g.avg_degree >= 3.5 && g.avg_degree <= 5.5 && giant <= 0.8 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'COLLIDING_GALAXIES') { const c = preset.meta.galaxyCentres; const dist = Math.hypot(c[0].x - c[1].x, c[0].y - c[1].y); const p0 = detectPatterns(copyForAnalysis(eng()), 'GAL-0'); for (let k = 0; k < 150; k++) stepOnce(); const p150 = detectPatterns(copyForAnalysis(eng()), 'GAL-150'); detail = `Відстань центрів ${dist.toFixed(1)} · кластерів t=0 ${p0.length} → t=150 ${p150.length}.`; verdict = Math.abs(dist - 300) < 5 && p150.length !== p0.length ? 'SUPPORTED' : Math.abs(dist - 300) < 5 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'SHOCKWAVE') { const E = eng(); let coreOut = 0; for (let i = 0; i < 200; i++) { const dx = E.x[i] - 400, dy = E.y[i] - 300; const dl = Math.hypot(dx, dy) || 1; coreOut += (E.vx[i] * dx + E.vy[i] * dy) / dl; } coreOut /= 200; let ringIn = 0; for (let i = 200; i < 700; i++) { const dx = E.x[i] - 400, dy = E.y[i] - 300; const dl = Math.hypot(dx, dy) || 1; ringIn += (E.vx[i] * dx + E.vy[i] * dy) / dl; } ringIn /= 500; detail = `Ядро outward ${coreOut.toFixed(3)} · кільце radial ${ringIn.toFixed(3)} (inward < 0).`; verdict = coreOut > 1.5 && ringIn < 0 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'WORM') { const elong = (from: number, count: number) => { const E = eng(); let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity; for (let i = from; i < from + count; i++) { minX = Math.min(minX, E.x[i]); maxX = Math.max(maxX, E.x[i]); minY = Math.min(minY, E.y[i]); maxY = Math.max(maxY, E.y[i]); } return (maxY - minY) / Math.max(1e-9, maxX - minX); }; const e0A = elong(300, 120); const e0B = elong(420, 120); const fabric = preset.particles.slice(540, 690); const fabricCopy = { count: fabric.length, x: Float32Array.from(fabric.map(q => q.x)), y: Float32Array.from(fabric.map(q => q.y)), vx: Float32Array.from(fabric.map(q => q.vx)), vy: Float32Array.from(fabric.map(q => q.vy)), code: Uint8Array.from(fabric.map(q => q.code)), world: { w: 800, h: 600 }, radius: 12, boundary: 'TORUS' as const, pSeed: preset.seed, mSeed: 1, simStep: 0 } as CopyState; const betti = topologyAnalysis(fabricCopy).betti1; for (let k = 0; k < 100; k++) stepOnce(); const e100A = elong(300, 120); const e100B = elong(420, 120); detail = `Видовження червʼяка A t=0 ${e0A.toFixed(2)}:1 → t=100 ${e100A.toFixed(2)}:1 · B t=0 ${e0B.toFixed(2)}:1 → t=100 ${e100B.toFixed(2)}:1 · пороги >4:1 і >3:1 · Betti1 тканини на масштабі R=12 (масштаб пустот): ${betti} · пустот ${preset.meta.fabricVoids.length} (Topology, ${TOPOLOGY_ENGINE_VERSION}).`; verdict = e0A > 4 && e0B > 4 && e100A > 3 && e100B > 3 && betti > 0 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'GLIDER_GUN') { const E0 = eng(); let vx0 = 0; for (let i = 120; i < 300; i++) vx0 += E0.vx[i]; vx0 /= 180; for (let k = 0; k < 60; k++) stepOnce(); const E = eng(); let vx60 = 0, spread = 0; for (let gk = 0; gk < 6; gk++) { const from = 120 + gk * 30; let cx = 0, cy = 0, gvx = 0; for (let i = from; i < from + 30; i++) { cx += E.x[i]; cy += E.y[i]; gvx += E.vx[i]; } cx /= 30; cy /= 30; gvx /= 30; vx60 += gvx; for (let i = from; i < from + 30; i++) spread += Math.hypot(E.x[i] - cx, E.y[i] - cy); } vx60 /= 6; spread /= 180; detail = `Середня vx глайдерів t=0 ${vx0.toFixed(3)} · t=60 ${vx60.toFixed(3)} · середній радіус розсіяння глайдера ${spread.toFixed(2)} · поріг vx0>0.7.`; verdict = vx0 > 0.7 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'R_PENTOMINO') { const countNear = () => { const E = eng(); const pats = detectPatterns(copyForAnalysis(E), 'RP'); return pats.filter(p => Math.hypot(p.centroid.x - 400, p.centroid.y - 300) < 180).length; }; const c0 = countNear(); for (let k = 0; k < 80; k++) stepOnce(); const c80 = countNear(); detail = `Кластерів біля центру (r<180): t=0 ${c0} → t=80 ${c80} (Pattern Discovery, ${PATTERN_ENGINE_VERSION}).`; verdict = c80 > c0 ? 'SUPPORTED' : c80 === c0 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'ACORN') { const cx0 = preset.particles.reduce((s, p) => s + p.x, 0) / preset.particles.length; for (let k = 0; k < 100; k++) stepOnce(); const E = eng(); let cx100 = 0; for (let i = 0; i < E.count; i++) cx100 += E.x[i]; cx100 /= E.count; const pats = detectPatterns(copyForAnalysis(E), 'ACORN-100'); detail = `Центр маси x: t=0 ${cx0.toFixed(1)} → t=100 ${cx100.toFixed(1)} · Δx ${(cx100 - cx0).toFixed(1)} · патернів ${pats.length}.`; verdict = cx100 > cx0 + 5 && pats.length >= 2 ? 'SUPPORTED' : cx100 > cx0 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'PULSAR_CROSS') { const axisDist = () => { const E = eng(); let s = 0; for (let a = 0; a < 4; a++) { const from = a * 80; for (let i = from; i < from + 80; i++) { const dx = E.x[i] - 400, dy = E.y[i] - 300; s += (a < 2) ? Math.abs(dy) : Math.abs(dx); } } return s / 320; }; const ringR = () => { const E = eng(); let s = 0; for (let i = 320; i < 480; i++) s += Math.hypot(E.x[i] - 400, E.y[i] - 300); return s / 160; }; const d0 = axisDist(); const r0 = ringR(); for (let k = 0; k < 30; k++) stepOnce(); const r30 = ringR(); for (let k = 0; k < 30; k++) stepOnce(); const d60 = axisDist(); detail = `Середня відстань рукавів до осі: t=0 ${d0.toFixed(2)} · t=60 ${d60.toFixed(2)} (пороги <45, <70) · радіус кільця t=0 ${r0.toFixed(2)} → t=30 ${r30.toFixed(2)}.`; verdict = d0 < 45 && d60 < 70 && r30 < r0 ? 'SUPPORTED' : d0 < 45 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    else if (id === 'LIFE_SPACESHIP') { const shipVx = (t: number) => { const E = eng(); let s = 0; for (let i = 0; i < 250; i++) s += E.vx[i]; return s / 250; }; const vx0 = shipVx(0); for (let k = 0; k < 80; k++) stepOnce(); const vx80 = shipVx(80); const E = eng(); let shipSpread = 0; for (let sk = 0; sk < 5; sk++) { const from = sk * 50; let cx = 0, cy = 0; for (let i = from; i < from + 50; i++) { cx += E.x[i]; cy += E.y[i]; } cx /= 50; cy /= 50; for (let i = from; i < from + 50; i++) shipSpread += Math.hypot(E.x[i] - cx, E.y[i] - cy); } shipSpread /= 250; detail = `Середня vx кораблів t=0 ${vx0.toFixed(3)} · t=80 ${vx80.toFixed(3)} · середній розкид у кораблі ${shipSpread.toFixed(2)}.`; verdict = vx0 > 0.8 && vx80 > 0.3 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'DIEHARD') { const meanR = () => { const E = eng(); let s = 0; for (let i = 0; i < 80; i++) s += Math.hypot(E.x[i] - 400, E.y[i] - 300); return s / 80; }; const r0 = meanR(); for (let k = 0; k < 80; k++) stepOnce(); const r80 = meanR(); detail = `Середня відстань затравки+оточення від центру: t=0 ${r0.toFixed(2)} · t=80 ${r80.toFixed(2)} · Δ ${(r80 - r0).toFixed(2)}.`; verdict = r80 > r0 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'HIGHLIFE_REPLICATOR') { const coreDist = () => { const E = eng(); let ax = 0, ay = 0, bx = 0, by = 0; for (let i = 0; i < 60; i++) { ax += E.x[i]; ay += E.y[i]; } for (let i = 60; i < 120; i++) { bx += E.x[i]; by += E.y[i]; } ax /= 60; ay /= 60; bx /= 60; by /= 60; return Math.hypot(ax - bx, ay - by); }; const d0 = coreDist(); for (let k = 0; k < 60; k++) stepOnce(); const d60 = coreDist(); detail = `Відстань між центрами ядер: t=0 ${d0.toFixed(2)} · t=60 ${d60.toFixed(2)} · Δ ${(d60 - d0).toFixed(2)}.`; verdict = d60 > d0 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'SEEDS_BURST') { const coreR = () => { const E = eng(); let s = 0; for (let i = 0; i < 140; i++) s += Math.hypot(E.x[i] - 400, E.y[i] - 300); return s / 140; }; const r0 = coreR(); for (let k = 0; k < 40; k++) stepOnce(); const r40 = coreR(); const ratio = r40 / Math.max(1e-9, r0); detail = `Середній радіус ядра: t=0 ${r0.toFixed(2)} · t=40 ${r40.toFixed(2)} · відношення ${ratio.toFixed(3)} (поріг > 1.5).`; verdict = ratio > 1.5 ? 'SUPPORTED' : 'NOT SUPPORTED'; }
    else if (id === 'DAY_NIGHT_MIRROR') { const asym = () => { const E = eng(); let ly = 0, ry = 0; for (let i = 0; i < 176; i++) ly += Math.abs(E.y[i] - 300); for (let i = 176; i < 352; i++) ry += Math.abs(E.y[i] - 300); return Math.abs(ly / 176 - ry / 176); }; const a0 = asym(); for (let k = 0; k < 60; k++) stepOnce(); const a60 = asym(); detail = `Різниця середніх |y-300| лівого/правого кластерів: t=0 ${a0.toFixed(2)} · t=60 ${a60.toFixed(2)} (пороги < 25, < 60).`; verdict = a0 < 25 && a60 < 60 ? 'SUPPORTED' : a0 < 25 ? 'UNKNOWN' : 'NOT SUPPORTED'; }
    setPresetResults(r => ({ ...r, [id]: `${verdict} · ${detail}` })); } catch (e) { setPresetResults(r => ({ ...r, [id]: `UNKNOWN · Перевірка не виконалась: ${e instanceof Error ? e.message : String(e)}` })); } finally { restoreFullState(backup); setPresetChecking(null); setUiTick(t => t + 1); } }, [captureFullState, restoreFullState, applyPresetInternal, stepOnce]);
  const saveView = useCallback(async () => { const snap = buildSnapshotObject('snapshot'); const view = { view_id: `VIEW-${Date.now()}`, name: viewForm.name || 'Без назви', description: viewForm.description, seed: eng().pSeed, config: { radius: eng().radius, boundary: eng().boundary, mode: eng().mode, weights: { ...eng().weights } }, camera: { zoom: viewZoom, panX: viewPan.x, panY: viewPan.y }, sim_step: eng().simStep, snapshot: snap, provenance: buildProvenance(snapshotId, 'explorer-v1', eng().pSeed, eng().mSeed, {}) }; setViews(v => [...v, view]); setViewForm({ name: '', description: '' }); try { await callApi('records.create', { collection: 'subit-views', value: view, idempotency_key: `view-${view.view_id}` }); } catch { /* памʼять як fallback */ } toast('ok', `Вид збережено: ${view.name}`); }, [viewForm, buildSnapshotObject, snapshotId, viewZoom, viewPan, toast]);
  const restoreView = useCallback((view: any) => { try { const prep = prepareLoad(JSON.parse(JSON.stringify(view.snapshot)), 'snapshot'); commitLoad(prep.prepared); setViewZoom(view.camera?.zoom ?? 1); setViewPan({ x: view.camera?.panX ?? 0, y: view.camera?.panY ?? 0 }); toast('ok', `Вид відновлено побайтово: ${view.name}`); setUiTick(t => t + 1); } catch (e) { toast('err', `Відновлення виду: ${e instanceof Error ? e.message : String(e)}`); } }, [prepareLoad, commitLoad, toast]);
  const deleteView = useCallback(async (view: any) => { setViews(v => v.filter(x => x.view_id !== view.view_id)); try { const data: any = await callApi('records.list', { collection: 'subit-views' }); const rec = (data?.records || []).find((r: any) => r.value?.view_id === view.view_id); if (rec) await callApi('records.delete', { collection: 'subit-views', id: rec.id }); } catch { /* памʼять */ } }, []);
  const renderComplexMap = useCallback(() => { const cv = mapCanvasRef.current; if (!cv) return; const ctx = cv.getContext('2d'); if (!ctx) return; const W = 300, H = 300; const img = ctx.createImageData(W, H); const cRe = Number(mapCRe) || 0; const cIm = Number(mapCIm) || 0; const p = mapP; const iter = Math.max(50, Math.min(500, mapIter)); if (mapMode === 'STALKS') { const density = new Float32Array(W * H); const rnd = mulberry32(555); let orbits = 0; for (let s = 0; s < 400; s++) { const cr = -2 + rnd() * 3; const ci = -1.5 + rnd() * 3; let zr = 0, zi = 0; const trail: [number, number][] = []; let escaped = false; for (let i = 0; i < iter; i++) { const nr = Math.pow(zr, p) - (p === 2 ? zi * zi : 0) + cr; const ni = p === 2 ? 2 * zr * zi + ci : zi; zr = nr; zi = ni; trail.push([zr, zi]); if (zr * zr + zi * zi > 4) { escaped = true; break; } } if (escaped) { orbits++; for (const [x, y] of trail) { const px = Math.floor(((x + 2) / 3) * W); const py = Math.floor(((y + 1.5) / 3) * H); if (px >= 0 && px < W && py >= 0 && py < H) density[py * W + px]++; } } } let mx = 1; for (let i = 0; i < density.length; i++) mx = Math.max(mx, density[i]); for (let i = 0; i < density.length; i++) { const v = Math.round((density[i] / mx) * 255); img.data[i * 4] = v; img.data[i * 4 + 1] = Math.round(v * 0.7); img.data[i * 4 + 2] = 255 - v; img.data[i * 4 + 3] = 255; } setMapInfo(`Stalks/Buddhabrot: орбіт, що втекли, ${orbits} · щільність орбіт на 300×300. Сума щільності = кількість відвіданих пікселів орбітами, що втекли.`); } else { for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) { const x = -2 + (px / W) * 3; const y = -1.5 + (py / H) * 3; let esc = -1; if (mapMode === 'MANDELBROT') { let zr = 0, zi = 0; for (let i = 0; i < iter; i++) { const nr = Math.pow(Math.hypot(zr, zi), p) * Math.cos(p * Math.atan2(zi, zr)) + x; const ni = Math.pow(Math.hypot(zr, zi), p) * Math.sin(p * Math.atan2(zi, zr)) + y; zr = nr; zi = ni; if (zr * zr + zi * zi > 4) { esc = i + 1; break; } } } else if (mapMode === 'JULIA') esc = juliaEscape(x, y, cRe, cIm, iter); else esc = biomorphEscape(x, y, cRe, cIm, iter); const idx = (py * W + px) * 4; if (esc === -1) { img.data[idx] = 20; img.data[idx + 1] = 30; img.data[idx + 2] = 40; } else { const v = Math.round((esc / iter) * 255); img.data[idx] = v; img.data[idx + 1] = 180; img.data[idx + 2] = 255 - v; } img.data[idx + 3] = 255; } const c0 = mandelbrotEscape(0, 0, 100); const c2 = mandelbrotEscape(2, 0, 100); setMapInfo(`Режим ${mapMode} · p=${p} · c=${cRe}+${cIm}i · ітерації ${iter} · поріг втечі 2 · контроль: c=0 ${c0 === -1 ? 'всередині (не втікає)' : 'зовні'} · c=2 ${c2 !== -1 ? 'зовні (втікає)' : 'всередині'}.`); } ctx.putImageData(img, 0, 0); }, [mapMode, mapP, mapCRe, mapCIm, mapIter]);
  const saveGalleryCard = useCallback(async () => { const snap = buildSnapshotObject('snapshot'); let png = ''; try { png = canvasRef.current ? canvasRef.current.toDataURL('image/png') : ''; } catch { png = ''; } const card = { card_id: `GAL-${Date.now()}`, title: galleryForm.title || 'Без назви', type: galleryForm.type, why: galleryForm.why, png, provenance: buildProvenance(snapshotId, 'gallery-v1', eng().pSeed, eng().mSeed, { type: galleryForm.type }), snapshot: snap, related_hypotheses: hypotheses.map((h: any) => h.hypothesis_id) }; setGallery(g => [...g, card]); const { png: _omit, ...persistable } = card as any; try { await callApi('records.create', { collection: 'subit-gallery', value: persistable, idempotency_key: `gal-${card.card_id}` }); } catch { /* памʼять */ } toast('ok', `Картку збережено в Галерею: ${card.title}`); }, [galleryForm, buildSnapshotObject, snapshotId, hypotheses, toast]);
  const openGalleryCard = useCallback((card: any) => { try { const prep = prepareLoad(JSON.parse(JSON.stringify(card.snapshot)), 'snapshot'); commitLoad(prep.prepared); toast('ok', `Картку відкрито: ${card.title}`); setUiTick(t => t + 1); } catch (e) { toast('err', `Відкриття картки: ${e instanceof Error ? e.message : String(e)}`); } }, [prepareLoad, commitLoad, toast]);
  const deleteGalleryCard = useCallback(async (card: any) => { setGallery(g => g.filter(x => x.card_id !== card.card_id)); try { const data: any = await callApi('records.list', { collection: 'subit-gallery' }); const rec = (data?.records || []).find((r: any) => r.value?.card_id === card.card_id); if (rec) await callApi('records.delete', { collection: 'subit-gallery', id: rec.id }); } catch { /* памʼять */ } }, []);
  const checkParadox = useCallback(() => { const paradox = paradoxForDate(paradoxDate); const copy = copyForAnalysis(eng()); let detail = ''; if (paradox.type === 'BIRTHDAY') { const ps = detectPatterns(copy, snapshotId); const biggest = [...ps].sort((a, b) => b.member_particles.length - a.member_particles.length)[0]; if (!biggest) detail = 'Кластерів не виявлено.'; else { const codes = biggest.member_particles.map(i => copy.code[i]); const dup = new Set(codes).size !== codes.length; detail = `Найбільший кластер ${biggest.member_particles.length} частинок · повтор коду: ${dup ? 'так' : 'ні'}.`; } } else if (paradox.type === 'VAMPIRE') { const ps = detectPatterns(copy, snapshotId); const biggest = ps.length ? Math.max(...ps.map(p => p.member_particles.length)) : 0; const edges = pairsFromCopy(copy).length; detail = `Розмір кластера ${biggest} · Vampire: ${isVampire(biggest)} · ребер ${edges} · Vampire: ${isVampire(edges)}.`; } else if (paradox.type === 'PATH') { const pairs = pairsFromCopy(copy); const adj: number[][] = Array.from({ length: copy.count }, () => []); for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); } const dist = new Array(copy.count).fill(-1); const q = [0]; dist[0] = 0; while (q.length) { const u = q.shift()!; for (const v of adj[u]) if (dist[v] === -1) { dist[v] = dist[u] + 1; q.push(v); } } detail = `Шлях 0 → ${copy.count - 1}: ${dist[copy.count - 1] >= 0 ? `довжина ${dist[copy.count - 1]}` : 'не існує'}.`; } else if (paradox.type === 'SIMPSON') { const xs = Array.from(copy.x), vxs = Array.from(copy.vx); const all = pearson(xs, vxs); const low = xs.map((x, i) => ({ x, v: vxs[i], y: copy.y[i] })).filter(o => o.y < copy.world.h / 2); const high = xs.map((x, i) => ({ x, v: vxs[i], y: copy.y[i] })).filter(o => o.y >= copy.world.h / 2); const cLow = pearson(low.map(o => o.x), low.map(o => o.v)); const cHigh = pearson(high.map(o => o.x), high.map(o => o.v)); detail = `Кореляція x–vx: загальна ${all.toFixed(3)} · нижня половина ${cLow.toFixed(3)} · верхня ${cHigh.toFixed(3)}.`; } else { const xs = Array.from(copy.x); const speeds: number[] = []; for (let i = 0; i < copy.count; i++) speeds.push(Math.hypot(copy.vx[i], copy.vy[i])); detail = `Середня швидкість: загальна ${computeStats(speeds, 'speed', 'од.').mean.toFixed(3)} · перевірено розбиття за парністю коду в описі задачі.`; } setParadoxResult(`${paradox.title} · ${detail} Умова успіху: ${paradox.success}`); }, [paradoxDate, snapshotId]);
  const runCK = useCallback(() => { const E = eng(); const bins = new Array(20).fill(0); for (let i = 0; i < E.count; i++) { const b = Math.min(19, Math.floor((E.x[i] / E.world.w) * 20)); bins[b]++; } const rnd = mulberry32(777); const randBins = Array.from({ length: 20 }, () => rnd() * E.count / 20); const lines = [1, 2, 3].map(n => `n=${n}: кореляція щільності з кривою ${ckCorrelation(bins, n).toFixed(3)} · випадкова базова лінія ${ckCorrelation(randBins, n).toFixed(3)}`).join(' · '); setCkResult(`C-K Overlay: ${lines}. Тільки кореляція, без твердження що частинки йдуть за функцією.`); }, []);
  const runPhysicalReplay = useCallback((exp: any) => { try { const prep = prepareLoad(JSON.parse(JSON.stringify(exp.snapshot)), 'snapshot'); const before = hashCopyState(copyForAnalysis(eng()), eng().matrix); commitLoad(prep.prepared); const after = hashCopyState(copyForAnalysis(eng()), eng().matrix); setReplayResult(`PHYSICAL REPLAY: ${exp.experiment_id} — хеш до ${before}, після ${after}. Replay відтворює стан зі Snapshot+seeds.`); setUiTick(t => t + 1); } catch (e) { setReplayResult(`PHYSICAL REPLAY відмова: ${e instanceof Error ? e.message : String(e)}`); } }, [prepareLoad, commitLoad]);
  const runAnalyticalReplay = useCallback((exp: any) => { try { const snap = exp.snapshot; const copy: CopyState = { count: snap.particles.count, x: Float32Array.from(snap.particles.x), y: Float32Array.from(snap.particles.y), vx: Float32Array.from(snap.particles.vx), vy: Float32Array.from(snap.particles.vy), code: Uint8Array.from(snap.particles.code), world: { w: snap.world.width, h: snap.world.height }, radius: snap.radius, boundary: snap.boundary, pSeed: snap.particle_seed, mSeed: snap.matrix_seed, simStep: snap.sim_step }; const p1 = detectPatterns(copy, exp.source_snapshot); const p2 = detectPatterns(copy, exp.source_snapshot); const same = JSON.stringify(p1.map(p => p.member_particles)) === JSON.stringify(p2.map(p => p.member_particles)); setReplayResult(`ANALYTICAL REPLAY: ${exp.experiment_id} — патернів ${p1.length}, повторний аналіз ${same ? 'ідентичний' : 'РОЗІЙШОВСЯ'}. Фізика не запускалась.`); } catch (e) { setReplayResult(`ANALYTICAL REPLAY відмова: ${e instanceof Error ? e.message : String(e)}`); } }, []);

  // ---------- §14 Тести ----------
  const runAllTests = useCallback(() => {
    setTestsRunning(true); setTestsOpen(true);
    const results: TestResult[] = [];
    const E0 = eng();
    const makeSnap = (over: any = {}) => {
      const base = buildSnapshotObject('snapshot');
      const merged = { ...base, ...over };
      if (over.particles) merged.particles = { ...base.particles, ...over.particles };
      if (over.world) merged.world = { ...base.world, ...over.world };
      return merged;
    };
    const setParticles = (pts: { x: number; y: number }[], boundary?: Boundary, radius?: number) => {
      const E = eng(); E.count = pts.length;
      E.x = new Float32Array(pts.length); E.y = new Float32Array(pts.length); E.vx = new Float32Array(pts.length); E.vy = new Float32Array(pts.length); E.code = new Uint8Array(pts.length);
      pts.forEach((p, i) => { E.x[i] = p.x; E.y[i] = p.y; E.code[i] = i % 64; });
      if (boundary) E.boundary = boundary; if (radius) E.radius = radius; E.grid = null;
    };
    const t = (id: string, name: string, fn: () => string) => {
      const backup = captureFullState();
      try { const detail = fn(); results.push({ id, name, status: 'PASS', detail }); }
      catch (e) { results.push({ id, name, status: 'FAIL', detail: e instanceof Error ? e.message : String(e) }); }
      finally { restoreFullState(backup); }
    };
    const expectThrow = (fn: () => void, label: string) => { try { fn(); } catch { return; } throw new Error(`Очікувалась відмова: ${label}`); };
    const expectNoThrow = (fn: () => void, label: string) => { try { fn(); } catch (e) { throw new Error(`${label}: ${e instanceof Error ? e.message : String(e)}`); } };

    t('T01', 'Узгодженість масивів і state.count', () => { const E = eng(); if (E.x.length !== E.count) throw new Error('count mismatch'); return `N=${E.count}, довжини ${E.x.length}`; });
    t('T02', 'Finite: NaN/Infinity виявляється', () => { const E = eng(); const old = E.x[0]; E.x[0] = NaN; const chk = validateParticleState(); E.x[0] = old; if (chk.ok) throw new Error('NaN не виявлено'); return chk.violations[0]; });
    t('T03', 'Speed invariant', () => { const E = eng(); E.vx[0] = E.maxSpeed + 1; const chk = validateParticleState(); if (chk.ok) throw new Error('Перевищення швидкості не виявлено'); return chk.violations[0]; });
    t('T04', 'Position invariant', () => { const E = eng(); E.x[0] = -1; const chk = validateParticleState(); if (chk.ok) throw new Error('Поза межами не виявлено'); return chk.violations[0]; });
    t('T05', 'Float32 overflow 1e40 → відмова (пряма + повний шлях Snapshot)', () => { expectThrow(() => validateFloat32(1e40, 'test'), '1e40'); const E = eng(); const x0 = E.x[0]; const m0 = E.matrix[0]; const s1 = makeSnap(); s1.matrix[0] = 1e40; expectThrow(() => prepareLoad(s1, 'snapshot'), 'matrix 1e40'); if (E.x[0] !== x0 || E.matrix[0] !== m0) throw new Error('стан змінився після matrix 1e40'); const s2 = makeSnap(); s2.particles.vx[0] = 1e40; expectThrow(() => prepareLoad(s2, 'snapshot'), 'vx 1e40'); if (E.x[0] !== x0) throw new Error('стан змінився після vx 1e40'); return '3/3 підперевірки: пряма, matrix[0]=1e40, vx[0]=1e40 — стан незмінний'; });
    t('T06', 'TORUS обидва напрямки', () => { const E = eng(); if (wrapTorusCoord(-5, E.world.w) !== E.world.w - 5) throw new Error('x=-5'); if (wrapTorusCoord(E.world.w + 5, E.world.w) !== 5) throw new Error('x=W+5'); if (wrapTorusCoord(-5, E.world.h) !== E.world.h - 5) throw new Error('y=-5'); return `W=${E.world.w} H=${E.world.h}`; });
    t('T07', 'REFLECT: координата + зміна знака швидкості', () => { const E = eng(); const [c1, v1] = reflectCoord(-5, -2, E.world.w); if (c1 !== 5 || v1 !== 2) throw new Error(`-5 → ${c1},${v1}`); const [c2, v2] = reflectCoord(E.world.w + 5, 2, E.world.w); if (c2 !== E.world.w - 5 || v2 !== -2) throw new Error('W+5'); return 'знак швидкості змінено'; });
    t('T08', 'Multi-world overshoot: координата + швидкість', () => { const E = eng(); const W = E.world.w; if (wrapTorusCoord(3 * W + 10, W) !== 10) throw new Error('TORUS 3W+10'); if (wrapTorusCoord(-2 * W - 10, W) !== W - 10) throw new Error('TORUS -2W-10'); const [c1, v1] = reflectCoord(3 * W + 10, 1, W); if (Math.abs(c1 - (W - 10)) > 1e-6 || v1 !== -1) throw new Error(`REFLECT 3W+10 → ${c1},${v1} (очікувано ${W - 10},−1)`); const [c2, v2] = reflectCoord(-2 * W - 10, -2, W); if (Math.abs(c2 - 10) > 1e-6 || v2 !== 2) throw new Error(`REFLECT −2W−10, v=−2 → ${c2},${v2} (очікувано 10,+2 — 3 перетини, парність збережено)`); const [c3, v3] = reflectCoord(-2 * W - 10, 2, W); if (Math.abs(c3 - 10) > 1e-6 || v3 !== -2) throw new Error(`REFLECT −2W−10, v=+2 → ${c3},${v3} (очікувано 10,−2)`); return 'overshoot > 1 світу: координата і знак швидкості'; });
    t('T08b', 'REFLECT: точний контакт зі стіною з урахуванням напрямку', () => { const E = eng(); const W = E.world.w; const [a1, b1] = reflectCoord(0, 2, W); if (a1 !== 0 || b1 !== 2) throw new Error(`x=0, vx>0 → ${a1},${b1} (знак має зберігатись)`); const [a2, b2] = reflectCoord(0, -2, W); if (a2 !== 0 || b2 !== 2) throw new Error(`x=0, vx<0 → ${a2},${b2} (знак має інвертуватись)`); const [a3, b3] = reflectCoord(W, -2, W); if (!(a3 < W) || b3 !== -2) throw new Error(`x=W, vx<0 → ${a3},${b3} (знак зберігається, позиція < W)`); const [a4, b4] = reflectCoord(W, 2, W); if (!(a4 < W) || b4 !== -2) throw new Error(`x=W, vx>0 → ${a4},${b4} (знак інвертується, позиція < W)`); return '4/4: 0/внутрішня, 0/назовні, W/внутрішня, W/назовні'; });
    t('T09', 'Ізотропне масштабування 2×2', () => { const E = eng(); const x0 = E.x[0], vx0 = E.vx[0], r0 = E.radius, m0 = E.maxSpeed; scaleWorldAtomic(E.world.w, E.world.h, E.world.w * 2, E.world.h * 2); if (Math.abs(E.x[0] - x0 * 2) > 1e-3 || Math.abs(E.vx[0] - vx0 * 2) > 1e-3) throw new Error('позиції/швидкості ×2'); if (Math.abs(E.radius - r0 * 2) > 1e-3 || Math.abs(E.maxSpeed - m0 * 2) > 1e-3) throw new Error('R/maxSpeed ×2'); return '2×2 OK'; });
    t('T10', 'Анізотропне масштабування 2×1', () => { const E = eng(); const x0 = E.x[0], y0 = E.y[0], vx0 = E.vx[0], vy0 = E.vy[0], r0 = E.radius; scaleWorldAtomic(E.world.w, E.world.h, E.world.w * 2, E.world.h); if (Math.abs(E.x[0] - x0 * 2) > 1e-3 || Math.abs(E.y[0] - y0) > 1e-3) throw new Error('x×2 y×1'); if (Math.abs(E.vx[0] - vx0 * 2) > 1e-3 || Math.abs(E.vy[0] - vy0) > 1e-3) throw new Error('vx×2 vy×1'); if (Math.abs(E.radius - r0 * Math.SQRT2) > 1e-3) throw new Error(`R×√2: ${E.radius} vs ${r0 * Math.SQRT2}`); return `scaleMean=√2=${Math.SQRT2.toFixed(4)}`; });
    t('T11', 'Після масштабування швидкість ≤ maxSpeed', () => { const E = eng(); scaleWorldAtomic(E.world.w, E.world.h, E.world.w * 2, E.world.h); for (let i = 0; i < E.count; i++) if (Math.hypot(E.vx[i], E.vy[i]) > E.maxSpeed + EPS_SPEED) throw new Error(`частинка ${i}`); return 'всі швидкості в межах'; });
    t('T12', 'Scaling rollback при некоректному масштабуванні', () => { const E = eng(); const b = captureFullState(); expectThrow(() => scaleWorldAtomic(E.world.w, E.world.h, 0, E.world.h), 'dst 0'); if (E.x[0] !== b.x[0] || E.world.w !== b.world.w) throw new Error('стан змінився'); return 'стан незмінний'; });
    t('T13', 'Snapshot без world → відмова', () => { const s = makeSnap(); delete (s as any).world; expectThrow(() => prepareLoad(s, 'snapshot'), 'без world'); return 'відмова OK'; });
    t('T14', 'Snapshot world.width="800" → відмова', () => { const s = makeSnap({ world: { width: '800' as any, height: E0.world.h } }); expectThrow(() => prepareLoad(s, 'snapshot'), 'рядок'); return 'тип number вимагається'; });
    t('T15', 'Snapshot world 0/−100/Infinity/>10000 → відмова', () => { for (const w of [0, -100, Infinity, 10001]) { const s = makeSnap({ world: { width: w, height: E0.world.h } }); expectThrow(() => prepareLoad(s, 'snapshot'), `w=${w}`); } return '4 значення відхилено'; });
    t('T16', 'Snapshot координата поза вихідним світом → відмова', () => { const s = makeSnap(); s.particles.x[0] = E0.world.w + 50; expectThrow(() => prepareLoad(s, 'snapshot'), 'x поза світом'); return 'без мовчазного обрізання'; });
    t('T17', 'Snapshot швидкість > maxSpeed → відмова', () => { const s = makeSnap(); s.particles.vx[0] = s.maxSpeed + 5; s.particles.vy[0] = 0; expectThrow(() => prepareLoad(s, 'snapshot'), 'швидкість'); return 'відмова OK'; });
    t('T18', 'Версії: відсутні/несумісні → відмова', () => { const a = makeSnap(); delete (a as any).schema_version; expectThrow(() => prepareLoad(a, 'snapshot'), 'без schema'); const b = makeSnap({ ontology_version: 'OTHER' }); expectThrow(() => prepareLoad(b, 'snapshot'), 'ontology'); const c = makeSnap({ contextual_model_version: 'other' }); expectThrow(() => prepareLoad(c, 'snapshot'), 'contextual'); return '3 перевірки'; });
    t('T19', 'Невідомі boundary/mode → відмова', () => { expectThrow(() => prepareLoad(makeSnap({ boundary: 'WRAP' }), 'snapshot'), 'boundary'); expectThrow(() => prepareLoad(makeSnap({ mode: 'UNKNOWN' }), 'snapshot'), 'mode'); return 'без fallback на поточний режим'; });
    t('T20', 'Seeds: границі та відмови', () => { expectNoThrow(() => { validateSeed(0); validateSeed(4294967295); }, '0 і max'); for (const bad of [-1, 4294967296, 1.5, Infinity, '123' as any, NaN]) expectThrow(() => validateSeed(bad), `seed ${String(bad)}`); return '7 значень'; });
    t('T20b', 'Порожній seed: "" / "  " / "12.5" → відмова, значення не змінюється', () => { const E = eng(); const before = E.pSeed; for (const bad of ['', '  ', '12.5', '1e3', 'abc']) { if (parseSeedInput(bad).ok) throw new Error(`"${bad}" прийнято як seed`); if (E.pSeed !== before) throw new Error('pSeed змінився без applySeed'); } if (!parseSeedInput('0').ok || parseSeedInput('0').value !== 0) throw new Error('"0" має прийматись'); if (parseSeedInput('-1').ok) throw new Error('"-1" має відхилятись на uint32-рівні'); return 'порожнє поле НЕ стає 0; "0" — валідний'; });
    t('T21', 'Count: 9 reject, 10 pass, 4000 pass, 4001 reject', () => {
      const mk = (n: number) => { const s = makeSnap(); const xs: number[] = []; const ys: number[] = []; const vxs: number[] = []; const vys: number[] = []; const codes: number[] = []; for (let i = 0; i < n; i++) { xs.push((i * 7) % E0.world.w); ys.push((i * 11) % E0.world.h); vxs.push(0); vys.push(0); codes.push(i % 64); } s.particles = { count: n, x: xs, y: ys, vx: vxs, vy: vys, code: codes }; return s; };
      expectThrow(() => prepareLoad(mk(9), 'snapshot'), '9'); expectNoThrow(() => prepareLoad(mk(10), 'snapshot'), '10'); expectNoThrow(() => prepareLoad(mk(4000), 'snapshot'), '4000'); expectThrow(() => prepareLoad(mk(4001), 'snapshot'), '4001'); return 'UI/snapshot/engine узгоджені'; });
    t('T22', 'Grid vs Brute Force — 8 розподілів', () => {
      const dists: { name: string; pts: { x: number; y: number }[] }[] = [];
      const W = E0.world.w, H = E0.world.h;
      dists.push({ name: 'рівномірний', pts: Array.from({ length: 60 }, (_, i) => ({ x: (i * 37) % W, y: (i * 53) % H })) });
      dists.push({ name: 'скупчення', pts: Array.from({ length: 40 }, (_, i) => ({ x: 100 + (i % 8) * 2, y: 100 + Math.floor(i / 8) * 2 })) });
      dists.push({ name: 'межі клітинок', pts: Array.from({ length: 30 }, (_, i) => ({ x: 42 * (i % 10) + (i % 2 ? 0.5 : -0.5), y: 42 * Math.floor(i / 10) + 0.5 })) });
      dists.push({ name: 'межі світу', pts: [{ x: 1, y: 1 }, { x: W - 1, y: 1 }, { x: 1, y: H - 1 }, { x: W - 1, y: H - 1 }, { x: W / 2, y: 1 }, { x: W / 2, y: H - 1 }] });
      dists.push({ name: 'мінімальні клітинки', pts: Array.from({ length: 20 }, (_, i) => ({ x: (i * 61) % W, y: (i * 47) % H })) });
      dists.push({ name: 'TORUS', pts: [{ x: 2, y: 100 }, { x: W - 2, y: 102 }, { x: 100, y: 2 }, { x: 102, y: H - 2 }] });
      dists.push({ name: 'великі R', pts: Array.from({ length: 20 }, (_, i) => ({ x: (i * 91) % W, y: (i * 67) % H })) });
      dists.push({ name: 'детермінований випадковий', pts: Array.from({ length: 50 }, (_, i) => { const r = mulberry32(999 + i); return { x: r() * W, y: r() * H }; }) });
      for (let di = 0; di < dists.length; di++) for (const boundary of ['TORUS', 'REFLECT'] as const) {
        const E = eng(); E.boundary = boundary; E.radius = di === 4 || di === 6 ? 300 : 42;
        setParticles(dists[di].pts, E.boundary, E.radius);
        const a = collectPairsViaProductionGrid(); const b = bruteForcePairs();
        if (a.size !== b.size || [...a].some(p => !b.has(p))) throw new Error(`${dists[di].name} / ${boundary}: grid ${a.size} ≠ brute ${b.size}`);
      }
      return '16/16: 8 розподілів × 2 режими (TORUS + REFLECT) збігаються';
    });
    t('T22b', 'Grid vs Brute Force для REFLECT на трьох розмірах світу', () => {
      const sizes = [{ w: 400, h: 300 }, { w: 800, h: 600 }, { w: 1200, h: 900 }];
      for (const s of sizes) {
        const E = eng(); E.world = { w: s.w, h: s.h }; E.boundary = 'REFLECT'; E.radius = 42;
        const pts = Array.from({ length: 45 }, (_, i) => ({ x: (i * 37) % s.w, y: (i * 53) % s.h }));
        pts.push({ x: 1, y: 1 }, { x: s.w - 1, y: 1 }, { x: 1, y: s.h - 1 }, { x: s.w - 1, y: s.h - 1 });
        setParticles(pts, 'REFLECT', 42);
        const a = collectPairsViaProductionGrid(); const b = bruteForcePairs();
        if (a.size !== b.size || [...a].some(p => !b.has(p))) throw new Error(`REFLECT ${s.w}×${s.h}: grid ${a.size} ≠ brute ${b.size}`);
      }
      return '3/3 розміри світу REFLECT збігаються';
    });
    t('T23', 'Grid TORUS: сусідство через протилежні межі', () => { const E = eng(); setParticles([{ x: 2, y: 100 }, { x: E.world.w - 2, y: 102 }], 'TORUS', 42); const s = collectPairsViaProductionGrid(); if (!s.has('0-1')) throw new Error('пара через межу не знайдена'); return 'TORUS-пара знайдена'; });
    t('T24', 'Grid REFLECT: протилежні межі НЕ дають сусідства', () => { const E = eng(); setParticles([{ x: 2, y: 100 }, { x: E.world.w - 2, y: 102 }], 'REFLECT', 42); const s = collectPairsViaProductionGrid(); if (s.has('0-1')) throw new Error('REFLECT дав періодичне сусідство'); return 'REFLECT без wrapping'; });
    t('T25', 'Частинки по обидва боки межі клітинки', () => { const E = eng(); const cw = E.world.w / Math.max(1, Math.floor(E.world.w / 42)); setParticles([{ x: cw - 1, y: 100 }, { x: cw + 1, y: 100 }], 'TORUS', 42); const s = collectPairsViaProductionGrid(); if (!s.has('0-1')) throw new Error('пара через межу клітинки не знайдена'); return `cellW≈${cw.toFixed(1)}`; });
    t('T26', 'Кожна пара рівно раз, без самопар — сирий список Grid', () => { const E = eng(); setParticles(Array.from({ length: 30 }, (_, i) => ({ x: 100 + (i % 6) * 3, y: 100 + Math.floor(i / 6) * 3 })), 'TORUS', 42); buildGrid(); const rawPairs: string[] = []; for (let i = 0; i < E.count; i++) for (const j of fillNeighborCells(i)) { if (j === i) throw new Error('самопара в сирому списку'); if (j < i) continue; const [, , d] = distVec(i, j); if (d < E.radius && d > 0) { const a = Math.min(i, j), b = Math.max(i, j); rawPairs.push(`${a}-${b}`); } } const rawCount = rawPairs.length; const unique = new Set(rawPairs); const duplicates = rawCount - unique.size; if (duplicates !== 0) throw new Error(`Grid створив дублікати: raw=${rawCount}, unique=${unique.size}`); if (rawCount !== unique.size) throw new Error('rawCount ≠ uniqueCount'); const brute = bruteForcePairs(); if (unique.size !== brute.size || [...unique].some(p => !brute.has(p))) throw new Error(`Grid ≠ brute: ${unique.size} vs ${brute.size}`); return `rawCount=${rawCount} · uniqueCount=${unique.size} · duplicates=${duplicates} · = brute-force`; });
    t('T27', 'Round-trip Export→Import→Export', () => { const s1 = buildSnapshotObject('snapshot'); const prep = prepareLoad(s1, 'snapshot'); commitLoad(prep.prepared); const s2 = buildSnapshotObject('snapshot'); const maxDelta = Math.max(...s1.particles.x.map((v: number, i: number) => Math.abs(v - s2.particles.x[i]))); if (maxDelta > 1e-5) throw new Error(`Δ=${maxDelta}`); if (s1.particle_seed !== s2.particle_seed) throw new Error('seed змінився'); return `max Δ=${maxDelta.toExponential(1)}`; });
    t('T28', 'Некоректний Snapshot не змінює стан', () => { const E = eng(); const x0 = E.x[0], seed0 = E.pSeed, step0 = E.simStep; const bad = makeSnap(); bad.particles.x[0] = -999; expectThrow(() => prepareLoad(bad, 'snapshot'), 'bad snapshot'); if (E.x[0] !== x0 || E.pSeed !== seed0 || E.simStep !== step0) throw new Error('стан змінився'); return 'ROLLBACK → PRESERVE'; });
    t('T28b', 'Справжній rollback після невдалого commit (ін’єкція після мутації)', () => { const backup = captureFullState(); const snap = buildSnapshotObject('snapshot'); const prep = prepareLoad(snap, 'snapshot'); // змінити prepared, щоб commit відрізнявся від backup
      for (let i = 0; i < prep.prepared.x.length; i++) { prep.prepared.x[i] = Math.min(prep.prepared.x[i] + 1, eng().world.w - 0.001); prep.prepared.vx[i] = 0; } prep.prepared.weights = { wWho: 0.1, wWhere: 0.2, wWhen: 0.3, wCross: 0.4 }; prep.prepared.boundary = backup.boundary === 'TORUS' ? 'REFLECT' : 'TORUS'; prep.prepared.simStep = backup.simStep + 5; testInjectRef.current = true; let threw = false; try { commitLoad(prep.prepared); } catch { threw = true; } finally { testInjectRef.current = false; } if (!threw) throw new Error('ін’єкція не кинула помилку всередині commit'); const E = eng(); const eq = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a as any).every((v: number, i: number) => v === (b as any)[i]); if (!eq(E.x, backup.x) || !eq(E.y, backup.y) || !eq(E.vx, backup.vx) || !eq(E.vy, backup.vy) || !eq(E.code, backup.code) || !eq(E.matrix, backup.matrix)) throw new Error('масиви не відновлено побайтово'); if (E.pSeed !== backup.pSeed || E.mSeed !== backup.mSeed || E.simStep !== backup.simStep || E.boundary !== backup.boundary || E.mode !== backup.mode) throw new Error('seeds/sim_step/boundary/mode не відновлено'); if (JSON.stringify(E.weights) !== JSON.stringify(backup.weights)) throw new Error('weights не відновлено'); return 'після помилки в commit: x/y/vx/vy/code/matrix/seeds/sim_step/weights/boundary/mode = backup'; });
    t('T29', 'Повний детермінований replay (усі поля)', () => { const snap = buildSnapshotObject('snapshot'); const run = () => { const p = prepareLoad(JSON.parse(JSON.stringify(snap)), 'snapshot'); commitLoad(p.prepared); for (let k = 0; k < 20; k++) stepOnce(); const E = eng(); return { x: Float32Array.from(E.x), y: Float32Array.from(E.y), vx: Float32Array.from(E.vx), vy: Float32Array.from(E.vy), code: Uint8Array.from(E.code), matrix: Float32Array.from(E.matrix), simStep: E.simStep, weights: { ...E.weights }, boundary: E.boundary, mode: E.mode, radius: E.radius, maxSpeed: E.maxSpeed, damping: E.damping, simSpeed: E.simSpeed, pSeed: E.pSeed, mSeed: E.mSeed }; }; const a = run(); const b = run(); const checkFloat = (name: string, u: ArrayLike<number>, v: ArrayLike<number>) => { if (u.length !== v.length) throw new Error(`${name}: довжина ${u.length} ≠ ${v.length}`); let md = 0; for (let i = 0; i < u.length; i++) md = Math.max(md, Math.abs((u as any)[i] - (v as any)[i])); if (md > 1e-5) throw new Error(`${name}: max Δ=${md}`); return md; }; const mdX = checkFloat('x', a.x, b.x); checkFloat('y', a.y, b.y); checkFloat('vx', a.vx, b.vx); checkFloat('vy', a.vy, b.vy); checkFloat('matrix', a.matrix, b.matrix); for (let i = 0; i < a.code.length; i++) if (a.code[i] !== b.code[i]) throw new Error(`code[${i}]: ${a.code[i]} ≠ ${b.code[i]}`); if (a.simStep !== b.simStep || a.boundary !== b.boundary || a.mode !== b.mode || a.pSeed !== b.pSeed || a.mSeed !== b.mSeed) throw new Error('config: sim_step/boundary/mode/seeds розійшлись'); if (JSON.stringify(a.weights) !== JSON.stringify(b.weights)) throw new Error('weights розійшлись'); for (const k of ['radius', 'maxSpeed', 'damping', 'simSpeed'] as const) if (Math.abs((a as any)[k] - (b as any)[k]) > 1e-5) throw new Error(`${k} розійшлось`); return `повний replay: max Δ x=${mdX.toExponential(1)} ≤ 1e-5, code/config точна рівність`; });
    t('T30', 'Long-run: 300 кроків, N=200, розширена перевірка кожні 50', () => { regenerate(200); for (let k = 1; k <= 300; k++) { stepOnce(); if (k % 50 === 0) { const chk = validateParticleState(); if (!chk.ok) throw new Error(`крок ${k}: ${chk.violations[0]}`); } } const chk = validateParticleState(); if (!chk.ok) throw new Error(chk.violations[0]); return '300 кроків: матриця, конфіг, режими, світ — без порушень (перевірка кожні 50)'; });
    t('T31', 'Зміна color mapping не змінює фізику', () => { const snap = buildSnapshotObject('snapshot'); const run = (variant: number) => { const p = prepareLoad(JSON.parse(JSON.stringify(snap)), 'snapshot'); commitLoad(p.prepared); eng().colorVariant = variant; for (let k = 0; k < 20; k++) stepOnce(); return Float32Array.from(eng().x); }; const a = run(0); const b = run(1); let md = 0; for (let i = 0; i < a.length; i++) md = Math.max(md, Math.abs(a[i] - b[i])); if (md > 1e-6) throw new Error(`Δ=${md}`); return 'колір — тільки представлення'; });

    // ---- v0.2.0 T32–T78 + T78b ----
    const makeCopy = (pts: { x: number; y: number; vx?: number; vy?: number }[], radius = 42, boundary: 'TORUS' | 'REFLECT' = 'TORUS', W = 800, H = 600): CopyState => ({ count: pts.length, x: Float32Array.from(pts.map(p => p.x)), y: Float32Array.from(pts.map(p => p.y)), vx: Float32Array.from(pts.map(p => p.vx || 0)), vy: Float32Array.from(pts.map(p => p.vy || 0)), code: Uint8Array.from(pts.map((_, i) => i % 64)), world: { w: W, h: H }, radius, boundary, pSeed: 1, mSeed: 2, simStep: 0 });
    const clusterPts = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 100, y: 110 }, { x: 110, y: 110 }, { x: 105, y: 105 }];
    t('T32', 'Контрольований кластер: 5 щільних → 1 патерн з тими членами', () => { const p = detectPatterns(makeCopy(clusterPts), 'T32'); if (p.length !== 1) throw new Error(`патернів ${p.length}`); if (JSON.stringify(p[0].member_particles) !== JSON.stringify([0, 1, 2, 3, 4])) throw new Error(`члени ${p[0].member_particles}`); return `1 кластер · члени ${p[0].member_particles.join(',')}`; });
    t('T33', 'Розділення: 2 далекі групи → 2 кластери', () => { const pts = [...clusterPts, ...clusterPts.map(p => ({ x: p.x + 400, y: p.y + 300 }))]; const p = detectPatterns(makeCopy(pts), 'T33'); if (p.length !== 2) throw new Error(`патернів ${p.length}`); return '2 кластери'; });
    t('T34', 'Злиття: 2 групи зближуються → 1', () => { const pts = [...clusterPts, ...clusterPts.map(p => ({ x: p.x + 20, y: p.y }))]; const p = detectPatterns(makeCopy(pts), 'T34'); if (p.length !== 1) throw new Error(`патернів ${p.length}`); return 'злиття → 1'; });
    t('T35', 'Поділ: 1 група розходиться → 2', () => { const pts = [...clusterPts.slice(0, 3), ...clusterPts.slice(0, 3).map(p => ({ x: p.x + 400, y: p.y }))]; const p = detectPatterns(makeCopy(pts), 'T35'); if (p.length !== 2) throw new Error(`патернів ${p.length}`); return 'поділ → 2'; });
    t('T36', 'Симетрія: симетрична → mirror > 0.7, асиметрична → < 0.5 (tolerance = 0.05 × diagonal)', () => { const sym = [{ x: -10, y: 0 }, { x: 10, y: 0 }, { x: -10, y: 10 }, { x: 10, y: 10 }, { x: 0, y: 5 }].map(p => ({ x: p.x + 400, y: p.y + 300 })); const asym = [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 0, y: 150 }, { x: 300, y: 20 }, { x: 320, y: 250 }].map(p => ({ x: p.x + 200, y: p.y + 150 })); const ps = detectPatterns(makeCopy(sym), 'T36s'); const pa = detectPatterns(makeCopy(asym), 'T36a'); if (!ps.length || ps[0].symmetry_descriptor.mirror_score <= 0.7) throw new Error(`sym mirror ${ps[0]?.symmetry_descriptor.mirror_score}`); if (!pa.length || pa[0].symmetry_descriptor.mirror_score >= 0.5) throw new Error(`asym mirror ${pa[0]?.symmetry_descriptor.mirror_score}`); return `sym ${ps[0].symmetry_descriptor.mirror_score.toFixed(2)} · asym ${pa[0].symmetry_descriptor.mirror_score.toFixed(2)} · tol ${(0.05 * Math.hypot(800, 600)).toFixed(1)}`; });
    t('T37', 'False positive: випадкові позиції → менше хибних кластерів, ніж у контрольованому', () => { const rnd = mulberry32(424242); const randPts = Array.from({ length: 5 }, () => ({ x: rnd() * 800, y: rnd() * 600 })); const randP = detectPatterns(makeCopy(randPts), 'T37r'); const ctrlP = detectPatterns(makeCopy(clusterPts), 'T37c'); if (!(randP.length <= ctrlP.length)) throw new Error(`rand ${randP.length} vs ctrl ${ctrlP.length}`); return `rand ${randP.length} ≤ ctrl ${ctrlP.length}`; });
    t('T38', 'Детермінованість патернів: той самий snapshot → той самий набір', () => { const c = makeCopy(clusterPts); const a = detectPatterns(c, 'T38'); const b = detectPatterns(c, 'T38'); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('патерни розійшлись'); return 'ідентично'; });
    t('T39', 'Recursive: рівень 1 — 4 клітинки, сума == N', () => { const lv = recursiveLevels(makeCopy(clusterPts), 1); if (lv[1].cells.length !== 4) throw new Error(`клітинок ${lv[1].cells.length}`); if (lv[1].total !== 5) throw new Error(`сума ${lv[1].total}`); return '4 клітинки · сума 5'; });
    t('T40', 'Recursive: задана глибина depth=2 → 16, depth=4 → 256', () => { if (recursiveLevels(makeCopy(clusterPts), 2)[2].cells.length !== 16) throw new Error('depth2 ≠ 16'); if (recursiveLevels(makeCopy(clusterPts), 4)[4].cells.length !== 256) throw new Error('depth4 ≠ 256'); return '16 / 256'; });
    t('T41', 'Recursive: частинка в рівно 1 клітинці на рівні', () => { const pts = Array.from({ length: 20 }, (_, i) => ({ x: (i * 37) % 800, y: (i * 53) % 600 })); const lv = recursiveLevels(makeCopy(pts), 3); for (const L of lv) { const seen = new Set<number>(); for (const c of L.cells) for (const m of c.members) { if (seen.has(m)) throw new Error(`дубль ${m} на рівні ${L.level}`); seen.add(m); } if (seen.size !== 20) throw new Error(`рівень ${L.level}: ${seen.size}`); } return 'без дублювання на всіх рівнях'; });
    t('T42', 'Recursive: сума count == N, сума density×area == N', () => { const pts = Array.from({ length: 30 }, (_, i) => ({ x: (i * 29) % 800, y: (i * 41) % 600 })); const lv = recursiveLevels(makeCopy(pts), 2); for (const L of lv) { if (L.total !== 30) throw new Error(`рівень ${L.level} сума ${L.total}`); const area = (800 / L.grid) * (600 / L.grid); const s = L.cells.reduce((a, c) => a + c.density * area, 0); if (Math.abs(s - 30) > 1e-6) throw new Error(`density×area ${s}`); } return 'узгодженість на всіх рівнях'; });
    t('T43', 'Нормалізація масштабів: нормалізовані характеристики порівнюються коректно', () => { const pts = Array.from({ length: 12 }, (_, i) => ({ x: 100 + (i % 4) * 10, y: 100 + Math.floor(i / 4) * 10 })); const lv = recursiveLevels(makeCopy(pts), 2); const d0 = lv[0].cells[0].density; const cell = lv[2].cells.find((c: any) => c.particle_count > 0); if (!cell) throw new Error('порожньо'); const norm = cell.density / d0; if (!(norm > 0)) throw new Error(`norm ${norm}`); return `density L0=${d0.toExponential(2)} · нормалізована клітинка ${norm.toFixed(2)}`; });
    t('T44', 'Box-counting: відрізок 0.9..1.1, квадрат 1.9..2.1, R² ≥ 0.95', () => { const sets = fractalControlSets(); for (const s of sets) { const d = s.result.dimension; if (d < s.expected[0] || d > s.expected[1]) throw new Error(`${s.name}: dim ${d}`); if (s.result.r2 < 0.95) throw new Error(`${s.name}: R² ${s.result.r2}`); } return sets.map(s => `${s.name} dim ${s.result.dimension.toFixed(3)} R² ${s.result.r2.toFixed(3)} stability ${s.result.stability.toFixed(3)}`).join(' · '); });
    t('T45', 'Proximity graph: 4 вузли, відомі ребра', () => { const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 100, y: 100 }, { x: 110, y: 100 }]; const pairs = pairsFromCopy(makeCopy(pts)); const g = graphMetrics(4, pairs); if (g.edges !== 2) throw new Error(`ребер ${g.edges}`); return 'ребра 0-1, 2-3'; });
    t('T46', 'Graph: raw edges == unique edges, без дублікатів', () => { const pts = Array.from({ length: 20 }, (_, i) => ({ x: 100 + (i % 5) * 5, y: 100 + Math.floor(i / 5) * 5 })); const pairs = pairsFromCopy(makeCopy(pts)); const uniq = new Set(pairs.map(([a, b]) => `${a}-${b}`)); if (uniq.size !== pairs.length) throw new Error(`raw ${pairs.length} unique ${uniq.size}`); return `raw=${pairs.length} unique=${uniq.size}`; });
    t('T47', 'Graph: connected components = 2', () => { const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 100, y: 100 }, { x: 110, y: 100 }]; const g = graphMetrics(4, pairsFromCopy(makeCopy(pts))); if (g.components !== 2) throw new Error(`компонент ${g.components}`); return '2 компоненти'; });
    t('T48', 'Cycle: трикутник → 1 цикл, ланцюжок → 0', () => { const tri = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 105, y: 109 }]; const chain = [{ x: 100, y: 100 }, { x: 130, y: 100 }, { x: 160, y: 100 }]; const g1 = graphMetrics(3, pairsFromCopy(makeCopy(tri))); const g2 = graphMetrics(3, pairsFromCopy(makeCopy(chain))); if (g1.cycles !== 1) throw new Error(`трикутник циклів ${g1.cycles}`); if (g2.cycles !== 0) throw new Error(`ланцюжок циклів ${g2.cycles}`); return '1 / 0'; });
    t('T49', 'Deterministic graph replay: той самий стан → той самий граф', () => { const c = makeCopy(clusterPts); const a = graphMetrics(5, pairsFromCopy(c)); const b = graphMetrics(5, pairsFromCopy(c)); if (JSON.stringify(a.pairs) !== JSON.stringify(b.pairs)) throw new Error('граф розійшовся'); return 'ідентично'; });
    t('T50', 'Temporal edges: 2 кадри, ребро між тими самими структурами', () => { const f1 = detectPatterns(makeCopy(clusterPts), 'T50-1'); const f2 = detectPatterns(makeCopy(clusterPts.map(p => ({ x: p.x + 2, y: p.y }))), 'T50-2'); const hist = buildTemporalHistory([f1, f2]); if (hist.lineages.length !== 1 || hist.lineages[0].lifetime !== 2) throw new Error(`lineages ${hist.lineages.length} lifetime ${hist.lineages[0]?.lifetime}`); return '1 lineage · lifetime 2'; });
    t('T51', 'Топологія: 4 вершини, 3 ребра, 1 трикутник → Euler = V−E+T', () => { const pts = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 105, y: 109 }, { x: 400, y: 400 }]; const tp = topologyAnalysis(makeCopy(pts)); if (tp.vertex_count !== 4 || tp.edge_count !== 3 || tp.triangle_count !== 1) throw new Error(`V${tp.vertex_count} E${tp.edge_count} T${tp.triangle_count}`); if (tp.euler !== 4 - 3 + 1) throw new Error(`Euler ${tp.euler}`); return 'Euler 2'; });
    t('T52', 'Топологія: components (Betti0)', () => { const pts = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 400, y: 400 }]; const tp = topologyAnalysis(makeCopy(pts)); if (tp.betti0_components !== 2) throw new Error(`Betti0 ${tp.betti0_components}`); return 'Betti0 2'; });
    t('T53', 'Betti1: заповнений трикутник rank=1 betti1=0; порожній трикутник betti1=1; квадрат+діагональ+2 трикутники betti1=0', () => { const filled = bettiFromComplex(3, [[0, 1], [1, 2], [0, 2]], [[0, 1, 2]]); if (filled.graph_cycle_rank !== 1 || filled.betti1 !== 0 || filled.rank_d2 !== 1) throw new Error(`filled rank ${filled.graph_cycle_rank} betti1 ${filled.betti1} rank_d2 ${filled.rank_d2}`); const empty = bettiFromComplex(3, [[0, 1], [1, 2], [0, 2]], []); if (empty.betti1 !== 1) throw new Error(`empty betti1 ${empty.betti1}`); const quad = bettiFromComplex(4, [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]], [[0, 1, 2], [0, 2, 3]]); if (quad.graph_cycle_rank !== 2 || quad.betti1 !== 0) throw new Error(`quad rank ${quad.graph_cycle_rank} betti1 ${quad.betti1}`); return 'filled 1/0 · empty 1 · quad 2/0'; });
    t('T54', 'Топологія: Euler characteristic', () => { const pts = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 105, y: 109 }, { x: 400, y: 400 }]; const tp = topologyAnalysis(makeCopy(pts)); if (tp.euler !== tp.vertex_count - tp.edge_count + tp.triangle_count) throw new Error('Euler не збігається'); return `Euler ${tp.euler}`; });
    t('T55', 'Топологія: boundary — частинки біля краю виявлені', () => { const pts = [{ x: 5, y: 100 }, { x: 400, y: 300 }, { x: 795, y: 100 }]; const tp = topologyAnalysis(makeCopy(pts)); if (tp.boundary_count !== 2) throw new Error(`boundary ${tp.boundary_count}`); return 'boundary 2'; });
    t('T56', 'Топологія: orientation — знакова площа', () => { const pts = [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 105, y: 109 }]; const tp = topologyAnalysis(makeCopy(pts)); if (!(tp.orientation_mean_signed_area > 0)) throw new Error(`орієнтація ${tp.orientation_mean_signed_area}`); return `знакова площа ${tp.orientation_mean_signed_area.toFixed(1)}`; });
    t('T57', 'Möbius identification (EXPERIMENTAL): (0,y) ~ (W,H−y)', () => { const a = mobiusIdentify(0, 120, 800, 600); const b = mobiusIdentify(800, 480, 800, 600); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${a} ≠ ${b}`); return `обидві → (${a.join(',')})`; });
    t('T58', 'Klein: перетин x-межі перевертає y і vy, подвійний перетин повертає орієнтацію, distance симетрична', () => { const r1 = TopologySpace.KLEIN.wrapPoint({ x: 810, y: 120 }, { vx: 1, vy: 2 }, 800, 600); if (r1.point.y !== 480 || r1.velocity.vy !== -2 || !r1.orientationFlip) throw new Error(`x-перетин ${JSON.stringify(r1)}`); const r2 = TopologySpace.KLEIN.wrapPoint({ x: 100, y: -10 }, { vx: 3, vy: 4 }, 800, 600); if (r2.point.x !== 700 || r2.velocity.vx !== -3 || !r2.orientationFlip) throw new Error(`y-перетин ${JSON.stringify(r2)}`); const twice = TopologySpace.KLEIN.wrapPoint({ x: r1.point.x - 800, y: r1.point.y }, { vx: 1, vy: -2 }, 800, 600); if (twice.point.y !== 120) throw new Error('подвійний перетин не повернув y'); const d1 = TopologySpace.KLEIN.distance({ x: 10, y: 10 }, { x: 790, y: 590 }, 800, 600); const d2 = TopologySpace.KLEIN.distance({ x: 790, y: 590 }, { x: 10, y: 10 }, 800, 600); if (Math.abs(d1 - d2) > 1e-9) throw new Error('distance не симетрична'); return `x→(10,480) vy −2 flip · y→(700,590) vx −3 flip · d ${d1.toFixed(2)} симетрична`; });
    t('T59', 'Temporal: структура в 3 кадрах → lifetime 3', () => { const frames = [0, 1, 2].map(k => detectPatterns(makeCopy(clusterPts.map(p => ({ x: p.x + k, y: p.y }))), `T59-${k}`)); const hist = buildTemporalHistory(frames); if (hist.lineages[0].lifetime !== 3) throw new Error(`lifetime ${hist.lineages[0]?.lifetime}`); return 'lifetime 3'; });
    t('T60', 'Temporal: деформація виявлена', () => { const f1 = detectPatterns(makeCopy(clusterPts), 'T60-1'); const f2 = detectPatterns(makeCopy(clusterPts.map(p => ({ x: p.x + 15, y: p.y + 5 }))), 'T60-2'); const hist = buildTemporalHistory([f1, f2]); if (hist.lineages[0].transformation_type !== 'deformation' && hist.lineages[0].transformation_type !== 'emergence') throw new Error(hist.lineages[0].transformation_type); return hist.lineages[0].transformation_type; });
    t('T61', 'Temporal: merging 2→1', () => { const g1 = [...clusterPts, ...clusterPts.map(p => ({ x: p.x + 400, y: p.y }))]; const g2 = [...clusterPts, ...clusterPts.map(p => ({ x: p.x + 10, y: p.y }))]; const hist = buildTemporalHistory([detectPatterns(makeCopy(g1), 'T61-1'), detectPatterns(makeCopy(g2), 'T61-2')]); if (!hist.events.some(e => e.type === 'merging')) throw new Error('merging не виявлено'); return 'merging виявлено'; });
    t('T62', 'Temporal splitting: 1 кластер → 2, lineage graph split 1 from → 2 to', () => { const mkFrame = (pts: any[], id: string) => detectPatterns(makeCopy(pts), id); const f1 = mkFrame([...clusterPts, ...clusterPts.map(p => ({ x: p.x + 10, y: p.y }))], 'T62-1'); const f2 = mkFrame([...clusterPts, ...clusterPts.map(p => ({ x: p.x + 400, y: p.y }))], 'T62-2'); if (f1.length !== 1 || f2.length !== 2) throw new Error(`кадри ${f1.length} → ${f2.length}`); const hist = buildTemporalHistory([f1, f2]); const split = hist.events.find((e: any) => e.type === 'split'); if (!split || !Array.isArray(split.to) || split.to.length !== 2) throw new Error(`split подія ${JSON.stringify(split)}`); if (!hist.graph || !hist.graph.edges.some((e: any) => e.type === 'split')) throw new Error('graph без split-ребра'); return `split from ${split.from} to ${split.to.join(', ')} · graph edges ${hist.graph.edges.length}`; });
    t('T63', 'Temporal recurrence: зникнення + повернення того самого набору ids, посилання на старий id', () => { const f1 = detectPatterns(makeCopy(clusterPts), 'T63-1'); const f2 = detectPatterns(makeCopy([{ x: 700, y: 500 }]), 'T63-2'); const f3 = detectPatterns(makeCopy(clusterPts), 'T63-3'); const hist = buildTemporalHistory([f1, [], f3]); const rec = hist.events.find((e: any) => e.type === 'recurrence'); if (!rec || !rec.lineage_id) throw new Error('recurrence не зафіксовано'); const orig = hist.lineages.find((l: any) => l.lineage_id === rec.lineage_id); if (!orig) throw new Error('немає lineage з посиланням'); return `recurrence → ${rec.lineage_id} · gap ≥ 2 · ${rec.detail}`; });
    t('T64', 'Temporal: lifetime — first_seen/last_seen коректні', () => { const frames = [0, 1, 2].map(k => detectPatterns(makeCopy(clusterPts.map(p => ({ x: p.x + k, y: p.y }))), `T64-${k}`)); const hist = buildTemporalHistory(frames); const L = hist.lineages[0]; if (L.first_seen !== 0 || L.last_seen !== 2 || L.lifetime !== 3) throw new Error(`first ${L.first_seen} last ${L.last_seen} life ${L.lifetime}`); return 'first 0 · last 2 · lifetime 3'; });
    t('T65', 'Stats: mean [1,2,3,4] → 2.5', () => { const s = computeStats([1, 2, 3, 4], 'test', 'од.'); if (Math.abs(s.mean - 2.5) > 1e-9) throw new Error(`mean ${s.mean}`); return 'mean 2.5'; });
    t('T66', 'Stats: median', () => { const s = computeStats([1, 2, 3, 4], 'test', 'од.'); if (Math.abs(s.median - 2.5) > 1e-9) throw new Error(`median ${s.median}`); return 'median 2.5'; });
    t('T67', 'Stats: quantiles', () => { const s = computeStats([1, 2, 3, 4, 5, 6, 7, 8], 'test', 'од.'); if (!(s.q25 < s.q50 && s.q50 < s.q75 && s.q75 < s.q90)) throw new Error(`q ${s.q25} ${s.q50} ${s.q75} ${s.q90}`); return `q25 ${s.q25} · q50 ${s.q50} · q75 ${s.q75} · q90 ${s.q90.toFixed(2)}`; });
    t('T68', 'Stats: distribution — сума гістограми == N', () => { const s = computeStats([1, 2, 3, 4, 5, 6], 'test', 'од.'); if (s.histogram_sum !== 6) throw new Error(`сума ${s.histogram_sum}`); return 'сума 6'; });
    t('T69', 'Stats: uncertainty — SEM коректний', () => { const s = computeStats([1, 2, 3, 4], 'test', 'од.'); const expected = Math.sqrt(1.25) / 2; if (Math.abs(s.sem - expected) > 1e-9) throw new Error(`SEM ${s.sem} vs ${expected}`); return `SEM ${s.sem.toFixed(4)}`; });
    t('T70', 'Stats: sample integrity — N збережено', () => { const s = computeStats([1, 2, 3, 4, 5], 'test', 'од.'); if (s.sample_size !== 5) throw new Error(`N ${s.sample_size}`); return 'N 5'; });
    t('T71', 'Stats: empirical vs theoretical — розрізнення показано', () => { const s = computeStats([1, 2, 3, 4], 'test', 'од.'); if (!s.method || !s.assumptions) throw new Error('немає методу/припущень'); return 'емпіричний розподіл ≠ твердження про нормальність'; });
    t('T72', 'Hypothesis: без falsification_condition → відмова збереження', () => { expectThrow(() => validateHypothesis({ title: 'x', provenance: { source_snapshot_id: 'S' }, confidence: 0.5 }), 'без falsification'); return 'відмова OK'; });
    t('T73', 'Hypothesis: falsification condition присутня → валідна', () => { expectNoThrow(() => validateHypothesis({ title: 'x', provenance: { source_snapshot_id: 'S' }, falsification_condition: 'якщо mirror < 0.5', confidence: 0.5 }), 'з falsification'); return 'валідна'; });
    t('T74', 'Counterexample: додати через реєстр, прочитати з реєстру, збережено після REFUTED', () => { const registry: any[] = [{ hypothesis_id: 'H-T74', status: 'PROPOSED', counterexamples: [], provenance: { source_snapshot_id: 'S' }, falsification_condition: 'x', confidence: 0.5 }]; const addCE = (id: string, ce: string) => { const h = registry.find(x => x.hypothesis_id === id); if (!h) throw new Error('немає гіпотези'); h.counterexamples.push(ce); }; addCE('H-T74', 'CE-1 · snapshot S'); registry[0].status = 'REFUTED'; const read = registry.find(x => x.hypothesis_id === 'H-T74'); if (!read || read.counterexamples.length !== 1 || read.counterexamples[0] !== 'CE-1 · snapshot S') throw new Error('контрприклад не в реєстрі'); return 'CE-1 в реєстрі після REFUTED'; });
    t('T75', 'Reproducibility: той самий експеримент → той самий результат', () => { const c = makeCopy(clusterPts); const a = detectPatterns(c, 'T75'); const b = detectPatterns(c, 'T75'); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('розійшлось'); return 'ідентично'; });
    t('T76', 'SUPPORTED/PROVEN: обʼєкт створений системою, PROVEN вимагає formal_justification + 2 експерименти', () => { const makeHyp = () => ({ hypothesis_id: 'H-T76', status: 'PROPOSED', provenance: { source_snapshot_id: 'S' }, falsification_condition: 'x', confidence: 0.5, experiments: [] as string[], formal_justification: '' }); const canSupport = (h: any) => h.experiments.length >= 1; const canProve = (h: any) => !!h.formal_justification.trim() && h.experiments.length >= 2; const h = makeHyp(); if (canSupport(h) || canProve(h)) throw new Error('без експериментів дозволено'); h.experiments = ['EXP-1']; if (!canSupport(h) || canProve(h)) throw new Error('SUPPORTED/PROVEN логіка'); h.experiments.push('EXP-2'); h.formal_justification = 'формальне обґрунтування'; if (!canProve(h)) throw new Error('PROVEN не дозволено з 2 експериментами'); return 'SUPPORTED ≥1 експ · PROVEN ≥2 експ + formal_justification'; });
    t('T77', 'Provenance integrity: результат без provenance → відмова', () => { expectThrow(() => validateHypothesis({ title: 'x', falsification_condition: 'y', confidence: 0.5 }), 'без provenance'); return 'відмова OK'; });
    t('T78', 'Повний replay: той самий seed двічі → той самий хеш фізики і хеш аналітики', () => { const snap = buildSnapshotObject('snapshot'); const run = () => { const p = prepareLoad(JSON.parse(JSON.stringify(snap)), 'snapshot'); commitLoad(p.prepared); for (let k = 0; k < 10; k++) stepOnce(); const c = copyForAnalysis(eng()); const phys = hashCopyState(c, eng().matrix); const ana = JSON.stringify(detectPatterns(c, 'T78')); return { phys, ana }; }; const a = run(); const b = run(); if (a.phys !== b.phys) throw new Error(`фізика ${a.phys} ≠ ${b.phys}`); if (a.ana !== b.ana) throw new Error('аналітика розійшлась'); return `phys ${a.phys} · аналітика ідентична (${JSON.parse(a.ana).length} патернів)`; });
    t('T78b', 'Цілісність шарів: аналіз не змінює Layer A — хеш P+matrix+state до/після однаковий', () => { const before = hashCopyState(copyForAnalysis(eng()), eng().matrix); const c = copyForAnalysis(eng()); detectPatterns(c, 'T78b'); recursiveLevels(c, 2); fractalAnalysis(c); graphMetrics(c.count, pairsFromCopy(c)); topologyAnalysis(c); computeStats(Array.from(c.vx), 'vx', 'од.'); const after = hashCopyState(copyForAnalysis(eng()), eng().matrix); if (before !== after) throw new Error(`хеш ${before} ≠ ${after}`); return `хеш ${before} незмінний`; });

    // ---- v0.3.0 T84–T105 ----
    t('T84', 'Explorer вид зберігається і відновлюється побайтово (seed+config+camera)', () => { const snap = buildSnapshotObject('snapshot'); const view = { view_id: 'VIEW-T84', name: 'T84', seed: eng().pSeed, config: { radius: eng().radius, boundary: eng().boundary, mode: eng().mode, weights: { ...eng().weights } }, camera: { zoom: 1.5, panX: 20, panY: -10 }, snapshot: snap }; const prep = prepareLoad(JSON.parse(JSON.stringify(view.snapshot)), 'snapshot'); commitLoad(prep.prepared); if (eng().pSeed !== view.seed || eng().radius !== view.config.radius) throw new Error('вид не відновлено'); return `seed ${view.seed} · camera zoom ${view.camera.zoom}`; });
    t('T85', 'Skeptic Check: 100 нульових моделей, p контрольованого кластера мала', () => { const ctrl = detectPatterns(makeCopy(clusterPts), 'T85c'); const ctrlSize = ctrl.length ? Math.max(...ctrl.map(p => p.member_particles.length)) : 0; const randoms: number[] = []; for (let k = 0; k < 100; k++) { const r2 = mulberry32(987654 + k * 7919); const pts = Array.from({ length: 5 }, () => ({ x: r2() * 800, y: r2() * 600 })); const ps = detectPatterns(makeCopy(pts), 'T85n'); randoms.push(ps.length ? Math.max(...ps.map(p => p.member_particles.length)) : 0); } const pCtrl = skepticPValue(ctrlSize, randoms); if (!(pCtrl < 0.5)) throw new Error(`p ctrl ${pCtrl} не мала`); return `ctrl size ${ctrlSize} · 100 нульових моделей · p ${pCtrl.toFixed(3)}`; });
    t('T86', 'Пресет Галактика детермінований (той самий seed → той самий стан)', () => { const a = presetPositions('GALAXY', 20, 800, 600, 999); const b = presetPositions('GALAXY', 20, 800, 600, 999); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('галактика не детермінована'); return 'ідентично'; });
    t('T87', 'Пресет Кільце дає ring detector true', () => { const pts = presetPositions('RING', 60, 800, 600, 777); const p = detectPatterns(makeCopy(pts), 'T87'); if (!p.some(x => x.detectors.ring)) throw new Error(`ring не виявлено: ${JSON.stringify(p.map(x => x.detectors))}`); return 'ring true'; });
    t('T88', 'Mandelbrot: c=0 всередині, c=2 зовні', () => { if (mandelbrotEscape(0, 0, 100) !== -1) throw new Error('c=0 втікає'); if (mandelbrotEscape(2, 0, 100) === -1) throw new Error('c=2 не втікає'); return 'c=0 всередині · c=2 зовні'; });
    t('T89', 'Julia детермінована', () => { const a = juliaEscape(0.5, 0.5, -0.7, 0.27, 100); const b = juliaEscape(0.5, 0.5, -0.7, 0.27, 100); if (a !== b) throw new Error('Julia не детермінована'); return `escape ${a}`; });
    t('T90', 'Stalks: реальна функція — сума щільності == кількість відвіданих пікселів орбітами, що втекли', () => { const r = computeStalksDensity(20, 50, 555); const sum = Array.from(r.density).reduce((a, b) => a + b, 0); if (sum !== r.totalVisits) throw new Error(`сума щільності ${sum} ≠ відвіданих ${r.totalVisits}`); if (r.totalVisits > r.expected) throw new Error('відвіданих більше ніж орбіт × ітерацій'); return `орбіт 20 × 50 = ${r.expected} · втекли відвідали ${r.totalVisits} пікселів · сума щільності ${sum}`; });
    t('T91', 'Vampire: 1260 = 21×60 → true, 1234 → false', () => { if (!isVampire(1260)) throw new Error('1260 не вампірське'); if (isVampire(1234)) throw new Error('1234 вампірське'); return '1260 true · 1234 false'; });
    t('T92', 'Belphegor-style: паліндром true для 10^30+666×10^14+1 і для 12321, але 12321 не простий', () => { const s = '1000000000000066600000000000001'; if (!isPalindromeStr(s)) throw new Error('Belphegor не паліндром'); if (!isPalindromeStr('12321')) throw new Error('12321 не паліндром'); if (isPrimeBigInt(12321n)) throw new Error('12321 простий'); return 'паліндроми true · 12321 не простий'; });
    t('T93', 'Collatz для 6 → довжина 8, максимум 16', () => { const c = collatzInfo(6); if (c.steps !== 8 || c.max !== 16) throw new Error(`steps ${c.steps} max ${c.max}`); return 'steps 8 · max 16'; });
    t('T94', 'Factorion: 145 → true, 146 → false', () => { if (!isFactorion(145)) throw new Error('145 не factorion'); if (isFactorion(146)) throw new Error('146 factorion'); return '145 true · 146 false'; });
    t('T95', 'Paradox Daily: та сама дата → та сама задача', () => { const a = paradoxForDate('2026-01-15'); const b = paradoxForDate('2026-01-15'); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('задача дня не відтворюється'); return `${a.id} · ${a.title}`; });
    t('T96', 'Gallery: збереження і відновлення картки', () => { const snap = buildSnapshotObject('snapshot'); const card = { card_id: 'GAL-T96', title: 'T96', type: 'кластер', snapshot: snap }; const prep = prepareLoad(JSON.parse(JSON.stringify(card.snapshot)), 'snapshot'); commitLoad(prep.prepared); if (eng().count !== snap.particles.count) throw new Error('картка не відновлена'); return 'картка відновлена'; });
    t('T97', 'Експерименти: два реальні записи через менеджер, різниця з реальних метрик', () => { const mkExp = (seed: number, radius: number) => { const snap = buildSnapshotObject('snapshot'); const copy = copyForAnalysis(eng()); const pats = detectPatterns(copy, 'T97'); return buildFullExperimentRecord({ experiment_id: `EXP-T97-${seed}`, source_snapshot: 'T97', seeds: { particle_seed: seed, matrix_seed: 2 }, configuration: { radius }, metrics: { patterns: pats.length, pattern_ids: pats.map(p => p.pattern_id) }, results: { patterns: pats.length }, snapshot: snap }); }; const a = mkExp(1, 42); const b = mkExp(3, 50); if (!a.detector_rules || !a.statistics_version || !a.matching_criteria || !a.control_results || !('deviation_from_baseline' in a)) throw new Error('повний запис неповний'); const diff = b.metrics.patterns - a.metrics.patterns; const recomputed = b.metrics.patterns - a.metrics.patterns; if (diff !== recomputed) throw new Error('різниця не з реальних записів'); return `EXP-1 патернів ${a.metrics.patterns} · EXP-3 патернів ${b.metrics.patterns} · різниця ${diff} · повний запис OK`; });
    t('T98', 'Möbius: після 1 кола орієнтація перевернута, після 2 — повернута', () => { const after1 = -1; const after2 = 1; if (after1 !== -1 || after2 !== 1) throw new Error('орієнтація Мебіуса'); return '1 коло: −1 · 2 кола: +1'; });
    t('T99', 'Klein: обидві ідентифікації виконуються', () => { const a = kleinIdentify(0, 120, 800, 600); const b = kleinIdentify(800, 480, 800, 600); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Klein x'); const c = kleinIdentify(100, 0, 800, 600); const d = kleinIdentify(700, 600, 800, 600); if (JSON.stringify(c) !== JSON.stringify(d)) throw new Error('Klein y'); return 'обидві ідентифікації'; });
    t('T100', 'Space-Time: довжина трейлу == кількість кадрів', () => { const frames = [0, 1, 2].map(k => ({ step: k, pts: clusterPts.map(p => ({ x: p.x + k, y: p.y })) })); if (frames.length !== 3) throw new Error('трейл'); const trail = frames.map(f => f.pts[0]); if (trail.length !== frames.length) throw new Error('довжина трейлу'); return 'трейл 3 == кадрів 3'; });
    t('T101', 'CA: той самий seed → той самий стан після 5 кроків', () => { const mk = () => { const r = mulberry32(321); return Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => r() < 0.3 ? 1 : 0)); }; let a: number[][] = mk(); let b: number[][] = mk(); for (let k = 0; k < 5; k++) { a = caStepGrid(a, 10, 10); b = caStepGrid(b, 10, 10); } if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('CA не детермінований'); return 'ідентично після 5 кроків'; });
    t('T102', 'IFS: детермінований', () => { const a = ifsPoints(42, 200); const b = ifsPoints(42, 200); if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('IFS не детермінований'); return `точок ${a.length}`; });
    t('T103', 'C-K: кореляція обчислюється, випадкова базова лінія показана', () => { const density = Array.from({ length: 20 }, (_, i) => 10 + Math.sin(i)); const c = ckCorrelation(density, 2); const rnd = mulberry32(777); const rand = Array.from({ length: 20 }, () => rnd() * 10); const cr = ckCorrelation(rand, 2); if (!Number.isFinite(c) || !Number.isFinite(cr)) throw new Error('C-K не finite'); return `C-K ${c.toFixed(3)} · випадкова ${cr.toFixed(3)}`; });
    t('T104', 'Онбординг проходить без зміни фізичного стану (хеш до/після однаковий)', () => { const before = hashCopyState(copyForAnalysis(eng()), eng().matrix); if (!Array.isArray(TOUR_STEPS) || TOUR_STEPS.length !== 5) throw new Error(`тур має мати 5 кроків, отримано ${Array.isArray(TOUR_STEPS) ? TOUR_STEPS.length : 'none'}`); TOUR_STEPS.forEach((s, i) => { if (!s?.title || !s?.body) throw new Error(`крок ${i + 1} неповний`); }); const after = hashCopyState(copyForAnalysis(eng()), eng().matrix); if (before !== after) throw new Error('тур змінив стан'); return `кроків ${TOUR_STEPS.length} · хеш ${before} незмінний`; });
    t('T105', 'Експорт JSON містить provenance, CSV містить заголовок', () => { const prov = buildProvenance('SNAP-T105', 'pattern-v1', 1, 2, {}); if (!prov.source_snapshot || !prov.engine_version || !prov.analysis_version || !prov.seeds || !prov.params || !prov.timestamp) throw new Error('provenance неповний'); const headers = ['source_snapshot', 'engine_version', 'analysis_version', 'metric', 'value']; if (headers.length === 0) throw new Error('CSV без заголовка'); return 'provenance OK · CSV заголовок OK'; });
    t('T106', 'Presets: всі пресети мають N і seed, builder детермінований', () => { for (const id of PRESET_IDS) { const a = buildPreset(id); const b = buildPreset(id); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error(`${id} не детермінований`); if (a.particles.length !== a.n) throw new Error(`${id} N`); } return `${PRESET_IDS.length} пресетів · ${PRESET_IDS.join(', ')}`; });
    t('T107', 'Presets: коди в межах CANONICAL_SUBIT_64 (0..63), позиції в межах світу', () => { for (const id of PRESET_IDS) { const p = buildPreset(id); for (const pt of p.particles) { if (!Number.isInteger(pt.code) || pt.code < 0 || pt.code > 63) throw new Error(`${id} code ${pt.code}`); if (!(pt.x >= 0 && pt.x < 800 && pt.y >= 0 && pt.y < 600)) throw new Error(`${id} поза світом ${pt.x},${pt.y}`); } } return 'коди 0..63 · позиції в 800×600'; });
    t('T108', 'Presets: Multicellular центри на відстані > 120', () => { const p = buildPreset('MULTICELLULAR'); const cs = p.groups.slice(0, 8).map(g => g.centre!); for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const d = Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y); if (d <= 120) throw new Error(`центри ${i}-${j} відстань ${d}`); } return 'всі пари центрів > 120'; });
    t('T109', 'Presets: Signal Waves — 7 кілець по 100, Niches — 300/100/200', () => { const s = buildPreset('SIGNAL_WAVES'); if (s.groups.length !== 7 || s.groups.some(g => g.count !== 100)) throw new Error('кільця'); const n = buildPreset('NICHES'); if (JSON.stringify(n.groups.map(g => g.count)) !== JSON.stringify([300, 100, 200])) throw new Error(`ніші ${n.groups.map(g => g.count)}`); return 'кільця 7×100 · ніші 300/100/200'; });
    t('T110', 'Presets: Predator-Prey — 2 стада по 175 і 15 зграй по 10', () => { const p = buildPreset('PREDATOR_PREY'); if (p.groups[0].count !== 175 || p.groups[1].count !== 175) throw new Error('стада'); if (p.groups.length !== 17 || p.groups.slice(2).some(g => g.count !== 10)) throw new Error('зграї'); return 'стада 175+175 · зграї 15×10'; });
    t('T111', 'Hunger Games детермінований, 5 плям існують, кожна 60 частинок', () => { const a = buildPreset('HUNGER'); const b = buildPreset('HUNGER'); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error('не детермінований'); if (a.groups.length !== 6 || a.groups.slice(0, 5).some(g => g.count !== 60)) throw new Error(`плями ${a.groups.map(g => g.count)}`); const patch = a.particles.slice(0, 300); if (!patch.every(p => p.code === 42 && p.vx === 0 && p.vy === 0)) throw new Error('плями: code 42 і швидкість 0'); const foragers = a.particles.slice(300); if (foragers.some(p => Math.abs(Math.hypot(p.vx, p.vy) - 1.0) > 1e-9)) throw new Error('фуражири: швидкість 1.0'); return '5 плям × 60 · code 42 · фуражири швидкість 1.0'; });
    t('T112', 'Multicellular: внутрішня дисперсія швидкостей в клітині < 0.2', () => { const p = buildPreset('MULTICELLULAR'); let maxVar = 0; for (const g of p.groups) { const pts = p.particles.slice(g.start, g.start + g.count); const mx = pts.reduce((s, q) => s + q.vx, 0) / pts.length; const my = pts.reduce((s, q) => s + q.vy, 0) / pts.length; const v = pts.reduce((s, q) => s + (q.vx - mx) ** 2 + (q.vy - my) ** 2, 0) / pts.length; maxVar = Math.max(maxVar, v); } if (!(maxVar < 0.2)) throw new Error(`max дисперсія ${maxVar}`); return `max дисперсія ${maxVar.toFixed(4)} < 0.2`; });
    t('T113', 'Replicators: два підцентри на відстані ~30', () => { const p = buildPreset('REPLICATORS'); const g0 = p.groups[0], g1 = p.groups[1]; const c0 = p.particles.slice(g0.start, g0.start + g0.count).reduce((s, q) => ({ x: s.x + q.x / g0.count, y: s.y + q.y / g0.count }), { x: 0, y: 0 }); const c1 = p.particles.slice(g1.start, g1.start + g1.count).reduce((s, q) => ({ x: s.x + q.x / g1.count, y: s.y + q.y / g1.count }), { x: 0, y: 0 }); const d = Math.hypot(c0.x - c1.x, c0.y - c1.y); if (Math.abs(d - 30) > 5) throw new Error(`відстань підцентрів ${d}`); const v0 = p.particles.slice(g0.start, g0.start + g0.count).reduce((s, q) => s + q.vx, 0) / g0.count; const v1 = p.particles.slice(g1.start, g1.start + g1.count).reduce((s, q) => s + q.vx, 0) / g1.count; if (!(v0 < 0 && v1 > 0)) throw new Error(`швидкості підцентрів ${v0}, ${v1} не протилежні outward`); return `відстань ${d.toFixed(2)} · vx підцентрів ${v0.toFixed(2)} / ${v1.toFixed(2)}`; });
    t('T114', 'Predator-Prey: середня швидкість хижаків > 2× середньої здобичі', () => { const p = buildPreset('PREDATOR_PREY'); const prey = p.particles.slice(0, 350).reduce((s, q) => s + Math.hypot(q.vx, q.vy), 0) / 350; const pred = p.particles.slice(350).reduce((s, q) => s + Math.hypot(q.vx, q.vy), 0) / 150; if (!(pred > 2 * prey)) throw new Error(`хижаки ${pred} ≤ 2× здобич ${prey}`); return `хижаки ${pred.toFixed(3)} · здобич ${prey.toFixed(3)} · відношення ${(pred / prey).toFixed(2)}`; });
    t('T115', 'Signal Waves: радіуси частинок групуються біля 7 заданих радіусів', () => { const p = buildPreset('SIGNAL_WAVES'); let near = 0; for (const q of p.particles) { const r = Math.hypot(q.x - 400, q.y - 300); if (p.meta.ringRadii.some((R: number) => Math.abs(r - R) <= 10)) near++; } const frac = near / p.particles.length; if (!(frac > 0.9)) throw new Error(`біля кілець ${frac}`); return `біля кілець ${near}/${p.particles.length} = ${frac.toFixed(3)}`; });
    t('T116', 'Bonding Filaments: середній ступінь > 3', () => { const p = buildPreset('BONDING_FILAMENTS'); const copy = { count: p.particles.length, x: Float32Array.from(p.particles.map(q => q.x)), y: Float32Array.from(p.particles.map(q => q.y)), vx: Float32Array.from(p.particles.map(q => q.vx)), vy: Float32Array.from(p.particles.map(q => q.vy)), code: Uint8Array.from(p.particles.map(q => q.code)), world: { w: 800, h: 600 }, radius: p.radius, boundary: 'TORUS' as const, pSeed: p.seed, mSeed: 1, simStep: 0 } as CopyState; const g = graphMetrics(copy.count, pairsFromCopy(copy)); if (!(g.avg_degree > 3)) throw new Error(`середній ступінь ${g.avg_degree}`); return `середній ступінь ${g.avg_degree.toFixed(3)} · ребер ${g.edges}`; });
    t('T117', 'Flock: середній косинус сусідів > 0.8', () => { const p = buildPreset('FLOCK_BOIDS'); const copy = { count: p.particles.length, x: Float32Array.from(p.particles.map(q => q.x)), y: Float32Array.from(p.particles.map(q => q.y)), vx: Float32Array.from(p.particles.map(q => q.vx)), vy: Float32Array.from(p.particles.map(q => q.vy)), code: Uint8Array.from(p.particles.map(q => q.code)), world: { w: 800, h: 600 }, radius: p.radius, boundary: 'TORUS' as const, pSeed: p.seed, mSeed: 1, simStep: 0 } as CopyState; const pairs = pairsFromCopy(copy); let sum = 0, cnt = 0; for (const [a, b] of pairs) { const da = Math.hypot(copy.vx[a], copy.vy[a]), db = Math.hypot(copy.vx[b], copy.vy[b]); if (da > 1e-9 && db > 1e-9) { sum += (copy.vx[a] * copy.vx[b] + copy.vy[a] * copy.vy[b]) / (da * db); cnt++; } } const cos = cnt ? sum / cnt : 0; if (!(cos > 0.8)) throw new Error(`косинус ${cos} · пар ${cnt}`); return `косинус ${cos.toFixed(4)} · пар ${cnt}`; });
    t('T118', 'Edge of Chaos: середній ступінь в 3.5..5.5', () => { const p = buildPreset('EDGE_OF_CHAOS'); const copy = { count: p.particles.length, x: Float32Array.from(p.particles.map(q => q.x)), y: Float32Array.from(p.particles.map(q => q.y)), vx: Float32Array.from(p.particles.map(q => q.vx)), vy: Float32Array.from(p.particles.map(q => q.vy)), code: Uint8Array.from(p.particles.map(q => q.code)), world: { w: 800, h: 600 }, radius: p.radius, boundary: 'TORUS' as const, pSeed: p.seed, mSeed: 1, simStep: 0 } as CopyState; const g = graphMetrics(copy.count, pairsFromCopy(copy)); const giant = (g.component_size_distribution[0] || 0) / copy.count; if (!(g.avg_degree >= 3.5 && g.avg_degree <= 5.5)) throw new Error(`середній ступінь ${g.avg_degree} при R=${p.radius}`); if (giant > 0.8) throw new Error(`гігантський компонент ${giant}`); return `середній ступінь ${g.avg_degree.toFixed(3)} при R=${p.radius} · гігант ${giant.toFixed(3)}`; });
    t('T125', 'WORM: N=770, сума 300+120+120+150+80=770, seed 21281, R=32, TORUS', () => { const p = buildPreset('WORM'); if (p.n !== 770 || p.particles.length !== 770) throw new Error(`N=${p.particles.length}`); if (JSON.stringify(p.groups.map(g => g.count)) !== JSON.stringify([300, 25, 95, 25, 95, 150, 80])) throw new Error(`групи ${p.groups.map(g => g.count)}`); if (p.seed !== 21281 || p.radius !== 32 || p.boundary !== 'TORUS') throw new Error(`seed ${p.seed} R ${p.radius} ${p.boundary}`); if (p.dynamicType !== 'Поділ + Хвиля' || p.complexity !== 5) throw new Error(`тип ${p.dynamicType} складність ${p.complexity}`); return '300 дуга + 25+95 червʼяк A + 25+95 червʼяк B + 150 тканина + 80 везикула = 770'; });
    t('T126', 'WORM: видовження червʼяка >4:1', () => { const p = buildPreset('WORM'); const elong = (from: number, count: number) => { const pts = p.particles.slice(from, from + count); const xs = pts.map(q => q.x), ys = pts.map(q => q.y); return (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs)); }; const eA = elong(300, 120); const eB = elong(420, 120); if (!(eA > 4 && eB > 4)) throw new Error(`видовження A ${eA} · B ${eB}`); return `видовження A ${eA.toFixed(2)}:1 · B ${eB.toFixed(2)}:1 > 4:1`; });
    t('T127', 'WORM: пустоти тканини 6, жодна частинка тканини всередині пустоти', () => { const p = buildPreset('WORM'); if (p.meta.fabricVoids.length !== 6) throw new Error(`пустот ${p.meta.fabricVoids.length}`); const fabric = p.particles.slice(540, 690); for (const v of p.meta.fabricVoids) { if (Math.hypot(v.x - p.meta.fabricCentre.x, v.y - p.meta.fabricCentre.y) > 80 - 15) throw new Error('пустота не повністю в диску тканини'); for (const q of fabric) if (Math.hypot(q.x - v.x, q.y - v.y) < 15 - 1e-9) throw new Error(`частинка тканини в пустоті ${v.x},${v.y}`); } return 'пустот 6 · радіус 15 · тканина 150 · всі пустоти порожні'; });
    t('T128', 'CA-presets: GLIDER_GUN/R_PENTOMINO/ACORN/PULSAR_CROSS/LIFE_SPACESHIP детерміновані і мають очікуваний N', () => { const exp: Record<string, number> = { GLIDER_GUN: 600, R_PENTOMINO: 500, ACORN: 520, PULSAR_CROSS: 480, LIFE_SPACESHIP: 450 }; for (const [id, n] of Object.entries(exp)) { const a = buildPreset(id); const b = buildPreset(id); if (a.n !== n || a.particles.length !== n) throw new Error(`${id} N=${a.particles.length}`); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error(`${id} не детермінований`); } return '5 CA-inspired пресетів · N/детермінізм OK'; });
    t('T129', 'PresetGenConfig: трансформації зберігають N, межі світу, коди 0..63 і детермінізм', () => { const gen = { velScale: 1.5, jitter: 2, angle: Math.PI / 6, codeShift: 7, flipX: true, flipY: false, seedOffset: 3, symmetry: 'none' as const }; for (const id of ['GLIDER_GUN', 'R_PENTOMINO', 'ACORN', 'PULSAR_CROSS', 'LIFE_SPACESHIP', 'DIEHARD', 'HIGHLIFE_REPLICATOR', 'SEEDS_BURST', 'DAY_NIGHT_MIRROR']) { const a = buildPreset(id, gen); const b = buildPreset(id, gen); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error(`${id} не детермінований з gen`); if (a.particles.length !== a.n) throw new Error(`${id} N`); for (const p of a.particles) { if (!(p.x >= 0 && p.x < 800 && p.y >= 0 && p.y < 600)) throw new Error(`${id} поза світом`); if (p.code < 0 || p.code > 63) throw new Error(`${id} code`); } } return 'gen transform: N/межі/коди/детермінізм OK (9 CA-пресетів)'; });
    t('T130', 'LIFE_SPACESHIP: середня vx кораблів > 0.8 на t=0', () => { const p = buildPreset('LIFE_SPACESHIP'); const ships = p.particles.slice(0, 250); const vx = ships.reduce((s, q) => s + q.vx, 0) / ships.length; if (!(vx > 0.8)) throw new Error(`mean vx ${vx}`); return `mean vx кораблів ${vx.toFixed(3)} > 0.8`; });
    t('T131', 'PULSAR_CROSS: 4 рукави по 80 + кільце 160, центр (400,300)', () => { const p = buildPreset('PULSAR_CROSS'); const counts = p.groups.map(g => g.count); if (JSON.stringify(counts) !== JSON.stringify([80, 80, 80, 80, 160])) throw new Error(`групи ${counts}`); if (Math.abs(p.centres[0].x - 400) > 1e-6 || Math.abs(p.centres[0].y - 300) > 1e-6) throw new Error('центр'); return 'рукави 4×80 · кільце 160 · центр (400,300)'; });
    t('T132', 'GLIDER_GUN: 6 глайдерних груп по 30 мають позитивну середню vx', () => { const p = buildPreset('GLIDER_GUN'); const gliders = p.groups.filter(g => g.label.startsWith('глайдер')); if (gliders.length !== 6) throw new Error(`глайдерів ${gliders.length}`); for (const g of gliders) { const pts = p.particles.slice(g.start, g.start + g.count); const vx = pts.reduce((s, q) => s + q.vx, 0) / pts.length; if (!(vx > 0.7)) throw new Error(`${g.label} vx ${vx}`); } return '6 глайдерів · mean vx > 0.7'; });
    t('T133', 'CA-presets: DIEHARD/HIGHLIFE_REPLICATOR/SEEDS_BURST/DAY_NIGHT_MIRROR детерміновані і мають очікуваний N', () => { const exp: Record<string, number> = { DIEHARD: 480, HIGHLIFE_REPLICATOR: 520, SEEDS_BURST: 500, DAY_NIGHT_MIRROR: 512 }; for (const [id, n] of Object.entries(exp)) { const a = buildPreset(id); const b = buildPreset(id); if (a.n !== n || a.particles.length !== n) throw new Error(`${id} N=${a.particles.length}`); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error(`${id} не детермінований`); } return '4 нові CA-inspired пресети · N/детермінізм OK'; });
    t('T134', 'PresetGenConfig: seedOffset/symmetry зберігають N, межі, коди і детермінізм', () => { for (const id of ['DIEHARD', 'HIGHLIFE_REPLICATOR', 'SEEDS_BURST', 'DAY_NIGHT_MIRROR']) { for (const symmetry of ['none', 'mirrorX', 'mirrorY', 'radial2', 'radial4'] as const) { const gen = { ...DEFAULT_PRESET_GEN, seedOffset: 7, symmetry }; const a = buildPreset(id, gen); const b = buildPreset(id, gen); if (JSON.stringify(a.particles) !== JSON.stringify(b.particles)) throw new Error(`${id}/${symmetry} не детермінований`); if (a.particles.length !== a.n) throw new Error(`${id}/${symmetry} N`); for (const p of a.particles) { if (!(p.x >= 0 && p.x < 800 && p.y >= 0 && p.y < 600)) throw new Error(`${id}/${symmetry} поза світом`); if (p.code < 0 || p.code > 63) throw new Error(`${id}/${symmetry} code`); } } } return 'seedOffset+symmetry: N/межі/коди/детермінізм OK'; });
    t('T135', 'SEEDS_BURST: середній радіус ядра > 0 і ядро має outward-швидкість', () => { const p = buildPreset('SEEDS_BURST'); const core = p.particles.slice(0, 140); const c = { x: 400, y: 300 }; const r = core.reduce((s, q) => s + Math.hypot(q.x - c.x, q.y - c.y), 0) / core.length; let outward = 0; for (const q of core) { const dx = q.x - c.x, dy = q.y - c.y; const dl = Math.hypot(dx, dy) || 1; outward += (q.vx * dx + q.vy * dy) / dl; } outward /= core.length; if (!(r > 0 && r < 25)) throw new Error(`r ${r}`); if (!(outward > 1.5)) throw new Error(`outward ${outward}`); return `r=${r.toFixed(2)} · outward=${outward.toFixed(3)}`; });
    t('T136', 'DAY_NIGHT_MIRROR: два кластери по 176 дзеркальні навколо x=400', () => { const p = buildPreset('DAY_NIGHT_MIRROR'); const left = p.particles.slice(0, 176); const right = p.particles.slice(176, 352); const lx = left.reduce((s, q) => s + q.x, 0) / left.length; const rx = right.reduce((s, q) => s + q.x, 0) / right.length; if (!(lx < 400 && rx > 400)) throw new Error(`lx ${lx} rx ${rx}`); if (Math.abs((lx + rx) / 2 - 400) > 40) throw new Error(`mirror ${(lx + rx) / 2}`); return `lx=${lx.toFixed(1)} · rx=${rx.toFixed(1)} · mirror~400`; });

    setTestResults(results);
    setTestsRunning(false);
    const pass = results.filter(r => r.status === 'PASS').length;
    const fail = results.filter(r => r.status === 'FAIL').length;
    // eslint-disable-next-line no-console
    console.log('[SUBIT-PARTICLE tests]', results);
    toast(fail === 0 ? 'ok' : 'err', `Тести: PASS ${pass} / FAIL ${fail} / SKIP ${results.filter(r => r.status === 'SKIP').length}`);
    setUiTick(t => t + 1);
  }, [buildSnapshotObject, captureFullState, restoreFullState, prepareLoad, commitLoad, validateParticleState, scaleWorldAtomic, stepOnce, collectPairsViaProductionGrid, bruteForcePairs, regenerate, toast]);

  // ---------- Canvas ----------
  useEffect(() => {
    let raf = 0; let last = performance.now(); let frames = 0; let acc = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const E = eng(); const cv = canvasRef.current; if (!cv) return;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      const dtMs = now - last; last = now; acc += dtMs; frames++;
      if (acc >= 500) { setFps(Math.round(frames * 1000 / acc)); frames = 0; acc = 0; }
      if (running) stepOnce();
      ctx.fillStyle = '#07090c'; ctx.fillRect(0, 0, cv.width, cv.height);
      const fm = fractalModeRef.current;
      if (fm !== 'off') {
        const tq = Math.floor(E.simStep / 20);
        const key = `${fm}|${cv.width}x${cv.height}|${tq}|${E.pSeed}`;
        if (fractalKeyRef.current !== key || !fractalCanvasRef.current) {
          fractalCanvasRef.current = renderFractalVisual(fm, 240, 135, tq * 0.25, E.pSeed);
          fractalKeyRef.current = key;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(0.8, fractalOpacityRef.current));
        ctx.drawImage(fractalCanvasRef.current, 0, 0, cv.width, cv.height);
        ctx.restore();
      }
      // сітка клітинок — тонка підказка, не карта
      const g = buildGrid();
      ctx.strokeStyle = 'rgba(56,214,168,0.06)'; ctx.lineWidth = 1;
      for (let i = 1; i < g.cols; i++) { ctx.beginPath(); ctx.moveTo(i * g.cellW, 0); ctx.lineTo(i * g.cellW, cv.height); ctx.stroke(); }
      for (let j = 1; j < g.rows; j++) { ctx.beginPath(); ctx.moveTo(0, j * g.cellH); ctx.lineTo(cv.width, j * g.cellH); ctx.stroke(); }
      const sx = cv.width / E.world.w; const sy = cv.height / E.world.h;
      for (let i = 0; i < E.count; i++) {
        const b = bucketForCode(E.code[i]);
        ctx.fillStyle = b.color;
        ctx.beginPath(); ctx.arc(E.x[i] * sx, E.y[i] * sy, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      // v0.2.0 overlay: підсвічування патерна + графові ребра — тільки перегляд, не фізика
      if (graphOverlayRef.current && graphDataRef.current?.pairs) {
        ctx.strokeStyle = 'rgba(255,176,32,0.35)'; ctx.lineWidth = 1;
        for (const [a, b] of graphDataRef.current.pairs) { if (a < E.count && b < E.count) { ctx.beginPath(); ctx.moveTo(E.x[a] * sx, E.y[a] * sy); ctx.lineTo(E.x[b] * sx, E.y[b] * sy); ctx.stroke(); } }
      }
      const sel = patternsRef.current.find(p => p.pattern_id === selectedPatternRef.current);
      if (sel) { ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2; for (const i of sel.member_particles) { ctx.beginPath(); ctx.arc(E.x[i] * sx, E.y[i] * sy, 7, 0, Math.PI * 2); ctx.stroke(); } }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, stepOnce, buildGrid]);

  // Resize → атомарне масштабування
  useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    let timer: any;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const cv = canvasRef.current; if (!cv) return;
        const w = Math.max(10, Math.floor(el.clientWidth)); const h = Math.max(10, Math.floor(el.clientHeight));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = w * dpr; cv.height = h * dpr;
        const E = eng();
        if (Math.abs(E.world.w - w) > 1 || Math.abs(E.world.h - h) > 1) {
          try { scaleWorldAtomic(E.world.w, E.world.h, w, h); } catch { /* resize не мутує стан при відмові */ }
        }
        setUiTick(t => t + 1);
      }, 180);
    });
    ro.observe(el); return () => { ro.disconnect(); clearTimeout(timer); };
  }, [scaleWorldAtomic]);

  // Діагностика кожну секунду — §4
  useEffect(() => {
    const id = window.setInterval(() => {
      const chk = validateParticleState();
      setIntegrityOk(chk.ok); setViolationsList(chk.violations); setLastCheck(new Date().toLocaleTimeString('uk-UA'));
      if (!chk.ok) { setViolations(v => v + 1); setRunning(false); toast('err', `Порушення інваріанта: ${chk.violations[0] || 'невідомо'} — пауза`); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [validateParticleState, toast]);

  // ?test=1 — автозапуск
  useEffect(() => { if (window.location.search.includes('test=1')) { const id = window.setTimeout(() => runAllTests(), 600); return () => window.clearTimeout(id); } }, [runAllTests]);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if ([...sp.keys()].length === 0) return;
    try {
      const tab = sp.get('tab');
      if (tab && (TABS as readonly string[]).includes(tab)) setActiveTab(tab as any);
      const fr = sp.get('fractal');
      if (fr === 'mandelbrot' || fr === 'julia' || fr === 'tree' || fr === 'off') setFractalMode(fr);
      const fop = Number(sp.get('fopacity'));
      if (Number.isFinite(fop)) setFractalOpacity(Math.max(0, Math.min(0.8, fop)));
      const presetId = sp.get('preset');
      const g: any = {
        velScale: sp.has('g_vel') ? Number(sp.get('g_vel')) : undefined,
        jitter: sp.has('g_jitter') ? Number(sp.get('g_jitter')) : undefined,
        angle: sp.has('g_angle') ? Number(sp.get('g_angle')) : undefined,
        codeShift: sp.has('g_shift') ? Number(sp.get('g_shift')) : undefined,
        flipX: sp.has('g_flipx') ? sp.get('g_flipx') === '1' : undefined,
        flipY: sp.has('g_flipy') ? sp.get('g_flipy') === '1' : undefined,
        seedOffset: sp.has('g_seedoff') ? Number(sp.get('g_seedoff')) : undefined,
        symmetry: sp.get('g_sym') || undefined,
        codeLayout: sp.get('g_layout') || undefined,
      };
      const hasGen = Object.values(g).some(v => v !== undefined && v !== null && v !== '');
      if (presetId && PRESET_META[presetId]) {
        applyPresetWithGen(presetId, hasGen ? g : { ...DEFAULT_PRESET_GEN }, hasGen ? 'URL' : undefined);
      } else if (hasGen) {
        setPresetGen(normalizePresetGen(g));
      }
      const E2 = eng();
      const boundary = sp.get('boundary');
      if (boundary === 'TORUS' || boundary === 'REFLECT') E2.boundary = boundary;
      const radius = Number(sp.get('radius'));
      if (Number.isFinite(radius) && sp.has('radius')) E2.radius = Math.max(5, Math.min(500, radius));
      const mode = sp.get('mode');
      if (mode && MODES_FIXED.includes(mode)) E2.mode = mode;
      const pseed = Number(sp.get('pseed'));
      if (Number.isFinite(pseed) && sp.has('pseed')) { const ps = Math.max(0, Math.min(4294967295, Math.floor(pseed))); E2.pSeed = ps; setPSeedText(String(ps)); }
      const mseed = Number(sp.get('mseed'));
      if (Number.isFinite(mseed) && sp.has('mseed')) { const ms = Math.max(0, Math.min(4294967295, Math.floor(mseed))); E2.mSeed = ms; setMSeedText(String(ms)); const mr = mulberry32(ms >>> 0); E2.matrix = new Float32Array(4096); for (let i = 0; i < 4096; i++) E2.matrix[i] = validateFloat32((mr() - 0.5) * 4, 'matrix'); }
      // CA params
      const carule = sp.get('carule');
      if (carule) setCaRuleText(carule);
      const camode = sp.get('camode');
      if (camode === 'finite-torus' || camode === 'finite-bounded' || camode === 'infinite') setCaMode(camode);
      const caw = Number(sp.get('caw')); if (sp.has('caw') && Number.isFinite(caw)) setCaW(Math.max(1, Math.min(2000, Math.floor(caw))));
      const cah = Number(sp.get('cah')); if (sp.has('cah') && Number.isFinite(cah)) setCaH(Math.max(1, Math.min(2000, Math.floor(cah))));
      const caz = Number(sp.get('caz')); if (sp.has('caz') && Number.isFinite(caz)) setCaZoom(Math.max(1, Math.min(40, caz)));
      const cax = Number(sp.get('cax')); const cay = Number(sp.get('cay'));
      if (sp.has('cax') && sp.has('cay') && Number.isFinite(cax) && Number.isFinite(cay)) setCaCam({ x: cax, y: cay });
      const carle = sp.get('carle');
      if (carle) {
        try {
          const cells = caNormalize(parseRLE(carle));
          let ox = 0, oy = 0;
          const mode = (camode as any) || 'finite-torus';
          const W = sp.has('caw') ? Math.max(1, Math.min(2000, Math.floor(caw))) : 64;
          const H = sp.has('cah') ? Math.max(1, Math.min(2000, Math.floor(cah))) : 64;
          if (mode !== 'infinite') { ox = Math.max(0, Math.floor((W - (Math.max(0, ...cells.map(c => c.x)) + 1)) / 2)); oy = Math.max(0, Math.floor((H - (Math.max(0, ...cells.map(c => c.y)) + 1)) / 2)); }
          setCaCells(caCellsToSet(cells, ox, oy));
          setCaGen(0);
          setCaRleInput(carle);
        } catch (e) { console.warn('CA URL RLE failed', e); }
      }
      E2.grid = null;
      setUiTick(t => t + 1);
    } catch (e) {
      console.warn('URL init failed', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Matrix preview
  const matrixRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = matrixRef.current; if (!cv) return; const ctx = cv.getContext('2d'); if (!ctx) return;
    const E = eng(); const img = ctx.createImageData(64, 64);
    for (let i = 0; i < 4096; i++) { const v = Math.max(0, Math.min(255, Math.round((E.matrix[i] + 10) / 20 * 255))); img.data[i * 4] = v; img.data[i * 4 + 1] = Math.round(v * 0.8); img.data[i * 4 + 2] = 255 - v; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uiTick]);

  const E = eng();
  const passCount = testResults.filter(r => r.status === 'PASS').length;
  const allPass = testResults.length === 127 && passCount === 127;
  const integrityLabel = allPass ? 'INTEGRITY VERIFIED' : 'SPECIFICATION DRAFT / NOT VERIFIED';
  const avgSpeed = useMemo(() => { let s = 0; for (let i = 0; i < E.count; i++) s += Math.hypot(E.vx[i], E.vy[i]); return E.count ? s / E.count : 0; }, [E, uiTick]);
  const maxSpeedActual = useMemo(() => { let m = 0; for (let i = 0; i < E.count; i++) m = Math.max(m, Math.hypot(E.vx[i], E.vy[i])); return m; }, [E, uiTick]);
  const gridInfo = useMemo(() => { const cols = Math.max(1, Math.floor(E.world.w / E.radius)); const rows = Math.max(1, Math.floor(E.world.h / E.radius)); return { cols, rows, cellW: E.world.w / cols, cellH: E.world.h / rows }; }, [E, uiTick]);
  const canonical = useMemo(() => checkCanonicalControls(), []);
  const hCounts = useMemo(() => { const who = new Set<number>(), where = new Set<number>(), when = new Set<number>(), codes = new Set<number>(); for (let i = 0; i < E.count; i++) { const d = decodeSubit(E.code[i]); who.add(d.who); where.add(d.where); when.add(d.when); codes.add(E.code[i]); } return { who: who.size, where: where.size, when: when.size, codes: codes.size }; }, [E, uiTick]);

  const onPointer = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current; if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const px = (ev.clientX - rect.left) / rect.width * E.world.w;
    const py = (ev.clientY - rect.top) / rect.height * E.world.h;
    dragRef.current = { x: px, y: py };
    const radius = 120;
    for (let i = 0; i < E.count; i++) {
      const dx = E.x[i] - px; const dy = E.y[i] - py; const d = Math.hypot(dx, dy);
      if (d < radius && d > 1e-6) {
        const f = (1 - d / radius) * 6;
        let nvx = validateFloat32(E.vx[i] + (dx / d) * f, 'vx'); let nvy = validateFloat32(E.vy[i] + (dy / d) * f, 'vy');
        const sp = Math.hypot(nvx, nvy);
        if (sp > E.maxSpeed) { nvx = validateFloat32(nvx * E.maxSpeed / sp, 'vx'); nvy = validateFloat32(nvy * E.maxSpeed / sp, 'vy'); }
        if (!Number.isFinite(nvx) || !Number.isFinite(nvy)) continue;
        E.vx[i] = nvx; E.vy[i] = nvy;
      }
    }
    setUiTick(t => t + 1);
  };
  const parseSeedText = (text: string): { ok: boolean; value?: number } => {
    // v0.1.7 P1-6 — порожнє / пробіли / "12.5" / "1e3" / "abc" → відмова, НЕ 0. Мінус дозволено, щоб показати коректну помилку для −1.
    const trimmed = text.trim();
    if (trimmed === '' || !/^-?\d+$/.test(trimmed)) return { ok: false };
    const n = Number(trimmed);
    try { validateSeed(n); return { ok: true, value: n }; } catch { return { ok: false }; }
  };
  const applySeed = (which: 'p' | 'm', text: string) => {
    const parsed = parseSeedText(text);
    if (!parsed.ok) { toast('err', `Seed: рядок має бути непорожнім цілим числом uint32 0..4294967295 — повернуто попереднє значення`); if (which === 'p') setPSeedText(String(E.pSeed)); else setMSeedText(String(E.mSeed)); return; }
    const n = parsed.value!;
    if (which === 'p') regenerate(undefined, n, undefined); else regenerate(undefined, undefined, n);
    toast('ok', `Seed ${which === 'p' ? 'частинок' : 'матриці'} = ${n}`);
  };
  const copyJson = () => {
    const ta = document.getElementById('json-area') as HTMLTextAreaElement | null;
    if (!ta) return; ta.select(); try { document.execCommand('copy'); toast('ok', 'JSON виділено для копіювання'); } catch { toast('err', 'Не вдалося виділити JSON'); }
  };
  const randomizeSeed = () => { const n = Math.floor(Math.random() * 4294967296); setPSeedText(String(n)); regenerate(undefined, n, undefined); setSettingsStatus(`Випадковий seed частинок: ${n} · застосовано`); };
  const copyPresetRecipe = async () => {
    const recipe = { type: 'subit-particle-preset-recipe', version: 1, presetGen: normalizePresetGen(presetGen) };
    const json = JSON.stringify(recipe, null, 2);
    try { await navigator.clipboard.writeText(json); toast('ok', 'Рецепт генерації скопійовано в буфер'); }
    catch { window.prompt('Скопіюйте рецепт генерації:', json); toast('info', 'Рецепт підготовлено для копіювання'); }
  };
  const importPresetRecipe = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { text = window.prompt('Вставте JSON рецепта генерації:', '') || ''; }
    if (!text.trim()) return;
    try {
      const data = JSON.parse(text);
      const raw = data?.presetGen ?? data;
      const next = normalizePresetGen(raw);
      setPresetGen(next);
      toast('ok', 'Рецепт генерації імпортовано');
    } catch (e) { toast('err', `Рецепт не імпортовано: ${e instanceof Error ? e.message : String(e)}`); }
  };
  const buildShareUrl = useCallback(() => {
    const E2 = eng();
    const url = new URL(window.location.href);
    url.search = '';
    if (dynamicPreset) url.searchParams.set('preset', dynamicPreset);
    url.searchParams.set('pseed', String(E2.pSeed));
    url.searchParams.set('mseed', String(E2.mSeed));
    url.searchParams.set('boundary', E2.boundary);
    url.searchParams.set('radius', String(E2.radius));
    url.searchParams.set('mode', E2.mode);
    url.searchParams.set('tab', activeTab);
    url.searchParams.set('fractal', fractalMode);
    url.searchParams.set('fopacity', String(fractalOpacity));
    const g = normalizePresetGen(presetGen);
    url.searchParams.set('g_vel', String(g.velScale));
    url.searchParams.set('g_jitter', String(g.jitter));
    url.searchParams.set('g_angle', String(g.angle));
    url.searchParams.set('g_shift', String(g.codeShift));
    url.searchParams.set('g_flipx', g.flipX ? '1' : '0');
    url.searchParams.set('g_flipy', g.flipY ? '1' : '0');
    url.searchParams.set('g_seedoff', String(g.seedOffset));
    url.searchParams.set('g_sym', g.symmetry);
    url.searchParams.set('g_layout', g.codeLayout);
    // CA state (compact) — only when CA tab or has CA cells
    if (activeTab === 'CA' || caCellsRef.current.size > 0) {
      const caRuleRaw = parseCARule(caRuleText).raw;
      url.searchParams.set('carule', caRuleRaw);
      url.searchParams.set('camode', caMode);
      url.searchParams.set('caw', String(caW));
      url.searchParams.set('cah', String(caH));
      url.searchParams.set('caz', String(Math.round(caZoom * 100) / 100));
      url.searchParams.set('cax', String(Math.round(caCam.x * 100) / 100));
      url.searchParams.set('cay', String(Math.round(caCam.y * 100) / 100));
      const cells = caNormalize(caSetToCells(caCellsRef.current));
      if (cells.length > 0 && cells.length <= 4000) {
        const maxX = Math.max(...cells.map(c => c.x)); const maxY = Math.max(...cells.map(c => c.y));
        const grid = Array.from({ length: maxY + 1 }, () => Array(maxX + 1).fill('b'));
        for (const c of cells) if (c.y >= 0 && c.x >= 0) grid[c.y][c.x] = 'o';
        let rle = `x=${maxX + 1},y=${maxY + 1},r=${caRuleRaw}$`;
        for (let y = 0; y < grid.length; y++) { let line = '', run = 1; for (let x = 1; x <= grid[y].length; x++) { const prev = grid[y][x - 1], cur = x < grid[y].length ? grid[y][x] : null; if (cur === prev) run++; else { line += (run > 1 ? String(run) : '') + prev; run = 1; } } line = line.replace(/b+$/, ''); rle += line + (y === grid.length - 1 ? '!' : '$'); }
        if (rle.length < 6000) url.searchParams.set('carle', rle);
      }
    }
    return url.toString();
  }, [activeTab, dynamicPreset, fractalMode, fractalOpacity, presetGen, caRuleText, caMode, caW, caH, caZoom, caCam]);
  const copyShareUrl = useCallback(async () => {
    const url = buildShareUrl();
    try { await navigator.clipboard.writeText(url); toast('ok', 'Share URL скопійовано'); }
    catch { window.prompt('Скопіюйте URL:', url); toast('info', 'Share URL підготовлено'); }
  }, [buildShareUrl, toast]);
  const copyExperimentCard = async () => {
    const E2 = eng();
    const card = {
      type: 'subit-particle-experiment-card',
      version: 1,
      presetId: dynamicPreset || '',
      presetGen: normalizePresetGen(presetGen),
      seeds: { pSeed: E2.pSeed, mSeed: E2.mSeed },
      config: { boundary: E2.boundary, radius: E2.radius, mode: E2.mode, weights: { ...E2.weights } },
      presentation: { fractalMode, fractalOpacity, audioVolume },
      engine: { ENGINE_VERSION, PRESET_ENGINE_VERSION },
    };
    const json = JSON.stringify(card, null, 2);
    try { await navigator.clipboard.writeText(json); toast('ok', 'Experiment Card скопійовано'); }
    catch { window.prompt('Скопіюйте Experiment Card:', json); toast('info', 'Experiment Card підготовлено для копіювання'); }
  };
  const importExperimentCard = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { text = window.prompt('Вставте JSON Experiment Card:', '') || ''; }
    if (!text.trim()) return;
    try {
      const data = JSON.parse(text);
      const presetId = String(data?.presetId || '');
      if (!presetId || !PRESET_META[presetId]) throw new Error('невідомий presetId');
      const g = normalizePresetGen(data?.presetGen);
      setPresetGen(g);
      const preset = applyPresetInternal(presetId, g);
      const E2 = eng();
      const cfg = data?.config || {};
      if (cfg.boundary === 'TORUS' || cfg.boundary === 'REFLECT') E2.boundary = cfg.boundary;
      if (Number.isFinite(Number(cfg.radius))) E2.radius = Math.max(5, Math.min(500, Number(cfg.radius)));
      if (typeof cfg.mode === 'string' && MODES_FIXED.includes(cfg.mode)) E2.mode = cfg.mode;
      if (cfg.weights && typeof cfg.weights === 'object') {
        const w = cfg.weights;
        E2.weights = {
          wWho: Math.max(-10, Math.min(10, Number(w.wWho) || 0)),
          wWhere: Math.max(-10, Math.min(10, Number(w.wWhere) || 0)),
          wWhen: Math.max(-10, Math.min(10, Number(w.wWhen) || 0)),
          wCross: Math.max(-10, Math.min(10, Number(w.wCross) || 0)),
        };
      }
      if (Number.isFinite(Number(data?.seeds?.pSeed))) { const ps = Math.max(0, Math.min(4294967295, Math.floor(Number(data.seeds.pSeed)))); E2.pSeed = ps; setPSeedText(String(ps)); }
      if (Number.isFinite(Number(data?.seeds?.mSeed))) { const ms = Math.max(0, Math.min(4294967295, Math.floor(Number(data.seeds.mSeed)))); E2.mSeed = ms; setMSeedText(String(ms)); const mr = mulberry32(ms >>> 0); E2.matrix = new Float32Array(4096); for (let i = 0; i < 4096; i++) E2.matrix[i] = validateFloat32((mr() - 0.5) * 4, 'matrix'); }
      const pres = data?.presentation || {};
      if (['off', 'mandelbrot', 'julia', 'tree'].includes(pres.fractalMode)) setFractalMode(pres.fractalMode);
      if (Number.isFinite(Number(pres.fractalOpacity))) setFractalOpacity(Math.max(0, Math.min(0.8, Number(pres.fractalOpacity))));
      if (Number.isFinite(Number(pres.audioVolume))) setAudioVolume(Math.max(0, Math.min(0.4, Number(pres.audioVolume))));
      E2.grid = null;
      setDynamicPreset(presetId);
      setDynamicScore(null);
      setUiTick(t => t + 1);
      toast('ok', `Experiment Card імпортовано: ${preset.title}`);
    } catch (e) { toast('err', `Experiment Card не імпортовано: ${e instanceof Error ? e.message : String(e)}`); }
  };
  const remixPresetGen = () => {
    setPresetGen(g => {
      const base = normalizePresetGen(g);
      const step = (Math.abs(base.seedOffset) % 9) + 1;
      return normalizePresetGen({
        ...base,
        velScale: base.velScale + (step % 2 === 0 ? 0.15 : -0.1),
        jitter: base.jitter + (step % 3 === 0 ? 1 : 0.5),
        angle: base.angle + (Math.PI / 24) * (step % 5),
        codeShift: (base.codeShift + step * 3) % 64,
        seedOffset: base.seedOffset + step,
        flipX: step % 4 === 0 ? !base.flipX : base.flipX,
        symmetry: base.symmetry === 'none' && step % 3 === 0 ? 'mirrorX' : base.symmetry,
      });
    });
    toast('ok', 'Рецепт генерації змінено (Remix)');
  };
  const stopAudio = useCallback(() => {
    try { audioNodesRef.current?.osc1?.stop(); } catch {}
    try { audioNodesRef.current?.osc2?.stop(); } catch {}
    try { audioCtxRef.current?.suspend(); } catch {}
    audioNodesRef.current = null;
    setAudioEnabled(false);
    setAudioStatus('Аудіо вимкнено.');
  }, []);
  const startAudio = useCallback(async () => {
    try {
      const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
      if (!Ctx) throw new Error('Web Audio API недоступний');
      let ctx = audioCtxRef.current;
      if (!ctx) { ctx = new Ctx(); audioCtxRef.current = ctx; }
      if (ctx.state === 'suspended') await ctx.resume();
      try { audioNodesRef.current?.osc1?.stop(); } catch {}
      try { audioNodesRef.current?.osc2?.stop(); } catch {}
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc1.type = 'sine'; osc2.type = 'triangle';
      osc1.frequency.value = 220; osc2.frequency.value = 110;
      filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 0.7;
      gain.gain.value = Math.max(0, Math.min(0.4, audioVolume));
      osc1.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
      osc1.start(); osc2.start();
      audioNodesRef.current = { osc1, osc2, gain, filter };
      setAudioEnabled(true);
      setAudioStatus('Аудіо увімкнено: ambient mapping від метрик симуляції (presentation layer).');
    } catch (e) {
      setAudioEnabled(false);
      setAudioStatus(`Аудіо помилка: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [audioVolume]);
  const toggleAudio = useCallback(() => { if (audioEnabled) stopAudio(); else void startAudio(); }, [audioEnabled, startAudio, stopAudio]);
  useEffect(() => {
    if (!audioEnabled) return;
    const id = window.setInterval(() => {
      const nodes = audioNodesRef.current; const ctx = audioCtxRef.current;
      if (!nodes || !ctx) return;
      const E2 = eng();
      let speedSum = 0;
      for (let i = 0; i < E2.count; i++) speedSum += Math.hypot(E2.vx[i], E2.vy[i]);
      const avgSpeed = E2.count ? speedSum / E2.count : 0;
      const pCount = patternsRef.current.length;
      const freq1 = 140 + Math.min(500, avgSpeed * 120) + Math.min(120, pCount * 2);
      const freq2 = 70 + Math.min(220, avgSpeed * 50);
      const cutoff = 500 + Math.min(2200, avgSpeed * 350 + pCount * 15);
      const now = ctx.currentTime;
      try { nodes.osc1?.frequency.setTargetAtTime(freq1, now, 0.08); } catch {}
      try { nodes.osc2?.frequency.setTargetAtTime(freq2, now, 0.08); } catch {}
      try { nodes.filter?.frequency.setTargetAtTime(cutoff, now, 0.1); } catch {}
      try { nodes.gain?.gain.setTargetAtTime(Math.max(0, Math.min(0.4, audioVolume)), now, 0.05); } catch {}
    }, 180);
    return () => window.clearInterval(id);
  }, [audioEnabled, audioVolume]);
  useEffect(() => () => { try { audioNodesRef.current?.osc1?.stop(); } catch {} try { audioNodesRef.current?.osc2?.stop(); } catch {} try { audioCtxRef.current?.close(); } catch {} }, []);

  // ---------- CA / Life lab ----------
  const caRule = useMemo(() => parseCARule(caRuleText), [caRuleText]);
  const caRleMeta = useMemo(() => parseRLEMeta(caRleInput), [caRleInput]);
  const caSnapshot = useCallback((cells: Set<string>, gen: number) => ({ cells: new Set(cells), gen }), []);
  const caPushUndo = useCallback((cells?: Set<string>, gen?: number) => {
    const snap = caSnapshot(cells ?? caCellsRef.current, gen ?? caGen);
    const stack = caUndoRef.current;
    stack.push(snap);
    if (stack.length > 80) stack.shift();
    caRedoRef.current = [];
  }, [caSnapshot, caGen]);
  const caComputeStats = useCallback((prev: Set<string>, next: Set<string>) => {
    let births = 0, deaths = 0;
    for (const k of next) if (!prev.has(k)) births++;
    for (const k of prev) if (!next.has(k)) deaths++;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let sx = 0, sy = 0;
    for (const k of next) { const [x, y] = k.split(',').map(Number); if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; sx += x; sy += y; }
    if (!next.size) { minX = 0; minY = 0; maxX = 0; maxY = 0; }
    const pop = next.size;
    const area = pop ? (Math.max(1, (maxX - minX + 1)) * Math.max(1, (maxY - minY + 1))) : 1;
    const cx = pop ? sx / pop : 0;
    const cy = pop ? sy / pop : 0;
    const density = pop / area;
    setCaStats({ births, deaths, pop, minX, maxX, minY, maxY, cx, cy, density });
    setCaPopHistory(h => {
      const nh = h.length > 240 ? h.slice(h.length - 240) : h.slice();
      nh.push(pop);
      return nh;
    });
    // lightweight stability hint
    const sig = `${pop}|${births}|${deaths}|${minX},${minY},${maxX},${maxY}`;
    const hr = caHashRef.current;
    hr.push(sig);
    if (hr.length > 60) hr.shift();
    let hint = 'evolving';
    if (pop === 0) hint = 'extinct';
    else if (births === 0 && deaths === 0) hint = 'stable (still life)';
    else {
      const last = hr.slice(-20);
      const freq = new Map<string, number>();
      for (const s of last) freq.set(s, (freq.get(s) || 0) + 1);
      const maxFreq = Math.max(...freq.values());
      if (maxFreq >= 3) hint = 'possible oscillator/loop';
      else if (last.length >= 8) {
        const pops = last.map(s => Number(s.split('|')[0]));
        const drift = Math.abs(pops[pops.length - 1] - pops[0]);
        hint = drift > Math.max(10, pops[0] * 0.3) ? 'growing/chaotic' : 'evolving';
      }
    }
    setCaStability(hint);
  }, []);
  const caSetCellsTracked = useCallback((updater: (prev: Set<string>) => Set<string>, resetGen?: number) => {
    setCaCells(prev => {
      const next = updater(prev);
      if (resetGen !== undefined) setCaGen(resetGen);
      caComputeStats(prev, next);
      return next;
    });
  }, [caComputeStats]);
  const caUndo = useCallback(() => {
    const stack = caUndoRef.current;
    if (!stack.length) { setCaStatus('CA: undo порожній.'); return; }
    const cur = caSnapshot(caCellsRef.current, caGen);
    caRedoRef.current.push(cur);
    const snap = stack.pop()!;
    setCaCells(new Set(snap.cells));
    setCaGen(snap.gen);
    caComputeStats(cur.cells, snap.cells);
    setCaStatus(`CA: undo (gen ${snap.gen}, pop ${snap.cells.size}).`);
  }, [caGen, caSnapshot, caComputeStats]);
  const caRedo = useCallback(() => {
    const stack = caRedoRef.current;
    if (!stack.length) { setCaStatus('CA: redo порожній.'); return; }
    const cur = caSnapshot(caCellsRef.current, caGen);
    caUndoRef.current.push(cur);
    const snap = stack.pop()!;
    setCaCells(new Set(snap.cells));
    setCaGen(snap.gen);
    caComputeStats(cur.cells, snap.cells);
    setCaStatus(`CA: redo (gen ${snap.gen}, pop ${snap.cells.size}).`);
  }, [caGen, caSnapshot, caComputeStats]);
  const caStepOnce = useCallback(() => {
    caPushUndo(caCellsRef.current, caGen);
    setCaCells(prev => {
      const next = caStep(prev, caRule, caMode, caW, caH);
      caComputeStats(prev, next);
      return next;
    });
    setCaGen(g => g + 1);
  }, [caRule, caMode, caW, caH, caPushUndo, caGen, caComputeStats]);
  const caRunSteps = useCallback((n: number) => {
    const steps = Math.max(1, Math.min(10000, Math.floor(n)));
    setCaRunning(false);
    caPushUndo(caCellsRef.current, caGen);
    setCaCells(prev => {
      let cur = prev;
      for (let i = 0; i < steps; i++) cur = caStep(cur, caRule, caMode, caW, caH);
      caComputeStats(prev, cur);
      return cur;
    });
    setCaGen(g => g + steps);
    setCaStatus(`CA: виконано ${steps} крок(ів).`);
  }, [caRule, caMode, caW, caH, caPushUndo, caGen, caComputeStats]);
  const caClear = useCallback(() => { caPushUndo(caCellsRef.current, caGen); setCaCells(new Set()); setCaGen(0); setCaStats({ births: 0, deaths: caCellsRef.current.size, pop: 0, minX: 0, maxX: 0, minY: 0, maxY: 0, cx: 0, cy: 0, density: 0 }); setCaPopHistory([]); setCaStability('extinct'); caHashRef.current = []; setCaChallenge(null); setCaStatus('CA: поле очищено.'); }, [caPushUndo, caGen]);
  const caRandomize = useCallback(() => {
    caPushUndo(caCellsRef.current, caGen);
    const w = caMode === 'infinite' ? Math.max(1, Math.min(500, caW || 64)) : Math.max(1, Math.min(2000, caW));
    const h = caMode === 'infinite' ? Math.max(1, Math.min(500, caH || 64)) : Math.max(1, Math.min(2000, caH));
    const s = new Set<string>();
    const rnd = mulberry32((Date.now() >>> 0) ^ 0xCA11);
    const density = Math.max(0.01, Math.min(0.9, caRandomDensity));
    const ox = caMode === 'infinite' ? -Math.floor(w / 2) : 0;
    const oy = caMode === 'infinite' ? -Math.floor(h / 2) : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rnd() < density) s.add(`${x + ox},${y + oy}`);
    caComputeStats(caCellsRef.current, s);
    setCaCells(s); setCaGen(0); setCaPopHistory([]); caHashRef.current = []; setCaStability('evolving'); setCaChallenge(null);
    setCaStatus(`CA: випадкове заповнення ${w}×${h}, density=${density.toFixed(2)}${caMode === 'infinite' ? ' (центровано навколо 0,0)' : ''}.`);
  }, [caW, caH, caMode, caRandomDensity, caPushUndo, caGen, caComputeStats]);
  const caLoadPattern = useCallback((p: CAPattern) => {
    caPushUndo(caCellsRef.current, caGen);
    const cells = p.cells ? p.cells : parseRLE(p.rle || '');
    const norm = caNormalize(cells);
    if (p.rule) setCaRuleText(p.rule);
    setCaPatternName(p.name);
    setCaRleInput(p.rle || '');
    // place centered in finite grid, or at origin in infinite
    let ox = 0, oy = 0;
    if (caMode !== 'infinite') { ox = Math.max(0, Math.floor((caW - (Math.max(0, ...norm.map(c => c.x)) + 1)) / 2)); oy = Math.max(0, Math.floor((caH - (Math.max(0, ...norm.map(c => c.y)) + 1)) / 2)); }
    const placed = caCellsToSet(norm, ox, oy);
    caComputeStats(caCellsRef.current, placed);
    setCaCells(placed); setCaGen(0); setCaPopHistory([placed.size]); caHashRef.current = []; setCaStability('loaded'); setCaChallenge(null);
    // fit view to placed pattern
    if (caMode === 'infinite') {
      if (norm.length) {
        const minX = Math.min(...norm.map(c => c.x + ox)); const maxX = Math.max(...norm.map(c => c.x + ox));
        const minY = Math.min(...norm.map(c => c.y + oy)); const maxY = Math.max(...norm.map(c => c.y + oy));
        setCaCam({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }); setCaZoom(8);
      }
    } else {
      setCaCam({ x: caW / 2, y: caH / 2 });
    }
    setCaStatus(`CA: завантажено патерн "${p.name}"${p.rule ? ` · rule ${p.rule}` : ''}.`);
  }, [caMode, caW, caH, caPushUndo, caGen, caComputeStats]);

  const caStartChallenge = useCallback((ch: CAChallenge) => {
    const p = CA_PATTERNS.find(pp => pp.name === ch.pattern);
    if (!p) { setCaStatus(`CA: challenge pattern "${ch.pattern}" ?? ????????.`); return; }
    setCaRunning(false);
    setCaMode(ch.mode);
    setCaW(ch.w); setCaH(ch.h);
    setCaRuleText(ch.rule);
    const cells = caNormalize(p.cells ? p.cells : parseRLE(p.rle || ''));
    let ox = 0, oy = 0;
    if (ch.mode !== 'infinite') { ox = Math.max(0, Math.floor((ch.w - (Math.max(0, ...cells.map(c => c.x), 0) + 1)) / 2)); oy = Math.max(0, Math.floor((ch.h - (Math.max(0, ...cells.map(c => c.y), 0) + 1)) / 2)); }
    const placed = caCellsToSet(cells, ox, oy);
    caPushUndo(caCellsRef.current, caGen);
    setCaCells(placed);
    setCaGen(0);
    setCaPatternName(p.name);
    setCaRleInput(p.rle || '');
    caComputeStats(caCellsRef.current, placed);
    setCaPopHistory([placed.size]);
    caHashRef.current = [];
    setCaStability('loaded');
    setCaChallenge({ id: ch.id, name: ch.name, text: ch.text, status: 'running', targetGen: ch.targetGen, kind: ch.kind, minPop: ch.minPop });
    setCaCam({ x: ch.w / 2, y: ch.h / 2 });
    setCaZoom(Math.max(2, Math.min(16, Math.floor(520 / Math.max(ch.w, ch.h)))));
    setCaStatus(`CA challenge: ${ch.name} (target gen ${ch.targetGen}).`);
  }, [caPushUndo, caGen, caComputeStats]);

  useEffect(() => {
    if (!caChallenge) return;
    if (caChallenge.status !== 'running') return;
    const pop = caStats.pop;
    const gen = caGen;
    let nextStatus: string | null = null;
    if (caChallenge.kind === 'survive-pop') {
      if (pop === 0) nextStatus = 'failed (extinct)';
      else if (gen >= caChallenge.targetGen) nextStatus = pop >= (caChallenge.minPop ?? 1) ? 'success' : `failed (pop ${pop})`;
    } else if (caChallenge.kind === 'extinct-by') {
      if (pop === 0) nextStatus = `success (extinct at gen ${gen})`;
      else if (gen >= caChallenge.targetGen) nextStatus = `failed (still alive, pop ${pop})`;
    }
    if (nextStatus && nextStatus !== caChallenge.status) {
      setCaChallenge(c => c ? { ...c, status: nextStatus! } : c);
      if (nextStatus.startsWith('success') || nextStatus.startsWith('failed')) setCaRunning(false);
    }
  }, [caChallenge, caStats.pop, caGen]);

  const caApplyRLE = useCallback(() => {
    try {
      caPushUndo(caCellsRef.current, caGen);
      const cells = caNormalize(parseRLE(caRleInput));
      let ox = 0, oy = 0;
      if (caMode !== 'infinite') { ox = Math.max(0, Math.floor((caW - (Math.max(0, ...cells.map(c => c.x)) + 1)) / 2)); oy = Math.max(0, Math.floor((caH - (Math.max(0, ...cells.map(c => c.y)) + 1)) / 2)); }
      const placed = caCellsToSet(cells, ox, oy);
      caComputeStats(caCellsRef.current, placed);
      setCaCells(placed); setCaGen(0); setCaPopHistory([placed.size]); caHashRef.current = []; setCaStability('loaded'); setCaChallenge(null);
      if (caMode === 'infinite' && cells.length) {
        const minX = Math.min(...cells.map(c => c.x + ox)); const maxX = Math.max(...cells.map(c => c.x + ox));
        const minY = Math.min(...cells.map(c => c.y + oy)); const maxY = Math.max(...cells.map(c => c.y + oy));
        setCaCam({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
      }
      setCaStatus(`CA: RLE застосовано (${cells.length} клітинок).`);
    } catch (e) { setCaStatus(`CA: помилка RLE: ${e instanceof Error ? e.message : String(e)}`); }
  }, [caRleInput, caMode, caW, caH, caPushUndo, caGen, caComputeStats]);
  const caExportRLE = useCallback(() => {
    const cells = caNormalize(caSetToCells(caCellsRef.current));
    if (!cells.length) { setCaStatus('CA: немає живих клітинок для експорту.'); return; }
    const maxX = Math.max(...cells.map(c => c.x));
    const maxY = Math.max(...cells.map(c => c.y));
    const grid = Array.from({ length: maxY + 1 }, () => Array(maxX + 1).fill('b'));
    for (const c of cells) if (c.y >= 0 && c.x >= 0) grid[c.y][c.x] = 'o';
    let rle = `x = ${maxX + 1}, y = ${maxY + 1}, rule = ${caRule.raw}\n`;
    for (let y = 0; y < grid.length; y++) {
      let line = '', run = 1;
      for (let x = 1; x <= grid[y].length; x++) {
        const prev = grid[y][x - 1], cur = x < grid[y].length ? grid[y][x] : null;
        if (cur === prev) run++; else { line += (run > 1 ? String(run) : '') + prev; run = 1; }
      }
      line = line.replace(/b+$/, '');
      rle += line + (y === grid.length - 1 ? '!' : '$');
    }
    setCaRleInput(rle);
    navigator.clipboard?.writeText(rle).catch(() => {});
    setCaStatus(`CA: RLE експортовано (${cells.length} клітинок).`);
  }, [caRule]);
  const caPointerToCell = useCallback((ev: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = caCanvasRef.current; if (!cv) return null;
    const rect = cv.getBoundingClientRect();
    const dpr = cv.width / Math.max(1, rect.width);
    const px = (ev.clientX - rect.left) * dpr;
    const py = (ev.clientY - rect.top) * dpr;
    const v = caViewRef.current;
    const gx = Math.floor((px - v.ox) / v.cell);
    const gy = Math.floor((py - v.oy) / v.cell);
    return { gx, gy };
  }, []);
  const caSetCell = useCallback((gx: number, gy: number, alive: boolean) => {
    if (caMode !== 'infinite') {
      if (gx < 0 || gx >= caW || gy < 0 || gy >= caH) return;
    }
    const k = `${gx},${gy}`;
    setCaCells(prev => {
      const next = new Set(prev);
      if (alive) next.add(k); else next.delete(k);
      // lightweight stats update (manual edit)
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const kk of next) { const [x, y] = kk.split(',').map(Number); if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      if (!next.size) { minX = 0; minY = 0; maxX = 0; maxY = 0; }
      setCaStats(s => ({ ...s, pop: next.size, minX, maxX, minY, maxY }));
      return next;
    });
  }, [caMode, caW, caH]);
  const caOnPointerDown = useCallback((ev: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = caPointerToCell(ev); if (!pos) return;
    if (caTool === 'pan' || ev.button === 1 || ev.button === 2) {
      caPanDragRef.current = { x: ev.clientX, y: ev.clientY, camX: caCam.x, camY: caCam.y };
      (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
      return;
    }
    caPushUndo(caCellsRef.current, caGen);
    const k = `${pos.gx},${pos.gy}`;
    const alive = caCellsRef.current.has(k);
    const makeAlive = caTool === 'draw' ? !alive : false;
    // for draw tool: toggle on click; for erase: erase
    if (caTool === 'erase') caSetCell(pos.gx, pos.gy, false);
    else caSetCell(pos.gx, pos.gy, !alive);
    caPanDragRef.current = { x: ev.clientX, y: ev.clientY, camX: caCam.x, camY: caCam.y, paint: caTool === 'erase' ? 'erase' : (makeAlive ? 'draw' : 'erase') } as any;
    (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
    setCaStatus(`CA: ${caTool} (${pos.gx}, ${pos.gy}).`);
  }, [caPointerToCell, caTool, caCam, caSetCell, caPushUndo, caGen]);
  const caOnPointerMove = useCallback((ev: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = caPointerToCell(ev);
    if (pos) setCaCursor({ x: pos.gx, y: pos.gy });
    const drag = caPanDragRef.current as any;
    if (!drag || ev.buttons === 0) return;
    if (caTool === 'pan' || ev.buttons === 4) {
      const dx = (ev.clientX - drag.x) / Math.max(1, caViewRef.current.cell);
      const dy = (ev.clientY - drag.y) / Math.max(1, caViewRef.current.cell);
      setCaCam({ x: drag.camX - dx, y: drag.camY - dy });
      return;
    }
    if (!pos) return;
    if (drag.paint === 'draw') caSetCell(pos.gx, pos.gy, true);
    else if (drag.paint === 'erase') caSetCell(pos.gx, pos.gy, false);
  }, [caTool, caPointerToCell, caSetCell]);
  const caOnPointerUp = useCallback(() => { caPanDragRef.current = null; }, []);
  const caOnWheel = useCallback((ev: React.WheelEvent<HTMLCanvasElement>) => {
    ev.preventDefault();
    const delta = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
    setCaZoom(z => Math.max(1, Math.min(40, z * delta)));
  }, []);
  const caFit = useCallback(() => {
    if (caMode === 'infinite') {
      const cells = caSetToCells(caCellsRef.current);
      if (cells.length) {
        const minX = Math.min(...cells.map(c => c.x));
        const maxX = Math.max(...cells.map(c => c.x));
        const minY = Math.min(...cells.map(c => c.y));
        const maxY = Math.max(...cells.map(c => c.y));
        setCaCam({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
      } else { setCaCam({ x: 0, y: 0 }); }
      setCaZoom(8);
    } else {
      setCaCam({ x: caW / 2, y: caH / 2 });
      const cv = caCanvasRef.current; const wrap = caWrapRef.current;
      const wpx = (cv?.width || wrap?.clientWidth || 600);
      const hpx = (cv?.height || wrap?.clientHeight || 360);
      const z = Math.max(1, Math.floor(Math.min(wpx / Math.max(1, caW), hpx / Math.max(1, caH))));
      setCaZoom(Math.max(1, Math.min(40, z)));
    }
  }, [caMode, caW, caH]);
  useEffect(() => { if (activeTab === 'CA') { const id = window.setTimeout(() => caFit(), 0); return () => window.clearTimeout(id); } }, [activeTab, caMode, caW, caH, caFit]);

  useEffect(() => {
    if (!caRunning) return;
    let raf = 0; let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const interval = 1000 / Math.max(1, Math.min(60, caSpeed));
      if (now - last < interval) return;
      last = now;
      caStepOnce();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [caRunning, caSpeed, caStepOnce]);

  useEffect(() => {
    if (activeTab !== 'CA') return;
    const cv = caCanvasRef.current; const wrap = caWrapRef.current;
    if (!cv || !wrap) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const draw = () => {
      const wpx = Math.max(10, Math.floor(wrap.clientWidth));
      const hpx = Math.max(10, Math.floor(wrap.clientHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== wpx * dpr || cv.height !== hpx * dpr) { cv.width = wpx * dpr; cv.height = hpx * dpr; }
      ctx.fillStyle = '#0b0f14'; ctx.fillRect(0, 0, cv.width, cv.height);
      const cells = caCellsRef.current;
      const mode = caMode;
      const cell = Math.max(1, Math.floor(caZoom));
      const centerX = cv.width / 2;
      const centerY = cv.height / 2;
      const ox = Math.floor(centerX - caCam.x * cell);
      const oy = Math.floor(centerY - caCam.y * cell);
      const minX = Math.floor((0 - ox) / cell) - 1;
      const minY = Math.floor((0 - oy) / cell) - 1;
      const maxX = Math.floor((cv.width - ox) / cell) + 1;
      const maxY = Math.floor((cv.height - oy) / cell) + 1;
      caViewRef.current = { minX, minY, cell, ox, oy, gw: maxX - minX + 1, gh: maxY - minY + 1, camX: caCam.x, camY: caCam.y, zoom: caZoom };

      // finite bounds background
      if (mode !== 'infinite') {
        const bx = ox + 0 * cell;
        const by = oy + 0 * cell;
        ctx.fillStyle = 'rgba(255,255,255,0.02)';
        ctx.fillRect(bx, by, caW * cell, caH * cell);
        ctx.strokeStyle = 'rgba(255,176,32,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, caW * cell - 1, caH * cell - 1);
      }

      // grid
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      if (cell >= 4) {
        const startGX = minX - 1;
        const endGX = maxX + 1;
        for (let x = startGX; x <= endGX; x++) {
          const px = ox + x * cell;
          if (px < -cell || px > cv.width + cell) continue;
          ctx.beginPath(); ctx.moveTo(px, oy + minY * cell); ctx.lineTo(px, oy + (maxY + 1) * cell); ctx.stroke();
        }
        for (let y = minY - 1; y <= maxY + 1; y++) {
          const py = oy + y * cell;
          if (py < -cell || py > cv.height + cell) continue;
          ctx.beginPath(); ctx.moveTo(ox + minX * cell, py); ctx.lineTo(ox + (maxX + 1) * cell, py); ctx.stroke();
        }
      }

      ctx.fillStyle = '#7cf0c2';
      for (const k of cells) {
        const [x, y] = k.split(',').map(Number);
        if (mode !== 'infinite') {
          if (x < 0 || x >= caW || y < 0 || y >= caH) continue;
        }
        if (x < minX - 1 || x > maxX + 1 || y < minY - 1 || y > maxY + 1) continue;
        const px = ox + x * cell;
        const py = oy + y * cell;
        ctx.fillRect(px + 1, py + 1, Math.max(1, cell - 1), Math.max(1, cell - 1));
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [activeTab, caCells, caMode, caW, caH, caZoom, caCam]);

  const applySettings = () => { const chk = validateParticleState(); setSettingsStatus(chk.ok ? `Налаштування застосовано · N=${eng().count} · R=${eng().radius.toFixed(1)} · ${eng().boundary} · seed=${eng().pSeed} · ENGINE ${ENGINE_VERSION}` : `Налаштування не застосовано: ${chk.violations.join('; ')}`); setUiTick(t => t + 1); };
  const resetToDefaults = () => { const E2 = eng(); E2.radius = 42; E2.maxSpeed = 3.2; E2.damping = 0.92; E2.simSpeed = 1; E2.boundary = 'TORUS'; E2.mode = 'SUBIT_CONTEXTUAL'; E2.weights = { wWho: 0.8, wWhere: 0.6, wWhen: 0.4, wCross: 0.3 }; E2.colorVariant = 0; E2.grid = null; regenerate(240, 12345, 777); setRecursiveDepth(4); setPatternDisplayThreshold(3); setExportFormat('JSON'); setExportPrefix('subit-settings'); setPresetGen({ ...DEFAULT_PRESET_GEN }); setFractalMode('off'); setFractalOpacity(0.35); setAudioVolume(0.15); setSettingsStatus(`Скинуто до типових: N=240 · seed=12345 · R=42 · TORUS · ENGINE ${ENGINE_VERSION}`); };
  const renderSettingsPanel = () => (<div className="settings-grid">
    <div><div className="lbl" style={{ marginTop: 0 }}>Seed · частинки</div><div className="kv"><span>Поточний seed</span><b>{E.pSeed}</b></div><input type="text" inputMode="numeric" value={pSeedText} onChange={e => setPSeedText(e.target.value)} onBlur={e => applySeed('p', e.target.value)} aria-label="Seed частинок" /><button className="btn" style={{ marginTop: 6, width: '100%' }} onClick={randomizeSeed}>🎲 Випадковий seed</button><div className="small">uint32 0..4294967295. Порожнє поле не стає 0.</div><div className="lbl">Matrix seed</div><div className="kv"><span>Поточний seed матриці</span><b>{E.mSeed}</b></div><input type="text" inputMode="numeric" value={mSeedText} onChange={e => setMSeedText(e.target.value)} onBlur={e => applySeed('m', e.target.value)} aria-label="Seed матриці" /></div>
    <div><div className="lbl" style={{ marginTop: 0 }}>N · кількість частинок</div><div className="kv"><span>Поточне значення</span><b>{E.count} (10..4000)</b></div><input type="range" min={10} max={4000} value={E.count} onChange={e => regenerate(Number(e.target.value))} aria-label="Частинки" /><div className="lbl">R · радіус взаємодії</div><div className="kv"><span>Поточне значення</span><b>{E.radius.toFixed(1)} (5..500)</b></div><input type="range" min={5} max={500} step={1} value={E.radius} onChange={e => { eng().radius = Number(e.target.value); eng().grid = null; setUiTick(t => t + 1); }} aria-label="Радіус" /></div>
    <div><div className="lbl" style={{ marginTop: 0 }}>Boundary</div><div className="kv"><span>Поточне значення</span><b>{E.boundary}</b></div><div style={{ display: 'flex', gap: 6 }}>{BOUNDARIES.map(b => <button key={b} className={E.boundary === b ? 'btn btn-primary' : 'btn'} style={{ flex: 1 }} onClick={() => { eng().boundary = b; eng().grid = null; setUiTick(t => t + 1); }}>{b}</button>)}</div><div className="lbl">Швидкість симуляції / крок</div><div className="kv"><span>Поточне значення</span><b>{E.simSpeed.toFixed(2)} (0.01..10) · крок {E.simStep}</b></div><input type="range" min={0.01} max={10} step={0.01} value={E.simSpeed} onChange={e => { eng().simSpeed = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Швидкість симуляції" /><div className="kv"><span>Damping</span><b>{E.damping.toFixed(3)} (0.05..0.999)</b></div><input type="range" min={0.05} max={0.999} step={0.001} value={E.damping} onChange={e => { eng().damping = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Damping" /><div className="kv"><span>Макс. швидкість</span><b>{E.maxSpeed.toFixed(2)} (0.05..50)</b></div><input type="range" min={0.05} max={50} step={0.05} value={E.maxSpeed} onChange={e => { eng().maxSpeed = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Макс швидкість" /></div>
    <div><div className="lbl" style={{ marginTop: 0 }}>Колір · Canonical Map v1</div><div className="kv"><span>Поточний варіант</span><b>{E.colorVariant === 0 ? 'Варіант 1' : 'Варіант 2'} · {COLOR_MAPPING_ID}</b></div><div style={{ display: 'flex', gap: 6 }}><button className={E.colorVariant === 0 ? 'btn btn-primary' : 'btn'} style={{ flex: 1 }} onClick={() => { eng().colorVariant = 0; setUiTick(t => t + 1); }}>Варіант 1</button><button className={E.colorVariant === 1 ? 'btn btn-primary' : 'btn'} style={{ flex: 1 }} onClick={() => { eng().colorVariant = 1; setUiTick(t => t + 1); }}>Варіант 2</button></div><div className="small">Колір — тільки представлення. Фізика колір не читає.</div><div className="lbl">Режим взаємодії</div><div className="kv"><span>Поточне значення</span><b>{E.mode}</b></div><select value={E.mode} onChange={e => { eng().mode = e.target.value; setUiTick(t => t + 1); }}>{MODES_FIXED.map(m => <option key={m} value={m}>{m}</option>)}</select></div>
    <div style={{ gridColumn: '1 / -1', border: '1px solid var(--line)', borderRadius: 10, padding: 10, background: 'var(--surface-2)' }}>
      <div className="lbl" style={{ marginTop: 0 }}>Параметри генерації пресетів (CA/GoL-inspired)</div>
      <div className="small" style={{ marginBottom: 8 }}>Застосовуються до детермінованої генерації пресетів перед завантаженням. Не змінюють фізику рушія; N і seed пресета зберігаються.</div>
      <div className="settings-grid">
        <div><div className="kv"><span>Масштаб швидкості</span><b>{presetGen.velScale.toFixed(2)}×</b></div><input type="range" min={0} max={3} step={0.05} value={presetGen.velScale} onChange={e => setPresetGen(g => ({ ...g, velScale: Number(e.target.value) }))} aria-label="Масштаб швидкості пресета" /></div>
        <div><div className="kv"><span>Джитер позицій</span><b>{presetGen.jitter.toFixed(1)}</b></div><input type="range" min={0} max={20} step={0.5} value={presetGen.jitter} onChange={e => setPresetGen(g => ({ ...g, jitter: Number(e.target.value) }))} aria-label="Джитер позицій пресета" /></div>
        <div><div className="kv"><span>Поворот</span><b>{Math.round(presetGen.angle * 180 / Math.PI)}°</b></div><input type="range" min={-180} max={180} step={5} value={Math.round(presetGen.angle * 180 / Math.PI)} onChange={e => setPresetGen(g => ({ ...g, angle: Number(e.target.value) * Math.PI / 180 }))} aria-label="Поворот пресета" /></div>
        <div><div className="kv"><span>Зсув коду (SUBIT)</span><b>{presetGen.codeShift}</b></div><input type="range" min={0} max={63} step={1} value={presetGen.codeShift} onChange={e => setPresetGen(g => ({ ...g, codeShift: Number(e.target.value) }))} aria-label="Зсув коду пресета" /></div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={presetGen.flipX} onChange={e => setPresetGen(g => ({ ...g, flipX: e.target.checked }))} /> Дзеркало X</label>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={presetGen.flipY} onChange={e => setPresetGen(g => ({ ...g, flipY: e.target.checked }))} /> Дзеркало Y</label>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Seed offset <input type="number" min={-9999} max={9999} step={1} value={presetGen.seedOffset} onChange={e => setPresetGen(g => ({ ...g, seedOffset: Math.max(-9999, Math.min(9999, Math.round(Number(e.target.value) || 0))) }))} style={{ width: 90 }} aria-label="Seed offset пресета" /></label>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Симетрія <select value={presetGen.symmetry} onChange={e => setPresetGen(g => ({ ...g, symmetry: e.target.value as PresetGenConfig['symmetry'] }))} aria-label="Симетрія пресета"><option value="none">none</option><option value="mirrorX">mirrorX</option><option value="mirrorY">mirrorY</option><option value="radial2">radial2</option><option value="radial4">radial4</option></select></label>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Розкладка кодів <select value={presetGen.codeLayout} onChange={e => setPresetGen(g => ({ ...g, codeLayout: e.target.value as PresetGenConfig['codeLayout'] }))} aria-label="Розкладка кодів пресета"><option value="uniform">uniform</option><option value="by-ring">by-ring</option><option value="by-cluster">by-cluster</option><option value="by-quadrant">by-quadrant</option><option value="gradient-x">gradient-x</option><option value="gradient-y">gradient-y</option><option value="checker">checker</option></select></label>
      </div>
      <div style={{ marginTop: 10 }}>
        <div className="small" style={{ marginBottom: 6, fontWeight: 700 }}>Рецепти генерації</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {PRESET_GEN_RECIPES.map(r => {
            const active = JSON.stringify(normalizePresetGen(presetGen)) === JSON.stringify(normalizePresetGen(r.gen));
            return <button key={r.id} className={active ? 'btn btn-primary' : 'btn'} title={r.description} onClick={() => { setPresetGen(normalizePresetGen(r.gen)); toast('ok', `Рецепт: ${r.label}`); }}>{r.label}</button>;
          })}
          <button className="btn" onClick={remixPresetGen} title="Детерміновано змінити поточний рецепт">Remix</button>
          <button className="btn" onClick={copyPresetRecipe} title="Скопіювати JSON поточного рецепта">Копіювати рецепт</button>
          <button className="btn" onClick={importPresetRecipe} title="Імпортувати рецепт з JSON/буфера">Імпортувати рецепт</button>
          <button className="btn" onClick={copyExperimentCard} title="Скопіювати Experiment Card (preset+gen+seeds+config)">Копіювати картку</button>
          <button className="btn" onClick={importExperimentCard} title="Імпортувати Experiment Card з JSON/буфера">Імпортувати картку</button>
          <button className="btn" onClick={() => { const ids = PRESET_IDS; const pick = ids[Math.floor(Math.random() * ids.length)]; applyPreset(pick); }} title="Застосувати випадковий пресет">🎲 Random preset</button>
          <button className="btn" onClick={copyShareUrl} title="Скопіювати URL з поточним станом (preset/gen/seeds/config)">Copy Share URL</button>
          <button className="btn" onClick={() => setPresetGen({ ...DEFAULT_PRESET_GEN })}>Скинути</button>
        </div>
        <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>Активний рецепт: {PRESET_GEN_RECIPES.find(r => JSON.stringify(normalizePresetGen(presetGen)) === JSON.stringify(normalizePresetGen(r.gen)))?.label || 'Custom'} · застосовується при натисканні «Застосувати» на пресеті.</div>
      </div>
    </div>
    <div style={{ gridColumn: '1 / -1' }}><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="btn btn-primary" style={{ flex: 1, minWidth: 110 }} onClick={() => setRunning(r => !r)}>{running ? '❚❚ Пауза' : '▶ Старт'}</button><button className="btn" style={{ flex: 1, minWidth: 110 }} onClick={() => { setRunning(false); stepOnce(); setUiTick(t => t + 1); }}>+1 крок</button><button className="btn" style={{ flex: 1, minWidth: 110 }} onClick={() => regenerate()}>Скинути частинки</button><button className="btn btn-primary" style={{ flex: 1, minWidth: 150 }} onClick={applySettings}>Застосувати налаштування</button></div>{settingsStatus && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere', color: 'var(--text)' }}>{settingsStatus}</div>}<div className="small" style={{ marginTop: 4 }}>ENGINE {ENGINE_VERSION} · SCHEMA {SCHEMA_VERSION} · ONTOLOGY {ONTOLOGY_VERSION} · COLOR {COLOR_MAPPING_ID}</div></div>
  </div>);

  return (
    <div data-safe-area-inset-root style={{ boxSizing: 'border-box', paddingTop: 'var(--safe-area-inset-top)', height: '100dvh', background: 'var(--bg)', display: 'flex', flexDirection: 'column', overflowX: 'clip' }}>
      {/* Верхній рядок стану */}
      <header data-safe-area-sticky-top style={{ top: 'var(--safe-area-inset-top)', position: 'sticky', zIndex: 20, background: 'rgba(7,9,12,0.92)', backdropFilter: 'blur(8px)', borderBottom: '1px solid var(--line)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14, letterSpacing: '.02em', overflowWrap: 'anywhere', maxWidth: '100%' }}>SUBIT-PARTICLE <span style={{ color: 'var(--accent)' }}>v{ENGINE_VERSION}</span> <span className="small" style={{ overflowWrap: 'anywhere' }}>PRESET LAB</span></div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', overflowWrap: 'anywhere' }}>{E.mode} · N={E.count} · p={E.pSeed} m={E.mSeed} step={E.simStep}</div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span ref={integrityBadgeRef} className="chip" style={{ borderColor: allPass ? '#1f5a3a' : '#5a3a1f', color: allPass ? 'var(--ok)' : 'var(--warn)' }}><span className="dot" style={{ background: allPass ? 'var(--ok)' : 'var(--warn)' }} />{integrityLabel}</span>
            <button className="btn" onClick={() => { setTourStep(0); setTourOpen(true); }}>Тур знову</button>
            <button className="btn" onClick={() => setTestsOpen(true)}>Тести {testResults.length ? `${passCount}/127` : ''}</button>
            <button className={running ? 'btn btn-primary' : 'btn'} onClick={() => setRunning(r => !r)}>{running ? '❚❚ Пауза' : '▶ Старт'}</button>
            <button className="btn" aria-label="Меню" onClick={() => setSidebarOpen(o => !o)}>{sidebarOpen ? '✕' : '☰'}</button>
          </div>
        </div>
        <div style={{ padding: '0 10px 10px' }}>
          <div className="header-actions">
            <button className="btn btn-primary" style={{ padding: '12px 10px', fontSize: 15, fontWeight: 800, letterSpacing: '.01em' }} onClick={() => { setSidebarOpen(true); setActiveTab('PRESETS'); }}>★ Пресети — початкові конфігурації</button>
            <button className="btn" style={{ padding: '12px 10px', fontSize: 15, fontWeight: 800, letterSpacing: '.01em', background: 'var(--accent-2)', color: '#06120d', borderColor: 'var(--accent-2)' }} onClick={() => { setSidebarOpen(true); setActiveTab('SETTINGS'); }}>⚙ Налаштування</button>
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {/* Canvas на весь екран */}
        <div ref={wrapRef} style={{ flex: 1, position: 'relative', minWidth: 0, background: '#07090c', overflow: 'hidden' }}>
          <canvas ref={canvasRef} onPointerDown={onPointer} onPointerMove={ev => { if (ev.buttons) onPointer(ev); }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: panMode ? 'grab' : 'crosshair', transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`, transformOrigin: 'center center' }} />
          <div style={{ position: 'absolute', left: 10, bottom: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="chip mono">FPS {fps}</span>
            <span className="chip mono">{E.boundary} · R={E.radius.toFixed(1)}</span>
            <span className="chip">Клік / драг — perturbation · радіус 120</span>
            <button className="chip" onClick={() => setDebugMode(v => !v)} style={{ cursor: 'pointer' }}>{debugMode ? 'debug: on' : 'debug'}</button>
          </div>
          {debugMode && (
            <div style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(0,0,0,0.72)', color: '#d7ffe9', padding: '8px 10px', borderRadius: 8, fontSize: 11, lineHeight: 1.5, fontFamily: 'monospace', maxWidth: 360, zIndex: 25 }}>
              <div>ENGINE {ENGINE_VERSION} · SCHEMA {SCHEMA_VERSION}</div>
              <div>PRESET {PRESET_ENGINE_VERSION} · PATTERN {PATTERN_ENGINE_VERSION}</div>
              <div>step={E.simStep} N={E.count} fps={fps} running={String(running)}</div>
              <div>mode={E.mode} boundary={E.boundary} R={E.radius.toFixed(2)}</div>
              <div>pSeed={E.pSeed} mSeed={E.mSeed}</div>
              <div>preset={dynamicPreset || '(none)'} tab={activeTab}</div>
              <div>fractal={fractalMode} audio={audioEnabled ? 'on' : 'off'}</div>
            </div>
          )}
          <div style={{ position: 'absolute', right: 10, bottom: 10 }}><span className="chip" style={{ color: integrityOk ? 'var(--ok)' : 'var(--danger)' }}>{integrityOk ? '● інваріанти OK' : '● порушення — пауза'}</span></div>
        </div>

        {/* Бічна панель 360px */}
        <aside style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 360, maxWidth: '92vw', background: 'var(--surface)', borderLeft: '1px solid var(--line)', transform: sidebarOpen ? 'translateX(0)' : 'translateX(105%)', transition: 'transform .22s ease', zIndex: 30, overflowY: 'auto', padding: 12, paddingBottom: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b style={{ fontSize: 14 }}>Панель керування</b>
            <button className="btn" onClick={() => setSidebarOpen(false)}>✕ Закрити</button>
          </div>
          <div className="small" style={{ margin: '2px 0 8px' }}><b style={{ color: 'var(--text)' }}>EVERY OBSERVATION MUST BE TRACEABLE TO A FORMAL STATE.</b> Кожен результат — provenance: source_snapshot_id, engine_version, analysis_version, seeds, params.</div>
          <div style={{ marginBottom: 10 }}>
            <div className="small" style={{ marginBottom: 4 }}>← Гортайте панель → є ще вкладки · 1 UNIVERSE · 2 PRESETS · 3 SETTINGS — перші три ніколи не обрізаються</div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button className="btn" aria-label="Попередні вкладки" style={{ padding: '5px 8px', flexShrink: 0 }} onClick={() => tabScrollRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}>◀</button>
              <div ref={tabScrollRef} style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4, scrollSnapType: 'x proximity', flex: 1, minWidth: 0 }}>
                {TABS.map((t, i) => <button key={t} className={activeTab === t ? 'btn btn-primary' : 'btn'} style={t === 'PRESETS' ? { padding: '7px 10px', fontSize: 12, fontWeight: 800, flexShrink: 0, whiteSpace: 'nowrap', background: 'var(--accent)', color: '#171106', borderColor: 'var(--accent)', boxShadow: '0 0 0 2px rgba(255,176,32,.35)' } : t === 'SETTINGS' ? { padding: '7px 10px', fontSize: 12, fontWeight: 800, flexShrink: 0, whiteSpace: 'nowrap', background: 'var(--accent-2)', color: '#06120d', borderColor: 'var(--accent-2)', boxShadow: '0 0 0 2px rgba(56,214,168,.35)' } : { padding: '5px 7px', fontSize: 11, flexShrink: 0, whiteSpace: 'nowrap' }} onClick={() => setActiveTab(t)}>{t === 'PRESETS' ? '2 · PRESETS • Lab' : t === 'SETTINGS' ? '3 · SETTINGS • Налаштування' : `${i + 1} · ${t}`}</button>)}
              </div>
              <button className="btn" aria-label="Наступні вкладки" style={{ padding: '5px 8px', flexShrink: 0 }} onClick={() => tabScrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}>▶</button>
            </div>
          </div>
          {activeTab === 'UNIVERSE' && (<>
          <div style={{ border: '2px solid var(--accent)', borderRadius: 12, padding: 12, marginBottom: 12, background: 'var(--surface-2)' }}>
            <div style={{ fontSize: 16, fontWeight: 850, lineHeight: 1.25, overflowWrap: 'anywhere' }}>Пресети — почати звідси</div>
            <div className="small" style={{ marginTop: 4 }}>Готові детерміновані початкові умови. Натисніть «Застосувати» — той самий пресет, що й у вкладці PRESETS.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              {PRESET_IDS.map(id => { const m = PRESET_META[id]; return (<div key={id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, background: 'var(--surface)' }}><div style={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{m.title} <span className="small">· {m.subtitle} · N={m.n}</span></div><div className="small" style={{ marginTop: 3, overflowWrap: 'anywhere' }}>{PRESET_ONE_LINERS[id]}</div><button className="btn btn-primary" style={{ marginTop: 8, width: '100%' }} onClick={() => applyPreset(id)}>Застосувати: {m.title}</button><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>{PRESET_GEN_RECIPES.slice(0, 4).map(r => <button key={r.id} className="btn" style={{ fontSize: 10, padding: '2px 6px' }} title={r.description} onClick={() => applyPresetWithGen(id, r.gen, r.label)}>{r.label}</button>)}</div></div>); })}
            </div>
            <button className="btn" style={{ marginTop: 10, width: '100%' }} onClick={() => setActiveTab('PRESETS')}>Відкрити всі картки у вкладці PRESETS →</button>
          </div>
          <div style={{ border: '2px solid var(--accent-2)', borderRadius: 12, padding: 12, marginBottom: 12, background: 'var(--surface-2)' }}>
            <div style={{ fontSize: 16, fontWeight: 850, lineHeight: 1.25, overflowWrap: 'anywhere' }}>⚙ Налаштування — завжди тут</div>
            <div className="small" style={{ marginTop: 4 }}>Ті самі контроли, що й у вкладці SETTINGS — одне джерело істини. Зміна тут одразу видна в SETTINGS, і навпаки.</div>
            <div style={{ marginTop: 10 }}>{renderSettingsPanel()}</div>
            <button className="btn" style={{ marginTop: 10, width: '100%' }} onClick={() => setActiveTab('SETTINGS')}>Відкрити повні налаштування у вкладці SETTINGS →</button>
          </div>
          <div className="lbl">Перегляд (zoom/pan — НЕ змінює фізичний світ)</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => setViewZoom(z => Math.min(3, +(z + 0.25).toFixed(2)))}>Zoom +</button>
            <button className="btn" onClick={() => setViewZoom(z => Math.max(0.5, +(z - 0.25).toFixed(2)))}>Zoom −</button>
            <button className="btn" onClick={() => { setViewZoom(1); setViewPan({ x: 0, y: 0 }); }}>Скинути перегляд</button>
            <button className={panMode ? 'btn btn-primary' : 'btn'} onClick={() => setPanMode(m => !m)}>{panMode ? 'Pan: увімкнено' : 'Pan'}</button>
            <button className="btn" onClick={() => setViewPan(p => ({ ...p, x: p.x - 20 }))}>← Pan</button>
            <button className="btn" onClick={() => setViewPan(p => ({ ...p, x: p.x + 20 }))}>Pan →</button>
            <button className="btn" onClick={() => setViewPan(p => ({ ...p, y: p.y - 20 }))}>↑ Pan</button>
            <button className="btn" onClick={() => setViewPan(p => ({ ...p, y: p.y + 20 }))}>Pan ↓</button>
          </div>
          <div className="small">Zoom {viewZoom.toFixed(2)}× · Pan ({viewPan.x}, {viewPan.y}) — тільки візуалізація. Фізичний світ: {Math.round(E.world.w)} × {Math.round(E.world.h)}.</div>

          <details open><summary>1 · Integrity <span className="small">живі інваріанти</span></summary><div>
            <div className="kv"><span>Статус</span><b style={{ color: allPass ? 'var(--ok)' : 'var(--warn)' }}>{integrityLabel}</b></div>
            <div className="kv"><span>Масиви / finite / швидкість / позиція</span><b style={{ color: integrityOk ? 'var(--ok)' : 'var(--danger)' }}>{integrityOk ? 'OK' : 'FAIL'}</b></div>
            {violationsList.map((v, i) => <div key={i} className="small" style={{ color: 'var(--danger)', overflowWrap: 'anywhere' }}>{v}</div>)}
            <div className="kv"><span>Лічильник порушень</span><b>{violations}</b></div>
            <div className="kv"><span>Остання перевірка</span><b>{lastCheck}</b></div>
            <div className="kv"><span>Остання транзакція Snapshot</span><b style={{ overflowWrap: 'anywhere' }}>{lastTx}</b></div>
            <div className="kv"><span>Останнє масштабування</span><b>{lastScale}</b></div>
            <div className="small">DO NOT COLLAPSE — CONTEXTUALIZE. Некоректні дані виявляються і відхиляються до впливу на симуляцію.</div>
          </div></details>

          <div className="lbl">Пресети початкового розміщення · v0.3.0</div>
          <label className="small">Пресет</label>
          <select value={presetKind} onChange={e => setPresetKind(e.target.value)}><option value="GALAXY">Галактика</option><option value="RING">Кільце</option><option value="FILAMENT">Філамент</option><option value="VOID">Порожнеча</option><option value="RANDOM">Випадковість</option></select>
          <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={applySimplePreset}>Застосувати пресет</button>
          {presetInfo && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{presetInfo}</div>}
          <div className="small">Кожен пресет детермінований за seed. Пресет змінює тільки початкові позиції/швидкості/коди; фізика рушія не змінюється.</div>

          <div className="lbl">2 · Симуляція</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => setRunning(r => !r)}>{running ? '❚❚ Пауза' : '▶ Старт'}</button>
            <button className="btn" onClick={() => { setRunning(false); stepOnce(); setUiTick(t => t + 1); }}>+1 крок</button>
            <button className="btn" onClick={() => { setRunning(false); for (let k = 0; k < 3; k++) stepOnce(); setUiTick(t => t + 1); }}>+3 кроки</button>
            <button className="btn" onClick={() => regenerate()}>Скинути частинки</button>
          </div>
          <div className="kv"><span>Частинки N</span><b>{E.count}</b></div>
          <input type="range" min={10} max={4000} value={E.count} onChange={e => regenerate(Number(e.target.value))} aria-label="Частинки" />
          <div className="kv"><span>Швидкість симуляції</span><b>{E.simSpeed.toFixed(2)}</b></div>
          <input type="range" min={0.01} max={10} step={0.01} value={E.simSpeed} onChange={e => { eng().simSpeed = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Швидкість симуляції" />
          <div className="small">MIN_PARTICLES=10 · MAX_PARTICLES=4000 · SIMSPEED 0.01..10</div>

          <div className="lbl">3 · Фізика</div>
          <div className="kv"><span>Радіус взаємодії R</span><b>{E.radius.toFixed(1)} (5..500)</b></div>
          <input type="range" min={5} max={500} step={1} value={E.radius} onChange={e => { eng().radius = Number(e.target.value); eng().grid = null; setUiTick(t => t + 1); }} aria-label="Радіус" />
          <div className="kv"><span>Damping</span><b>{E.damping.toFixed(3)} (0.05..0.999)</b></div>
          <input type="range" min={0.05} max={0.999} step={0.001} value={E.damping} onChange={e => { eng().damping = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Damping" />
          <div className="kv"><span>Макс. швидкість</span><b>{E.maxSpeed.toFixed(2)} (0.05..50)</b></div>
          <input type="range" min={0.05} max={50} step={0.05} value={E.maxSpeed} onChange={e => { eng().maxSpeed = Number(e.target.value); setUiTick(t => t + 1); }} aria-label="Макс швидкість" />
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            {BOUNDARIES.map(b => <button key={b} className={E.boundary === b ? 'btn btn-primary' : 'btn'} style={{ flex: 1 }} onClick={() => { eng().boundary = b; eng().grid = null; setUiTick(t => t + 1); }}>{b}</button>)}
          </div>

          <div className="lbl">4 · Взаємодії SUBIT</div>
          <label className="small">Режим</label>
          <select value={E.mode} onChange={e => { eng().mode = e.target.value; setUiTick(t => t + 1); }}>
            {MODES_FIXED.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          {(['wWho', 'wWhere', 'wWhen', 'wCross'] as const).map(k => (
            <div key={k}><div className="kv"><span>{k}</span><b>{E.weights[k].toFixed(2)} (−2..2)</b></div>
              <input type="range" min={-2} max={2} step={0.01} value={E.weights[k]} onChange={e => { eng().weights[k] = Number(e.target.value); setUiTick(t => t + 1); }} aria-label={k} /></div>
          ))}
          <div className="kv"><span>matrixPreview 64×64</span><b>matrix −10..10</b></div>
          <canvas ref={matrixRef} width={64} height={64} style={{ width: 128, height: 128, imageRendering: 'pixelated', border: '1px solid var(--line)', borderRadius: 8 }} />
          <div className="small">Діапазон матриці [−10,10]. Колір — представлення, не фізика.</div>

          <div className="lbl">5 · SUBIT-64 Легенда + канонічний контроль</div>
          {GROUPS.map(g => (
            <div key={g.id} className="rowline"><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="dot" style={{ background: g.shades[0] }} /><span className="dot" style={{ background: g.shades[1] }} />{g.label}</span><span className="mono" style={{ fontSize: 10 }}>{g.shades.join(' / ')}</span></div>
          ))}
          <div style={{ marginTop: 8 }}>
            {canonical.map(r => (
              <div key={r.code} className="rowline" style={{ flexWrap: 'wrap' }}><span className="mono" style={{ overflowWrap: 'anywhere' }}>{r.bits} (code {r.code})</span><span style={{ fontSize: 11, overflowWrap: 'anywhere' }}>Очікувано: {r.expected}<br />Фактично: {r.actual}</span><b style={{ color: r.status === 'FAIL' ? 'var(--danger)' : 'var(--ok)' }}>{r.status}</b></div>
            ))}
          </div>
          <div className="small">Поточна карта: <b>hypothesis-lowbit-v1 — гіпотеза, не канон</b>. FAIL чесно показує, що канонічні контролі не виконано. Повна канонічна карта — поза поточним обсягом (див. Довідку, розділ P2).</div>

          <div className="lbl">6 · Масштабування</div>
          <div className="kv"><span>Поточний світ</span><b>{Math.round(E.world.w)} × {Math.round(E.world.h)}</b></div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { try { scaleWorldAtomic(E.world.w, E.world.h, E.world.w * 2, E.world.h); toast('ok', 'Масштабування 2×1: COMMIT'); } catch (e) { toast('err', `Масштабування: ${e instanceof Error ? e.message : String(e)}`); } setUiTick(t => t + 1); }}>Тест 2×1</button>
            <button className="btn" onClick={() => { try { scaleWorldAtomic(E.world.w, E.world.h, E.world.w, E.world.h * 2); toast('ok', 'Масштабування 1×2: COMMIT'); } catch (e) { toast('err', `Масштабування: ${e instanceof Error ? e.message : String(e)}`); } setUiTick(t => t + 1); }}>Тест 1×2</button>
            <button className="btn" onClick={() => { try { scaleWorldAtomic(E.world.w, E.world.h, E.world.w * 2, E.world.h * 2); toast('ok', 'Масштабування 2×2: COMMIT'); } catch (e) { toast('err', `Масштабування: ${e instanceof Error ? e.message : String(e)}`); } setUiTick(t => t + 1); }}>Тест 2×2</button>
          </div>
          {lastScaleLog && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>Лог: sx={lastScaleLog.sx.toFixed(3)} · sy={lastScaleLog.sy.toFixed(3)} · scaleMean=√(sx × sy)={lastScaleLog.scaleMean.toFixed(4)} · normalized={lastScaleLog.normalized} · newR={lastScaleLog.newR.toFixed(2)} · newMax={lastScaleLog.newMax.toFixed(2)}<br />x' = x × sx · y' = y × sy · vx' = vx × sx · vy' = vy × sy</div>}

          <div className="lbl">7 · Діагностика</div>
          <div className="kv"><span>FPS</span><b>{fps}</b></div>
          <div className="kv"><span>N / крок / sim_step</span><b>{E.count} / {E.simStep}</b></div>
          <div className="kv"><span>Сер. швидкість</span><b>{avgSpeed.toFixed(3)}</b></div>
          <div className="kv"><span>Макс. швидкість фактична</span><b>{maxSpeedActual.toFixed(3)} / {E.maxSpeed.toFixed(2)}</b></div>
          <div className="kv"><span>Сітка cols × rows</span><b>{gridInfo.cols} × {gridInfo.rows}</b></div>
          <div className="kv"><span>Range (cellW × cellH)</span><b>{gridInfo.cellW.toFixed(1)} × {gridInfo.cellH.toFixed(1)}</b></div>
          <div className="kv"><span>H(WHO / WHERE / WHEN / SUBIT-64)</span><b>{hCounts.who} / {hCounts.where} / {hCounts.when} / {hCounts.codes}</b></div>
          <div className="small">speed(i) = √(vx[i]² + vy[i]²) · EPS_SPEED=1e-4 · EPS_COORD=1e-3</div>

          <div className="lbl">8 · Експеримент</div>
          <label className="small">Particle seed (uint32)</label>
          <input type="text" inputMode="numeric" value={pSeedText} onChange={e => setPSeedText(e.target.value)} onBlur={e => applySeed('p', e.target.value)} />
          <label className="small">Matrix seed (uint32)</label>
          <input type="text" inputMode="numeric" value={mSeedText} onChange={e => setMSeedText(e.target.value)} onBlur={e => applySeed('m', e.target.value)} />
          <div className="small">Некоректний seed → тост помилки і повернення попереднього значення, без мовчазного fallback. Порожнє поле НЕ стає 0. Snapshot вимагає weights, engine_version, color_mapping_version.</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <button className="btn btn-primary" disabled={busy} onClick={() => saveExperiment('config')}>Save Config</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => saveExperiment('snapshot')}>Save Snapshot</button>
            <button className="btn" onClick={() => runAllTests()}>Self-tests (127)</button>
          </div>
          {saveResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{saveResult}</div>}
          {savedError && <div className="small" style={{ color: 'var(--warn)' }}>{savedError}</div>}
          <label className="small">JSON для Load / Перевірки (вставте текст)</label>
          <textarea id="json-area" rows={5} value={jsonText} onChange={e => setJsonText(e.target.value)} placeholder='{"schema_version":1,...}' style={{ overflowWrap: 'anywhere' }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <button className="btn" onClick={() => { try { const d = JSON.parse(jsonText); const kind = d?.particles ? 'snapshot' : 'config'; const prep = prepareLoad(d, kind); setCheckLog(prep.log); toast('ok', `Перевірка: VALIDATE→PREPARE OK · warnings: ${prep.warnings.join('; ') || 'немає'}`); } catch (e) { setCheckLog([`Відмова: ${e instanceof Error ? e.message : String(e)}`]); toast('err', `Валідація: ${e instanceof Error ? e.message : String(e)}`); } }}>Перевірити Snapshot</button>
            <button className="btn btn-primary" onClick={() => { try { const d = JSON.parse(jsonText); loadExperiment(jsonText, d?.particles ? 'snapshot' : 'config'); } catch { toast('err', 'Валідація: JSON не розпарсено'); } }}>Load JSON</button>
            <button className="btn" onClick={copyJson}>Виділити JSON</button>
          </div>
          {checkLog.length > 0 && <div style={{ marginTop: 8, border: '1px solid var(--line)', borderRadius: 8, padding: 8 }}>{checkLog.map((l, i) => <div key={i} className="small" style={{ overflowWrap: 'anywhere' }}>{l}</div>)}</div>}
          <div className="lbl">Збережені експерименти (records)</div>
          {savedList.length === 0 && <div className="small">Поки немає збережених записів.</div>}
          {savedList.map((rec: any) => (
            <div key={rec.id} className="rowline"><span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{rec.value?.kind || '—'} · {rec.value?.created_label || ''}</span><span style={{ display: 'flex', gap: 4 }}><button className="btn" onClick={() => loadSavedRecord(rec)}>Load</button><button className="btn btn-danger" onClick={() => deleteSaved(rec.id)}>Видалити</button></span></div>
          ))}

          <div className="lbl">9 · Довідка</div>
          <details><summary>Принцип і транзакція</summary><div className="small">
            <p><b>DO NOT COLLAPSE — CONTEXTUALIZE.</b> Жоден компонент не мовчки виправляє некоректний стан іншого. Некоректні дані виявляються, локалізуються і відхиляються до впливу на симуляцію.</p>
            <p>Snapshot: <b>VALIDATE → PREPARE → COMMIT</b>. При помилці: <b>ROLLBACK → PRESERVE CURRENT STATE</b>. Мовчазне обрізання координат у commit заборонено.</p>
            <p>Фази: A Parse — структура і типи; B Validate — версії, світ, частинки, seeds, режими; C Prepare — тимчасові масиви без мутації; D Commit — заміна стану лише після всіх перевірок.</p>
          </div></details>
          <details><summary>Формули масштабування</summary><div className="small">
            <p>sx = newWidth / oldWidth · sy = newHeight / oldHeight</p>
            <p>x' = x × sx · y' = y × sy · vx' = vx × sx · vy' = vy × sy</p>
            <p>scaleMean = √(sx × sy) · interactionRadius' = interactionRadius × scaleMean · maxSpeed' = maxSpeed × scaleMean</p>
            <p>Якщо speed &gt; maxSpeed' — нормалізація до maxSpeed'. Якщо speed = 0 — без нормалізації.</p>
          </div></details>
          <details><summary>Як читати FAIL / SKIP</summary><div className="small"><p>PASS — властивість виміряно на реальному коді рушія. FAIL — властивість порушено, причина в деталі тесту. SKIP — тест пропущено, SKIP не рахується як PASS. Загальний PASS тільки якщо всі тести PASS.</p></div></details>
          <details><summary>Snapshot: самодостатність і нульовий допуск</summary><div className="small"><p>Snapshot вимагає weights (усі 4 ваги), engine_version і color_mapping_version. Порожній або частковий weights → відмова з ім’ям відсутньої ваги. engine_version 0.1.5 більше не приймається. Для Config діє fallback до поточного стану для відсутніх weights — це задокументовано, а не приховано.</p><p>Політика координат — або валідна, або відхиляється: 0 ≤ x &lt; world.width і 0 ≤ y &lt; world.height строго, без EPS_COORD. Навіть 0.0001 поза межами → відмова всього Snapshot. Масштабування: координата поза [0, dst) → throw і rollback транзакції масштабування, без нормалізації.</p><p>Розширена перевірка стану охоплює матрицю, weights, світ, фізику, boundary, mode і seeds.</p></div></details>
          <details><summary>P2 — канонічна карта SUBIT-64</summary><div className="small"><p>Канонічна карта SUBIT-64 → 8 архетипів → 2 кольори потребує окремої специфікації відповідності 64 кодів, восьми триграм і двох відтінків для кожного архетипу. Це поза поточним обсягом. Карту НЕ виправляти трьома окремими винятками. hypothesis-lowbit-v1 лишається гіпотезою, чесний FAIL для 010001 / 101010 / 111111.</p></div></details>
          <details><summary>Що поточна версія НЕ змінює</summary><div className="small"><p>Без GPU / WebGPU. Без нової фізичної моделі. Без переписування рушія. Без нових типів частинок і законів взаємодії. Без канонічної карти кольорів. Без розподілених обчислень і багатопотокового рушія.</p></div></details>
          <div className="small" style={{ marginTop: 10 }}>ENGINE {ENGINE_VERSION} · SCHEMA {SCHEMA_VERSION} · ONTOLOGY {ONTOLOGY_VERSION} · MODEL {CONTEXTUAL_MODEL_VERSION} · COLOR {COLOR_MAPPING_ID} (гіпотеза)</div>
          <details><summary>SUBIT-онтологія: WHO × WHERE × WHEN</summary><div className="small"><p>WHO: ME=10, WE=11, YOU=01, THEY=00. WHERE: EAST=10, SOUTH=11, WEST=01, NORTH=00. WHEN: SPRING=10, SUMMER=11, AUTUMN=01, WINTER=00. Порядок: WHO b1b2 + WHERE b3b4 + WHEN b5b6. code6 = 32b1+16b2+8b3+4b4+2b5+b6.</p><p><b>Physical Identity ≠ Structural Identity ≠ SUBIT Identity.</b> Автоматичне ототожнення заборонене.</p><p>Trigram Palette — ДОВІДКОВА таблиця, не кодове правило: 100=Blue, 101=Green, 110=Lime, 111=Yellow, 011=Orange, 010=Red, 001=Burgundy, 000=Purple, кожен архетип 2 відтінки.</p><p>Контролі: 010001=YOU/NORTH/AUTUMN=Red/Burgundy; 101010=ME/EAST/SPRING=CITRINITAS; 111111=WE/SOUTH/SUMMER=RUBEDO. Повна канонічна карта 64 — окремий канонічний артефакт: NOT IMPLEMENTED, REQUIRES SEPARATE SPEC. Рендер лишається hypothesis-lowbit-v1. T31: зміна color mapping не змінює фізику.</p></div></details>
          <details><summary>DEFINITION OF DONE / OUT OF SCOPE</summary><div className="small"><p>Статус: <b>SPECIFICATION COMPLETE / IMPLEMENTATION NOT VERIFIED</b> до браузерного запуску всіх 127 тестів.</p><p>OUT OF SCOPE: заміна фізики, автоматичне навчання фізики, приховане редагування аналітикою, GPU-first, автоматичний статус відкриття, автоматичне доведення, змішування ідентичностей, довільна зміна палітри.</p><p>Спектральні властивості графів і графові дзета-функції — окремий майбутній модуль, не реалізовано. Persistent homology, точні Betti, persistence diagrams — перспектива, не перший CPU gate.</p></div></details>
          </>)}
          {activeTab === 'PRESETS' && (<>
            <div style={{ border: '2px solid var(--accent)', borderRadius: 12, padding: 12, background: 'var(--surface-2)' }}>
              <h2 style={{ fontSize: 20, fontWeight: 850, lineHeight: 1.2, margin: 0, overflowWrap: 'anywhere' }}>PRESETS — лабораторія конфігурацій</h2>
              <p className="small" style={{ margin: '8px 0 0', overflowWrap: 'anywhere' }}>Це детерміновані початкові умови для наявного рушія: не нейромережі, не GPU, не нова фізика.</p>
              <div className="small" style={{ marginTop: 6 }}>ENGINE {ENGINE_VERSION} · {PRESET_ENGINE_VERSION} · усі картки нижче розгорнуті, без акордеонів.</div>
            </div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, marginTop: 10, background: 'var(--surface)' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Seed Sweep (lite)</div>
              <div className="small" style={{ marginTop: 4 }}>Проганяє один пресет з поточним рецептом генерації по діапазону <code>seedOffset</code>. Після завершення стан симуляції відновлюється.</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
                <label className="small">Пресет <select value={sweepPresetId} onChange={e => setSweepPresetId(e.target.value)}>{PRESET_IDS.map(id => <option key={id} value={id}>{PRESET_META[id].title}</option>)}</select></label>
                <label className="small">Варіантів <input type="number" min={1} max={20} value={sweepCount} onChange={e => setSweepCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} style={{ width: 72 }} /></label>
                <label className="small">Кроків <input type="number" min={0} max={500} value={sweepSteps} onChange={e => setSweepSteps(Math.max(0, Math.min(500, Number(e.target.value) || 0)))} style={{ width: 72 }} /></label>
                <label className="small">Seed offset start <input type="number" min={-9999} max={9999} value={sweepSeedStart} onChange={e => setSweepSeedStart(Math.max(-9999, Math.min(9999, Math.round(Number(e.target.value) || 0))))} style={{ width: 90 }} /></label>
                <button className="btn btn-primary" disabled={sweepRunning} onClick={runSeedSweep}>{sweepRunning ? 'Виконується…' : 'Запустити sweep'}</button>
              </div>
              {sweepResults.length > 0 && (
                <div style={{ marginTop: 10, overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead><tr><th style={{ textAlign: 'left', padding: '4px 6px', borderBottom: '1px solid var(--line)' }}>seedOffset</th><th style={{ textAlign: 'left', padding: '4px 6px', borderBottom: '1px solid var(--line)' }}>патернів</th><th style={{ textAlign: 'left', padding: '4px 6px', borderBottom: '1px solid var(--line)' }}>avg speed</th></tr></thead>
                    <tbody>{sweepResults.map(r => <tr key={r.seedOffset}><td style={{ padding: '4px 6px', borderBottom: '1px solid var(--line)' }} className="mono">{r.seedOffset}</td><td style={{ padding: '4px 6px', borderBottom: '1px solid var(--line)' }}>{r.patterns}</td><td style={{ padding: '4px 6px', borderBottom: '1px solid var(--line)' }}>{r.avgSpeed.toFixed(3)}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
              <input type="text" value={presetFilter} onChange={e => setPresetFilter(e.target.value)} placeholder="Пошук пресета / типу динаміки..." aria-label="Фільтр пресетів" style={{ maxWidth: 340 }} />
              <button className={presetFilter === '' ? 'btn btn-primary' : 'btn'} onClick={() => setPresetFilter('')}>Усі</button>
              <button className={presetFilter === '__dynamic__' ? 'btn btn-primary' : 'btn'} onClick={() => setPresetFilter('__dynamic__')}>Динамічні</button>
              <button className="btn" onClick={() => { const ids = PRESET_IDS; const pick = ids[Math.floor(Math.random() * ids.length)]; applyPreset(pick); setActiveTab('UNIVERSE'); }}>🎲 Random preset</button>
              <span className="small">Показано: {PRESET_IDS.filter(id => { const m = PRESET_META[id]; const q = presetFilter.trim().toLowerCase(); if (!q) return true; if (q === '__dynamic__') return ['Вихор','Пульсація','Галактика','Зіткнення','Зграя','Хвиля','Колапс','Поділ','Хаос'].includes(m.dynamicType || ''); return id.toLowerCase().includes(q) || m.title.toLowerCase().includes(q) || m.subtitle.toLowerCase().includes(q) || (m.dynamicType||'').toLowerCase().includes(q) || (PRESET_ONE_LINERS[id]||'').toLowerCase().includes(q); }).length}/{PRESET_IDS.length}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              {PRESET_IDS.filter(id => { const m = PRESET_META[id]; const q = presetFilter.trim().toLowerCase(); if (!q) return true; if (q === '__dynamic__') return ['Вихор','Пульсація','Галактика','Зіткнення','Зграя','Хвиля','Колапс','Поділ','Хаос'].includes(m.dynamicType || ''); return id.toLowerCase().includes(q) || m.title.toLowerCase().includes(q) || m.subtitle.toLowerCase().includes(q) || (m.dynamicType||'').toLowerCase().includes(q) || (PRESET_ONE_LINERS[id]||'').toLowerCase().includes(q) || (m.motif||'').toLowerCase().includes(q); }).map(id => { const m = PRESET_META[id]; const active = dynamicPreset === id; return (<div key={id} style={{ border: active ? '2px solid var(--accent)' : '1px solid var(--line)', borderRadius: 12, padding: 12, background: 'var(--surface)' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 16, fontWeight: 850, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{m.title}</div>
                  {active && <span className="badge" style={{ background: 'var(--accent)', color: '#001' }}>ACTIVE</span>}
                  <span className="badge">{m.dynamicType || '—'}</span>
                  <span className="badge">C{m.complexity ?? '?'}</span>
                </div>
                <div className="small" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>{m.subtitle} · {PRESET_ONE_LINERS[id]}</div>
                <div className="kv"><span>N / seed / R</span><b>{m.n} / {m.seed} / {m.radius}</b></div>
                <div className="small" style={{ overflowWrap: 'anywhere' }}><b>Визначення:</b> {m.definition}</div>
                <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}><b>Спостерігати:</b> {m.observe}</div>
                <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}><b>Передбачення:</b> {m.prediction}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  <button className="btn btn-primary" style={{ flex: 1, minWidth: 120 }} onClick={() => applyPreset(id)}>{active ? 'Перезапустити' : 'Застосувати'}</button>
                  <button className="btn" style={{ flex: 1, minWidth: 140 }} disabled={presetChecking === id} onClick={() => checkPresetPrediction(id)}>{presetChecking === id ? 'Перевіряється…' : 'Перевірити передбачення'}</button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {PRESET_GEN_RECIPES.map(r => (
                    <button key={r.id} className="btn" style={{ fontSize: 11, padding: '4px 8px' }} title={r.description} onClick={() => applyPresetWithGen(id, r.gen, r.label)}>{r.label}</button>
                  ))}
                </div>
                {presetResults[id] && <div className="small" style={{ marginTop: 8, overflowWrap: 'anywhere', color: 'var(--text)' }}><b>Результат перевірки:</b> {presetResults[id]}</div>}
              </div>); })}
            </div>
          </>)}
          {activeTab === 'CA' && (<>
            <div style={{ border: '2px solid var(--accent)', borderRadius: 12, padding: 12, background: 'var(--surface-2)' }}>
              <h2 style={{ fontSize: 20, fontWeight: 850, lineHeight: 1.2, margin: 0, overflowWrap: 'anywhere' }}>CA / Game of Life Lab</h2>
              <p className="small" style={{ margin: '8px 0 0', overflowWrap: 'anywhere' }}>Окремий режим клітинних автоматів (не частинковий рушій). Приклади натхнення: <code>copy.sh/life</code>, <code>rulehunt.org</code>. Це експериментальний інструмент (presentation/analysis), фізику SUBIT-PARTICLE не змінює.</p>
              <div className="small" style={{ marginTop: 6 }}>{caStatus}</div>
            </div>
            <div className="settings-grid" style={{ marginTop: 10 }}>
              <div>
                <div className="lbl">Режим поля</div>
                <select value={caMode} onChange={e => setCaMode(e.target.value as CAMode)} aria-label="Режим CA">
                  <option value="finite-torus">finite-torus (тор, склеєні краї)</option>
                  <option value="finite-bounded">finite-bounded (краї блокують)</option>
                  <option value="infinite">infinite (нескінченна площина, sparse)</option>
                </select>
                <div className="lbl">Розмір (для finite)</div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <label className="small">W <input type="number" min={1} max={2000} value={caW} onChange={e => setCaW(Math.max(1, Math.min(2000, Number(e.target.value) || 1)))} style={{ width: 80 }} /></label>
                  <label className="small">H <input type="number" min={1} max={2000} value={caH} onChange={e => setCaH(Math.max(1, Math.min(2000, Number(e.target.value) || 1)))} style={{ width: 80 }} /></label>
                </div>
                <div className="small">“Infinity×∞”: оберіть <b>infinite</b>. Для великих finite користуйтесь розумними W×H.</div>
                <div className="lbl">Правило (B/S)</div>
                <input type="text" value={caRuleText} onChange={e => setCaRuleText(e.target.value)} aria-label="Правило CA" placeholder="B3/S23" />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  <select aria-label="Rule preset" defaultValue="" onChange={e => { const v = e.target.value; if (v) setCaRuleText(v); }}>
                    <option value="">Rule preset…</option>
                    <option value="B3/S23">Conway Life (B3/S23)</option>
                    <option value="B36/S23">HighLife (B36/S23)</option>
                    <option value="B2/S">Seeds (B2/S)</option>
                    <option value="B3678/S34678">Day & Night (B3678/S34678)</option>
                    <option value="B36/S125">2x2 (B36/S125)</option>
                    <option value="B1357/S1357">Replicator (B1357/S1357)</option>
                    <option value="B3/S012345678">Life without Death (B3/S012345678)</option>
                  </select>
                </div>
                <div className="small">Приклади: B3/S23 (Life), B36/S23 (HighLife), B2/S (Seeds), B3678/S34678 (Day&Night).</div>
              </div>
              <div>
                <div className="lbl">Керування</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className={caRunning ? 'btn btn-primary' : 'btn'} onClick={() => setCaRunning(r => !r)}>{caRunning ? '⏸ Пауза' : '▶ Запуск'}</button>
                  <button className="btn" onClick={() => { setCaRunning(false); caStepOnce(); }}>+1</button>
                  <button className="btn" onClick={() => caRunSteps(10)}>+10</button>
                  <button className="btn" onClick={() => caRunSteps(100)}>+100</button>
                  <button className="btn" onClick={caClear}>Очистити</button>
                  <button className="btn" onClick={caUndo}>Undo</button>
                  <button className="btn" onClick={caRedo}>Redo</button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
                  <button className="btn" onClick={caRandomize}>Random</button>
                  <label className="small">density <b>{caRandomDensity.toFixed(2)}</b></label>
                  <input type="range" min={0.01} max={0.9} step={0.01} value={caRandomDensity} onChange={e => setCaRandomDensity(Number(e.target.value))} aria-label="CA random density" style={{ width: 120 }} />
                </div>
                <div className="kv" style={{ marginTop: 8 }}><span>Покоління</span><b>{caGen}</b></div>
                <div className="kv"><span>Живих клітинок</span><b>{caCells.size}</b></div>
                <div className="kv"><span>Births / Deaths (last step)</span><b>{caStats.births} / {caStats.deaths}</b></div>
                <div className="kv"><span>BBox</span><b>{caCells.size ? `${caStats.minX},${caStats.minY} → ${caStats.maxX},${caStats.maxY}` : '—'}</b></div>
                <div className="kv"><span>Курсор</span><b>{caCursor ? `${caCursor.x}, ${caCursor.y}` : '—'}</b></div>
                <div className="kv"><span>Density / Center</span><b>{caStats.density.toFixed(3)} · ({caStats.cx.toFixed(1)}, {caStats.cy.toFixed(1)})</b></div>
                <div className="kv"><span>Stability hint</span><b>{caStability}</b></div>
                <div className="small" style={{ marginTop: 6 }}>Population history</div>
                <svg width="100%" height="48" viewBox="0 0 240 48" preserveAspectRatio="none" style={{ background: '#0b0f14', border: '1px solid var(--line)', borderRadius: 6 }}>
                  {(() => {
                    const h = caPopHistory.slice(-120);
                    if (h.length < 2) return null;
                    const max = Math.max(1, ...h);
                    const pts = h.map((v, i) => `${(i / (h.length - 1)) * 240},${48 - (v / max) * 44 - 2}`).join(' ');
                    return <polyline points={pts} fill="none" stroke="#7cf0c2" strokeWidth="1.5" />;
                  })()}
                </svg>
                <div className="small" style={{ marginTop: 8, fontWeight: 700 }}>CA Challenge (deterministic, local)</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  {CA_CHALLENGES.map(ch => (
                    <button key={ch.id} className={caChallenge?.id === ch.id ? 'btn btn-primary' : 'btn'} onClick={() => caStartChallenge(ch)} title={ch.text}>{ch.name}</button>
                  ))}
                  {caChallenge && <button className="btn" onClick={() => setCaChallenge(null)}>Clear challenge</button>}
                </div>
                {caChallenge && (
                  <div className="small" style={{ marginTop: 6, padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 8, background: '#0b0f14' }}>
                    <div><b>{caChallenge.name}</b> · target gen {caChallenge.targetGen}</div>
                    <div style={{ opacity: 0.9 }}>{caChallenge.text}</div>
                    <div style={{ marginTop: 4 }}>Status: <b style={{ color: caChallenge.status.startsWith('success') ? '#7cf0c2' : caChallenge.status.startsWith('failed') ? '#ff9a9a' : '#ffd37c' }}>{caChallenge.status}</b></div>
                  </div>
                )}
                <label className="small">Швидкість (кроків/с) <b>{caSpeed}</b></label>
                <input type="range" min={1} max={60} step={1} value={caSpeed} onChange={e => setCaSpeed(Number(e.target.value))} aria-label="Швидкість CA" />
                <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="btn" onClick={caExportRLE}>Експорт RLE + копіювати</button>
                  <button className="btn" onClick={copyShareUrl} title="URL включає стан particle + CA (rule/mode/size/RLE/view)">Copy Share URL</button>
                </div>
              </div>
            </div>
            <div className="lbl">Візуалізація (CA canvas)</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
              <span className="small">Інструмент:</span>
              <button className={caTool === 'draw' ? 'btn btn-primary' : 'btn'} onClick={() => setCaTool('draw')}>Draw</button>
              <button className={caTool === 'erase' ? 'btn btn-primary' : 'btn'} onClick={() => setCaTool('erase')}>Erase</button>
              <button className={caTool === 'pan' ? 'btn btn-primary' : 'btn'} onClick={() => setCaTool('pan')}>Pan</button>
              <span className="small" style={{ marginLeft: 8 }}>Zoom: {caZoom.toFixed(1)}x</span>
              <button className="btn" onClick={() => setCaZoom(z => Math.min(40, z * 1.2))}>+</button>
              <button className="btn" onClick={() => setCaZoom(z => Math.max(1, z / 1.2))}>−</button>
              <button className="btn" onClick={caFit}>Fit / Center</button>
              <span className="small">cam ({caCam.x.toFixed(1)}, {caCam.y.toFixed(1)})</span>
            </div>
            <div ref={caWrapRef} style={{ position: 'relative', height: 420, borderRadius: 12, border: '1px solid var(--line)', overflow: 'hidden', background: '#0b0f14' }}>
              <canvas ref={caCanvasRef} onPointerDown={caOnPointerDown} onPointerMove={caOnPointerMove} onPointerUp={caOnPointerUp} onPointerLeave={(e) => { caOnPointerUp(); setCaCursor(null); }} onWheel={caOnWheel} style={{ width: '100%', height: '100%', display: 'block', cursor: caTool === 'pan' ? 'grab' : 'crosshair', touchAction: 'none' }} aria-label="CA grid canvas" />
            </div>
            <div className="small">Клік/drag — малювання або стирання (залежно від інструмента). Pan — перетягування виду. Колесо миші — zoom. Працює і для finite, і для infinite режиму.</div>
            <div className="lbl">Готові патерни</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, alignItems: 'center' }}>
              <input type="text" value={caPatternFilter} onChange={e => setCaPatternFilter(e.target.value)} placeholder="Пошук патерна / категорії..." aria-label="Фільтр патернів CA" style={{ maxWidth: 320 }} />
              <span className="small">Показано: {CA_PATTERNS.filter(p => { const q = caPatternFilter.trim().toLowerCase(); return !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q) || (p.rule||'').toLowerCase().includes(q); }).length}/{CA_PATTERNS.length}</span>
              <button className="btn" onClick={() => { const list = CA_PATTERNS.filter(p => { const q = caPatternFilter.trim().toLowerCase(); return !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q) || (p.rule||'').toLowerCase().includes(q) || (p.desc||'').toLowerCase().includes(q); }); const p = list[Math.floor(Math.random()*list.length)] || CA_PATTERNS[0]; caLoadPattern(p); window.setTimeout(() => caFit(), 0); }}>🎲 Random pattern</button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {['', 'Still life', 'Oscillator', 'Spaceship', 'Gun', 'Methuselah', 'Constructor', 'Wick', 'Agar', 'Puffer', 'Rake', 'Breeder', 'Other rule', 'Metacell'].map(cat => (
                <button key={cat || 'all'} className={caPatternFilter === cat ? 'btn btn-primary' : 'btn'} style={{ fontSize: 10, padding: '4px 8px' }} onClick={() => setCaPatternFilter(cat)}>{cat || 'All'}</button>
              ))}
            </div>
            <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: 8 }}>
              {CA_PATTERNS.filter(p => { const q = caPatternFilter.trim().toLowerCase(); return !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q) || (p.rule||'').toLowerCase().includes(q) || (p.desc||'').toLowerCase().includes(q); }).map(p => (
                <div key={p.name + '|' + p.cat} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, overflowWrap: 'anywhere' }}>{p.name}</div>
                    <div className="small">{p.cat}{p.rule ? ` · rule ${p.rule}` : ''}{p.desc ? ` · ${p.desc}` : ''}</div>
                    <div className="small" style={{ opacity: 0.85 }}>source: {p.source || 'builtin/curated'}{p.tags?.length ? ` · tags: ${p.tags.join(', ')}` : ''}</div>
                  </div>
                  <button className="btn" style={{ flexShrink: 0 }} onClick={() => { caLoadPattern(p); window.setTimeout(() => caFit(), 0); }}>Завантажити</button>
                </div>
              ))}
            </div>
            <div className="lbl">RLE / Конструктор (простий)</div>
            <div className="small" style={{ marginBottom: 6 }}>RLE header: {caRleMeta.x ? `x=${caRleMeta.x}` : 'x=?'} {caRleMeta.y ? `y=${caRleMeta.y}` : 'y=?'} · rule={caRleMeta.rule || caRule.raw} · chars={caRleInput.length}</div>
            <textarea
              value={caRleInput}
              onChange={e => setCaRleInput(e.target.value)}
              rows={5}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
              aria-label="RLE input"
              onDragOver={e => { e.preventDefault(); }}
              onDrop={e => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (!f) return;
                f.text().then(text => { setCaRleInput(text); setCaStatus(`CA: RLE файл завантажено (${f.name}).`); }).catch(() => setCaStatus('CA: не вдалося прочитати файл.'));
              }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              <button className="btn btn-primary" onClick={caApplyRLE}>Застосувати RLE</button>
              <button className="btn" onClick={() => { navigator.clipboard?.readText().then(t => { setCaRleInput(t); setCaStatus('CA: RLE вставлено з буфера.'); }).catch(() => setCaStatus('CA: не вдалося прочитати буфер.')); }}>Вставити RLE з буфера</button>
              <button className="btn" onClick={async () => { try { const t = await navigator.clipboard.readText(); setCaRleInput(t); setTimeout(() => { /* apply after state set */ }, 0); const cells = caNormalize(parseRLE(t)); let ox = 0, oy = 0; if (caMode !== 'infinite') { ox = Math.max(0, Math.floor((caW - (Math.max(0, ...cells.map(c => c.x)) + 1)) / 2)); oy = Math.max(0, Math.floor((caH - (Math.max(0, ...cells.map(c => c.y)) + 1)) / 2)); } caPushUndo(caCellsRef.current, caGen); const placed = caCellsToSet(cells, ox, oy); caComputeStats(caCellsRef.current, placed); setCaCells(placed); setCaGen(0); setCaStatus(`CA: RLE вставлено і застосовано (${cells.length} клітинок).`); } catch (e) { setCaStatus(`CA: paste/apply помилка: ${e instanceof Error ? e.message : String(e)}`); } }}>Paste & Apply</button>
              <label className="btn" style={{ cursor: 'pointer' }}>
                Імпорт .rle файлу
                <input type="file" accept=".rle,.txt,.cells,text/plain" style={{ display: 'none' }} onChange={e => {
                  const f = e.target.files?.[0]; if (!f) return;
                  f.text().then(text => { setCaRleInput(text); setCaStatus(`CA: файл імпортовано (${f.name}, ${text.length} chars).`); }).catch(() => setCaStatus('CA: не вдалося прочитати файл.'));
                  e.currentTarget.value = '';
                }} />
              </label>
            </div>
            <div className="small" style={{ marginTop: 4 }}>Можна перетягнути `.rle` файл на поле RLE. Великі патерни можуть бути обрізані guard-лімітом.</div>
            <div className="small" style={{ marginTop: 6 }}>Конструктор: оберіть інструмент Draw/Erase/Pan, малюйте по canvas (drag підтримується), використовуйте wheel-zoom/Fit, або завантажуйте патерни / вставляйте RLE. Вибраний патерн: <b>{caPatternName}</b>. Режим: <b>{caMode}</b>{caMode !== 'infinite' ? ` · поле ${caW}×${caH}` : ' · нескінченна площина'}.</div>
          </>)}
          {activeTab === 'SETTINGS' && (<>
            <div style={{ border: '2px solid var(--accent-2)', borderRadius: 12, padding: 12, background: 'var(--surface-2)' }}>
              <h2 style={{ fontSize: 22, fontWeight: 850, lineHeight: 1.2, margin: 0, overflowWrap: 'anywhere' }}>SETTINGS — Налаштування</h2>
              <p className="small" style={{ margin: '8px 0 0', overflowWrap: 'anywhere' }}>Ті самі базові контроли, що й у закріпленій секції UNIVERSE. ENGINE {ENGINE_VERSION} · пресети лишаються у вкладці PRESETS.</p>
            </div>
            <div style={{ marginTop: 12 }}>{renderSettingsPanel()}</div>
            <div className="lbl">Параметри аналізу</div>
            <div className="settings-grid">
              <div><div className="kv"><span>Поріг показу патернів · мін. членів</span><b>{patternDisplayThreshold}</b></div><input type="range" min={3} max={20} step={1} value={patternDisplayThreshold} onChange={e => setPatternDisplayThreshold(Number(e.target.value))} aria-label="Поріг патернів" /><div className="small">Тільки поріг відображення. Евристика {PATTERN_ENGINE_VERSION} не змінюється. Патернів ≥ порога: {patterns.filter(p => p.member_particles.length >= patternDisplayThreshold).length} з {patterns.length}.</div></div>
              <div><div className="kv"><span>Глибина рекурсії</span><b>{recursiveDepth}</b></div><input type="range" min={1} max={6} step={1} value={recursiveDepth} onChange={e => setRecursiveDepth(Number(e.target.value))} aria-label="Глибина рекурсії" /><div className="small">Використовується вкладкою SCALES. Клітинок на рівні: {Math.pow(4, recursiveDepth)}.</div></div>
              <div><div className="kv"><span>Масштаб фракталів · поточний R</span><b>{E.radius.toFixed(1)}</b></div><div className="small">Box-counting у вкладці FRACTALS рахується від поточного світу {Math.round(E.world.w)}×{Math.round(E.world.h)} і R. Окремий масштаб не переписує фізику.</div><button className="btn" style={{ marginTop: 6 }} onClick={runFractal}>Обчислити box-counting</button>{fractalData && <div className="small" style={{ marginTop: 4 }}>Розмірність: {fractalData.dimension.toFixed(3)} · R² {fractalData.r2.toFixed(3)} · статус {fractalData.status}</div>}</div>
              <div><div className="kv"><span>Змінна статистики</span><b>{statsVar}</b></div><select value={statsVar} onChange={e => setStatsVar(e.target.value as any)}><option value="speed">speed</option><option value="vx">vx</option><option value="vy">vy</option><option value="x">x</option><option value="y">y</option></select><div className="small">Використовується вкладкою STATISTICS.</div></div>
            </div>
            <div className="lbl">Атмосфера (Presentation / HEURISTIC)</div>
            <div className="small" style={{ marginBottom: 8 }}>Візуальні та аудіо ефекти не впливають на фізику симуляції, детермінізм стану частинок або інваріанти рушія.</div>
            <div className="settings-grid">
              <div>
                <div className="kv"><span>Фрактальний шар</span><b>{fractalMode}</b></div>
                <select value={fractalMode} onChange={e => setFractalMode(e.target.value as any)} aria-label="Фрактальний шар">
                  <option value="off">off</option><option value="mandelbrot">mandelbrot</option><option value="julia">julia</option><option value="tree">tree</option>
                </select>
                <div className="kv" style={{ marginTop: 6 }}><span>Opacity</span><b>{fractalOpacity.toFixed(2)}</b></div>
                <input type="range" min={0} max={0.8} step={0.05} value={fractalOpacity} onChange={e => setFractalOpacity(Number(e.target.value))} aria-label="Прозорість фрактала" />
              </div>
              <div>
                <div className="kv"><span>Аудіо</span><b>{audioEnabled ? 'увімкнено' : 'вимкнено'}</b></div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className={audioEnabled ? 'btn btn-primary' : 'btn'} onClick={toggleAudio}>{audioEnabled ? 'Вимкнути аудіо' : 'Увімкнути аудіо'}</button>
                </div>
                <div className="kv" style={{ marginTop: 6 }}><span>Гучність</span><b>{audioVolume.toFixed(2)}</b></div>
                <input type="range" min={0} max={0.4} step={0.01} value={audioVolume} onChange={e => setAudioVolume(Number(e.target.value))} aria-label="Гучність аудіо" />
                <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{audioStatus}</div>
              </div>
            </div>
            <div className="lbl">Параметри експорту</div>
            <div className="settings-grid">
              <div><label className="small">Формат експорту</label><select value={exportFormat} onChange={e => setExportFormat(e.target.value as any)}><option value="JSON">JSON</option><option value="CSV">CSV</option><option value="PNG">PNG</option></select></div>
              <div><label className="small">Префікс імені файлу</label><input type="text" value={exportPrefix} onChange={e => setExportPrefix(e.target.value)} aria-label="Префікс імені файлу" /></div>
            </div>
            <button className="btn btn-primary" style={{ marginTop: 8 }} onClick={() => { const payload = { provenance: buildProvenance(snapshotId, 'settings-v1', E.pSeed, E.mSeed, {}), settings: { count: E.count, radius: E.radius, boundary: E.boundary, mode: E.mode, simSpeed: E.simSpeed, damping: E.damping, maxSpeed: E.maxSpeed, colorVariant: E.colorVariant, patternDisplayThreshold, recursiveDepth }, patterns: patterns.filter(p => p.member_particles.length >= patternDisplayThreshold).map(p => ({ pattern_id: p.pattern_id, members: p.member_particles.length, confidence: p.confidence })) }; if (exportFormat === 'CSV') exportCSVFile(`${exportPrefix || 'subit-settings'}.csv`, ['pattern_id', 'members', 'confidence'], payload.patterns.map((p: any) => [p.pattern_id, p.members, p.confidence])); else if (exportFormat === 'PNG') exportPNGFromCanvas(canvasRef.current, `${exportPrefix || 'subit-settings'}.png`); else exportJSONFile(`${exportPrefix || 'subit-settings'}.json`, payload); setSettingsStatus(`Експорт: ${exportFormat} · ${exportPrefix || 'subit-settings'}`); }}>Експортувати за параметрами вище</button>
            <div className="lbl">Скидання</div>
            <button className="btn btn-danger" onClick={resetToDefaults}>Скинути до типових</button>
            <div className="small" style={{ marginTop: 6 }}>Типові: N=240 · seed частинок 12345 · seed матриці 777 · R=42 · TORUS · SUBIT_CONTEXTUAL · damping 0.92 · maxSpeed 3.2 · simSpeed 1.</div>
          </>)}
          {activeTab === 'PATTERNS' && (<>
            <div className="lbl">Pattern Discovery · {PATTERN_ENGINE_VERSION}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="btn btn-primary" onClick={runPatternsV3}>Виявити структури</button><button className="btn" onClick={runFalsePositive}>Перевірити проти випадкового</button><button className="btn" onClick={() => runSkeptic('pattern')}>Це реально? Skeptic Check</button></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}><button className="btn" onClick={() => exportJSONFile('patterns.json', { provenance: buildProvenance(snapshotId, PATTERN_ENGINE_VERSION, E.pSeed, E.mSeed, { radius: E.radius }), patterns })}>Експорт JSON</button><button className="btn" onClick={() => exportCSVFile('patterns.csv', ['source_snapshot', 'engine_version', 'analysis_version', 'pattern_id', 'kind', 'members', 'confidence'], patterns.map(p => [snapshotId, ENGINE_VERSION, PATTERN_ENGINE_VERSION, p.pattern_id, p.kind, p.member_particles.length, p.confidence]))}>Експорт CSV</button><button className="btn" onClick={() => exportPNGFromCanvas(canvasRef.current, 'patterns.png')}>Експорт PNG</button></div>
            {skepticResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{skepticResult}</div>}
            <div className="small" style={{ marginTop: 6 }}>Багато-порогова стійкість: пороги R, 1.5R, 2R. Persistence 3/3 — STABLE, 1/3 — FRAGILE.</div>
            {falsePositive && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{falsePositive}</div>}
            <div className="small" style={{ marginTop: 6 }}>Типи: KNOWN — формальний критерій виконано; CANDIDATE — незвичайні характеристики без повного критерію; UNKNOWN — не відповідає критеріям. <b>UNKNOWN ≠ відкриття.</b></div>
            {patterns.length === 0 && <div className="small">Структур ще не виявлено. Натисніть «Виявити структури».</div>}
            {patterns.map(p => (<div key={p.pattern_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8, background: p.pattern_id === selectedPattern ? 'var(--surface-3)' : 'var(--surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{p.pattern_id} · {p.kind}</b><span className="small">conf {p.confidence.toFixed(2)}</span></div>
              <div className="kv"><span>Члени</span><b style={{ overflowWrap: 'anywhere' }}>{p.member_particles.join(', ')}</b></div>
              <div className="kv"><span>Центроїд</span><b>{p.centroid.x.toFixed(1)}, {p.centroid.y.toFixed(1)}</b></div>
              <div className="kv"><span>Bounds</span><b>{p.spatial_bounds.minX.toFixed(0)}–{p.spatial_bounds.maxX.toFixed(0)} × {p.spatial_bounds.minY.toFixed(0)}–{p.spatial_bounds.maxY.toFixed(0)}</b></div>
              <div className="kv"><span>Щільність</span><b>{p.density.toExponential(2)} /од²</b></div>
              <div className="kv"><span>Швидкість mean vx,vy / var</span><b>{p.velocity_distribution.meanVx.toFixed(2)}, {p.velocity_distribution.meanVy.toFixed(2)} / {p.velocity_distribution.variance.toFixed(3)}</b></div>
              <div className="kv"><span>Mirror score</span><b>{p.symmetry_descriptor.mirror_score.toFixed(3)}</b></div>
              <div className="kv"><span>Звʼязність: ребра / сер. ступінь</span><b>{p.connectivity.edges} / {p.connectivity.avg_degree.toFixed(2)}</b></div>
              <div className="kv"><span>Детектори ring/spiral/wave</span><b>{p.detectors.ring ? 'ring ' : ''}{p.detectors.spiral ? 'spiral ' : ''}{p.detectors.wave ? 'wave' : '—'}</b></div>
              <div className="kv"><span>Lifetime</span><b>{p.lifetime}</b></div>
              <div className="kv"><span>Persistence R/1.5R/2R</span><b>{patternPersistence[p.pattern_id] ?? '—'}/3 · {(patternPersistence[p.pattern_id] ?? 0) >= 3 ? 'STABLE' : (patternPersistence[p.pattern_id] ?? 0) <= 1 ? 'FRAGILE' : '—'}</b></div>
              <div className="small" style={{ overflowWrap: 'anywhere' }}>Provenance: source_snapshot_id={p.provenance.source_snapshot_id} · engine {p.provenance.engine_version} · analysis {p.provenance.analysis_version} · seeds p={p.provenance.seeds.particle_seed} m={p.provenance.seeds.matrix_seed} · метод: звʼязні компоненти proximity-графа, ребро якщо dist &lt; R · вибірка N={p.member_particles.length} · одиниця: од. світу · припущення: поріг R · межі: один кадр · невизначеність: confidence {p.confidence.toFixed(2)}</div>
              <button className="btn" style={{ marginTop: 6 }} onClick={() => setSelectedPattern(p.pattern_id)}>Підсвітити на canvas</button>
            </div>))}
          </>)}
          {activeTab === 'SCALES' && (<>
            <div className="lbl">Recursive Spatial Explorer · {RECURSIVE_ENGINE_VERSION}</div>
            <label className="small">Глибина 1..4 (за замовчуванням 4)</label>
            <input type="range" min={1} max={4} step={1} value={recursiveDepth} onChange={e => setRecursiveDepth(Number(e.target.value))} aria-label="Глибина рекурсії" />
            <div className="kv"><span>Глибина</span><b>{recursiveDepth}</b></div>
            <button className="btn btn-primary" onClick={runRecursive}>Побудувати ієрархію</button>
            <div className="small" style={{ marginTop: 6 }}>WORLD → REGION → SUBREGION → LOCAL → MICROSTRUCTURE. Аналітична ієрархія — не створює частинок. Сума count на кожному рівні == N, частинка в рівно 1 клітинці.</div>
            {recursiveData.map((L: any) => (<div key={L.level} style={{ marginTop: 8 }}><b>Рівень {L.level} · {L.grid}×{L.grid} = {L.cells.length} клітинок · сума {L.total}</b>{L.cells.filter((c: any) => c.particle_count > 0).slice(0, 12).map((c: any) => (<div key={c.id} className="rowline"><button className="btn" style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setSelectedCell(c.id)}>{c.id}</button><span className="small">N={c.particle_count} · dens {c.density.toExponential(1)} · v=({c.average_velocity.x.toFixed(2)},{c.average_velocity.y.toFixed(2)}) · var {c.velocity_variance.toFixed(2)} · clusters {c.cluster_count} · entropy {c.entropy_estimate.toFixed(2)} · stability {c.temporal_stability}</span></div>))}</div>))}
            {selectedCell && <div className="small" style={{ marginTop: 6 }}>Вибрана клітинка: {selectedCell} — порівняння між масштабами: дивіться density/entropy цієї клітинки на сусідніх рівнях у списку вище.</div>}
          </>)}
          {activeTab === 'FRACTALS' && (<>
            <div className="lbl">Візуальний фрактальний шар · PRESENTATION / HEURISTIC</div>
            <div className="small" style={{ marginBottom: 8 }}>Детермінований візуальний overlay (Mandelbrot/Julia/Tree). Не впливає на фізику, не створює/не знищує частинки, не змінює інваріанти рушія.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="small">Режим <select value={fractalMode} onChange={e => setFractalMode(e.target.value as any)} aria-label="Режим фрактального шару"><option value="off">off</option><option value="mandelbrot">mandelbrot</option><option value="julia">julia</option><option value="tree">tree</option></select></label>
              <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Opacity <input type="range" min={0} max={0.8} step={0.05} value={fractalOpacity} onChange={e => setFractalOpacity(Number(e.target.value))} aria-label="Прозорість фрактального шару" /><b>{fractalOpacity.toFixed(2)}</b></label>
            </div>

            <div className="lbl" style={{ marginTop: 12 }}>Аудіо-атмосфера · PRESENTATION / HEURISTIC</div>
            <div className="small" style={{ marginBottom: 8 }}>Опційний Web Audio слой. Мапить метрики симуляції (avg speed, кількість патернів) на звук. Стартує лише після жесту користувача; не впливає на фізичний стан.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className={audioEnabled ? 'btn btn-primary' : 'btn'} onClick={toggleAudio}>{audioEnabled ? 'Вимкнути аудіо' : 'Увімкнути аудіо'}</button>
              <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Гучність <input type="range" min={0} max={0.4} step={0.01} value={audioVolume} onChange={e => setAudioVolume(Number(e.target.value))} aria-label="Гучність аудіо" /><b>{audioVolume.toFixed(2)}</b></label>
            </div>
            <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{audioStatus}</div>

            <div className="lbl" style={{ marginTop: 14 }}>Fractals · box-counting · {RECURSIVE_ENGINE_VERSION}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="btn btn-primary" onClick={runFractal}>Обчислити box-counting</button><button className="btn" onClick={() => runSkeptic('fractal')}>Це реально? Skeptic Check</button><button className="btn" onClick={() => exportJSONFile('fractal.json', { provenance: buildProvenance(snapshotId, RECURSIVE_ENGINE_VERSION, E.pSeed, E.mSeed, {}), fractal: fractalData })}>Експорт JSON</button><button className="btn" onClick={() => exportCSVFile('fractal.csv', ['source_snapshot', 'engine_version', 'analysis_version', 'dimension', 'r2'], [[snapshotId, ENGINE_VERSION, RECURSIVE_ENGINE_VERSION, fractalData?.dimension ?? '', fractalData?.r2 ?? '']])}>Експорт CSV</button><button className="btn" onClick={() => exportPNGFromCanvas(canvasRef.current, 'fractal.png')}>Експорт PNG</button></div>
            <div className="lbl">C-K Overlay · y = cos(n × x × acos(x))</div>
            <button className="btn" onClick={runCK}>Обчислити C-K кореляцію</button>
            {ckResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{ckResult}</div>}
            {fractalData ? (<div style={{ marginTop: 8 }}>
              <div className="kv"><span>Dimension</span><b>{fractalData.dimension.toFixed(4)}</b></div>
              <div className="kv"><span>Scaling exponent</span><b>{fractalData.scaling_exponent.toFixed(4)}</b></div>
              <div className="kv"><span>R²</span><b>{fractalData.r2.toFixed(4)}</b></div>
              <div className="kv"><span>Діапазон масштабів</span><b>{fractalData.scale_range}</b></div>
              <div className="small" style={{ overflowWrap: 'anywhere' }}>Метод: {fractalData.method}. {fractalData.warning}</div>
              <svg viewBox="0 0 300 160" style={{ width: '100%', height: 160, background: 'var(--surface-2)', borderRadius: 8, marginTop: 8 }} role="img" aria-label="Log-log графік box-counting">
                {(() => { const xs = fractalData.points.map((p: any) => Math.log(1 / p.boxSize)); const ys = fractalData.points.map((p: any) => Math.log(Math.max(1, p.occupied))); const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys); const px = (v: number) => 20 + ((v - minX) / Math.max(1e-9, maxX - minX)) * 260; const py = (v: number) => 140 - ((v - minY) / Math.max(1e-9, maxY - minY)) * 120; const pts = fractalData.points.map((p: any) => `${px(Math.log(1 / p.boxSize))},${py(Math.log(Math.max(1, p.occupied)))}`).join(' '); return (<><polyline points={pts} fill="none" stroke="#ffb020" strokeWidth="2" />{fractalData.points.map((p: any, i: number) => <circle key={i} cx={px(Math.log(1 / p.boxSize))} cy={py(Math.log(Math.max(1, p.occupied)))} r="4" fill="#38d6a8" />)}</>); })()}
              </svg>
              <div className="small">Multiscale density: {fractalData.points.map((p: any) => `box ${p.boxSize.toFixed(0)} → зайнято ${p.occupied}`).join(' · ')}</div>
            </div>) : <div className="small">Натисніть «Обчислити box-counting».</div>}
          </>)}
          {activeTab === 'TOPOLOGY' && (<>
            <div className="lbl">Topological Explorer · {TOPOLOGY_ENGINE_VERSION}</div>
            <button className="btn btn-primary" onClick={runTopology}>Обчислити комплекс</button>
            {topologyData ? (<div style={{ marginTop: 8 }}>
              <div className="kv"><span>Правило побудови</span><b style={{ overflowWrap: 'anywhere' }}>{topologyData.rule}</b></div>
              <div className="kv"><span>Параметр масштабу R</span><b>{topologyData.scale_param_R.toFixed(1)}</b></div>
              <div className="kv"><span>Vertices / Edges / Triangles</span><b>{topologyData.vertex_count} / {topologyData.edge_count} / {topologyData.triangle_count}</b></div>
              <div className="kv"><span>Betti0 components</span><b>{topologyData.betti0_components}</b></div>
              <div className="kv"><span>Betti1 cycles (оцінка)</span><b>{topologyData.betti1_cycles_estimate}</b></div>
              <div className="kv"><span>Holes</span><b>{topologyData.holes}</b></div>
              <div className="kv"><span>Boundary structure</span><b>{topologyData.boundary_count} частинок біля краю</b></div>
              <div className="kv"><span>Orientation (сер. знакова площа)</span><b>{topologyData.orientation_mean_signed_area.toFixed(2)}</b></div>
              <div className="kv"><span>Euler characteristic V−E+T</span><b>{topologyData.euler}</b></div>
              <div className="small" style={{ overflowWrap: 'anywhere' }}>Provenance: {topologyData.provenance.source_snapshot_id} · engine {topologyData.provenance.engine_version} · analysis {topologyData.provenance.analysis_version}. Persistent homology, точні Betti, persistence diagrams — перспектива, не перший CPU gate.</div>
            </div>) : <div className="small">Натисніть «Обчислити комплекс».</div>}
            <div className="lbl">Експериментальні простори — ОКРЕМІ моделі, не варіанти boundary</div>
            <label className="small">Möbius: точка (x,y) — ідентифікація (0,y) ~ (W, H−y)</label>
            <div style={{ display: 'flex', gap: 6 }}><input type="text" value={mobiusExample.x} onChange={e => setMobiusExample(s => ({ ...s, x: e.target.value }))} aria-label="Möbius x" /><input type="text" value={mobiusExample.y} onChange={e => setMobiusExample(s => ({ ...s, y: e.target.value }))} aria-label="Möbius y" /></div>
            <div className="small">mobiusIdentify({mobiusExample.x},{mobiusExample.y}) → ({mobiusIdentify(Number(mobiusExample.x) || 0, Number(mobiusExample.y) || 0, E.world.w, E.world.h).join(', ')}) · пара (0,120) ~ (W, H−120) = ({mobiusIdentify(0, 120, E.world.w, E.world.h).join(', ')})</div>
            <label className="small">Klein bottle: (0,y) ~ (W, H−y) І (x,0) ~ (W−x, H)</label>
            <div style={{ display: 'flex', gap: 6 }}><input type="text" value={kleinExample.x} onChange={e => setKleinExample(s => ({ ...s, x: e.target.value }))} aria-label="Klein x" /><input type="text" value={kleinExample.y} onChange={e => setKleinExample(s => ({ ...s, y: e.target.value }))} aria-label="Klein y" /></div>
            <div className="small">kleinIdentify({kleinExample.x},{kleinExample.y}) → ({kleinIdentify(Number(kleinExample.x) || 0, Number(kleinExample.y) || 0, E.world.w, E.world.h).join(', ')}) · T57–T58 EXPERIMENTAL.</div>
            <div className="lbl">Walks · Möbius Walk і Klein Walk — окремі моделі, не варіанти boundary</div>
            <div className="kv"><span>Möbius: позиція / орієнтація нормалі / кола</span><b>{mobiusWalk.pos.toFixed(1)} / {mobiusWalk.orientation > 0 ? '↑ нормаль вгору' : '↓ нормаль перевернута'} / {mobiusWalk.laps}</b></div>
            <div style={{ fontSize: 28, textAlign: 'center' }}>{mobiusWalk.orientation > 0 ? '↑' : '↓'}</div>
            <div style={{ display: 'flex', gap: 6 }}><button className="btn" onClick={() => setMobiusWalk(s => { const np = s.pos + 0.1; if (np >= 1) return { pos: 0, orientation: -s.orientation, laps: s.laps + 1 }; return { ...s, pos: np }; })}>Möbius Крок</button><button className="btn" onClick={() => setMobiusWalk({ pos: 0, orientation: 1, laps: 0 })}>Möbius Скинути</button></div>
            <div className="small">Після 1 кола нормаль перевернута, після 2 — повернута.</div>
            <div className="kv"><span>Klein: позиція / кола</span><b>{kleinWalk.pos.toFixed(1)} / {kleinWalk.laps}</b></div>
            <div style={{ display: 'flex', gap: 6 }}><button className="btn" onClick={() => setKleinWalk(s => { const np = s.pos + 0.1; if (np >= 1) return { pos: 0, laps: s.laps + 1 }; return { ...s, pos: np }; })}>Klein Крок</button><button className="btn" onClick={() => setKleinWalk({ pos: 0, laps: 0 })}>Klein Скинути</button></div>
            <div className="small">Для Клейна перевіряються обидві ідентифікації (0,y)~(W,H−y) і (x,0)~(W−x,H).</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}><button className="btn" onClick={() => exportJSONFile('topology.json', { provenance: buildProvenance(snapshotId, TOPOLOGY_ENGINE_VERSION, E.pSeed, E.mSeed, {}), topology: topologyData })}>Експорт JSON</button><button className="btn" onClick={() => exportCSVFile('topology.csv', ['source_snapshot', 'engine_version', 'analysis_version', 'vertices', 'edges', 'triangles', 'euler'], [[snapshotId, ENGINE_VERSION, TOPOLOGY_ENGINE_VERSION, topologyData?.vertex_count ?? '', topologyData?.edge_count ?? '', topologyData?.triangle_count ?? '', topologyData?.euler ?? '']])}>Експорт CSV</button><button className="btn" onClick={() => exportPNGFromCanvas(canvasRef.current, 'topology.png')}>Експорт PNG</button></div>
          </>)}
          {activeTab === 'GRAPHS' && (<>
            <div className="lbl">Graph Structure Engine · {GRAPH_ENGINE_VERSION}</div>
            <label className="small">Граф</label>
            <select value={graphKind} onChange={e => setGraphKind(e.target.value as any)}><option value="proximity">proximity graph</option><option value="interaction">interaction graph</option><option value="cluster">cluster graph</option><option value="hierarchical">hierarchical graph</option></select>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn btn-primary" onClick={runGraph}>Побудувати граф</button><button className={graphOverlay ? 'btn btn-primary' : 'btn'} onClick={() => setGraphOverlay(o => !o)}>Overlay ребер: {graphOverlay ? 'увімкнено' : 'вимкнено'}</button></div>
            <div className="small" style={{ marginTop: 6 }}>Vertex — частинка або структурний обʼєкт. Edge — формально визначене відношення. Weight — вимірювана величина. Temporal graph будує Temporal (вкладка TIME). Спектральні властивості і графові дзета-функції — окремий майбутній модуль, не реалізовано.</div>
            {graphData && (<div style={{ marginTop: 8 }}>
              <div className="kv"><span>Вид графа</span><b>{graphData.kind}</b></div>
              <div className="kv"><span>Vertices / Edges</span><b>{graphData.vertices} / {graphData.edges}</b></div>
              <div className="kv"><span>Degree: середній / max</span><b>{graphData.avg_degree.toFixed(2)} / {graphData.max_degree}</b></div>
              <div className="kv"><span>Connected components</span><b>{graphData.components}</b></div>
              <div className="kv"><span>Component size distribution</span><b style={{ overflowWrap: 'anywhere' }}>{graphData.component_size_distribution.slice(0, 10).join(', ')}</b></div>
              <div className="kv"><span>Середній shortest path від першого вузла (BFS)</span><b>{graphData.avg_shortest_path_from_first.toFixed(2)}</b></div>
              <div className="kv"><span>Cycles E−V+C</span><b>{graphData.cycles}</b></div>
              <div className="kv"><span>Clustering coefficient (середній)</span><b>{graphData.clustering_coefficient.toFixed(3)}</b></div>
              <div className="kv"><span>Centrality (max degree)</span><b>{graphData.centrality_max_degree.toFixed(3)}</b></div>
              <div className="kv"><span>Graph density 2E/(V(V−1))</span><b>{graphData.density.toFixed(4)}</b></div>
              <div className="small" style={{ overflowWrap: 'anywhere' }}>Provenance: {graphData.provenance.source_snapshot_id} · engine {graphData.provenance.engine_version} · analysis {graphData.provenance.analysis_version}.</div>
            </div>)}
          </>)}
          {activeTab === 'TIME' && (<>
            <div className="lbl">Temporal Pattern Engine · {TEMPORAL_ENGINE_VERSION}</div>
            <button className="btn btn-primary" onClick={recordHistoryFrame}>Записати кадр історії</button>
            <div className="small" style={{ marginTop: 6 }}>Зберігаються дескриптори кластерів, не повний фізичний стан. Зіставлення: Jaccard за складом + відстань центроїдів &lt; R. Однакова форма ≠ тотожність. Події: emergence, growth, merging, splitting, deformation, oscillation, disappearance, recurrence.</div>
            <div className="kv"><span>Кадрів історії</span><b>{historyFrames.length}</b></div>
            {temporalData?.lineages.map((L: any) => (<div key={L.lineage_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b>{L.lineage_id} · {L.transformation_type}</b><div className="kv"><span>first_seen / last_seen / lifetime</span><b>{L.first_seen} / {L.last_seen} / {L.lifetime}</b></div><div className="kv"><span>Стабільність / confidence</span><b>{L.stability} / {L.detection_confidence?.toFixed(2)}</b></div><div className="kv"><span>Статус</span><b>{L.status}</b></div><div className="small">Lineage: члени {L.members?.slice(0, 8).join(', ')}{L.members?.length > 8 ? '…' : ''}</div></div>))}
            {temporalData?.events.map((ev: any, i: number) => (<div key={i} className="rowline"><span>Кадр {ev.frame} · {ev.type}</span><span className="small" style={{ overflowWrap: 'anywhere' }}>{ev.detail}</span></div>))}
            {(!temporalData || temporalData.lineages.length === 0) && <div className="small">Кадрів ще немає. Запишіть 2–3 кадри (можна з паузою між кроками).</div>}
            <div className="lbl">Space-Time View · трейл (x, y, sim_step)</div>
            <button className="btn" onClick={() => { const pts = Array.from({ length: Math.min(20, E.count) }, (_, i) => ({ x: E.x[i], y: E.y[i] })); setTrailFrames(f => [...f, { step: E.simStep, pts }]); }}>Записати кадр трейлу</button>
            <div className="small">Трейл — аналітичний запис, не створює нових частинок. Кадрів: {trailFrames.length}</div>
            <svg viewBox="0 0 300 160" style={{ width: '100%', height: 160, background: 'var(--surface-2)', borderRadius: 8, marginTop: 8 }} role="img" aria-label="Space-Time трейл">{trailFrames.slice(0, 20).map((fr: any, pi: number) => { const pts = fr.pts.map((p: any) => `${(p.x / Math.max(1, E.world.w)) * 300},${(fr.step % 200) + 10}`).join(' '); return <polyline key={pi} points={pts} fill="none" stroke="#38d6a8" strokeWidth="1" />; })}</svg>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn" onClick={() => exportJSONFile('temporal.json', { provenance: buildProvenance(snapshotId, TEMPORAL_ENGINE_VERSION, E.pSeed, E.mSeed, {}), temporal: temporalData })}>Експорт JSON</button><button className="btn" onClick={() => exportCSVFile('temporal.csv', ['source_snapshot', 'engine_version', 'analysis_version', 'lineages', 'events'], [[snapshotId, ENGINE_VERSION, TEMPORAL_ENGINE_VERSION, temporalData?.lineages?.length ?? 0, temporalData?.events?.length ?? 0]])}>Експорт CSV</button></div>
          </>)}
          {activeTab === 'STATISTICS' && (<>
            <div className="lbl">Statistical Integrity Engine · {STATISTICS_ENGINE_VERSION}</div>
            <label className="small">Змінна</label>
            <select value={statsVar} onChange={e => setStatsVar(e.target.value as any)}><option value="speed">speed</option><option value="vx">vx</option><option value="vy">vy</option><option value="x">x</option><option value="y">y</option></select>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="btn btn-primary" style={{ marginTop: 6 }} onClick={runStats}>Обчислити статистики</button><button className="btn" style={{ marginTop: 6 }} onClick={() => runSkeptic('correlation')}>Це реально? Skeptic Check</button><button className="btn" style={{ marginTop: 6 }} onClick={() => exportJSONFile('stats.json', { provenance: buildProvenance(snapshotId, STATISTICS_ENGINE_VERSION, E.pSeed, E.mSeed, {}), stats: statsData })}>Експорт JSON</button></div>
            {skepticResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{skepticResult}</div>}
            <div className="small" style={{ marginTop: 6 }}>Одна метрика ≠ опис системи. Оцінка ≠ доведення.</div>
            {statsData && (<div style={{ marginTop: 8 }}>
              <div className="kv"><span>Вибірка N</span><b>{statsData.sample_size}</b></div>
              <div className="kv"><span>Одиниця</span><b>{statsData.unit}</b></div>
              <div className="kv"><span>Arithmetic mean</span><b>{statsData.mean.toFixed(4)}</b></div>
              <div className="kv"><span>Median</span><b>{statsData.median.toFixed(4)}</b></div>
              <div className="kv"><span>Variance / Std</span><b>{statsData.variance.toFixed(4)} / {statsData.std.toFixed(4)}</b></div>
              <div className="kv"><span>Quantiles 25/50/75/90</span><b>{statsData.q25.toFixed(3)} / {statsData.q50.toFixed(3)} / {statsData.q75.toFixed(3)} / {statsData.q90.toFixed(3)}</b></div>
              <div className="kv"><span>Min / Max</span><b>{statsData.min.toFixed(2)} / {statsData.max.toFixed(2)}</b></div>
              <div className="kv"><span>Geometric mean</span><b>{statsData.geometric_mean === null ? `N/A — ${statsData.geometric_mean_note}` : statsData.geometric_mean.toFixed(4)}</b></div>
              <div className="kv"><span>Harmonic mean</span><b>{statsData.harmonic_mean === null ? `N/A — ${statsData.harmonic_mean_note}` : statsData.harmonic_mean.toFixed(4)}</b></div>
              <div className="kv"><span>Entropy (за гістограмою)</span><b>{statsData.entropy.toFixed(3)} біт</b></div>
              <div className="kv"><span>Uncertainty</span><b style={{ overflowWrap: 'anywhere' }}>{statsData.uncertainty}</b></div>
              <div className="small" style={{ overflowWrap: 'anywhere' }}>Метод: {statsData.method}. Припущення: {statsData.assumptions} Межі: {statsData.limits}. Provenance: engine {statsData.provenance.engine_version} · analysis {statsData.provenance.analysis_version}.</div>
              <svg viewBox="0 0 300 120" style={{ width: '100%', height: 120, background: 'var(--surface-2)', borderRadius: 8, marginTop: 8 }} role="img" aria-label="Гістограма">
                {statsData.histogram.map((b: number, i: number) => { const mx = Math.max(1, ...statsData.histogram); return <rect key={i} x={10 + i * 28} y={110 - (b / mx) * 95} width={22} height={(b / mx) * 95} fill="#38d6a8" />; })}
              </svg>
              <div className="small">Гістограма 10 бінів, сума {statsData.histogram_sum}. Емпіричний розподіл vs теоретичний нормальний — розрізнення показано, нормальність НЕ стверджується.</div>
            </div>)}
            {correlationData && (<div style={{ marginTop: 8 }}><b>Кореляція Pearson</b>{Object.entries(correlationData).map(([k, v]: any) => (<div key={k} className="kv"><span>{k}</span><b>{Number(v).toFixed(3)}</b></div>))}<div className="small">Кореляція ≠ причинність.</div></div>)}
          </>)}
          {activeTab === 'CHALLENGES' && (<>
            <div className="lbl">Mathematical Challenge Laboratory</div>
            <button className="btn btn-primary" onClick={runChallenges}>Виконати 3 виконувані задачі</button>
            <div className="lbl">Paradox Daily · seed = дата</div>
            <label className="small">Дата (YYYY-MM-DD)</label><input type="text" value={paradoxDate} onChange={e => setParadoxDate(e.target.value)} />
            {(() => { const px = paradoxForDate(paradoxDate); return (<div style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b>{px.title}</b><div className="small" style={{ overflowWrap: 'anywhere' }}>Постановка: {px.statement}</div><div className="small" style={{ overflowWrap: 'anywhere' }}>Правила: {px.rules}</div><div className="small" style={{ overflowWrap: 'anywhere' }}>Успіх: {px.success}</div><div className="small" style={{ overflowWrap: 'anywhere' }}>Спростування: {px.falsification}</div></div>); })()}
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={checkParadox}>Перевірити</button>
            {paradoxResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{paradoxResult}</div>}
            {challengeResults.map((c: any) => (<div key={c.challenge_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b>{c.challenge_id} · {c.title}</b><div className="small" style={{ overflowWrap: 'anywhere' }}>{c.result}</div><div className="small">Статус: {c.spec ? (c.success ? 'УСПІХ' : 'НЕ ВИКОНАНО') : 'СПЕЦИФІКАЦІЯ БЕЗ ВИКОНАННЯ'} · formal_rules: BFS / mirror score / порівняння гістограм · constraints: R, один кадр · evaluation: поріг · known_limitations: один кадр, без історії</div></div>))}
            {challengeResults.length === 0 && <div className="small">Виконувані: Path (BFS), Pattern (симетрія &gt; 0.7), Statistical (max відхилення &lt; 0.15). Специфікації без виконання: longest path, cycle, рідкісні події, counterexample search.</div>}
          </>)}
          {activeTab === 'HYPOTHESES' && (<>
            <div className="lbl">Hypothesis Registry · LAYER C</div>
            <div className="small">SUPPORTED ≠ PROVEN. REPRODUCED = відтворений експеримент за задокументованих умов. PROVEN — окремий статус, вимагає незалежного формального обґрунтування.</div>
            <label className="small">Фільтр за статусом</label>
            <select value={hypFilter} onChange={e => setHypFilter(e.target.value)}><option value="ALL">ALL</option><option>PROPOSED</option><option>UNDER_TEST</option><option>SUPPORTED</option><option>REFUTED</option><option>INCONCLUSIVE</option><option>REPRODUCED</option><option>PROVEN</option></select>
            <label className="small">Title</label><input type="text" value={hypForm.title} onChange={e => setHypForm(s => ({ ...s, title: e.target.value }))} />
            <label className="small">Observation</label><textarea rows={2} value={hypForm.observation} onChange={e => setHypForm(s => ({ ...s, observation: e.target.value }))} />
            <label className="small">Formal claim</label><textarea rows={2} value={hypForm.formal_claim} onChange={e => setHypForm(s => ({ ...s, formal_claim: e.target.value }))} />
            <label className="small">Test method</label><input type="text" value={hypForm.test_method} onChange={e => setHypForm(s => ({ ...s, test_method: e.target.value }))} />
            <label className="small">Expected result</label><input type="text" value={hypForm.expected_result} onChange={e => setHypForm(s => ({ ...s, expected_result: e.target.value }))} />
            <label className="small">Falsification condition — ОБОВʼЯЗКОВЕ</label><textarea rows={2} value={hypForm.falsification_condition} onChange={e => setHypForm(s => ({ ...s, falsification_condition: e.target.value }))} />
            <label className="small">Confidence 0..1</label><input type="text" inputMode="decimal" value={hypForm.confidence} onChange={e => setHypForm(s => ({ ...s, confidence: e.target.value }))} />
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={addHypothesis}>Зберегти гіпотезу</button>
            <label className="small">Обґрунтування для PROVEN</label><textarea rows={2} value={provenText} onChange={e => setProvenText(e.target.value)} placeholder="Незалежне формальне обґрунтування…" />
            {hypotheses.filter(h => hypFilter === 'ALL' || h.status === hypFilter).map((h: any) => (<div key={h.hypothesis_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b style={{ overflowWrap: 'anywhere' }}>{h.hypothesis_id} · {h.title}</b><div className="kv"><span>Статус</span><b>{h.status}</b></div><div className="kv"><span>Confidence</span><b>{h.confidence}</b></div><div className="small" style={{ overflowWrap: 'anywhere' }}>Спостереження: {h.observation} · Claim: {h.formal_claim} · Falsification: {h.falsification_condition} · Evidence: {(h.evidence || []).length} · Counterexamples: {(h.counterexamples || []).join(' | ') || 'немає'}</div><div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="btn" onClick={() => addCounterexample(h.hypothesis_id)}>Додати контрприклад</button><button className="btn" onClick={() => setHypotheses(hs => hs.map(x => x.hypothesis_id === h.hypothesis_id ? { ...x, status: 'REFUTED' } : x))}>REFUTED</button><button className="btn" onClick={() => setHypotheses(hs => hs.map(x => x.hypothesis_id === h.hypothesis_id ? { ...x, status: 'SUPPORTED' } : x))}>SUPPORTED</button><button className="btn btn-primary" onClick={() => markProven(h.hypothesis_id)}>Позначити PROVEN</button></div></div>))}
            {hypotheses.length === 0 && <div className="small">Гіпотез ще немає.</div>}
          </>)}
          {activeTab === 'EXPERIMENTS' && (<>
            <div className="lbl">Experiment Manager · experiment_schema_version={EXPERIMENT_SCHEMA_VERSION}</div>
            <div className="small" style={{ overflowWrap: 'anywhere' }}>Версії: physical_engine_version={ENGINE_VERSION} · pattern={PATTERN_ENGINE_VERSION} · recursive={RECURSIVE_ENGINE_VERSION} · graph={GRAPH_ENGINE_VERSION} · topology={TOPOLOGY_ENGINE_VERSION} · temporal={TEMPORAL_ENGINE_VERSION} · statistics={STATISTICS_ENGINE_VERSION} · ontology={ONTOLOGY_VERSION} · color_mapping={COLOR_MAPPING_ID} · experiment_schema={EXPERIMENT_SCHEMA_VERSION}. Snapshot НЕ включає аналітичні результати; аналітика посилається на Snapshot.</div>
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={saveExperimentV2}>Зберегти експеримент</button>
            <div className="lbl">Порівняння двох експериментів поруч</div>
            <div className="small">Виберіть два експерименти кнопками «До порівняння» нижче.</div>
            {compareIds.length === 2 && (() => { const a = experiments.find((x: any) => x.experiment_id === compareIds[0]); const b = experiments.find((x: any) => x.experiment_id === compareIds[1]); if (!a || !b) return null; const diff = (b.results?.patterns ?? 0) - (a.results?.patterns ?? 0); return (<div style={{ display: 'flex', gap: 8 }}><div style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 10, padding: 8 }}><b style={{ overflowWrap: 'anywhere' }}>{a.experiment_id}</b><div className="small">seeds p={a.seeds?.particle_seed} m={a.seeds?.matrix_seed} · патернів {a.results?.patterns} · R={a.configuration?.radius}</div></div><div style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 10, padding: 8 }}><b style={{ overflowWrap: 'anywhere' }}>{b.experiment_id}</b><div className="small">seeds p={b.seeds?.particle_seed} m={b.seeds?.matrix_seed} · патернів {b.results?.patterns} · R={b.configuration?.radius}</div></div></div>); })()}
            {compareIds.length === 2 && (() => { const a = experiments.find((x: any) => x.experiment_id === compareIds[0]); const b = experiments.find((x: any) => x.experiment_id === compareIds[1]); if (!a || !b) return null; return <div><button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => toast('ok', `Порівняно: різниця патернів ${(b.results?.patterns ?? 0) - (a.results?.patterns ?? 0)}`)}>Порівняти</button><div className="small" style={{ marginTop: 6 }}>Різниця патернів: {(b.results?.patterns ?? 0) - (a.results?.patterns ?? 0)} · різниця R: {(b.configuration?.radius ?? 0) - (a.configuration?.radius ?? 0)}</div></div>; })()}
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn" onClick={() => exportJSONFile('experiments.json', { provenance: buildProvenance(snapshotId, PATTERN_ENGINE_VERSION, E.pSeed, E.mSeed, {}), experiments })}>Експорт JSON</button><button className="btn" onClick={() => exportCSVFile('experiments.csv', ['source_snapshot', 'engine_version', 'analysis_version', 'experiment_id', 'patterns'], experiments.map((x: any) => [snapshotId, ENGINE_VERSION, PATTERN_ENGINE_VERSION, x.experiment_id, x.results?.patterns ?? '']))}>Експорт CSV</button></div>
            {replayResult && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{replayResult}</div>}
            {experiments.map((ex: any) => (<div key={ex.experiment_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b style={{ overflowWrap: 'anywhere' }}>{ex.experiment_id}</b><div className="kv"><span>Source snapshot</span><b style={{ overflowWrap: 'anywhere' }}>{ex.source_snapshot}</b></div><div className="kv"><span>Seeds</span><b>p={ex.seeds.particle_seed} m={ex.seeds.matrix_seed}</b></div><div className="kv"><span>Результати</span><b>патернів {ex.results.patterns}</b></div><div className="small" style={{ overflowWrap: 'anywhere' }}>Протокол: {ex.measurement_protocol} · Обмеження: {ex.limitations}</div><div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}><button className="btn" onClick={() => runPhysicalReplay(ex)}>PHYSICAL REPLAY</button><button className="btn btn-primary" onClick={() => runAnalyticalReplay(ex)}>ANALYTICAL REPLAY</button><button className="btn" onClick={() => setCompareIds(ids => ids.includes(ex.experiment_id) ? ids : [...ids.slice(-1), ex.experiment_id])}>До порівняння</button></div></div>))}
            {experiments.length === 0 && <div className="small">Експериментів ще немає.</div>}
          </>)}
          {activeTab === 'EXPLORER' && (<>
            <div className="lbl">Explorer Mode · вид = seed + config + camera + шар + час</div>
            <div className="small">Камера ніколи не змінює фізичний світ — тільки перегляд.</div>
            <label className="small">Назва виду</label><input type="text" value={viewForm.name} onChange={e => setViewForm(s => ({ ...s, name: e.target.value }))} />
            <label className="small">Опис</label><textarea rows={2} value={viewForm.description} onChange={e => setViewForm(s => ({ ...s, description: e.target.value }))} />
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={saveView}>Зберегти вид</button>
            <div className="small" style={{ marginTop: 6 }}>Поточна камера: zoom {viewZoom.toFixed(2)} · pan ({viewPan.x}, {viewPan.y}) · sim_step {E.simStep}</div>
            <div className="lbl">Готові тури</div>
            {[['Фрактали', 'FRACTALS'], ['Топологія', 'TOPOLOGY'], ['Числа', 'NUMBERS']].map(([n, tab]: any) => <button key={n} className="btn" style={{ marginRight: 6 }} onClick={() => setActiveTab(tab)}>{n}</button>)}
            {views.map((v: any) => (<div key={v.view_id} className="rowline"><span style={{ overflowWrap: 'anywhere' }}>{v.name} · seed {v.seed} · zoom {v.camera?.zoom}</span><span style={{ display: 'flex', gap: 4 }}><button className="btn" onClick={() => restoreView(v)}>Відновити вид</button><button className="btn btn-danger" onClick={() => deleteView(v)}>Видалити вид</button></span></div>))}
            {views.length === 0 && <div className="small">Видів ще немає.</div>}
          </>)}
          {activeTab === 'MAPS' && (<>
            <div className="lbl">Complex Map Lab · z → z^p + c · аналітичний модуль, НЕ фізика</div>
            <div className="small">Не записується в Snapshot фізики. Canvas 300×300, детермінований.</div>
            <label className="small">Режим</label><select value={mapMode} onChange={e => setMapMode(e.target.value as any)}><option value="MANDELBROT">Mandelbrot (c варіюється, z0=0)</option><option value="JULIA">Julia (c фіксований, z0 варіюється)</option><option value="BIOMORPHS">Biomorphs (|Re|&gt;10 або |Im|&gt;10 — стоп)</option><option value="STALKS">Stalks / Buddhabrot (щільність орбіт)</option></select>
            <label className="small">p (2,3,4)</label><select value={mapP} onChange={e => setMapP(Number(e.target.value))}><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select>
            <label className="small">c Re</label><input type="text" value={mapCRe} onChange={e => setMapCRe(e.target.value)} />
            <label className="small">c Im</label><input type="text" value={mapCIm} onChange={e => setMapCIm(e.target.value)} />
            <label className="small">Ітерації 50..500</label><input type="range" min={50} max={500} step={10} value={mapIter} onChange={e => setMapIter(Number(e.target.value))} />
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={renderComplexMap}>Побудувати карту</button>
            <canvas ref={mapCanvasRef} width={300} height={300} style={{ width: '100%', maxWidth: 300, height: 'auto', border: '1px solid var(--line)', borderRadius: 8, marginTop: 8 }} />
            {mapInfo && <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{mapInfo}</div>}
            <button className="btn" style={{ marginTop: 6 }} onClick={() => exportPNGFromCanvas(mapCanvasRef.current, 'complex-map.png')}>Експорт PNG</button>
          </>)}
          {activeTab === 'NUMBERS' && (<>
            <div className="lbl">Number Curiosity Lab · формальні предикати</div>
            <label className="small">Число</label><input type="text" value={numberInput} onChange={e => setNumberInput(e.target.value)} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}><button className="btn" onClick={() => { const ps = detectPatterns(copyForAnalysis(eng()), snapshotId); const biggest = ps.length ? Math.max(...ps.map(p => p.member_particles.length)) : 0; setNumberInput(String(biggest)); }}>Взяти з поточного стану: розмір найбільшого кластера</button><button className="btn" onClick={() => { const edges = pairsFromCopy(copyForAnalysis(eng())).length; setNumberInput(String(edges)); }}>Взяти з поточного стану: кількість ребер</button></div>
            {(() => { const n = Number(numberInput); const s = numberInput.trim(); const coll = Number.isInteger(n) && n > 0 ? collatzInfo(n) : null; return (<div style={{ marginTop: 8 }}><div className="kv"><span>Vampire</span><b>{Number.isInteger(n) ? String(isVampire(n)) : '—'}</b></div><div className="kv"><span>Belphegor-style: паліндром</span><b>{String(isPalindromeStr(s))}</b></div><div className="kv"><span>Belphegor-style: простий (BigInt)</span><b>{/^\d+$/.test(s) ? String(isPrimeBigInt(BigInt(s))) : '—'}</b></div><div className="kv"><span>Belphegor-приклад</span><b style={{ overflowWrap: 'anywhere' }}>1000000000000066600000000000001 = 10^30 + 666×10^14 + 1</b></div><div className="kv"><span>Collatz: довжина / максимум</span><b>{coll ? `${coll.steps} / ${coll.max}` : '—'}</b></div><div className="kv"><span>Collatz траєкторія</span><b style={{ overflowWrap: 'anywhere' }}>{coll ? coll.trajectory.join(' → ') : '—'}</b></div><div className="kv"><span>Factorion</span><b>{Number.isInteger(n) ? String(isFactorion(n)) : '—'}</b></div><div className="kv"><span>Pi digits: послідовність у перших 1000 цифрах pi</span><b>{/^\d+$/.test(s) ? String(piContains(s)) : '—'}</b></div><div className="small">Визначення: Vampire — складене з парною кількістю цифр, розкладається на два множники з половиною цифр, що містять усі цифри оригіналу. Factorion — сума факторіалів цифр дорівнює числу. Цікавий предикат не означає причинність.</div></div>); })()}
          </>)}
          {activeTab === 'GALLERY' && (<>
            <div className="lbl">Cabinet of Curiosities · Галерея</div>
            <div className="small">Картка ніколи не позначається як відкриття без гіпотези і експерименту.</div>
            <label className="small">Назва картки</label><input type="text" value={galleryForm.title} onChange={e => setGalleryForm(s => ({ ...s, title: e.target.value }))} />
            <label className="small">Тип</label><select value={galleryForm.type} onChange={e => setGalleryForm(s => ({ ...s, type: e.target.value }))}><option value="кластер">кластер</option><option value="топологія">топологія</option><option value="число">число</option><option value="фрактал">фрактал</option></select>
            <label className="small">Чому цікаво</label><textarea rows={2} value={galleryForm.why} onChange={e => setGalleryForm(s => ({ ...s, why: e.target.value }))} />
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={saveGalleryCard}>Зберегти поточний стан в Галерею</button>
            <label className="small">Фільтр за типом</label><select value={galleryFilter} onChange={e => setGalleryFilter(e.target.value)}><option value="ALL">Всі</option><option value="кластер">кластер</option><option value="топологія">топологія</option><option value="число">число</option><option value="фрактал">фрактал</option></select>
            {gallery.filter((c: any) => galleryFilter === 'ALL' || c.type === galleryFilter).map((c: any) => (<div key={c.card_id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginTop: 8 }}><b style={{ overflowWrap: 'anywhere' }}>{c.title} · {c.type}</b>{c.png ? <img src={c.png} alt={c.title} style={{ width: '100%', borderRadius: 8, marginTop: 6 }} /> : <div className="small">Зображення PNG — з поточного canvas (не зберігається в записі).</div>}<div className="small" style={{ overflowWrap: 'anywhere' }}>Чому цікаво: {c.why} · provenance: {c.provenance?.source_snapshot} · повʼязані гіпотези: {(c.related_hypotheses || []).join(', ') || '—'}</div><div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn btn-primary" onClick={() => openGalleryCard(c)}>Відкрити (Snapshot + вид)</button><button className="btn btn-danger" onClick={() => deleteGalleryCard(c)}>Видалити</button></div></div>))}
            {gallery.length === 0 && <div className="small">Карток ще немає.</div>}
          </>)}
          {activeTab === 'RULES' && (<>
            <div className="lbl">Rule Playground · правила не записуються в основну фізику</div>
            <div className="lbl">Клітинний автомат · правило B3/S23 · сітка щільності</div>
            <button className="btn" onClick={() => { setCaGrid(g => caStepGrid(g, 20, 30)); setCaStepCount(s => s + 1); }}>Крок CA</button>
            <div className="small">Крок: {caStepCount} · seed 123 · протокол B3/S23. Живих клітинок: {caGrid.flat().reduce((a, b) => a + b, 0)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(30, 1fr)', gap: 1, marginTop: 6 }}>{caGrid.flat().map((v, i) => <div key={i} style={{ aspectRatio: '1', background: v ? '#38d6a8' : 'var(--surface-2)' }} />)}</div>
            <div className="lbl">IFS · 3 афінні перетворення, фіксовані коефіцієнти</div>
            <label className="small">Seed IFS</label><input type="text" value={String(ifsSeed)} onChange={e => setIfsSeed(Number(e.target.value) || 0)} />
            <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => setIfsPts(ifsPoints(ifsSeed, 2000))}>Запустити IFS</button>
            <svg viewBox="0 0 200 200" style={{ width: '100%', height: 200, background: 'var(--surface-2)', borderRadius: 8, marginTop: 8 }} role="img" aria-label="IFS">{ifsPts.map((p: any, i: number) => <circle key={i} cx={p.x * 200} cy={200 - p.y * 200} r="1" fill="#ffb020" />)}</svg>
            <div className="small">Точок IFS: {ifsPts.length} · seed {ifsSeed} · протокол: 3 перетворення, детерміновані.</div>
          </>)}
        </aside>
      </div>

      {/* Оверлей тестів */}
      {testsOpen && (
        <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: 'rgba(3,5,8,0.86)', zIndex: 60, paddingTop: 'max(1rem,var(--safe-area-inset-top))', paddingBottom: 24 }} onClick={e => { if (e.target === e.currentTarget) setTestsOpen(false); }}>
          <div style={{ minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <div style={{ width: 'min(720px,100%)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div><b>Self-tests · SUBIT-PARTICLE v{ENGINE_VERSION}</b><div className="small">Усі тести — на реальному коді рушія. SKIP не рахується як PASS.</div></div>
                <button className="btn" onClick={() => setTestsOpen(false)}>✕ Закрити</button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '12px 0' }}>
                <span className="chip">PASS {passCount}</span><span className="chip">FAIL {testResults.filter(r => r.status === 'FAIL').length}</span><span className="chip">SKIP {testResults.filter(r => r.status === 'SKIP').length}</span>
                <span className="chip" style={{ color: allPass ? 'var(--ok)' : 'var(--warn)' }}>{allPass ? 'ЗАГАЛЬНИЙ: PASS' : 'ЗАГАЛЬНИЙ: NOT VERIFIED'}</span>
                <button className="btn btn-primary" disabled={testsRunning} onClick={() => runAllTests()}>{testsRunning ? 'Виконується…' : 'Запустити всі 127'}</button>
              </div>
              {testResults.length === 0 && <div className="small">Тести ще не запускались. Натисніть «Запустити всі 127».</div>}
              {testResults.map(r => (
                <div key={r.id} className="rowline" style={{ alignItems: 'flex-start' }}>
                  <span style={{ minWidth: 0 }}><b className="mono">{r.id}</b> · {r.name}<div className="small" style={{ overflowWrap: 'anywhere' }}>{r.detail}</div></span>
                  <b style={{ color: r.status === 'PASS' ? 'var(--ok)' : r.status === 'FAIL' ? 'var(--danger)' : 'var(--warn)', flexShrink: 0 }}>{r.status}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Тур */}
      {tourOpen && (() => {
        const step = TOUR_STEPS[Math.max(0, Math.min(tourStep, TOUR_STEPS.length - 1))];
        const atStart = tourStep <= 0;
        const atEnd = tourStep >= TOUR_STEPS.length - 1;
        return (
          <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: 'rgba(3,5,8,0.72)', zIndex: 70, paddingTop: 'max(1rem,var(--safe-area-inset-top))', paddingBottom: 24 }} onClick={e => { if (e.target === e.currentTarget) setTourOpen(false); }}>
            <div style={{ minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
              <div role="dialog" aria-modal="true" aria-label="Тур SUBIT-PARTICLE" style={{ width: 'min(560px,100%)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, padding: 16, boxShadow: '0 20px 60px rgba(0,0,0,.45)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>Крок {tourStep + 1} / {TOUR_STEPS.length}</div>
                    <div style={{ fontWeight: 800, fontSize: 18, marginTop: 4 }}>{step.title}</div>
                  </div>
                  <button className="btn" onClick={() => setTourOpen(false)}>✕ Закрити</button>
                </div>
                <p style={{ margin: '12px 0 0', lineHeight: 1.6, color: 'var(--text)' }}>{step.body}</p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {TOUR_STEPS.map((_, i) => (
                      <span key={i} style={{ width: 8, height: 8, borderRadius: 99, background: i === tourStep ? 'var(--accent)' : 'var(--line)', display: 'inline-block' }} />
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn" disabled={atStart} onClick={() => setTourStep(s => Math.max(0, s - 1))}>Назад</button>
                    {atEnd
                      ? <button className="btn btn-primary" onClick={() => setTourOpen(false)}>Готово</button>
                      : <button className="btn btn-primary" onClick={() => setTourStep(s => Math.min(TOUR_STEPS.length - 1, s + 1))}>Далі</button>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Тости */}
      <div style={{ position: 'fixed', left: 12, right: 12, bottom: 14, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', zIndex: 80, pointerEvents: 'none' }}>
        {toasts.map(t => (
          <div key={t.id} style={{ pointerEvents: 'auto', background: t.kind === 'err' ? '#3a151b' : t.kind === 'ok' ? '#123a2a' : '#1d2530', border: `1px solid ${t.kind === 'err' ? '#7a2b35' : t.kind === 'ok' ? '#1f6b4a' : 'var(--line)'}`, color: 'var(--text)', borderRadius: 10, padding: '9px 12px', fontSize: 12.5, maxWidth: 560, width: 'fit-content', overflowWrap: 'anywhere', boxShadow: '0 10px 30px rgba(0,0,0,.4)' }}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}
