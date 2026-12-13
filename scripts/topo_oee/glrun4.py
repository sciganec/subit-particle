# E26 (T3): перев'язка з вартістю (додаткова смертність cost*gene/7) і локальністю (rad)
import sys,json,numpy as np
from glrun2 import run,metrics
seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; res=[]
CF=[(8,0.0),(2,0.0),(8,0.02),(2,0.02)]
for s in seeds:
    r={'seed':s}
    h,p,l=run(s,3,steps,rr=0.0); r['F']=metrics(h,p,l)
    h,p,l=run(s,0,steps,rr=0.01,rad=2); r['S']=metrics(h,p,l)
    for rad,c in CF:
        h,p,l=run(s,1,steps,rr=0.01,rad=rad,cost=c); r['T%d_%g'%(rad,c)]=metrics(h,p,l)
    res.append(r); json.dump(res,open(out,'w'))
    print(s,'F',r['F']['fnew'],'S',r['S']['fnew'],' '.join('T%d_%g %d (rg %.1f)'%(a,b,r['T%d_%g'%(a,b)]['fnew'],r['T%d_%g'%(a,b)]['rgene']) for a,b in CF),flush=True)
