# R2 / E44: динамічна топологія, що керується станами (network automata) в екологічній моделі
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo,metrics,POP
from ecometrics import LV,archive_novelty
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco2.so')); L.run.restype=C.c_long; ip=C.POINTER(C.c_int)
def run(nb0,seed,mode,tmode,q,steps=20000,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02,wl=3):
    nb=np.ascontiguousarray(nb0.copy(),dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int32)
    nre=L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip),tmode,C.c_double(q),wl)
    return keys,nb,nre
def gini(x):
    x=np.sort(x.astype(float)); n=len(x); return float((2*np.arange(1,n+1)-n-1).dot(x)/(n*x.sum())) if x.sum()>0 else 0.0
def desc(keys,nb,nre,n,steps):
    indeg=np.bincount(nb.ravel(),minlength=n); nov=archive_novelty(keys)
    return dict(L4=metrics(keys,phen=LV['L4 геном'])['fnew'],L3=metrics(keys,phen=LV['L3 броня+4біти'])['fnew'],L2=metrics(keys,phen=LV['L2 броня+n_атак'])['fnew'],novlr=float(nov[2]/nov[0]),nov=nov,gini=gini(indeg),maxdeg=int(indeg.max()),rew=float(nre)/(8*n))
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; names=sys.argv[3].split(','); res=[]; Q=float(sys.argv[4])
    for nm in names:
        g=topo(nm); n=g.shape[0]
        for s in seeds:
            r={'topo':nm,'seed':s}
            ka,na,re1=run(g,s,1,1,Q); r['closure']={'A':desc(ka,na,re1,n,20000)}; r['closure']['S']=desc(*run(g,s,0,1,Q),n,20000)
            ka,na,re2=run(g,s,1,2,Q); r['escape']={'A':desc(ka,na,re2,n,20000)}; r['escape']['S']=desc(*run(g,s,0,2,Q),n,20000)
            qc=max(re1,1)/(n*20000.0); ka,na,re3=run(g,s,1,3,qc); r['control']={'A':desc(ka,na,re3,n,20000)}; r['control']['S']=desc(*run(g,s,0,3,qc),n,20000)
            ka,na,re0=run(g,s,1,0,0.0); r['static']={'A':desc(ka,na,re0,n,20000)}; r['static']['S']=desc(*run(g,s,0,0,0.0),n,20000)
            res.append(r); json.dump(res,open(out,'w'))
            print(nm,s,' '.join('%s L4 %d/%d L3 %d novlr %.2f gini %.2f rew %.2f'%(k,r[k]['A']['L4'],r[k]['S']['L4'],r[k]['A']['L3'],r[k]['A']['novlr'],r[k]['A']['gini'],r[k]['A']['rew']) for k in('static','closure','escape','control')),flush=True)
