// Орнамент: слово дає візерунок. Чисті функції, щоб їх перевіряв scripts/trit/test.mjs.
// Список закріплений: зміна його складу чи порядку змінила б візерунки тих самих слів.
export const WORD_PRESETS = ['stained', 'wfrost', 'gems', 'peacock', 'leaves', 'carving'];
// Вигляд для слів теж закріплений: він не залежить від того, як налаштовані самі пресети.
export const WORD_LOOK = { stained: { warm: 60, relief: true, lead: true }, wfrost: { warm: 60, relief: false, lead: true }, gems: { warm: 150, relief: true, lead: true }, peacock: { warm: 150, relief: false, lead: true }, leaves: { warm: 60, relief: true, lead: true }, carving: { warm: 150, relief: false, lead: true } };
export const WORD_PALETTES = ['jewel', 'frost', 'autumn', 'twilight'];
// Регістр і зайві пропуски не впливають.
export const normalWord = (text) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
export function fromWord(text) {
  let h = 0x811c9dc5;
  for (const ch of normalWord(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  // перемішування: схожі слова не повинні давати сусідні насіння
  const mix = (x) => { x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return (x ^ (x >>> 16)) >>> 0; };
  const a = mix(h >>> 0), b = mix(a + 1), c = mix(b + 1);
  return { preset: WORD_PRESETS[a % WORD_PRESETS.length], seed: 1 + (b % 99999), palette: WORD_PALETTES[c % WORD_PALETTES.length] };
}
