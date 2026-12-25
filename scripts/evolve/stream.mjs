// Потік задач: освоєну задачу замінює складена з освоєних, безнадійну — проста.
// Задачі HELD ніколи не потрапляють у потік.
import { rint, zadd, zshift } from './vm.mjs';
import { TRAIN, HELD } from './tasks.mjs';

const BIN = [(a, b) => a ^ b, (a, b) => a & b, (a, b) => a | b, (a, b) => ~(a & b), (a, b) => a + b, zadd];
const UNARY = [(a) => ~a, (a) => a + 1, zshift];
const key = (t) => t.join(',');
const HELD_KEYS = new Set(HELD.map((t) => key(t.target)));

export function makeStream(rng) {
  const archive = TRAIN.slice(), used = new Set(TRAIN.map((t) => key(t.target)));
  const fresh = (make) => {
    for (let i = 0; i < 100; i++) {
      const t = make(), k = key(t.target);
      if (used.has(k) || HELD_KEYS.has(k) || new Set(t.target).size < 2) continue;
      used.add(k);
      return t;
    }
    return null; // нічого нового не знайшлося — задача лишається
  };
  const pick = (xs) => xs[rint(rng, xs.length)];
  return {
    // складена з двох освоєних
    harder(mastered) {
      if (!archive.includes(mastered)) archive.push(mastered);
      return fresh(() => {
        const a = mastered, b = pick(archive), f = pick(BIN);
        return { value: Math.min(3, Math.max(a.value, b.value) + 1), target: a.target.map((x, i) => f(x, b.target[i]) & 63) };
      });
    },
    // проста задача з TRAIN або її унарний варіант
    easier(active) {
      const now = new Set(active.map((t) => key(t.target)));
      const back = TRAIN.filter((t) => !now.has(key(t.target)));
      if (back.length) return pick(back);
      return fresh(() => {
        const a = pick(TRAIN), f = pick(UNARY);
        return { value: 1, target: a.target.map((x) => f(x) & 63) };
      });
    },
  };
}
