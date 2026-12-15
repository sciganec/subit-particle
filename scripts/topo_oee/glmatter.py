# E60: Genelife-подібний CA зі збереженням матерії (дефіцит) на тор / малий світ / хаби / замкнена {3,8} / випадковий
import ctypes as C,numpy as np,sys,json,os
from dimrun import metrics
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gl6.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int); dp=C.POINTER(C.c_double)
def run(nb,seed,mode,M,steps=10000,E=200,mu=0.002,dens=0.15,dm=0.02,diff=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32); dh=np.zeros((ne,4),np.int32); cons=np.zeros(1)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(1.0),C.c_double(dens),C.c_double(dm),nb.ctypes.data_as(ip),1,0,hist.ctypes.data_as(ip),pop.ctypes.data_as(ip),dh.ctypes.data_as(ip),C.c_double(M),C.c_double(diff),cons.ctypes.data_as(dp)); return hist,pop,cons[0]
def desc(h,p):
    m=metrics(h,p,0x1FF); return dict(fnew=m['fnew'],newP=m['newP'],pop=m['pop'],H=m['H'])
if __name__=='__main__':
    from ecorun import topo
    from hypclosed import surface
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; names=sys.argv[3].split(','); Ms=[float(x) for x in sys.argv[4].split(',')]; res=[]
    for nm in names:
        g=surface(47) if nm=='hyp' else topo(nm)
        for M in Ms:
            for s in seeds:
                ha,pa,ca=run(g,s,1,M); hs,ps,cs=run(g,s,0,M); r=dict(topo=nm,M=M,seed=s,cons=[ca,cs],A=desc(ha,pa),S=desc(hs,ps)); res.append(r); json.dump(res,open(out,'w'))
                print(nm,M,s,'cons %.3f/%.3f'%(ca,cs),'pop %.0f/%.0f'%(r['A']['pop'],r['S']['pop']),'fnew %d/%d newP %d/%d'%(r['A']['fnew'],r['S']['fnew'],r['A']['newP'],r['S']['newP']),flush=True)
