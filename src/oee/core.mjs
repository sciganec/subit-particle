// Спільна частина модуля oee: генератор, хеші, метрики MODES.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashBytes(bytes, h = 2166136261) {
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hashArrays = (...arrays) => arrays.reduce((h, a) => hashBytes(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), h), 2166136261);

export function entropy(iterable) {
  const counts = [...iterable];
  let n = 0, H = 0;
  for (const c of counts) n += c;
  for (const c of counts) if (c > 0) H -= (c / n) * Math.log(c / n);
  return H || 0;
}

// Novelty: кількість уперше побачених хешів за останні 500 тіків, поділена на 500.
export function noveltyTracker(window = 500) {
  const seen = new Set(), recent = [];
  return {
    add(tick, h) { if (!seen.has(h)) { seen.add(h); recent.push(tick); } },
    value(tick) { while (recent.length && recent[0] <= tick - window) recent.shift(); return recent.length / window; },
    get total() { return seen.size; },
  };
}
