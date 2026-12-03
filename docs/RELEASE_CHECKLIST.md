# Release Checklist

## Перед релізом

- [ ] `npm run build` проходить без помилок.
- [ ] Self-tests у UI: **127/127 PASS** (або зафіксувати відхилення).
- [ ] Перевірено застосування нових/змінених пресетів.
- [ ] Перевірено `PresetGenConfig`: velScale/jitter/angle/codeShift/flipX/flipY/seedOffset/symmetry.
- [ ] Prediction checks повертають очікувані статуси на базовому конфігу.
- [ ] `README.md`, `CHANGELOG.md`, `docs/RELEASE_NOTES.md` оновлені.
- [ ] `spec/PRESET_REGISTRY.md` синхронізований з `PRESET_META`.
- [ ] Версія в `package.json` і документах узгоджена.
- [ ] Ліцензія визначена (`LICENSE`).

## Перевірка SUBIT-дисципліни

- [ ] Нові фічі мають статус: DEFINED/IMPLEMENTED/TESTED/EMPIRICAL/ANALOGY/DRAFT.
- [ ] CA/GoL-inspired функції позначені як ANALOGY, не CA-емуляція.
- [ ] Зміни стану/схеми відображені в `spec/STATE_MODEL.md`.
- [ ] Контрольні SUBIT-64 значення не порушені.

## Публікація

- [ ] Створити git tag/release notes.
- [ ] Додати скріншоти/демо GIF (за потреби).
- [ ] Перевірити чисту інсталяцію: `npm ci && npm run build`.