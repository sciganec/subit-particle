# games_oee

Експерименти з відкритою еволюцією (OEE) на іграх, правилах і комунікації. Протокол: популяція 40 агентів, Moran-турніри, нульова модель «тінь» (див. `docs/SUBIT_OEE_v0.1.md`).

Збірка C-движків: `gcc -O2 -shared -fPIC -o games.so games.c -lm` (аналогічно `games2.c`, `hexlib.c`, `chk.c`, `c4n.c`, `rulegame.c`, `rulegame2.c`).

| Файл | Що |
|---|---|
| `games.c`, `games2.c`, `hexlib.c`, `chk.c`, `c4n.c` | Connect-4, Othello, Hex 7×7, Gomoku 9×9, Dots-and-Boxes, Go 5×5, шашки, Connect-4 із нейронною оцінкою |
| `gm.py`, `evog.py`, `an.py` | обгортка ctypes, еволюція проти тіні (`python3 evog.py <гра> <кроки> <сіди> <out.json> key=val`), аналіз. `nov=1/2` вмикає тиск новизни |
| `kuhn.py`, `lewis.py` | покер Kuhn (точне EV), сигнальна гра Льюїса |
| `rulegame.c`, `rules.py`, `rulevo.py`, `anr.py` | еволюція правил (RMODE=base/nofilter/crowd) |
| `rulegame2.c`, `rules2.py`, `rulevo2.py` | зростаюча граматика правил |
| `transfer.py` | перенесення Connect-4 → Gomoku |

Результати: `docs/OEE_REPORT.md`. Шахи й Immigration Game: `../chess_oee/`.
