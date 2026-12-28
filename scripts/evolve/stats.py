"""Перерахунок основних парних порівнянь із results/*.json і двобічний точний критерій знаків.
Запуск: python3 scripts/evolve/stats.py"""
import glob, json, os
from math import comb

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results'))
load = lambda pat: [r for f in sorted(glob.glob(pat)) for r in json.load(open(f))]

def p_sign(w, n):
    if n == 0: return 1.0
    k = max(w, n - w)
    return min(1.0, 2 * sum(comb(n, i) for i in range(k, n + 1)) / 2 ** n)

def cmp(label, pairs):
    w = sum(a < b for a, b in pairs); t = sum(a == b for a, b in pairs); n = len(pairs)
    print(f'{label:48s} {w:3d}/{n} нічиї={t:2d} p={p_sign(w, n - t):.2g}')

def by_seed(x): return {r['seed']: r for r in x}

s3 = json.load(open('step3.json'))
a, c = by_seed(s3['select']), by_seed(s3['random'])
cmp('3 select<random', [(a[s]['late']['T'], c[s]['late']['T']) for s in a])
cmp('3 late<early', [(a[s]['late']['T'], a[s]['early']['T']) for s in a])
s5, s6 = json.load(open('step5.json')), json.load(open('step6.json'))
m, mr = by_seed(s5['select']), by_seed(s5['random'])
f, fr = by_seed(s6['select']), by_seed(s6['random'])
for k in ('raw', 'same'):
    cmp(f'5 select<random {k}', [(m[s][k]['T'], mr[s][k]['T']) for s in m])
    cmp(f'6 selfmod<frozen {k}', [(m[s][k]['T'], f[s][k]['T']) for s in m])
cmp('5 late<early', [(m[s]['raw']['T'], m[s]['early']['T']) for s in m])
cmp('6 frozen select<random', [(f[s]['raw']['T'], fr[s]['raw']['T']) for s in f])
cmp('6 frozen late<early (post hoc)', [(f[s]['raw']['T'], f[s]['early']['T']) for s in f])

g = {(r['seed'], r['how'], r['frozen']): r for r in load('group-*.json')}
S = sorted({k[0] for k in g}); T = lambda *k: g[k]['raw']['T']
cmp('7 best<mean', [(T(s, 'best', False), T(s, 'mean', False)) for s in S])
cmp('7 best<random', [(T(s, 'best', False), T(s, 'random', False)) for s in S])
cmp('7 selfmod<frozen', [(T(s, 'best', False), T(s, 'best', True)) for s in S])
cmp('7 late<early', [(T(s, 'best', False), g[s, 'best', False]['early']['T']) for s in S])
x = {(r['seed'], r['how'], r['variation']): r for r in load('cross-*.json')}
S = sorted({k[0] for k in x}); T = lambda *k: x[k]['raw']['T']
cmp('8 cross<copy', [(T(s, 'best', 'cross'), T(s, 'best', 'copy')) for s in S])
cmp('8 cross<meta', [(T(s, 'best', 'cross'), T(s, 'best', 'meta')) for s in S])
cmp('8 best<random', [(T(s, 'best', 'cross'), T(s, 'random', 'cross')) for s in S])
cmp('8 late<early', [(T(s, 'best', 'cross'), x[s, 'best', 'cross']['early']['T']) for s in S])

def table(title, rows, pairs):
    print(f'-- {title} (n={len(rows)})')
    for a, b in pairs: cmp(f'{a}<{b}', [(r[a]['T'], r[b]['T']) for r in rows])
    for c in sorted({k for p in pairs for k in p}):
        print(f'   {c}: solved {100 * sum(r[c]["solved"] for r in rows) / len(rows):.1f}%')

table('10 бібліотека', load('lib-*.json'), [('oracle', 'none'), ('learned', 'none'), ('learned', 'random')])
table('11 повтор і раунд 2', load('lib2-*.json'), [('learned', 'none'), ('learned', 'random'), ('hier', 'flat'), ('hier', 'learned')])
table('12 відсів', load('lib3-*.json'), [('pruned', 'hier'), ('pruned', 'randprune'), ('pruned', 'learned')])
table('13 ієрархія', load('hier-*.json'), [('oracle', 'none'), ('learned', 'none'), ('learned', 'random'), ('hier', 'flat'), ('hier', 'learned')])

def higher(title, pat, pairs):  # міра: частка розв'язаних, більше краще
    rows = load(pat)
    print(f'-- {title} (n={len(rows)})')
    for a, b in pairs: cmp(f'{a}>{b}', [(-r[a], -r[b]) for r in rows])
    for c in sorted({k for p in pairs for k in p}):
        print(f'   {c}: solved {100 * sum(r[c] for r in rows) / len(rows):.1f}%')

higher('15 перебір', 'enum-*.json', [('oracle', 'none'), ('freq', 'none'), ('freq', 'random')])
higher('16 два раунди', 'enum2-*.json', [('oracle', 'lib1'), ('two', 'more1'), ('two', 'rand2'), ('two', 'lib1')])
for t, pat in (('17 стиснення', 'enum3-*.json'), ('18 відтворення', 'enum4-*.json')):
    higher(t, pat, [('oracle', 'compMore1'), ('compTwo', 'compMore1'), ('compTwo', 'freqTwo')])
higher('19 композиція', 'comp-*.json', [('compTwo', 'flatTwo'), ('compTwo', 'flat4')])
higher('20 недосяжні без блоків', 'depth-*.json', [('compTwo', 'compMore1'), ('compTwo', 'randTwo')])
higher('21 третій щабель', 'third-*.json', [('three', 'twoMore'), ('three', 'two')])
higher('22 самостійний добір', 'self-*.json', [('loop', 'oneShot')])
higher('23 самопороджені цілі', 'invent-*.json', [('self', 'more'), ('external', 'self')])
rows = [{k: r[k] / r['nTest'] for k in ('loop', 'once', 'none')} for r in load('bits-*.json')]
print(f'-- 25 біти (n={len(rows)}; розбиття залежні, p не тлумачити)')
for a, b in (('loop', 'once'), ('loop', 'none')): cmp(f'{a}>{b}', [(-r[a], -r[b]) for r in rows])
for c in ('loop', 'none', 'once'): print(f'   {c}: solved {100 * sum(r[c] for r in rows) / len(rows):.1f}%')
higher('26 доза сигналу', 'dose-*.json', [(f'k{k}', 'k0') for k in (1, 2, 4, 8, 24)])
higher('27 рідкісний сигнал', 'ladder-*.json', [(f'three{k}', f'twoMore{k}') for k in (1, 2, 4, 24)])
higher('28 шумні задачі', 'noise-*.json', [(f'three{m}', f'twoMore{m}') for m in (0, 4, 16, 64)])
higher('29 відбір за бібліотекою', 'reuse-*.json', [(f'threeF{m}', f'twoMoreF{m}') for m in (0, 4, 16, 64)] + [(f'threeF{m}', f'three{m}') for m in (4, 16, 64)])
_d = [r for r in load('decoy-*.json') if r['nTest']]
print(f'-- 30 хибні сходинки (n={len(_d)})')
for m in (0, 4, 16): cmp(f'threeF{m}>twoMoreF{m}', [(-r[f'threeF{m}'], -r[f'twoMoreF{m}']) for r in _d])
higher('31 пізніший успіх', 'later-*.json', [(f'threeL{m}', f'three{m}') for m in (0, 4, 16)])
higher('32 кілька розв’язків', 'multi-*.json', [(f'threer{m}', f'threes{m}') for m in (0, 16)])
