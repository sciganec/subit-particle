# R0 / E43: метрики новизни, стійкі до рівня опису фенотипу, в екологічній моделі E35
import numpy as np,sys,json,zlib
from ecorun import run,topo,metrics,POP
LV={'L1 броня':lambda k:k&15,'L2 броня+n_атак':lambda k:(k&15)|(POP[k>>4]<<4),'L3 броня+4біти':lambda k:(k&15)|(((k>>4)&15)<<4),'L4 геном':lambda k:k}
def vec(k):
    k=k[k>0]-1
    if len(k)==0: return np.zeros(32)
    a=np.bincount(k&15,minlength=16)/len(k); A=((k>>4)[:,None]>>np.arange(16)[None,:])&1; return np.concatenate([a,A.mean(0)])
def archive_novelty(keys,gap=5):
    V=np.array([vec(x) for x in keys]); ne=len(V); nov=np.full(ne,np.nan)
    for e in range(gap,ne): nov[e]=np.min(np.linalg.norm(V[:e-gap+1]-V[e],axis=1))
    t=ne//3; return [float(np.nanmean(nov[gap:t])) if t>gap else float('nan'),float(np.nanmean(nov[t:2*t])),float(np.nanmean(nov[2*t:]))]
def eff_complexity(keys):
    out=[]
    for x in keys[-5:]:
        arm=np.where(x>0,(x-1)&15,255).astype(np.uint8); k=arm[arm<255]
        if len(k)==0: out.append(0); continue
        p=np.bincount(k,minlength=16)/len(k); p=p[p>0]; H=float(-(p*np.log2(p)).sum())/4
        ratio=min(1.0,len(zlib.compress(arm.tobytes(),9))/len(arm)); out.append(H*(1-ratio))
    return float(np.mean(out))
def lifetimes(keys,thr=8):
    life={}; first={}
    for e,x in enumerate(keys):
        k=x[x>0]-1; u,c=np.unique(k,return_counts=True)
        for g,n in zip(u.tolist(),c.tolist()):
            first.setdefault(g,e)
            if n>=thr: life[g]=life.get(g,0)+1
    return life,first
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; names=sys.argv[3].split(','); res=[]
    for nm in names:
        g=topo(nm); runs=[(s,run(g,s,1,20000),run(g,s,0,20000)) for s in seeds]
        # поріг нейтральної тривалості: 99-й перцентиль серед генотипів тіні (усі сіди)
        sl=[v for _,_,ks in runs for v in lifetimes(ks)[0].values()]; tau=float(np.percentile(sl,99)) if sl else 1.0
        for s,ka,ks in runs:
            r={'topo':nm,'seed':s,'tau':tau}
            for mode,kk in(('A',ka),('S',ks)):
                d={ 'levels':{l:metrics(kk,phen=f)['fnew'] for l,f in LV.items()},'novelty':archive_novelty(kk),'effc':eff_complexity(kk)}
                life,first=lifetimes(kk); ne=len(kk); nn=[g_ for g_,L in life.items() if L>tau]; d['nonneutral']=len(nn); d['nonneutral_new']=sum(1 for g_ in nn if first[g_]>0.4*ne); r[mode]=d
            res.append(r); json.dump(res,open(out,'w'))
        print(nm,'tau',tau,flush=True)
