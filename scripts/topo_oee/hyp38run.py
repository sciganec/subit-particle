# E58b: класи динаміки 200 випадкових правил на {3,8} (шматок 7003, мертва межа) vs пласка 84x84 (мертва межа) vs тор 84x84
import numpy as np,json,sys
from hyp38 import full_graph
from manifolds import nbrs,step
pos,H,_deg=full_graph(7000); n=len(H)
W=int(np.sqrt(n)); deg=(H>=0).sum(1); _r=np.random.default_rng(3); _T=nbrs('torus',W,W); _d=_r.permutation(np.resize(deg,len(_T))); _C=_T.copy()
for _i in range(len(_T)): _C[_i,_r.permutation(8)[:8-_d[_i]]]=-1
G={'hyp38':H,'plane':nbrs('plane',W,W),'torus':_T,'deg_ctl':_C}
core=(H>=0).all(1)
def cls(g,B,S,seed,T=2000,dens=0.3):
    rng=np.random.default_rng(seed); s=(rng.random(len(g))<dens).astype(np.int8); ring=[]
    for t in range(T):
        s=step(s,g,B,S)
        if s.sum()==0: return 0,0.0
        h=hash(s.tobytes())
        for j,hh in enumerate(reversed(ring[-64:])):
            if hh==h: return (1 if j==0 else 2),float(s.mean())
        ring.append(h)
    return 3,float(s.mean())
rng=np.random.default_rng(42); nr=int(sys.argv[1]); res=[]
rules=[(int(sum((rng.random()<0.3)<<k for k in range(9))),int(sum((rng.random()<0.3)<<k for k in range(9)))) for _ in range(nr)]+[(1<<3,(1<<2)|(1<<3))]
for ri,(B,S) in enumerate(rules):
    r={'B':B,'S':S}
    for k,g in G.items(): r[k]=cls(g,B,S,1000+ri)
    r['torus_b']=cls(G['torus'],B,S,7000+ri); res.append(r)
    if ri%10==9: json.dump(res,open(sys.argv[2],'w')); print(ri+1,flush=True)
json.dump(res,open(sys.argv[2],'w'))
