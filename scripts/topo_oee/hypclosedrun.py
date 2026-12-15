# E59: замкнена {3,8} (PSL(2,47), 6486 вершин, рід 1082) vs тор 81x81 vs випадковий граф: класи правил та екологія
import numpy as np,json,sys
from hypclosed import surface
from manifolds import nbrs,step
from ecorun import topo
H=surface(47); T=nbrs('torus',81,81); R=topo('random')
mode=sys.argv[1]; out=sys.argv[2]
if mode=='cls':
    def cls(g,B,S,seed,Tm=2000,dens=0.3):
        r=np.random.default_rng(seed); s=(r.random(len(g))<dens).astype(np.int8); ring=[]
        for t in range(Tm):
            s=step(s,g,B,S)
            if s.sum()==0: return 0,0.0
            h=hash(s.tobytes())
            for j,hh in enumerate(reversed(ring[-64:])):
                if hh==h: return (1 if j==0 else 2),float(s.mean())
            ring.append(h)
        return 3,float(s.mean())
    rng=np.random.default_rng(42); res=[]
    rules=[(int(sum((rng.random()<0.3)<<k for k in range(9))),int(sum((rng.random()<0.3)<<k for k in range(9)))) for _ in range(200)]+[(1<<3,(1<<2)|(1<<3))]
    for ri,(B,S) in enumerate(rules):
        r={'B':B,'S':S}
        for k,g in (('hyp',H),('torus',T),('random',R)): r[k]=cls(g,B,S,1000+ri)
        r['torus_b']=cls(T,B,S,7000+ri); res.append(r)
        if ri%20==19: json.dump(res,open(out,'w')); print(ri+1,flush=True)
    json.dump(res,open(out,'w'))
else:
    from ecomatter import run,desc
    res=[]
    for M in (1.0,2.5):
        for s in range(1,9):
            ka,_=run(H,s,1,M); ks,_=run(H,s,0,M); r=dict(M=M,seed=s,A=desc(ka),S=desc(ks)); res.append(r); json.dump(res,open(out,'w'))
            print(M,s,'alive %.3f'%r['A']['alive'],'L2 %d/%d L3 %d/%d L4 %d/%d novlr %.2f'%(r['A']['L2'],r['S']['L2'],r['A']['L3'],r['S']['L3'],r['A']['L4'],r['S']['L4'],r['A']['novlr']),flush=True)
