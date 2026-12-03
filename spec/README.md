# Spec — SUBIT-PARTICLE

Ця директорія містить практичну специфікацію проєкту SUBIT-PARTICLE.

## Файли

| Файл | Призначення |
|---|---|
| [`SPEC.md`](SPEC.md) | Головна специфікація: scope, компоненти, інваріанти, статуси |
| [`STATE_MODEL.md`](STATE_MODEL.md) | Модель стану, детермінізм, версії, snapshot/provenance |
| [`SUBIT64_MAPPING.md`](SUBIT64_MAPPING.md) | Мапінг SUBIT-64: 6 біт, WHO/WHERE/WHEN, код/колір, контрольні значення |
| [`PRESET_REGISTRY.md`](PRESET_REGISTRY.md) | Реєстр пресетів, метадані, типи, обмеження, статуси |

## Принципи

- **Rule belongs to state**: конфігурація/правило є частиною відтворюваного стану.
- **DO NOT COLLAPSE**: фізика ≠ онтологія ≠ аналогія ≠ евристика.
- **Status discipline**: `DEFINED / IMPLEMENTED / TESTED / EMPIRICAL / ANALOGY / DRAFT`.
- **Source of truth**: поведінка коду в `src/App.tsx` є канонічною реалізацією; spec описує очікувану/задокументовану модель і має бути синхронізованою з тестами.