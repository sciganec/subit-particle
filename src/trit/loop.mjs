// Зациклене відео. Чисті функції, щоб їх перевіряв scripts/trit/test.mjs.
// keys — відбитки кадрів по тактах; want — бажана довжина петлі, fade — довжина переходу, longest — найдовший придатний період.
// Повертає список кадрів петлі: {a} або {a, b, mix} (суміш кадрів a і b), та період, якщо він знайдений.
export function loopPlan(keys, { want, fade, longest }) {
  const seen = new Map();
  for (let i = 0; i < keys.length; i++) {
    const j = seen.get(keys[i]);
    if (j === undefined) { seen.set(keys[i], i); continue; }
    const period = i - j;
    if (period > longest) break;
    // точний період: ціла кількість повторів, близька до бажаної довжини
    const times = Math.max(1, Math.round(want / period));
    return { period, frames: Array.from({ length: period * times }, (_, t) => ({ a: j + (t % period) })) };
  }
  // періоду немає: кінець перетікає в початок. Кадр 0 — це той, що йде за останнім.
  return { period: 0, frames: Array.from({ length: want }, (_, t) => (t < fade ? { a: want + t, b: t, mix: t / fade } : { a: t })) };
}
// Палітра галереї за годиною доби.
export const hourPalette = (hour) => (hour >= 6 && hour < 11 ? 'frost' : hour >= 11 && hour < 17 ? 'jewel' : hour >= 17 && hour < 22 ? 'autumn' : 'twilight');
