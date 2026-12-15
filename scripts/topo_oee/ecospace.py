# R5a / E50: розмір простору геномів (K біт броні, W=2^K біт атаки) і плато придатності
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco4.so')); L.run.restype=C.c_long
ip=C.POINTER(C.c_int); lp=C.POINTER(C.c_int64)
def run(nb,K,seed,mode,M=1.0,steps=400000,E=400,mu=0.01,c=0.6,birth=0.5,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int64)
    L.run(K,n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(lp),C.c_double(M),C.c_double(diff)); return keys
def pop(x): 
    x=x.copy(); c=np.zeros(x.shape,int)
    while x.any(): c+=(x&1).astype(int); x>>=1
    return c
rng=np.random.default_rng(7)
def fit(keys,K,c=0.6,PN=1500):
    W=1<<K; pa=rng.integers(0,W,PN); pA=rng.integers(0,1<<W,PN,dtype=np.int64) if W<=32 else None
    ppc=pop(pA); out=[]
    for e in range(0,keys.shape[0],keys.shape[0]//20):
        k=keys[e]; k=k[k>0]-1
        if len(k)==0: out.append(np.nan); continue
        k=k[rng.integers(0,len(k),min(len(k),300))]; a=k&(W-1); A=k>>K; pc=pop(A)
        W_=(((A[:,None]>>pa[None,:])&1)*(1-((pA[None,:]>>a[:,None])&1)))*(1-c*pc/W)[:,None]
        L_=(((pA[None,:]>>a[:,None])&1)*(1-((A[:,None]>>pa[None,:])&1)))*(1-c*ppc/W)[None,:]
        out.append(float((W_-L_).mean()))
    return np.array(out)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; g=topo('torus')
    for K in (3,4,5):
        for s in seeds:
            ka=run(g,K,s,1); ks=run(g,K,s,0); fa=fit(ka,K); fs=fit(ks,K); q=len(fa)//4
            r=dict(K=K,seed=s,A=fa.tolist(),S=fs.tolist(),alive=float((ka[-1]>0).mean()),ndist=int(len(np.unique(ka[-1][ka[-1]>0]))))
            res.append(r); json.dump(res,open(out,'w'))
            print(K,s,'A quarters',' '.join('%.3f'%np.nanmean(fa[i*q:(i+1)*q]) for i in range(4)),'S last %.3f'%np.nanmean(fs[-q:]),'alive %.3f distinct %d'%(r['alive'],r['ndist']),flush=True)
