import sys, json, time, numpy as np
H,W=32,64
GS=8
def setgeom(h,w,gs):
    global H,W,GS
    H,W,GS=h,w,gs
def place(pat_r,pat_b,B):
    g=np.zeros((B,H,W),np.int8)
    y0=H//2-GS//2
    g[:,y0:y0+GS,8:8+GS]=np.where(pat_r>0,1,0)
    g[:,y0:y0+GS,W-8-GS:W-8]=np.where(pat_b[:,:,::-1]>0,2,0)
    return g
def step(g):
    r=(g==1).astype(np.int8); b=(g==2).astype(np.int8)
    nr=np.zeros_like(r); nb=np.zeros_like(b)
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            if dy==0 and dx==0: continue
            nr+=np.roll(np.roll(r,dy,1),dx,2); nb+=np.roll(np.roll(b,dy,1),dx,2)
    n=nr+nb; alive=g>0
    surv=alive&((n==2)|(n==3)); born=(~alive)&(n==3)
    out=np.zeros_like(g); out[surv]=g[surv]
    out[born&(nr>nb)]=1; out[born&(nr<=nb)]=2
    return out
def play(pr,pb,T=200,desc=False):
    """pr,pb: (B,8,8) arrays 0/1. returns score from red's view in {-1,0,1} and optional descriptors for red"""
    B=len(pr); g=place(pr,pb,B)
    r0=(g==1).sum((1,2)); b0=(g==2).sum((1,2)); traj=[]
    for t in range(T):
        g=step(g)
        if desc and t in(49,99,149): traj.append((g==1).sum((1,2)))
    r=(g==1).sum((1,2)); b=(g==2).sum((1,2)); sc=(r-r0)-(b-b0)
    res=np.sign(sc)
    if desc:
        cols=((g==1).any(1)).sum(1)/W
        return res,dict(r=r,b=b,r0=r0,cols=cols,traj=traj)
    return res,None
REFS=None
def refs(rng,n=8,dens=0.35):
    return (rng.random((n,GS,GS))<dens).astype(np.int8)
def bench(P,idx,R,T=120):
    # play agents idx (red) vs each ref (blue), and swapped; return mean score 0..1
    tot=0; cnt=0
    for rf in R:
        A=P[idx]; Bp=np.repeat(rf[None],len(idx),0)
        s1,_=play(A,Bp,T); s2,_=play(Bp,A,T)
        tot+=((s1>0)+0.5*(s1==0)).sum()+((s2<0)+0.5*(s2==0)).sum(); cnt+=2*len(idx)
    return tot/cnt
def niche_of(P,ref,T=160):
    B=len(P); Bp=np.repeat(ref[None],B,0)
    res,d=play(P,Bp,T,desc=True)
    own=d['r']; grow=d['r']-d['r0']
    k1=np.digitize(own,[1,20,60,150]); k2=np.digitize(d['cols'],[0.2,0.5]); 
    k3=np.digitize(d['traj'][2]-d['traj'][0] if len(d['traj'])==3 else np.zeros(B),[-10,10])
    return list(zip(k1.tolist(),k2.tolist(),k3.tolist()))
