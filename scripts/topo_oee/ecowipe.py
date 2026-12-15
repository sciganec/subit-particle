# R5b-мін / E51: локальні збурення (стирання куль радіуса rad кожні wev кроків) — патч-оборот
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo
from ecometrics import archive_novelty
from ecofit import fit
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco5.so')); L.run.restype=C.c_long; ip=C.POINTER(C.c_int)
def run(nb,seed,mode,wev,rad=3,M=1.0,steps=200000,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; keys=np.zeros((steps//E,n),np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip),C.c_double(M),C.c_double(diff),wev,rad); return keys
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; g=topo('torus')
    for wev in (0,250,50,10):
        for s in seeds:
            ka=run(g,s,1,wev); f=fit(ka); q=len(f)//5; seg=[float(np.nanmean(f[i*q:(i+1)*q])) for i in range(5)]
            nov=archive_novelty(ka); alive=float(np.mean([(k>0).mean() for k in ka[-10:]]))
            r=dict(wev=wev,seed=s,fifths=seg,novlr=float(nov[2]/nov[0]),alive=alive,distinct=int(len(np.unique(ka[-1][ka[-1]>0]))))
            res.append(r); json.dump(res,open(out,'w'))
            print(wev,s,' '.join('%.3f'%x for x in seg),'novlr %.2f alive %.3f distinct %d'%(r['novlr'],alive,r['distinct']),flush=True)
