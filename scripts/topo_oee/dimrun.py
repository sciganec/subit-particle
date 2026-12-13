# E30/E31: Genelife-подібний CA на решітках розмірності 1..4 (валентність 8) і без геометрії; ген сприйнятої розмірності
import ctypes as C,numpy as np,sys,json,os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gl3.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def lattice(dims,offs):
    n=int(np.prod(dims)); idx=np.arange(n); co=np.array(np.unravel_index(idx,dims)).T
    out=np.zeros((n,len(offs)),np.int32)
    for m,o in enumerate(offs):
        c=(co+np.array(o))%np.array(dims); out[:,m]=np.ravel_multi_index(c.T,dims)
    return out
def offs(d):
    if d==1: return [(k,) for k in (1,2,3,4,-1,-2,-3,-4)]
    if d==2: return [(a,b) for a in(-1,0,1) for b in(-1,0,1) if a or b]
    if d==3: return [(a,b,c) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    if d==4: return [tuple(s*(i==j) for j in range(4)) for i in range(4) for s in(1,-1)]
def graph(d,seed=0):
    if d==0:
        rng=np.random.default_rng(seed); n=6561; return rng.integers(0,n,(n,8)).astype(np.int32)
    dims={1:(6561,),2:(81,81),3:(19,19,19),4:(9,9,9,9)}[d]; return lattice(dims,offs(d))
def lat4(): # 9^4 решітка; списки сусідства d=1..4 (валентність 8)
    D=(9,9,9,9); l1=lattice(D,[(k,0,0,0) for k in(1,2,3,4,-1,-2,-3,-4)])
    l2=lattice(D,[(a,b,0,0) for a in(-1,0,1) for b in(-1,0,1) if a or b])
    l3=lattice(D,[(a,b,c,0) for a in(-1,1) for b in(-1,1) for c in(-1,1)])
    l4=lattice(D,offs(4)); return np.stack([l1,l2,l3,l4])
def run(nbd,seed,mode,steps,E=200,mu=0.002,cap=0.25,dens=0.15,dm=0.02,initd=-1):
    nbd=np.ascontiguousarray(nbd,dtype=np.int32); nd=nbd.shape[0] if nbd.ndim==3 else 1; n=nbd.shape[-2]
    ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32); dh=np.zeros((ne,4),np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(cap),C.c_double(dens),C.c_double(dm),nbd.ctypes.data_as(ip),nd,initd,hist.ctypes.data_as(ip),pop.ctypes.data_as(ip),dh.ctypes.data_as(ip)); return hist,pop,dh
def metrics(hist,pop,mask,burn=.4,thr=20):
    ne=len(pop); seenP=set();newP=0;ever=set();newc=0;ph_h=[];H=[]
    for e in range(ne):
        h=hist[e]; idx=np.nonzero(h)[0]; cnt=h[idx]; tot=cnt.sum()
        if tot==0: ph_h.append({}); continue
        ph={}
        for g,c in zip(idx,cnt): ph[g&mask]=ph.get(g&mask,0)+c
        ph_h.append(ph); ps=set(ph); nn=len(ps-seenP); seenP|=ps
        if e>burn*ne: newP+=nn
        p=cnt/tot; H.append(float(-(p*np.log2(p)).sum()))
        rc=ph_h[-10:]; keys=set().union(*[set(c) for c in rc]); pers=[k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc))]
        for k in pers:
            if k not in ever:
                ever.add(k)
                if e>burn*ne: newc+=1
    return dict(newP=newP,fnew=newc,pop=float(np.mean(pop[-10:])),H=float(np.mean(H[-10:])) if H else 0.0)
if __name__=='__main__':
    which=sys.argv[1]; seeds=[int(x) for x in sys.argv[2].split(',')]; steps=int(sys.argv[3]); out=sys.argv[4]; res=[]
    if which=='sweep':
        G={d:graph(d) for d in (0,1,2,3,4)}
        for s in seeds:
            r={'seed':s}
            for d in G:
                ha,pa,_=run(G[d],s,1,steps); hs,ps,_=run(G[d],s,0,steps); r[d]={'A':metrics(ha,pa,0x1FF),'S':metrics(hs,ps,0x1FF)}
            res.append(r); json.dump(res,open(out,'w'))
            print(s,' '.join('d%d fnew %d/%d pop %.0f/%.0f'%(d,r[d]['A']['fnew'],r[d]['S']['fnew'],r[d]['A']['pop'],r[d]['S']['pop']) for d in G),flush=True)
    else: # 'evod': ген сприйнятої розмірності; initd=0 (1D) або -1
        nb=lat4(); initd=int(sys.argv[5])
        for s in seeds:
            r={'seed':s}
            for mode,nm in((2,'A'),(0,'S')):
                h,p,dh=run(nb,s,mode,steps,initd=initd); m=metrics(h,p,0x7FF); m['dfrac']=(dh[-10:].sum(0)/max(dh[-10:].sum(),1)).tolist(); r[nm]=m
            res.append(r); json.dump(res,open(out,'w'))
            print(s,'A fnew %d newP %d pop %.0f d %s | S fnew %d d %s'%(r['A']['fnew'],r['A']['newP'],r['A']['pop'],np.round(r['A']['dfrac'],2),r['S']['fnew'],np.round(r['S']['dfrac'],2)),flush=True)
