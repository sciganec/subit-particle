# Changelog

Усі помітні зміни цього проєкту документуються тут.

Формат натхненний [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), версіонування — SemVer-подібне (до стабілізації API можливі зміни minor/patch-семантики).

## [0.3.4] - 2026-12-02

### Added
- CA/GoL-inspired пресети: `GLIDER_GUN`, `R_PENTOMINO`, `ACORN`, `PULSAR_CROSS`, `LIFE_SPACESHIP`, `DIEHARD`, `HIGHLIFE_REPLICATOR`, `SEEDS_BURST`, `DAY_NIGHT_MIRROR`.
- `PresetGenConfig`: `velScale`, `jitter`, `angle`, `codeShift`, `flipX`, `flipY`, `seedOffset`, `symmetry`.
- UI-контролі генерації пресетів, включно з `seedOffset` і `symmetry`.
- Перевірки передбачень (`checkPresetPrediction`) для нових CA-пресетів.
- Self-tests T128-T136 для CA-пресетів і генераційних трансформацій; загальний лічильник тестів оновлено до 127.
- Дослідницький документ `docs/CA_GAME_OF_LIFE_RESEARCH.md`.
- Документація релізу: README, roadmap, spec, state model, SUBIT-64 mapping, preset registry, theory, user guide, release notes.

### Changed
- Перейменовано Fraser/Preset Lab брендинг на Preset/Preset Lab (раніше в історії проєкту).
- `applyPresetInternal` враховує `seedOffset` при формуванні matrix seed.

### Fixed
- `transformPoint`/метадані центрів узгоджено з `symmetry` (афінний ремап центрів не застосовується при symmetry-rearrangement режимах).

### Notes
- CA/GoL-inspired пресети є **аналогіями початкових умов** для particle-рушія, не емуляцією B3/S23 чи Life-like правил.