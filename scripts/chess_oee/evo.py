import sys, json, time, numpy as np
sys.path.insert(0,'.')
from cc import game, NF, set_phase
def ref_agents():
    mat=np.zeros(NF); mat[:5]=[100,320,330,500,900]
    cen=mat.copy(); cen[11:17]=[10,20,20,10,10,0]; cen[5:11]=[20,5,5,10,5,0]
    rnd=np.zeros(NF)
    return dict(mat=mat,cen=cen,rnd=rnd)
REF=ref_agents()
def play2(Wa,Wb,seed,depth=1,noise=5.0,maxply=160):
    """two games (colours swapped); returns score of A in [0,2] and info"""
    r1=game(Wa,Wb,depth,noise,seed,maxply); r2=game(Wb,Wa,depth,noise,seed+1,maxply)
    return (1+r1[0])/1.0*0.5*2/2 + 0 , r1, r2
def score(Wa,Wb,seed,depth=1,noise=5.0):
    r1=game(Wa,Wb,depth,noise,seed); r2=game(Wb,Wa,depth,noise,seed+1)
    return (r1[0]-r2[0])  # in -2..2 from A's view
FPMODE=[1]
def fingerprint(W,seed=777,depth=1):
    if FPMODE[0]==1:
        r,mv,_,_=game(W,REF['mat'],depth,5.0,seed,maxply=9)
        return tuple(mv[:5])
    # dense: white repertoire (4 moves) vs two opponents plus black replies (3 moves) vs 'mat' and 'cen'
    out=[]
    for name in('mat','cen'):
        r,mv,_,_=game(W,REF[name],depth,5.0,seed,maxply=8); out+=mv[0::2][:4]
        r,mv,_,_=game(REF[name],W,depth,5.0,seed+1,maxply=7); out+=mv[1::2][:3]
    return tuple(out)
def run(seed,steps,shadow=False,rates=None,N=40,mut=8.0,bigp=0.1,big=30.0,init=30.0,E=250,thr=4,burn=0.4,depth=1,nbench=6,snapk=1000,local=0.0,fpmode=1,phase=0,verbose=False):
    FPMODE[0]=fpmode; set_phase(phase); G=NF*(2 if phase else 1)
    global REF
    REF={k:(np.concatenate([v,v]) if phase else v) for k,v in ref_agents().items()}
    rng=np.random.default_rng(seed)
    P=rng.normal(0,init,(N,G)).astype(np.float32)
    recs=[]; pers_hist=[]; ever=set(); first={}; newc=0; draws=0; dec=0; epdraw=[]; ad_hist=[]
    t0=time.time(); snaps=[]; seen={1:set(),2:set()}; cumd={1:[],2:[]}; Hh={1:[],2:[]}; newp={1:[],2:[]}
    fpc=[fingerprint(P[i]) for i in range(N)]
    for t in range(1,steps+1):
        a,b=rng.choice(N,2,replace=False)
        if local>0 and rng.random()<local:
            same=[j for j in range(N) if j!=a and fpc[j]==fpc[a]]
            if same: b=same[rng.integers(len(same))]
        if not shadow:
            s=score(P[a],P[b],seed*1000003+t*3,depth)
            if s==0: draws+=1
            else: dec+=1
        else:
            ph=min((t-1)//E,len(rates)-1); pd=rates[ph]
            u=rng.random()
            s=0 if u<pd else (1 if rng.random()<0.5 else -1)
            if s==0: draws+=1
            else: dec+=1
        if s!=0:
            w,l=(a,b) if s>0 else (b,a)
            child=P[w].copy()
            if rng.random()<bigp: child+=rng.normal(0,big,G)
            else: child+=rng.normal(0,mut,G)
            P[l]=child; fpc[l]=fingerprint(child)
        if t%snapk==0: snaps.append(P.mean(0).tolist())
        if t%E==0:
            ep=t//E
            epdraw.append(draws/max(1,draws+dec)); draws=dec=0
            # behaviour niches
            fps=[fingerprint(P[i]) for i in range(N)]
            keep=FPMODE[0]
            for md in(1,2):
                FPMODE[0]=md; f2=[fingerprint(P[i]) for i in range(N)]
                c2={}
                for f in f2: c2[f]=c2.get(f,0)+1
                p=np.array(list(c2.values()),float)/N; Hh[md].append(float(-(p*np.log2(p)).sum()))
                nn=len([f for f in c2 if f not in seen[md]]); newp[md].append(nn); seen[md].update(c2); cumd[md].append(len(seen[md]))
            FPMODE[0]=keep
            cnt={}
            for f in fps: cnt[f]=cnt.get(f,0)+1
            pers_hist.append(cnt)
            recent=pers_hist[-10:]
            keys=set().union(*[set(c) for c in recent])
            pers=set(k for k in keys if sum(1 for c in recent if c.get(k,0)>=thr)>=min(8,len(recent)) )
            for k in pers:
                if k not in ever:
                    ever.add(k); first[k]=ep
                    if t>burn*steps: newc+=1
            # external skill: vs benchmark agents, nbench agents x 2 games
            idx=rng.choice(N,nbench,replace=False)
            sk={}
            for name,Wr in REF.items():
                sc=0
                for i in idx: sc+=score(P[i],Wr,seed*77+t+i,depth)
                sk[name]=sc/(nbench*4.0)+0.5   # 0..1
            # adopted features: |mean|/sd>2
            m=P.mean(0); sd=P.std(0)+1e-6
            ad=int(((np.abs(m)/sd)>2.0).sum())
            ad_hist.append(ad)
            recs.append(dict(ep=ep,niches=len(cnt),pers=len(pers),draw=epdraw[-1],sk=sk,adopt=ad,matw=[float(x) for x in m[:5]]))
            if verbose: print(ep,len(cnt),len(pers),round(epdraw[-1],2),{k:round(v,2) for k,v in sk.items()},ad,flush=True)
    res=dict(seed=seed,shadow=shadow,pers_end=len(pers),ever=len(ever),fnew=newc,
             sk_end={k:float(np.mean([r['sk'][k] for r in recs[-4:]])) for k in REF},adopt_end=float(np.mean(ad_hist[-4:])),
             draw=epdraw,rec=recs,time=time.time()-t0)
    res['phdiv']=float(np.abs(P[:,:NF].mean(0)-P[:,NF:].mean(0)).mean()) if phase else 0.0; res['P']=P.round(2).tolist(); res['snaps']=snaps; res['H']=Hh; res['newp']=newp; res['cumd']=cumd
    return res
if __name__=='__main__':
    a=run(1,int(sys.argv[1]),verbose=True)
    print({k:v for k,v in a.items() if k not in('rec','P','draw')})
