# R6 / E49: довгі прогони (до 400000 кроків) — плато чи ріст придатності
import sys,json,numpy as np
from ecomatter import run,desc
from ecofit import fit
from ecorun import topo
seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; ST=400000; E=400
for nm in ['torus','sw05']:
    g=topo(nm)
    for s in seeds:
        ka,_=run(g,s,1,1.0,steps=ST,E=E); f=fit(ka); n=len(f); q=n//5
        seg=[float(np.nanmean(f[i*q:(i+1)*q])) for i in range(5)]
        alive=float((ka[-10:]>0).mean())
        r=dict(topo=nm,seed=s,fifths=seg,alive=alive); res.append(r); json.dump(res,open(out,'w'))
        print(nm,s,' '.join('%.3f'%x for x in seg),'alive %.3f'%alive,flush=True)
