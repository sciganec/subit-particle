// Малює мініатюри пресетів «Краси» тим самим ядром: node scripts/trit/thumbs.mjs
// Запускати після зміни пресетів чи палітр. Результат: src/trit/thumbs/<id>.png.
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { createCycle, createWorld, cycleIndex, tick } from '../../src/trit/core.mjs';
import { PALETTES, foldMap, leadMap, lightMap, wheel } from '../../src/trit/look.mjs';
import { BASE, BEAUTY, KALEIDO, PRESETS } from '../../src/trit/presets.mjs';

const OUT = new URL('../../src/trit/thumbs/', import.meta.url), SIDE = 96;
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
function png(rgb) {
  const head = Buffer.alloc(13), rows = Buffer.alloc(SIDE * (SIDE * 3 + 1));
  head.writeUInt32BE(SIDE, 0); head.writeUInt32BE(SIDE, 4); head.set([8, 2, 0, 0, 0], 8);
  for (let y = 0; y < SIDE; y++) rgb.copy(rows, y * (SIDE * 3 + 1) + 1, y * SIDE * 3, (y + 1) * SIDE * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync(OUT, { recursive: true });
for (const id of [...BEAUTY, ...KALEIDO]) {
  const [, , change, init = 'random', , look] = PRESETS[id], p = { ...BASE, ...change }, n = +look.size;
  const w = p.cycle ? createCycle(n, look.seed, init, p.cycle) : createWorld(n, look.seed, init);
  // пресети без прогону показуються так, як виглядають через кілька секунд
  for (let t = 0; t < (look.warm || 60); t++) tick(w, p);
  const pal = PALETTES[look.palette], colors = p.cycle ? wheel(pal, p.cycle) : pal, sum = new Float64Array(SIDE * SIDE * 3), hits = new Uint16Array(SIDE * SIDE);
  const map = foldMap(n, +look.fold), L = p.cycle || 4, phase = (i) => (p.cycle ? cycleIndex(w.s[0][i], w.s[1][i]) % p.cycle : w.s[0][i]);
  const light = look.relief ? lightMap(Uint8Array.from({ length: n * n }, (_, i) => phase(i)), n, L, p.wall) : null;
  const lead = look.lead ? leadMap(Uint8Array.from({ length: n * n }, (_, i) => phase(i)), n, L, p.wall) : null;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = map[y * n + x], k = (light ? light[i] : 1) * (lead ? lead[i] : 1), c = colors[phase(i)].map((v) => Math.min(255, v * k));
    const j = ((y * SIDE / n) | 0) * SIDE + ((x * SIDE / n) | 0);
    hits[j]++; for (let k = 0; k < 3; k++) sum[j * 3 + k] += c[k];
  }
  writeFileSync(new URL(`${id}.png`, OUT), png(Buffer.from(sum.map((v, i) => Math.round(v / hits[(i / 3) | 0])))));
}
console.log(`мініатюр: ${BEAUTY.length + KALEIDO.length}`);
