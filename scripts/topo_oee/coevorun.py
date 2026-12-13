# E34 (T7): спільна еволюція правила (S і B) і сприйнятої розмірності d vs еволюція правила на фіксованій d vs тінь
import ctypes as C,numpy as np,sys,json,os
from dimrun import lat4,metrics
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gl5.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def run(nbd,seed,mode,steps,E=200,mu=0.002,cap=0.25,dens=0.15,dm=0.02,initd=-1):
    nbd=np.ascontiguousarray(nbd,dtype=np.int32); nd=nbd.shape[0]; n=nbd.shape[1]
    ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32); dh=np.zeros((ne,4),np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(cap),C.c_double(dens),C.c_double(dm),nbd.ctypes.data_as(ip),nd,initd,hist.ctypes.data_as(ip),pop.ctypes.data_as(ip),dh.ctypes.data_as(ip)); return hist,pop,dh
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; nb=lat4(); res=[]
    for s in seeds:
        r={'seed':s}
        for mode,nm,init in((2,'C',-1),(3,'N',-1),(1,'R',1),(0,'S',-1)):
            h,p,dh=run(nb,s,mode,steps,initd=init); m=metrics(h,p,0xFFFF); m['dfrac']=(dh[-10:].sum(0)/max(dh[-10:].sum(),1)).tolist(); m2=metrics(h,p,0x1FF); m['fnew_S']=m2['fnew']; r[nm]=m
        res.append(r); json.dump(res,open(out,'w'))
        print(s,' | '.join('%s pop %.0f fnew %d fnewS %d newP %d H %.2f'%(k,r[k]['pop'],r[k]['fnew'],r[k]['fnew_S'],r[k]['newP'],r[k]['H']) for k in 'CNRS'),'| dC',np.round(r['C']['dfrac'],2),flush=True)
