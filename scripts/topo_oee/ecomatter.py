# R3 / E45: екологія зі збереженням матерії на різних топологіях
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo,metrics
from ecometrics import LV,archive_novelty
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco3.so')); L.run.restype=C.c_long; ip=C.POINTER(C.c_int)
def run(nb,seed,mode,M,steps=20000,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int32)
    tot=L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip),C.c_double(M),C.c_double(diff))
    return keys,tot/1000.0/n
def desc(keys):
    nov=archive_novelty(keys); alive=float(np.mean([(k>0).mean() for k in keys[-10:]]))
    return dict(L4=metrics(keys,phen=LV['L4 геном'])['fnew'],L3=metrics(keys,phen=LV['L3 броня+4біти'])['fnew'],L2=metrics(keys,phen=LV['L2 броня+n_атак'])['fnew'],novlr=float(nov[2]/nov[0]),alive=alive)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; names=sys.argv[3].split(','); Ms=[float(x) for x in sys.argv[4].split(',')]; res=[]
    for nm in names:
        g=topo(nm)
        for M in Ms:
            for s in seeds:
                ka,ta=run(g,s,1,M); ks,ts=run(g,s,0,M); r={'topo':nm,'M':M,'seed':s,'cons':[ta,ts],'A':desc(ka),'S':desc(ks)}; res.append(r); json.dump(res,open(out,'w'))
                print(nm,M,s,'cons %.3f/%.3f (M=%.1f)'%(ta,ts,M),'alive %.2f'%r['A']['alive'],'L4 %d/%d L3 %d L2 %d novlr %.2f'%(r['A']['L4'],r['S']['L4'],r['A']['L3'],r['A']['L2'],r['A']['novlr']),flush=True)
