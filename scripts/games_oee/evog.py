import sys, json, time, numpy as np
sys.path.insert(0,'.')
from gm import play, NF
def refs(game):
    n=NF[game]; z=np.zeros(n)
    if game=='c4':
        hand=np.zeros(n); hand[84:87]=[1,4,20]; hand[87:90]=[-1,-4,-20]
        cen=np.zeros(n)
        for c in range(7):
            for r in range(6): cen[c*6+r]=2-abs(c-3)*0.6
        return dict(zero=z,cen=cen,hand=hand)
    if game=='c4n':
        def lin(w):
            W=np.zeros(n); H=8; row=np.array(w[:90],float).copy(); row[84:90]=row[84:90]/0.2
            eps=0.01; W[:90]=row*eps; W[90*H+H]=1.0/eps; return W
        hand=np.zeros(90); hand[84:87]=[1,4,20]; hand[87:90]=[-1,-4,-20]
        cen=np.zeros(90)
        for c in range(7):
            for r in range(6): cen[c*6+r]=2-abs(c-3)*0.6
        return dict(zero=z,cen=lin(cen),hand=lin(hand))
    if game=='chk':
        mat=np.zeros(n); mat[0:32]=1; mat[32:64]=1.6; mat[64:96]=-1; mat[96:128]=-1.6
        adv=mat.copy()
        for rr in range(8):
            for k in range(4): adv[rr*4+k]+=0.1*rr; adv[64+rr*4+k]-=0.1*rr
        mob=mat.copy(); mob[128]=0.1
        return dict(zero=z,mat=mat,adv=adv,mob=mob)
    if game=='gomoku':
        cen=np.zeros(n)
        for r in range(9):
            for c in range(9): cen[r*9+c]=1.0-0.2*max(abs(r-4),abs(c-4))
        win=np.zeros(n); win[162:165]=[1,5,25]; win[165:168]=[-1,-6,-30]
        both=win.copy(); both[:81]=cen[:81]*0.3
        return dict(zero=z,cen=cen,win=win,both=both)
    if game=='dots':
        gr=np.zeros(n); gr[40]=1.0; gr[41]=0.5
        ch=gr.copy(); ch[42]=-0.1; ch[41]=1.0
        return dict(zero=z,greedy=gr,chain=ch)
    if game=='go5':
        area=np.zeros(n); area[53]=1.0
        cap=np.zeros(n); cap[52]=2.0; cap[53]=0.2
        lib=np.zeros(n); lib[50]=0.3; lib[52]=1.0; lib[53]=0.3; lib[51]=0.5
        return dict(zero=z,area=area,cap=cap,lib=lib)
    if game=='hex':
        path=np.zeros(n); path[-1]=1.0
        cen=np.zeros(n)
        for r in range(7):
            for c in range(7): cen[r*7+c]=1.0-0.25*max(abs(r-3),abs(c-3))
        both=cen.copy(); both[-1]=1.0
        return dict(zero=z,cen=cen,path=path)
    # othello: positional table + mobility
    pos=np.array([100,-20,10,5,5,10,-20,100, -20,-50,-2,-2,-2,-2,-50,-20, 10,-2,1,1,1,1,-2,10, 5,-2,1,0,0,1,-2,5]*1,float)
    full=np.concatenate([pos,pos[::-1][:0]]) if False else None
    t=np.zeros(64); rows=[[100,-20,10,5,5,10,-20,100],[-20,-50,-2,-2,-2,-2,-50,-20],[10,-2,1,1,1,1,-2,10],[5,-2,1,0,0,1,-2,5]]
    for r in range(8):
        rr=rows[r if r<4 else 7-r]
        for c in range(8): t[r*8+c]=rr[c]
    pos_ref=np.zeros(n); pos_ref[:64]=t/20.0; pos_ref[128]=1.0
    mob=np.zeros(n); mob[128]=2.0
    return dict(zero=z,mob=mob,pos=pos_ref)
def duel(game,A,B,seed,depth,noise):
    r1,_=play(game,A,B,depth,noise,seed); r2,_=play(game,B,A,depth,noise,seed+1)
    return r1-r2   # from A's view, -2..2
def fingerprint(game,W,REF,depth,noise,seed=777):
    out=[]
    r,mv=play(game,W,REF,depth,noise,seed); out+=mv[:5:2]+mv[1:5:2] if False else mv[0:6:2]
    r,mv=play(game,REF,W,depth,noise,seed+1); out+=mv[1:7:2]
    return tuple(out)
