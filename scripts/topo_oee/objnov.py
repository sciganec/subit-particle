# E38 (H2): об'єктна новизна детермінованого CA без добору й геному
import ctypes as C,numpy as np,sys,json,os,scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from camap import graphs
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ca2.so')); L.run.restype=C.c_int
def snaps(nb,seed,B,S,T=6000,every=10,dens=0.15):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ns=T//every; sn=np.zeros((ns,n),np.uint8)
    L.run(n,T,every,C.c_uint64(seed),C.c_double(dens),B,S,nb.ctypes.data_as(C.POINTER(C.c_int)),sn.ctypes.data_as(C.POINTER(C.c_uint8))); return sn
def adjacency(nb):
    n=nb.shape[0]; r=np.repeat(np.arange(n),8); A=sp.coo_matrix((np.ones(len(r),np.uint8),(r,nb.ravel())),shape=(n,n)).tocsr(); return ((A+A.T)>0).astype(np.uint8).tocsr()
def objects(sn,A,minsize=3,maxsize=40):
    """повертає для кожного знімка словник {ключ_екземпляра: (розмір, сигнатура)}"""
    out=[]
    for s in sn:
        idx=np.nonzero(s)[0]
        if len(idx)==0: out.append({}); continue
        sub=A[idx][:,idx]; nc,lab=connected_components(sub,directed=False); d={}
        deg=np.asarray(sub.sum(1)).ravel()
        order=np.argsort(lab,kind='stable'); lab_s=lab[order]; cuts=np.flatnonzero(np.diff(lab_s))+1; groups=np.split(order,cuts)
        for g in groups:
            if minsize<=len(g)<=maxsize:
                key=hash(tuple(np.sort(idx[g]).tolist())); sig=(len(g),tuple(sorted(deg[g].tolist()))); d[key]=sig
        out.append(d)
    return out
def stats(obj,persist=5):
    ns=len(obj); first={}  # сигнатура -> перший знімок, де екземпляр із цією сигнатурою вже тримається persist знімків поспіль
    run={}
    for t in range(ns):
        cur=obj[t]; newrun={}
        for k,sig in cur.items():
            c=run.get(k,0)+1; newrun[k]=c
            if c==persist and sig not in first: first[sig]=t
        run=newrun
    ts=np.array(list(first.values())); sizes=np.array([s[0] for s in first])
    third=ns/3
    return dict(types=len(first),late=int((ts>=2*third).sum()) if len(ts) else 0,mid=int(((ts>=third)&(ts<2*third)).sum()) if len(ts) else 0,early=int((ts<third).sum()) if len(ts) else 0,maxsize=int(sizes.max()) if len(sizes) else 0)
if __name__=='__main__':
    out=sys.argv[1]; per=int(sys.argv[2]); G=graphs(); res=[]
    cam=json.load(open('/tmp/fam.json'))
    for k,g in G.items():
        A=adjacency(g); cand=[x for x in cam if (x[k][0]==3 and 0.01<x[k][3]/1e4<0.25) or (x[k][0] in(1,2) and x[k][1]>=500 and 0.003<x[k][2]/1e4<0.25)][:per]
        for x in cand:
            sn=snaps(g,3000+x['rule'],x['B'],x['S'],dens=0.15); st=stats(objects(sn,A)); st.update(topo=k,rule=x['rule'],dens=float(sn[-50:].mean())); res.append(st)
        json.dump(res,open(out,'w')); print(k,len(cand),'done',flush=True)
