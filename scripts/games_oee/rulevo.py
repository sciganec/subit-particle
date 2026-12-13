import sys, json, time, numpy as np
sys.path.insert(0,'.')
from rules import play
import os
MODE=os.environ.get('RMODE','base')
MAT=np.array([1,1,.3,.3,.2,0.]); _cache={}
def playable(R):
    k=tuple(R)
    if MODE=='nofilter': return R[6]!=0 and R[8]!=0
    if k in _cache: return _cache[k]
    if R[6]==0 or R[8]==0: _cache[k]=False; return False
    res=[]; ln=[]
    for i in range(8):
        r,n=play(R,MAT,MAT,2,0.5,900+i*13); res.append(r if i%2==0 else r); ln.append(n)
    dec=[x for x in res if x!=0]; ok=len(dec)>=4 and abs(sum(dec))<=0.7*len(dec)+0.001 and np.mean(ln)>=10
    _cache[k]=ok; return ok
def rand_rule(rng):
    while True:
        R=[int(x) for x in rng.integers(0,2,6)]+[int(rng.integers(1,256)),int(rng.random()<.3),int(rng.integers(1,256)),int(rng.random()<.3),int(rng.integers(0,3)),int(rng.random()<.15)]
        if playable(R): return R
def mutate_rule(R,rng):
    R=list(R); u=rng.random()
    if u<.25: i=int(rng.integers(0,6)); R[i]^=1
    elif u<.6: i=6+2*int(rng.integers(0,2)); R[i]^=1<<int(rng.integers(0,8))
    elif u<.8: i=7+2*int(rng.integers(0,2)); R[i]^=1
    elif u<.93: R[10]=int(rng.integers(0,3))
    else: R[11]^=1
    return R
def duel(R,A,B,seed):
    r1,_=play(R,A,B,2,0.3,seed); r2,_=play(R,B,A,2,0.3,seed+1); return r1-r2
def ptypes(R):
    used=set(R[:6]); return frozenset((R[6+2*t],R[7+2*t]) for t in used)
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
            crowd=MODE=='crowd' and sum(1 for r in Rs if r==nr)>=6
            if crowd or rng.random()<prule:
                m=mutate_rule(nr,rng)
                if playable(m): nr=m
            Rs[l]=nr
        if t%E==0:
            epd.append(dr/max(1,dr+dc)); dr=dc=0; cnt={}
            for r in Rs: k=tuple(r); cnt[k]=cnt.get(k,0)+1
            hist.append(cnt); rc=hist[-10:]; keys=set().union(*[set(c) for c in rc])
            pers=set(k for k in keys if sum(1 for c in rc if c.get(k,0)>=thr)>=min(8,len(rc)))
            for k in pers:
                if k not in ever:
                    ever.add(k); newc+= t>burn*steps
            nn=len(set(cnt)-seenR); seenR|=set(cnt); newR+= nn if t>burn*steps else 0
            tc=set(); 
            for r in Rs: tc|=ptypes(r)
            nt=len(tc-seenT); seenT|=tc; newT+= nt if t>burn*steps else 0
            p=np.array(list(cnt.values()),float)/N; Hh.append(float(-(p*np.log2(p)).sum()))
            idx=rng.choice(N,6,replace=False); sk=np.mean([ (duel(Rs[i],P[i],MAT,seed*77+t+int(i))/4.0+.5) for i in idx])
            rec.append(dict(nr=len(cnt),nt=len(tc),pers=len(pers),sk=float(sk),win=[sum(1 for r in Rs if r[10]==w) for w in range(3)],cap=sum(r[11] for r in Rs)))
    return dict(fnew=newc,newR=newR,newT=newT,H=float(np.mean(Hh[-4:])),ever=len(ever),pers_end=len(pers),draw=epd,sk=float(np.mean([r['sk'] for r in rec[-4:]])),
                nr=float(np.mean([r['nr'] for r in rec[-4:]])),nt=float(np.mean([r['nt'] for r in rec[-4:]])),win=rec[-1]['win'],cap=rec[-1]['cap'],typesever=len(seenT),rulesever=len(seenR))
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        t0=time.time(); a=run(s,steps); sh=run(s,steps,True,a['draw']); res.append(dict(seed=s,A=a,S=sh)); json.dump(res,open(out,'w'))
        f=lambda x:'sk %.2f fnew %d newR %d newT %d H %.2f nr %.1f nt %.1f win %s cap %d'%(x['sk'],x['fnew'],x['newR'],x['newT'],x['H'],x['nr'],x['nt'],x['win'],x['cap'])
        print(s,'A',f(a),'| S',f(sh),round(time.time()-t0),flush=True)
