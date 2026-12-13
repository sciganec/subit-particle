import numpy as np,json,sys
from camap import graphs,run
G=graphs(); rng=np.random.default_rng(7); res=[]
base_B=1<<3; base_S=(1<<2)|(1<<3)
for ri in range(int(sys.argv[1])):
    B=base_B; S=base_S
    for k in range(9):
        if rng.random()<0.12: B^=1<<k
        if rng.random()<0.12: S^=1<<k
    r={'rule':ri,'B':B,'S':S}
    for t,g in G.items(): r[t]=run(g,3000+ri,B,S,T=4000,dens=0.15)
    res.append(r)
json.dump(res,open(sys.argv[2],'w'))
