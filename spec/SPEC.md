# SUBIT-PARTICLE Specification

**Version**: 0.3.4 (working spec)  
**Date**: 2026-12-02  
**Status**: IMPLEMENTATION IN PROGRESS / PARTIALLY TESTED

## 1. Scope

SUBIT-PARTICLE — детермінований 2D particle-рушій для дослідження початкових умов, SUBIT-64 ідентичностей, взаємодій і емпіричних патернів. Проєкт включає UI, пресети, генераційні трансформації, аналітичні евристики та вбудовані self-tests.

### Non-goals
- Не є емулятором Conway’s Game of Life / Life-like CA.
- Не реалізує birth/survival, створення/знищення частинок.
- Не заявляє формальну обчислювальну універсальність particle-режиму.
- Не використовує колір як фізичний фактор.

## 2. Нормативні принципи

- **SUBIT-64**: `code ∈ 0..63`, інтерпретація `WHO×WHERE×WHEN`.
- **Rule belongs to state**: відтворюваний експеримент задається станом/конфігом.
- **DO NOT COLLAPSE**: фізика, онтологія, аналогія, евристика — різні рівні.
- **Status discipline**: `DEFINED / IMPLEMENTED / TESTED / EMPIRICAL / ANALOGY / DRAFT`.

## 3. Компоненти

| Компонент | Відповідальність | Статус |
|---|---|---|
| Engine | Стан частинок, крок симуляції, boundary, radius, matrix/mode | IMPLEMENTED |
| SUBIT-64 | Коди, канонічне відображення, легенда/контролі | IMPLEMENTED |
| Presets | Детерміновані початкові конфігурації | IMPLEMENTED, TESTED |
| PresetGenConfig | Трансформації початкових умов | IMPLEMENTED, TESTED |
| Prediction checks | Емпіричні порогові перевірки | IMPLEMENTED (частково) |
| Analysis | Pattern/Temporal/Graph/Topology/Statistics | IMPLEMENTED, HEURISTIC |
| Docs/Spec | Опис моделі, обмежень, реєстрів | IMPLEMENTED (цей реліз) |

## 4. Модель даних (ядро)

### Particle
```ts
type Particle = { x: number; y: number; vx: number; vy: number; code: number /* 0..63 */ };
```

### World/Rule
```ts
type Boundary = 'TORUS' | 'REFLECT';
type Mode = 'SUBIT_CONTEXTUAL' | 'SYMMETRIC' | 'ASYMMETRIC' | 'RANDOM' | 'NEUTRAL';
```

### PresetGenConfig
```ts
type PresetGenConfig = {
  velScale: number; jitter: number; angle: number; codeShift: number;
  flipX: boolean; flipY: boolean; seedOffset: number;
  symmetry: 'none' | 'mirrorX' | 'mirrorY' | 'radial2' | 'radial4';
}
```

## 5. Інваріанти

### I1 — Code range
Усі `code` у стані/пресеті мають бути цілими в `0..63`.

### I2 — Preset determinism
`buildPreset(id, gen)` детермінований для однакових входів.

### I3 — Preset size
`buildPreset(id, gen).particles.length === PRESET_META[id].n`.

### I4 — World bounds
Згенеровані частинки знаходяться в межах світу пресета (після wrap/clamp логіки генератора).

### I5 — Color is not physics
Зміна color mapping/variant не змінює фізичний результат кроку.

### I6 — Analogy boundary
CA/GoL-inspired пресети маркуються як ANALOGY і не інтерпретуються як B3/S23 емуляція.

## 6. Preset generation

`buildPreset(id, gen?)`:
1. Зчитує `PRESET_META[id]`.
2. Будує базову детерміновану геометрію/швидкості/коди.
3. Нормалізує `gen`.
4. Застосовує трансформації (`applyPresetGenTransform`).
5. Повертає preset з метаданими, групами, центрами, `gen`.

`applyPresetInternal(id, gen?)`:
- застосовує preset до engine;
- встановлює `pSeed/mSeed` (з урахуванням `seedOffset`);
- скидає `simStep/grid`.

## 7. Prediction checks

`checkPresetPrediction(id)` виконує емпіричну перевірку прогнозу пресета:
- відновлює контрольований стан;
- застосовує пресет з `DEFAULT_PRESET_GEN`;
- запускає потрібну кількість кроків;
- обчислює метрику/поріг;
- повертає `SUPPORTED / NOT SUPPORTED / UNKNOWN` + detail.

Це **не** формальний доказ і **не** заміна тестів.

## 8. Тестування

- Вбудовані self-tests у UI (`runAllTests`).
- Поточний цільовий лічильник релізу: **127**.
- Обов’язкова перевірка збірки: `npm run build`.

## 9. Документація релізу

Обов’язкові документи:
- `README.md`
- `CHANGELOG.md`
- `docs/ROADMAP.md`
- `docs/THEORY.md`
- `docs/USER_GUIDE.md`
- `docs/RELEASE_NOTES.md`
- `spec/*`

## 10. Відкриті питання

- Повний канонічний машинно-читний артефакт SUBIT-64 mapping.
- Формалізований snapshot schema + міграції версій.
- CLI-runner для self-tests у CI.
- Ліцензія для публічного поширення.