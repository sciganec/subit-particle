# Release Notes — v0.3.4 (2026-12-02)

## Підсумок

Реліз розширює **Preset Lab** у напрямку CA/GoL-inspired досліджень: додано нові детерміновані пресети, параметри генерації початкових умов, UI-контролі, prediction checks, тести та документацію. Усі зміни зберігають принцип: **аналогія початкових умов, не емуляція клітинного автомата**.

## Highlights

- **9 CA/GoL-inspired пресетів**: GLIDER_GUN, R_PENTOMINO, ACORN, PULSAR_CROSS, LIFE_SPACESHIP, DIEHARD, HIGHLIFE_REPLICATOR, SEEDS_BURST, DAY_NIGHT_MIRROR.
- **PresetGenConfig розширено**: `seedOffset`, `symmetry` (`none/mirrorX/mirrorY/radial2/radial4`) + наявні `velScale/jitter/angle/codeShift/flipX/flipY`.
- **UI**: контролі seedOffset/symmetry у налаштуваннях генерації пресетів.
- **Перевірки передбачень**: додано гілки для 4 нових пресетів.
- **Тести**: T133-T136 додано, T129 розширено; загалом **127** self-tests.
- **Документація**: README, Roadmap, Theory, User Guide, Spec, State Model, SUBIT-64 Mapping, Preset Registry, CA research.

## Сумісність / поведінка

- Збережено зворотну сумісність `buildPreset(id, gen?)` та `applyPresetInternal(id, gen?)`.
- `seedOffset` впливає на matrix seed при застосуванні пресета; це частина генераційної конфігурації.
- `symmetry` переставляє початкові частинки детерміновано зі збереженням N/меж/кодів.

## Перевірки

| Перевірка | Результат |
|---|---|
| `npm run build` | PASS |
| Self-tests (UI) | очікувано 127/127 PASS |

## Відомі обмеження

- CA/GoL-inspired пресети — не B3/S23/Life-like емулятор; немає birth/survival/створення/знищення частинок.
- Prediction checks — емпіричні порогові перевірки, не формальні докази.
- Центри/метадані груп при symmetry-режимах не ремапляться афінним точковим перетворенням (через індексну перестановку частинок).
- Публічна ліцензія ще не зафіксована файлом `LICENSE`.

## Рекомендації для релізу

1. Запустити `npm run build`.
2. У UI прогнати всі self-tests (127).
3. Ручково перевірити застосування нових пресетів і генераційних параметрів.
4. Зафіксувати версію, дату, changelog і статус обмежень.
5. Перед публікацією додати `LICENSE`.