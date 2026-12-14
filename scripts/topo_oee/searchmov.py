# E40: еволюційний пошук правил із багатими рухомими об'єктами на різних топологіях
import numpy as np,sys,json
from camap import graphs
from objnov import snaps,adjacency
from mover import run_one
def fit(g,A,B,S,seed=11,T=1500):
    r=run_one(snaps(g,seed,B,S,T=T,every=1,dens=0.15),A); return r['types']+0.5*r['maxperiod']/8,r
def mutate(B,S,rng):
    for k in range(9):
        if rng.random()<0.1: B^=1<<k
        if rng.random()<0.1: S^=1<<k
    return B,S
if __name__=='__main__':
    topos=sys.argv[1].split(','); out=sys.argv[2]; G=graphs(); res={}
    for t in topos:
        g=G[t]; A=adjacency(g); rng=np.random.default_rng(5); pop=[(8,12)]+[(int(rng.integers(0,512)),int(rng.integers(0,512))) for _ in range(19)]
        sc=[fit(g,A,*p)[0] for p in pop]; best=max(range(len(pop)),key=lambda i:sc[i]); hist=[max(sc)]
        for gen in range(10):
            b=pop[best]
            for _ in range(12):
                c=mutate(*b,rng); f=fit(g,A,*c)[0]
                if f>=sc[best]: pop.append(c); sc.append(f); best=len(pop)-1
            hist.append(sc[best])
        B,S=pop[best]; ev=[]
        for sd in (21,22,23):
            r=run_one(snaps(g,sd,B,S,T=3000,every=1,dens=0.15),A); ev.append(r)
        res[t]={'B':B,'S':S,'search_hist':hist,'init_mean':float(np.mean(sc[:20])),'eval':ev}
        json.dump(res,open(out,'w')); print(t,B,S,hist[0],hist[-1],[(e['types'],e['thirds']) for e in ev],flush=True)