def run(seed,steps,shadow=False,rates=None,N=40,K=20,E=25,burn=0.4,thr=4,T=200,snapk=1000):
    rng=np.random.default_rng(seed)
    P=(rng.random((N,GS,GS))<0.35).astype(np.int8)
    R=refs(np.random.default_rng(1234+seed)); ref=refs(np.random.default_rng(99),1)[0]
    hist=[]; ever=set(); newc=0; rec=[]; draws=0;dec=0; epd=[]
    seen=set(); cumd=[]; newd=0; snaps=[]
    for t in range(1,steps+1):
        a=np.zeros(K,int); b=np.zeros(K,int)
        for i in range(K):
            x,y=rng.choice(N,2,replace=False); a[i]=x; b[i]=y
        if not shadow:
            s1,_=play(P[a],P[b],T); s2,_=play(P[b],P[a],T); s=s1-s2   # a's score
        else:
            ph=min((t-1)//E,len(rates)-1); u=rng.random(K); s=np.where(u<rates[ph],0,np.where(rng.random(K)<0.5,1,-1))
        draws+=int((s==0).sum()); dec+=int((s!=0).sum())
        for i in range(K):
            if s[i]==0: continue
            w,l=(a[i],b[i]) if s[i]>0 else (b[i],a[i])
            child=P[w].copy(); p=8/GS**2 if rng.random()<0.1 else 2/GS**2
            flip=rng.random((GS,GS))<p; child=np.where(flip,1-child,child).astype(np.int8); P[l]=child
        if t%snapk==0:
            sc=[bench(P,np.array([i]),R) for i in range(N)]; snaps.append(P[int(np.argmax(sc))].copy())
        if t%E==0:
            epd.append(draws/max(1,draws+dec)); draws=dec=0
            nk=niche_of(P,ref); cnt={}
            for k in nk: cnt[k]=cnt.get(k,0)+1
            hist.append(cnt); recent=hist[-10:]
            keys=set().union(*[set(c) for c in recent])
            pers=set(k for k in keys if sum(1 for c in recent if c.get(k,0)>=thr)>=min(8,len(recent)))
            for k in pers:
                if k not in ever:
                    ever.add(k)
                    if t>burn*steps: newc+=1
            pt=np.array(list(cnt.values()),float)/N
            gset=set(P.reshape(N,-1).dot(1<<np.arange(64,dtype=np.uint64)).tolist()) if False else set(map(lambda r:r.tobytes(),P))
            nn=len(gset-seen); seen|=gset; cumd.append(len(seen))
            if t>burn*steps: newd+=nn
            idx=rng.choice(N,8,replace=False)
            anc=float('nan')
            if len(snaps)>=2:
                olds=[snaps[i] for i in rng.choice(len(snaps)-1,min(4,len(snaps)-1),replace=False)]
                anc=float(bench(P,idx,np.array(olds)))
            rec.append(dict(t=t,anc=anc,sk=float(bench(P,idx,R)),ncell=len(cnt),pers=len(pers),H=float(-(pt*np.log2(pt)).sum()),dens=float(P.mean())))
    return dict(seed=seed,shadow=shadow,fnew=newc,pers_end=len(pers),ever=len(ever),newg=newd,
                sk_end=float(np.mean([r['sk'] for r in rec[-4:]])),H_end=float(np.mean([r['H'] for r in rec[-4:]])),snaps=[x.tolist() for x in snaps],dens_end=float(np.mean([r['dens'] for r in rec[-4:]])),draw=epd,rec=rec)
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        t0=time.time(); a=run(s,steps); sh=run(s,steps,shadow=True,rates=a['draw'])
        res.append(dict(seed=s,A=a,S=sh))
        f=lambda d:'sk %.2f fnew %d pers %d ever %d newg %d H %.2f dens %.2f'%(d['sk_end'],d['fnew'],d['pers_end'],d['ever'],d['newg'],d['H_end'],d['dens_end'])
        print(s,'A',f(a),'| S',f(sh),round(time.time()-t0),flush=True); json.dump(res,open(out,'w'))

def archive(snaps,T=200):
    S=np.array(snaps,np.int8); n=len(S); M=np.zeros((n,n))
    for i in range(n):
        for j in range(i+1,n):
            s1,_=play(S[i:i+1],S[j:j+1],T); s2,_=play(S[j:j+1],S[i:i+1],T)
            M[i,j]=(s1[0]-s2[0])/2.0; M[j,i]=-M[i,j]
    later=[M[j,i] for i in range(n) for j in range(i+1,n)]
    return dict(later_wins=float(np.mean([x>0 for x in later])),later_loses=float(np.mean([x<0 for x in later])))
