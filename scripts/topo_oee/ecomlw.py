# R3b / E46: later_wins у режимі дефіциту матерії
import sys,json,numpy as np
from ecomatter import run
from ecolw import later_wins
from ecorun import topo
seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]
for nm in ['torus','sw05','sf30']:
    g=topo(nm)
    for M in (1.0,1.5):
        for s in seeds:
            ka,_=run(g,s,1,M); ks,_=run(g,s,0,M)
            r=dict(topo=nm,M=M,seed=s,lwA=later_wins(ka),lwS=later_wins(ks)); res.append(r); json.dump(res,open(out,'w'))
            print(nm,M,s,'lw A %.2f S %.2f'%(r['lwA'],r['lwS']),flush=True)
