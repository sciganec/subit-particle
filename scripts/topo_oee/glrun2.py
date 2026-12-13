import ctypes as C,numpy as np,sys,json,os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gl2.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def run(seed,mode,steps=10000,E=200,H=64,W=64,mu=0.002,cap=0.25,dens=0.15,dm=0.02,rr=0.01,rad=8,p0=0.0,cost=0.0):
    ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32); lr=np.zeros(ne)
    L.run(H,W,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(cap),C.c_double(dens),C.c_double(dm),C.c_double(rr),int(rad),C.c_double(p0),C.c_double(cost),hist.ctypes.data_as(ip),pop.ctypes.data_as(ip),lr.ctypes.data_as(C.POINTER(C.c_double))); return hist,pop,lr
def metrics(hist,pop,lr,mask=0xFFF,burn=.4,thr=20):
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
    # mean rewire gene at end
    h=hist[-1]; idx=np.nonzero(h)[0]; cnt=h[idx]; rg=float((((idx>>9)&7)*cnt).sum()/max(cnt.sum(),1))
    return dict(newP=newP,fnew=newc,ever=len(ever),pop=float(np.mean(pop[-10:])),H=float(np.mean(H[-10:])) if H else 0,lr=float(lr[-1]),rgene=rg)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; kw={}
    for kv in sys.argv[4:]: k,v=kv.split('='); kw[k]=float(v)
    res=[]
    for s in seeds:
        r={'seed':s}
        for mode,name in((1,'T'),(3,'F'),(4,'R'),(0,'S')):
            h,p,l=run(s,mode,steps,**kw); r[name]=metrics(h,p,l)
        res.append(r); json.dump(res,open(out,'w'))
        f=lambda x:'pop %.0f newP %d fnew %d ever %d H %.2f lr %.2f rg %.2f'%(x['pop'],x['newP'],x['fnew'],x['ever'],x['H'],x['lr'],x['rgene'])
        print(s,'T',f(r['T']),'| F',f(r['F']),'| R',f(r['R']),'| S',f(r['S']),flush=True)
