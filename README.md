# SUBIT-64 Particle Research Lab

Інтерактивна детермінована SUBIT-орієнтована пісочниця частинок/організмів.

## Можливості (v0.5.0)

- **Архітектура/дизайн**: повноекранний canvas + плаваючий dock (Play/Pause, Step, Reset, Panels) + tabbed sheet (mobile bottom-sheet / desktop side panel), dark UI.
- **Таби**: `Сим` (рушій, пресети колоній/парних сил, симуляція, seed), `Фізика` (SUBIT взаємодії, штамп/геном, галерея кандидатів, рух/сигнал/контакт/щільність), `Поле` (їжа та штами, сигнал), `Вигляд` (колір, агар/світіння, частинки, дотик, екран), `Дані` (експеримент, експорт/імпорт), `Цілісність` (діагностика, реєстр метрик, перевірки), `Hopf` (S²-проєкція кодів, ентропії бази/шару та аудит симетрій).
- **SUBIT-64**: 6-бітний код/геном, WHO/WHERE/WHEN інтерпретація, SUBIT-взаємодії, stamp/genome таблиці, галерея кандидатів.
- **Детерміноване ядро**: seed-керована ініціалізація, фіксований крок симуляції, spatial/grid оптимізація, field/chemotaxis/food/strain механіки.
- **Пресети**: колонії та парні сили (застосування через UI).
- **Експорт/імпорт**: snapshot/config через Data tab.
- **Оптимізації/посилення**: faithful порт обраної legacy-архітектури у Vite/React shell, debug mode (`?debug=1`), Share URL (state snapshot у URL) для відтворюваності.
- **Versioned provenance**: engine/state metadata доступні в UI та snapshot.
- **SUBIT-HOPF v0.2**: візуальні режими кольору за `(w,d)` та координатами S²; розклад ентропії коду на базу й умовну фазу шару; аудит перестановок, що зберігають напрям ΔZ₄. `SUBIT_HOPF_S2` лишає обраний рушій активним: у PAIR модулює SUBIT-матрицю, у FIELD зважує вирівнювання сусідніх клітинок за `Fᵢⱼ=(1+H(cᵢ)·H(cⱼ))/2`; сила зв'язку κ задається у вкладці «Фізика».

## Запуск

```bash
npm install
npm run dev
```

Відкрити локальну адресу з Vite (зазвичай `http://localhost:5173`).

## Збірка

```bash
npm run build
npm run preview
```

## GitHub Pages

- Репозиторій: `https://github.com/sciganec/subit-particle`
- Live: `https://sciganec.github.io/subit-particle/`
- Деплой: GitHub Actions workflow `.github/workflows/deploy.yml` (на push у `main`) або manual dispatch.
- Vite `base: './'` для сумісності з Pages.

## Структура

- `src/App.tsx` — React shell (монтує legacy UI та engine).
- `src/legacyBody.html` — markup/UI обраної версії.
- `src/legacyEngine.js` — engine/logic обраної версії.
- `src/hopf.ts` — Gray-мапінг SUBIT-64, вкладення/проєкція Hopf і діагностики.
- `src/index.css` — стиль обраної версії.
- `docs/` — документація.
- `spec/` — специфікації/контракти.

## Примітки

- Детермінованість зберігається у межах одного seed/config/engine version.
- SUBIT-інтерпретації є аналітичним шаром і не замінюють фізичний рух.
- CA Lab з попередньої лінії релізів не входить у цю reworked-архітектуру (збережений в історії git).