def run(game,seed,steps,shadow=False,rates=None,N=40,mut=0.15,bigp=0.1,big=0.5,init=0.5,E=250,thr=4,burn=0.4,depth=2,noise=0.3,snapk=None,nbench=6,nov=0,lam=1.5):
    rng=np.random.default_rng(seed); n=NF[game]; REF=refs(game); fref=REF[{'c4':'hand','oth':'pos','hex':'path','c4n':'hand','chk':'mat','gomoku':'win','dots':'greedy','go5':'area'}[game]]
    P=rng.normal(0,init,(N,n)).astype(np.float32); snapk=snapk or max(1,steps//12)
    fps=[fingerprint(game,P[i],fref,depth,noise) for i in range(N)] if nov else None
    hist=[]; ever=set(); newc=0; rec=[]; draws=dec=0; epd=[]; seen=set(); newp=0; snaps=[]; Hh=[]
    for t in range(1,steps+1):
        a,b=rng.choice(N,2,replace=False)
        if not shadow:
            s=duel(game,P[a],P[b],seed*1000003+t*3,depth,noise)
            if nov:
                cn={}
                for f in fps: cn[f]=cn.get(f,0)+1
                ra=1-cn[fps[a]]/N; rb=1-cn[fps[b]]/N
                if nov==1:
                    x=s+lam*(ra-rb); s=0 if abs(x)<0.05 else (1 if x>0 else -1)
                elif s==0 and abs(ra-rb)>1e-9: s=1 if ra>rb else -1
        else:
            ph=min((t-1)//E,len(rates)-1); u=rng.random(); s=0 if u<rates[ph] else (1 if rng.random()<0.5 else -1)
        if s==0: draws+=1
        else: dec+=1
        if s!=0:
            w,l=(a,b) if s>0 else (b,a); ch=P[w].copy(); ch+=rng.normal(0,big if rng.random()<bigp else mut,n); P[l]=ch
            if nov: fps[l]=fingerprint(game,P[l],fref,depth,noise)
        if t%snapk==0: snaps.append(P.mean(0).tolist())
        if t%E==0:
            ep=t//E; epd.append(draws/max(1,draws+dec)); draws=dec=0
            fps=[fingerprint(game,P[i],fref,depth,noise) for i in range(N)]; cnt={}
            for f in fps: cnt[f]=cnt.get(f,0)+1
            hist.append(cnt); recent=hist[-10:]; keys=set().union(*[set(c) for c in recent])
            pers=set(k for k in keys if sum(1 for c in recent if c.get(k,0)>=thr)>=min(8,len(recent)))
            for k in pers:
                if k not in ever:
                    ever.add(k)
                    if t>burn*steps: newc+=1
            nn=len(set(cnt)-seen); seen|=set(cnt)
            if t>burn*steps: newp+=nn
            p=np.array(list(cnt.values()),float)/N; Hh.append(float(-(p*np.log2(p)).sum()))
            idx=rng.choice(N,nbench,replace=False); sk={}
            for name,Wr in REF.items():
                sc=sum(duel(game,P[i],Wr,seed*77+t+int(i),depth,noise) for i in idx); sk[name]=sc/(nbench*4.0)+0.5
            rec.append(dict(ep=ep,sk=sk,pers=len(pers),H=Hh[-1],nd=len(cnt)))
    names=list(REF)
    return dict(hist=[{str(k):v for k,v in c.items()} for c in hist],seed=seed,shadow=shadow,fnew=newc,pers_end=len(pers),ever=len(ever),newp=newp,H_end=float(np.mean(Hh[-4:])),
                sk_end={k:float(np.mean([r['sk'][k] for r in rec[-4:]])) for k in names},draw=epd,snaps=snaps,rec=rec)
def archive(game,snaps,depth,noise,G=6):
    n=len(snaps); M=np.zeros((n,n))
    for i in range(n):
        for j in range(i+1,n):
            s=sum(duel(game,np.array(snaps[i]),np.array(snaps[j]),5+g*31+i*101+j,depth,noise) for g in range(G)); M[i,j]=s/(2.0*G); M[j,i]=-M[i,j]
    later=[M[j,i] for i in range(n) for j in range(i+1,n)]
    return dict(later_wins=float(np.mean([x>0 for x in later])),later_loses=float(np.mean([x<0 for x in later])))
if __name__=='__main__':
    game=sys.argv[1]; steps=int(sys.argv[2]); seeds=[int(x) for x in sys.argv[3].split(',')]; out=sys.argv[4]
    kw={}
    for kv in sys.argv[5:]:
        k,v=kv.split('='); kw[k]=float(v) if '.' in v else int(v)
    res=[]
    for s in seeds:
        t0=time.time(); a=run(game,s,steps,**kw); sh=run(game,s,steps,shadow=True,rates=a['draw'],**kw)
        d=kw.get('depth',2); nz=kw.get('noise',0.3)
        aa=archive(game,a['snaps'],d,nz); sa=archive(game,sh['snaps'],d,nz)
        res.append(dict(seed=s,A=a,S=sh,arA=aa,arS=sa))
        f=lambda x:'sk %s fnew %d pers %d ever %d newp %d H %.2f'%({k:round(v,2) for k,v in x['sk_end'].items()},x['fnew'],x['pers_end'],x['ever'],x['newp'],x['H_end'])
        print(s,'A',f(a),round(aa['later_wins'],2),'| S',f(sh),round(sa['later_wins'],2),round(time.time()-t0),flush=True)
        json.dump(res,open(out,'w'))
