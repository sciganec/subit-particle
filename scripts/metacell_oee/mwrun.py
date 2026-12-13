import ctypes as C,numpy as np,time,sys,json,os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mw.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int); fp=C.POINTER(C.c_float)
def run(seed,mode,steps=20000,E=200,H=40,W=40,mu=0.01,rho=0.003,dmg=1.0,mem=1):
    ne=steps//E; ch=np.zeros((ne,16384),np.int32); pop=np.zeros(ne,np.int32); act=np.zeros(ne,np.float32); gd=np.zeros(ne,np.float32); ge=np.zeros(ne,np.float32)
    L.run(H,W,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(rho),C.c_double(dmg),mem,ch.ctypes.data_as(ip),pop.ctypes.data_as(ip),act.ctypes.data_as(fp),gd.ctypes.data_as(fp),ge.ctypes.data_as(fp)); return ch,pop,act,gd,ge
def metrics(ch,pop,gd,ge,burn=.4,thr=3):
    ne=len(pop); seen=set(); newc=0; ever=set(); hist=[]; Hh=[]; newP=0
    for e in range(ne):
        idx=np.nonzero(ch[e])[0]; cnt=ch[e][idx]; c={int(i):int(x) for i,x in zip(idx,cnt)}; hist.append(c)
        nn=len(set(c)-seen); seen|=set(c)
        if e>burn*ne: newP+=nn
        rc=hist[-10:]; keys=set().union(*[set(x) for x in rc]); pers=set(k for k in keys if sum(1 for x in rc if x.get(k,0)>=thr)>=min(8,len(rc)))
        for k in pers:
            if k not in ever:
                ever.add(k)
                if e>burn*ne: newc+=1
        if cnt.sum(): p=cnt/cnt.sum(); Hh.append(float(-(p*np.log2(p)).sum()))
    return dict(pop=float(np.mean(pop[-10:])),extinct=bool(pop[-1]==0),ncls=float(np.mean([len(h) for h in hist[-10:]])),Hc=float(np.mean(Hh[-10:])) if Hh else 0.0,fnew=newc,newP=newP,ever=len(ever),cum=len(seen),gdiv=float(np.mean(gd[-10:])),gent=float(np.mean(ge[-10:])))
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; kw={}
    for kv in sys.argv[4:]: k,v=kv.split('='); kw[k]=float(v) if '.' in v else int(v)
    res=[]
    for s in seeds:
        r={}
        for mode,name in((1,'A'),(0,'S')):
            ch,pop,act,gd,ge=run(s,mode,steps,**kw); r[name]=metrics(ch,pop,gd,ge); r[name]['act']=float(np.mean(act[-10:]))
        res.append(dict(seed=s,**r)); json.dump(res,open(out,'w'))
        f=lambda x:'pop %.0f ncls %.1f Hc %.2f fnew %d newP %d ever %d cum %d gdiv %.0f gent %.2f act %.2f'%(x['pop'],x['ncls'],x['Hc'],x['fnew'],x['newP'],x['ever'],x['cum'],x['gdiv'],x['gent'],x['act'])
        print(s,'A',f(r['A']),'| S',f(r['S']),flush=True)
