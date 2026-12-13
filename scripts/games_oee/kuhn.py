import numpy as np, json, sys, time
sig=lambda x:1/(1+np.exp(-x))
def ev1(A,B):   # exact EV for player1 using strategy A vs player2 using B (probabilities arrays of 12)
    b1,k1=A[0:3],A[3:6]; c2,p2=B[6:9],B[9:12]; t=0
    for i in range(3):
        for j in range(3):
            if i==j: continue
            w=1 if i>j else -1
            bet=b1[i]*(c2[j]*2*w+(1-c2[j])*1)
            chk=(1-b1[i])*(p2[j]*(k1[i]*2*w+(1-k1[i])*(-1))+(1-p2[j])*w)
            t+=bet+chk
    return t/6
def ev(A,B): return (ev1(A,B)-ev1(B,A))/2     # A's EV averaged over seats
NASH=np.array([1/3,0,1, 0,2/3,1, 0,1/3,1, 1/3,0,1]); NASH[0:3]=[1/3,0,1]
REF=dict(nash=NASH,allin=np.ones(12),tight=np.array([0,0,1, 0,0,1, 0,0,1, 0,0,1.]),rand=np.full(12,.5))
BINS=[0,2,4,7,8,9]
def fp(P): return tuple(int(min(2,x*3)) for x in P[BINS])
def duel(A,B,rng,sd=0.11,dz=0.03):
    x=ev(A,B)+rng.normal(0,sd); return 0 if abs(x)<dz else (1 if x>0 else -1)
def run(seed,steps,shadow=False,rates=None,N=40,mut=.3,big=1.5,bigp=.1,E=250,thr=4,burn=.4):
    rng=np.random.default_rng(seed); L=rng.normal(0,1,(N,12)); hist=[];ever=set();newc=0;seen=set();newp=0;Hh=[];epd=[];snaps=[];dr=dc=0;rec=[]
    for t in range(1,steps+1):
        a,b=rng.choice(N,2,replace=False)
        if not shadow: s=duel(sig(L[a]),sig(L[b]),rng)
        else:
            ph=min((t-1)//E,len(rates)-1); s=0 if rng.random()<rates[ph] else (1 if rng.random()<.5 else -1)
        if s==0: dr+=1
        else:
            dc+=1; w,l=(a,b) if s>0 else (b,a); L[l]=L[w]+rng.normal(0,big if rng.random()<bigp else mut,12)
        if t%(steps//12)==0: snaps.append(L.mean(0).copy())
        if t%E==0:
            epd.append(dr/max(1,dr+dc)); dr=dc=0; cnt={}
            for i in range(N): f=fp(sig(L[i])); cnt[f]=cnt.get(f,0)+1
            hist.append(cnt); rc=hist[-10:]; keys=set().union(*[set(c) for c in rc])
            pers=set(k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc)))
            for k in pers:
                if k not in ever:
                    ever.add(k); newc+= t>burn*steps
            nn=len(set(cnt)-seen); seen|=set(cnt); newp+= nn if t>burn*steps else 0
            p=np.array(list(cnt.values()),float)/N; Hh.append(float(-(p*np.log2(p)).sum()))
            rec.append({k:float(np.mean([ev(sig(L[i]),R) for i in range(N)])) for k,R in REF.items()})
    return dict(hist=[{str(a):b for a,b in c.items()} for c in hist],fnew=newc,newp=newp,H=float(np.mean(Hh[-4:])),ever=len(ever),draw=epd,snaps=[s.tolist() for s in snaps],
        ev_end={k:float(np.mean([r[k] for r in rec[-4:]])) for k in REF},expl=float(np.mean([ -min(ev(R,sig(L[i])) for R in [np.eye(12)[0]*0+x for x in (np.random.default_rng(0).random((200,12)))]) for i in range(N)])))
def archive(snaps):
    S=[sig(np.array(s)) for s in snaps]; n=len(S); later=[ev(S[j],S[i]) for i in range(n) for j in range(i+1,n)]
    return float(np.mean([x>0 for x in later]))
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        t0=time.time(); a=run(s,steps); sh=run(s,steps,True,a['draw']); la,ls=archive(a['snaps']),archive(sh['snaps'])
        res.append(dict(seed=s,A=a,S=sh,later_A=la,later_S=ls)); json.dump(res,open(out,'w'))
        print(s,'A ev',{k:round(v,2) for k,v in a['ev_end'].items()},'fnew',a['fnew'],'newp',a['newp'],'H',round(a['H'],2),'later',round(la,2),'| S ev',{k:round(v,2) for k,v in sh['ev_end'].items()},'fnew',sh['fnew'],'newp',sh['newp'],'H',round(sh['H'],2),'later',round(ls,2),round(time.time()-t0),flush=True)
