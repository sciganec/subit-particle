# E55: екологія зі збереженням матерії (E45) на тор / Клейн / RP2 (81x81, як torus у ecorun)
import numpy as np,sys,json
from ecomatter import run,desc
from manifolds import nbrs
G={'torus':nbrs('torus',81,81),'klein':nbrs('klein',81,81),'rp2':nbrs('rp2',81,81)}
seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]
for k,g in G.items():
    for s in seeds:
        ka,_=run(g,s,1,1.0); ks,_=run(g,s,0,1.0); r=dict(topo=k,seed=s,A=desc(ka),S=desc(ks)); res.append(r); json.dump(res,open(out,'w'))
        print(k,s,'alive %.3f'%r['A']['alive'],'L2 %d/%d L3 %d/%d L4 %d/%d'%(r['A']['L2'],r['S']['L2'],r['A']['L3'],r['S']['L3'],r['A']['L4'],r['S']['L4']),flush=True)
