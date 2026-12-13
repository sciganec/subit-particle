# E28 (T6b, спрямована перев'язка): функціональні зв'язки — чи відбирає добір гени перев'язки, коли ребра = канали фуражування
import ctypes as C,numpy as np,sys,json,os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'tg.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def run(seed,mode,steps=10000,E=200,H=40,W=40,mu=0.02,rr=0.02,rad=8,patch=1.0,K=3,wc=0.002,worst=0):
    ne=steps//E; wh=np.zeros((ne,8),np.int32); fh=np.zeros((ne,9),np.int32); st=np.zeros((ne,5))
    L.run(H,W,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(rr),rad,C.c_double(patch),int(K),C.c_double(wc),int(worst),wh.ctypes.data_as(ip),fh.ctypes.data_as(ip),st.ctypes.data_as(C.POINTER(C.c_double))); return st
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; kw={}
    for kv in sys.argv[4:]: k,v=kv.split('='); kw[k]=float(v) if k in('mu','rr','patch','wc') else int(v)
    res=[]
    for s in seeds:
        r={'seed':s}
        for mode,nm in((3,'T'),(0,'F'),(2,'N')):
            st=run(s,mode,steps,**kw); m=st[-10:].mean(0); r[nm]=dict(pop=m[0],w=m[1],f=m[2],far=m[3],e=m[4])
        res.append(r); json.dump(res,open(out,'w'))
        print(s,' | '.join('%s pop %.0f w %.2f f %.2f far %.2f e %.2f'%(k,*[r[k][x] for x in('pop','w','f','far','e')]) for k in 'TFN'),flush=True)
