// Реєстр пресетів oee.*
import { create as subit } from './subit.mjs';

const range = (key, label, min, max, step, value) => ({ type: 'range', key, label, min, max, step, value });
export const PRESETS = [
  { id: 'oee.subit64-hash', name: 'SUBIT-64 Hash', engine: subit, speed: 4, desc: 'Агенти несуть послідовності субітів; злиття лишається, якщо хеш цілого вищий за обидві частини.',
    params: [range('delta', 'Поріг злиття δ', 0, 0.3, 0.01, 0.05), range('mutation', 'Мутація', 0, 0.08, 0.005, 0.02), range('food', 'Їжа за тік', 1, 16, 1, 6), range('salt', 'Сіль хешу', 0, 99, 1, 0)] },
];
export const defaults = (preset) => Object.fromEntries(preset.params.map((p) => [p.key, p.value]));
export function createPreset(id, seed, params = {}) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`Невідомий пресет ${id}`);
  return preset.engine(seed, { ...defaults(preset), ...params });
}
