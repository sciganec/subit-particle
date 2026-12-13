# E25: статична топологія (частка p0 випадкових ребер: 0 = тор, 1 = випадковий 8-регулярний орграф), еволюція vs тінь
import sys,json,numpy as np
from glrun2 import run,metrics
seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; res=[]
for s in seeds:
    r={'seed':s}
    for p0 in (0.0,0.05,0.3,1.0):
        for mode,nm in((3,'A'),(0,'S')):
            h,p,l=run(s,mode,steps,rr=0.0,p0=p0); r['%s%g'%(nm,p0)]=metrics(h,p,l)
    res.append(r); json.dump(res,open(out,'w'))
    print(s,' '.join('p%g A/S fnew %d/%d newP %d/%d'%(p0,r['A%g'%p0]['fnew'],r['S%g'%p0]['fnew'],r['A%g'%p0]['newP'],r['S%g'%p0]['newP']) for p0 in (0.0,0.05,0.3,1.0)),flush=True)
