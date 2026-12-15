# R5b / E52: груповий добір — спадкова ознака патча (множник вартості атаки), заміна слабшого за біомасою патча
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo
from ecometrics import archive_novelty
from ecofit import fit
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco6.so')); L.run.restype=C.c_long; ip=C.POINTER(C.c_int); dp=C.POINTER(C.c_double)
def run(nb,seed,wev,gm,M=1.0,steps=200000,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int32); tm=np.zeros(ne)
    L.run(n,steps,E,C.c_uint64(seed),1,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip),C.c_double(M),C.c_double(diff),wev,gm,tm.ctypes.data_as(dp)); return keys,tm
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; g=topo('torus')
    for tag,wev,gm in (('нема',0,0),('нейтр50',50,0),('добір50',50,1),('добір10',10,1)):
        for s in seeds:
            ka,tm=run(g,s,wev,gm); f=fit(ka); q=len(f)//5; seg=[float(np.nanmean(f[i*q:(i+1)*q])) for i in range(5)]
            nov=archive_novelty(ka); alive=float(np.mean([(k>0).mean() for k in ka[-10:]])); m=len(tm)//5
            r=dict(tag=tag,seed=s,fit=seg,trait=[float(tm[:m].mean()),float(tm[-m:].mean())],novlr=float(nov[2]/nov[0]),alive=alive,distinct=int(len(np.unique(ka[-1][ka[-1]>0]))))
            res.append(r); json.dump(res,open(out,'w'))
            print(tag,s,'fit last %.3f'%seg[-1],'trait %.2f->%.2f'%tuple(r['trait']),'novlr %.2f alive %.3f distinct %d'%(r['novlr'],alive,r['distinct']),flush=True)
