# E61: пряма перевірка гіпотези про частотнозалежну взаємодію: циклічна (броня-атака) vs транзитивна (вища броня перемагає)
import ctypes as C,numpy as np,sys,json,os
from ecorun import topo,metrics
from ecometrics import LV,archive_novelty
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco7.so')); L.run.restype=C.c_long; ip=C.POINTER(C.c_int)
def run(nb,seed,mode,M,imode,steps=20000,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip),C.c_double(M),C.c_double(diff),imode); return keys
def desc(keys):
    nov=archive_novelty(keys); alive=float(np.mean([(k>0).mean() for k in keys[-10:]]))
    d=dict(novlr=float(nov[2]/nov[0]),alive=alive)
    for k,v in LV.items(): d[k]=metrics(keys,phen=v)['fnew']
    return d
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; g=topo('torus')
    for imode in (0,1):
        for M in (1.0,2.5):
            for s in seeds:
                ka=run(g,s,1,M,imode); ks=run(g,s,0,M,imode); r=dict(imode=imode,M=M,seed=s,A=desc(ka),S=desc(ks)); res.append(r); json.dump(res,open(out,'w'))
                print(imode,M,s,'alive %.3f'%r['A']['alive'],' '.join('%s %d/%d'%(k[:2],r['A'][k],r['S'][k]) for k in LV),flush=True)
