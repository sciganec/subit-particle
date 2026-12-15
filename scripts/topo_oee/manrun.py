# E54b: класи динаміки 300 випадкових outer-totalistic правил на тор / Клейн / RP2 (64x64)
import numpy as np,json,sys
from manifolds import nbrs
from camap import run
G={k:nbrs(k,64,64) for k in ('torus','klein','rp2')}
rng=np.random.default_rng(42); nr=int(sys.argv[1]); res=[]
rules=[(int(sum((rng.random()<0.3)<<k for k in range(9))),int(sum((rng.random()<0.3)<<k for k in range(9)))) for _ in range(nr)]+[(1<<3,(1<<2)|(1<<3))]
for ri,(B,S) in enumerate(rules):
    r={'rule':ri,'B':B,'S':S}
    for k,g in G.items(): r[k]=run(g,1000+ri,B,S)
    res.append(r)
json.dump(res,open(sys.argv[2],'w'))
