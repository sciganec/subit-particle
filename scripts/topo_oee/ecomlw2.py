# R4 / E47: повтор later_wins при дефіциті на нових сідах + чутливість до diff, c
import sys,json
from ecomatter import run
from ecolw import later_wins
from ecorun import topo
seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]
cfgs=[dict(),dict(diff=0.1),dict(diff=0.6),dict(c=0.3),dict(c=0.9)]
g=topo('torus')
for cf in cfgs:
    for s in seeds:
        ka,_=run(g,s,1,1.0,**cf); ks,_=run(g,s,0,1.0,**cf)
        c=cf.get('c',0.6); key=','.join('%s=%g'%kv for kv in cf.items()) or 'base'
        r=dict(cfg=key,seed=s,lwA=later_wins(ka,c=c),lwS=later_wins(ks,c=c)); res.append(r); json.dump(res,open(out,'w'))
        print(key,s,'A %.2f S %.2f'%(r['lwA'],r['lwS']),flush=True)
