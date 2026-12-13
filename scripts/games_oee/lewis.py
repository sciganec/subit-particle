import numpy as np, json, sys, time
S=4;M=6
def sm(x): e=np.exp(x-x.max(-1,keepdims=True)); return e/e.sum(-1,keepdims=True)
def unpack(g): return sm(g[:S*M].reshape(S,M)), sm(g[S*M:].reshape(M,S))
def succ(a,b):  # a speaks, b listens: expected success
    sa,_=unpack(a); _,rb=unpack(b); return float(np.mean([ (sa[s]*rb[:,s]).sum() for s in range(S)]))
def pay(a,b): return (succ(a,b)+succ(b,a))/2
def conv(g): sa,ra=unpack(g); return tuple(int(x) for x in sa.argmax(1))
def run(seed,steps,shadow=False,rates=None,N=40,mut=.3,big=1.5,bigp=.1,E=250,thr=4,burn=.4,sd=.05):
    rng=np.random.default_rng(seed); P=rng.normal(0,1,(N,2*S*M)); hist=[];ever=set();newc=0;seen=set();newp=0;Hh=[];epd=[];dr=dc=0;suc=[]
    for t in range(1,steps+1):
        a,b,c=rng.choice(N,3,replace=False)
        if not shadow:
            x=pay(P[a],P[c])+rng.normal(0,sd); y=pay(P[b],P[c])+rng.normal(0,sd); s=0 if abs(x-y)<.01 else (1 if x>y else -1)
        else:
            ph=min((t-1)//E,len(rates)-1); s=0 if rng.random()<rates[ph] else (1 if rng.random()<.5 else -1)
        if s==0: dr+=1
        else:
            dc+=1; w,l=(a,b) if s>0 else (b,a); P[l]=P[w]+rng.normal(0,big if rng.random()<bigp else mut,2*S*M)
        if t%E==0:
            epd.append(dr/max(1,dr+dc)); dr=dc=0; cnt={}
            for i in range(N): k=conv(P[i]); cnt[k]=cnt.get(k,0)+1
            hist.append(cnt); rc=hist[-10:]; keys=set().union(*[set(c) for c in rc])
            pers=set(k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc)))
            for k in pers:
                if k not in ever: ever.add(k); newc+= t>burn*steps
            nn=len(set(cnt)-seen); seen|=set(cnt); newp+= nn if t>burn*steps else 0
            p=np.array(list(cnt.values()),float)/N; Hh.append(float(-(p*np.log2(p)).sum()))
            suc.append(float(np.mean([pay(P[i],P[j]) for i in range(0,N,4) for j in range(2,N,5) if i!=j])))
    return dict(hist=[{str(a):b for a,b in c.items()} for c in hist],fnew=newc,newp=newp,H=float(np.mean(Hh[-4:])),ever=len(ever),suc=float(np.mean(suc[-4:])),draw=epd,ndial=len(cnt))
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; res=[]
    for s in seeds:
        t0=time.time(); a=run(s,steps); sh=run(s,steps,True,a['draw']); res.append(dict(seed=s,A=a,S=sh)); json.dump(res,open(sys.argv[3],'w'))
        f=lambda x:'suc %.2f fnew %d newp %d H %.2f ever %d ndial %d'%(x['suc'],x['fnew'],x['newp'],x['H'],x['ever'],x['ndial'])
        print(s,'A',f(a),'| S',f(sh),round(time.time()-t0),flush=True)
