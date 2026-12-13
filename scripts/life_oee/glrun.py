import ctypes as C,numpy as np,time,sys,json
L=C.CDLL('./gl.so'); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def run(seed,mode,steps=20000,E=200,H=64,W=64,mu=0.002,cap=0.25,dens=0.15,dm=0.02):
    ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32)
    L.run(H,W,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(cap),C.c_double(dens),C.c_double(dm),hist.ctypes.data_as(ip),pop.ctypes.data_as(ip)); return hist,pop
import os
MODE=int(os.environ.get('GMODE','1'))
def metrics(hist,pop,burn=.4,thr=20):
    ne=len(pop); G=[];P=[];H=[]
    seenG=set();seenP=set();newG=newP=0;ever=set();newc=0;hist_ph=[]
    for e in range(ne):
        h=hist[e]; idx=np.nonzero(h)[0]; cnt=h[idx]; tot=cnt.sum()
        if tot==0: hist_ph.append({}); continue
        gset=set(idx.tolist()); nn=len(gset-seenG); seenG|=gset
        if e>burn*ne: newG+=nn
        ph={}
        m=0x7FFF if MODE==2 else 0x1FF
        for g,c in zip(idx,cnt): ph[g&m]=ph.get(g&m,0)+c
        hist_ph.append(ph); pset=set(ph); npn=len(pset-seenP); seenP|=pset
        if e>burn*ne: newP+=npn
        p=cnt/tot; H.append(float(-(p*np.log2(p)).sum())); G.append(len(idx)); P.append(len(ph))
        rc=hist_ph[-10:]; keys=set().union(*[set(c) for c in rc]); pers=set(k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc)))
        for k in pers:
            if k not in ever:
                ever.add(k)
                if e>burn*ne: newc+=1
    return dict(newG=newG,newP=newP,fnew=newc,Hg=float(np.mean(H[-10:])),nG=float(np.mean(G[-10:])),nP=float(np.mean(P[-10:])),ever=len(ever),pop=float(np.mean(pop[-10:])),Pcum=len(seenP),Gcum=len(seenG))
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; kw={}
    for kv in sys.argv[4:]: k,v=kv.split('='); kw[k]=float(v)
    res=[]
    for s in seeds:
        r={}
        for mode,name in((MODE,'A'),(0,'S')):
            h,p=run(s,mode,steps,**kw); r[name]=metrics(h,p)
        res.append(dict(seed=s,**r)); json.dump(res,open(out,'w'))
        f=lambda x:'pop %.0f nG %.0f nP %.0f Hg %.2f newG %d newP %d fnew %d ever %d Pcum %d'%(x['pop'],x['nG'],x['nP'],x['Hg'],x['newG'],x['newP'],x['fnew'],x['ever'],x['Pcum'])
        print(s,'A',f(r['A']),'| S',f(r['S']),flush=True)
