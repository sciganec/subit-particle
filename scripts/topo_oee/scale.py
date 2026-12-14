# E41: масштабування об'єктної новизни детермінованого CA з розміром системи (тор L x L, до ~6.4e5 вузлів)
import sys,json,numpy as np,time
from objnov import snaps,adjacency,objects,stats
from dimrun import lattice,offs
rules={'life':(8,12),'t456_396':(456,396)}
fam=json.load(open('/tmp/fam.json')); obj=json.load(open('/tmp/obj.json'))
tor=sorted([y for y in obj if y['topo']=='torus'],key=lambda y:-y['types'])[:3]
for y in tor:
    f=[x for x in fam if x['rule']==y['rule']][0]; rules['fam%d'%y['rule']]=(f['B'],f['S'])
out=sys.argv[1]; Ls=[int(x) for x in sys.argv[2].split(',')]; res=[]
for L in Ls:
    g=lattice((L,L),offs(2)); A=adjacency(g)
    for nm,(B,S) in rules.items():
        t0=time.time(); sn=snaps(g,4242,B,S,T=4000,every=50,dens=0.15); st=stats(objects(sn,A,maxsize=60),persist=3); st.update(L=L,n=L*L,rule=nm,sec=round(time.time()-t0,1)); res.append(st); json.dump(res,open(out,'w')); print(st,flush=True)
