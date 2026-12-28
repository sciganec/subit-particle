// Реєстр пресетів oee.* та диспетчер: помилка в одному рушії не зачіпає інших.
import { create as otca, MASKS } from './otca.mjs';
import { create as lenia } from './lenia.mjs';
import { create as flow } from './flow.mjs';
import { create as schc } from './schc.mjs';
import { create as subit } from './subit.mjs';

const range = (key, label, min, max, step, value, rebuild = false) => ({ type: 'range', key, label, min, max, step, value, rebuild });
export const PRESETS = [
  { id: 'oee.schc', name: 'Hash Chemistry', engine: schc, speed: 4, desc: 'Компоненти ростуть, копіюються й зливаються; пристосованість задає хеш форми.',
    params: [range('replicate', 'Поріг реплікації', 0.3, 0.95, 0.01, 0.6), range('decay', 'Поріг розпаду', 0.05, 0.7, 0.01, 0.3), range('recovery', 'Відновлення ресурсу', 0.001, 0.02, 0.001, 0.004), range('salt', 'Сіль хешу (ландшафт)', 0, 99, 1, 0)] },
  { id: 'oee.subit64-hash', name: 'SUBIT-64 Hash', engine: subit, speed: 4, desc: 'Агенти несуть послідовності субітів; злиття лишається, якщо хеш цілого вищий за обидві частини.',
    params: [range('delta', 'Поріг злиття δ', 0, 0.3, 0.01, 0.05), range('mutation', 'Мутація', 0, 0.08, 0.005, 0.02), range('food', 'Їжа за тік', 1, 16, 1, 6), range('salt', 'Сіль хешу', 0, 99, 1, 0)] },
  { id: 'oee.otca-lite', name: 'OTCA-lite', engine: otca, speed: 2, desc: 'Два рівні: Life всередині тайлів і макроправило над тайлами. Мікрорівень макроправило не обчислює.',
    params: [{ type: 'select', key: 'mask', label: 'Макромаска', options: MASKS, value: 'B3/S23', live: true },
      { type: 'select', key: 'init', label: 'Початкова умова', options: ['random', 'glider', 'rpentomino'], value: 'random' },
      { type: 'select', key: 'view', label: 'Вигляд', options: ['blend', 'micro', 'macro'], value: 'blend', view: true },
      { type: 'mask', key: 'mask', label: 'Біти маски: народження і виживання' }] },
  { id: 'oee.orbium', name: 'Orbium', engine: lenia, speed: 1, desc: 'Класична Lenia: солітон Orbium. Дотик додає ще один.',
    params: [range('mu', 'μ', 0.1, 0.2, 0.001, 0.15), range('sigma', 'σ', 0.01, 0.025, 0.0005, 0.015), range('R', 'Радіус R', 9, 18, 1, 13, true),
      { type: 'select', key: 'mode', label: 'Режим', options: ['single', 'collision'], value: 'single' },
      { type: 'select', key: 'size', label: 'Сітка', options: [256, 128], value: 256 }] },
  { id: 'oee.flow-lenia', name: 'Flow-Lenia-inspired', engine: flow, speed: 1, desc: 'Маса зберігається, μ і σ переносяться разом із нею. Це спрощення, не повна Flow-Lenia. Дотик міняє параметри, а не масу.',
    params: [range('types', 'Морфотипів', 3, 6, 1, 4), range('beta', 'Сила потоку β', 1, 10, 0.5, 4), range('mutation', 'Мутація', 0, 0.01, 0.0005, 0.001), range('R', 'Радіус ядра', 6, 16, 1, 10, true)] },
];
export const defaults = (preset) => Object.fromEntries(preset.params.filter((p) => p.type !== 'mask').map((p) => [p.key, p.value]));
export function createPreset(id, seed, params = {}) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Невідомий пресет ${id}`);
  return preset.engine(seed, { ...defaults(preset), ...params });
}
