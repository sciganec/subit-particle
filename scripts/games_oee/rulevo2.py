import sys, json, time, numpy as np
sys.path.insert(0,'.')
from rules2 import play, RL
MAT=np.array([1,1,.3,.3,.2,0.]); _cache={}
def typ(vs):
    a=[len(vs)]
    for v in vs: a+=list(v)
    return a+[0]*(19-len(a))
def vecs(R,t):
    T=R[8+t*19:8+(t+1)*19]; return [tuple(T[1+3*i:4+3*i]) for i in range(T[0])]
def setvecs(R,t,vs): R[8+t*19:8+(t+1)*19]=typ(vs)
def rvec(rng):
    while True:
        dr,dc=int(rng.integers(-2,3)),int(rng.integers(-2,3))
        if dr or dc: return (dr,dc,int(rng.random()<.2))
def playable(R):
    k=tuple(R)
    if k in _cache: return _cache[k]
    used=set(R[:6])
    if any(len(vecs(R,t))==0 for t in used): _cache[k]=False; return False
    res=[];ln=[]
    for i in range(8):
        r,n=play(R,MAT,MAT,2,0.5,900+i*13); res.append(r); ln.append(n)
    dec=[x for x in res if x!=0]; ok=len(dec)>=4 and abs(sum(dec))<=0.7*len(dec)+0.001 and np.mean(ln)>=10
    _cache[k]=ok; return ok
def rand_rule(rng):
    while True:
        R=[int(x) for x in rng.integers(0,2,6)]+[int(rng.integers(0,3)),int(rng.random()<.15)]+[0]*(RL-8)
        for t in (0,1): setvecs(R,t,[rvec(rng) for _ in range(int(rng.integers(1,4)))])
        if playable(R): return R
def mutate_rule(R,rng):
    R=list(R); u=rng.random(); nt=[t for t in range(6) if len(vecs(R,t))>0]
    if u<.15: R[int(rng.integers(0,6))]=int(rng.choice(nt))
    elif u<.40:
        t=int(rng.choice(nt)); v=vecs(R,t)
        if len(v)<6: v.append(rvec(rng)); setvecs(R,t,v)
    elif u<.55:
        t=int(rng.choice(nt)); v=vecs(R,t)
        if len(v)>1: v.pop(int(rng.integers(0,len(v)))); setvecs(R,t,v)
    elif u<.75:
        t=int(rng.choice(nt)); v=vecs(R,t); i=int(rng.integers(0,len(v))); v[i]=rvec(rng); setvecs(R,t,v)
    elif u<.88:   # new type: derived from an existing one, assigned to a random file
        free=[t for t in range(6) if len(vecs(R,t))==0]
        if free:
            src=int(rng.choice(nt)); v=vecs(R,src)
            if rng.random()<.5: v[int(rng.integers(0,len(v)))]=rvec(rng)
            else: v.append(rvec(rng)) if len(v)<6 else None
            nw=free[0]; setvecs(R,nw,v); R[int(rng.integers(0,6))]=nw
    elif u<.95: R[6]=int(rng.integers(0,3))
    else: R[7]^=1
    return R
def duel(R,A,B,seed):
    r1,_=play(R,A,B,2,0.3,seed); r2,_=play(R,B,A,2,0.3,seed+1); return r1-r2
def types_of(R): return frozenset(frozenset(vecs(R,t)) for t in set(R[:6]))
def cx(R): return sum(len(vecs(R,t)) for t in set(R[:6]))
def run(seed,steps,shadow=False,rates=None,N=40,mut=.15,bigp=.1,big=.5,init=.5,prule=.3,E=250,thr=4,burn=.4):
    rng=np.random.default_rng(seed); Rs=[rand_rule(rng) for _ in range(N)]; P=rng.normal(0,init,(N,6)); P[:,:2]=np.abs(P[:,:2])
    hist=[];ever=set();newc=0;seenT=set();newT=0;seenR=set();newR=0;Hh=[];epd=[];dr=dc=0;rec=[]
    for t in range(1,steps+1):
        a,b=rng.choice(N,2,replace=False); R=Rs[a] if rng.random()<.5 else Rs[b]
        if not shadow: s=duel(R,P[a],P[b],seed*1000003+t*3)
        else:
            ph=min((t-1)//E,len(rates)-1); s=0 if rng.random()<rates[ph] else (1 if rng.random()<.5 else -1)
        if s==0: dr+=1
        else:
            dc+=1; w,l=(a,b) if s>0 else (b,a); P[l]=P[w]+rng.normal(0,big if rng.random()<bigp else mut,6); nr=list(Rs[w])
            if rng.random()<prule:
                m=mutate_rule(nr,rng)
                if playable(m): nr=m
            Rs[l]=nr
        if t%E==0:
            epd.append(dr/max(1,dr+dc)); dr=dc=0; cnt={}
            for r in Rs: k=tuple(r); cnt[k]=cnt.get(k,0)+1
            hist.append(cnt); rc=hist[-10:]; keys=set().union(*[set(c) for c in rc])
            pers=set(k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc)))
            for k in pers:
                if k not in ever: ever.add(k); newc+= t>burn*steps
            nn=len(set(cnt)-seenR); seenR|=set(cnt); newR+= nn if t>burn*steps else 0
            tc=set()
            for r in Rs: tc|=set(types_of(r))
            nt=len(tc-seenT); seenT|=tc; newT+= nt if t>burn*steps else 0
            p=np.array(list(cnt.values()),float)/N; Hh.append(float(-(p*np.log2(p)).sum()))
            idx=rng.choice(N,6,replace=False); sk=np.mean([(duel(Rs[i],P[i],MAT,seed*77+t+int(i))/4.0+.5) for i in idx])
            rec.append(dict(nr=len(cnt),nt=len(tc),sk=float(sk),cx=float(np.mean([cx(r) for r in Rs])),ntypes=float(np.mean([len(set(r[:6])) for r in Rs])),maxcx=max(cx(r) for r in Rs)))
    L4=lambda k:float(np.mean([r[k] for r in rec[-4:]]))
    return dict(fnew=newc,newR=newR,newT=newT,H=float(np.mean(Hh[-4:])),sk=L4('sk'),nr=L4('nr'),nt=L4('nt'),cx=L4('cx'),ntypes=L4('ntypes'),maxcx=L4('maxcx'),cx_first=float(np.mean([r['cx'] for r in rec[:4]])),draw=epd)
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        t0=time.time(); a=run(s,steps); sh=run(s,steps,True,a['draw']); res.append(dict(seed=s,A=a,S=sh)); json.dump(res,open(out,'w'))
        f=lambda x:'sk %.2f fnew %d newR %d newT %d H %.2f nr %.1f nt %.1f cx %.1f->%.1f ntypes %.1f max %d'%(x['sk'],x['fnew'],x['newR'],x['newT'],x['H'],x['nr'],x['nt'],x['cx_first'],x['cx'],x['ntypes'],x['maxcx'])
        print(s,'A',f(a),'| S',f(sh),round(time.time()-t0),flush=True)
