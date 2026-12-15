# R4b / E48: незалежна міра придатності — результат проти фіксованої випадкової панелі геномів
import sys,json,numpy as np
from scipy.stats import spearmanr
from ecomatter import run
from ecorun import topo,POP
rng=np.random.default_rng(123); PN=2000
pa=rng.integers(0,16,PN); pA=rng.integers(0,1<<16,PN)
def fit(keys,c=0.6):
    out=[]
    for e in range(keys.shape[0]):
        k=keys[e]; k=k[k>0]-1
        if len(k)==0: out.append(np.nan); continue
        k=k[rng.integers(0,len(k),min(len(k),400))]; a=k&15; A=k>>4
        W=(((A[:,None]>>pa[None,:])&1)*(1-((pA[None,:]>>a[:,None])&1)))*(1-c*POP[A]/16.0)[:,None]
        L=(((pA[None,:]>>a[:,None])&1)*(1-((A[:,None]>>pa[None,:])&1)))*(1-c*POP[pA]/16.0)[None,:]
        out.append(float((W-L).mean()))
    return np.array(out)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]
    for nm in ['torus','sw05','sf30']:
        g=topo(nm)
        for s in seeds:
            r=dict(topo=nm,seed=s)
            for tag,m in (('A',1),('S',0)):
                f=fit(run(g,s,m,1.0)[0]); ok=~np.isnan(f); n=len(f)
                ep=np.arange(n)[ok]; fv=f[ok]; h=len(fv)//2
                r[tag]=dict(early=float(fv[:len(fv)//4].mean()),late=float(fv[-len(fv)//4:].mean()),rho=float(spearmanr(ep,fv)[0]))
            res.append(r); json.dump(res,open(out,'w'))
            print(nm,s,' '.join('%s early %.3f late %.3f rho %.2f'%(t,r[t]['early'],r[t]['late'],r[t]['rho']) for t in 'AS'),flush=True)
