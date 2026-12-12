import sys, json, time, numpy as np
sys.path.insert(0,'.')
from cc import game_variant
from evo import REF
STD=[4,2,3,5,6,3,2,4]+[1]*8
def fix(a):
    a=list(a)
    for i in range(8):
        if a[i]==1: a[i]=2
    return a
def mutate(a,rng):
    a=list(a)
    if rng.random()<0.1:
        k=a.index(6); j=int(rng.integers(16)); 
        if j!=k: a[k]=0; a[j]=6
    else:
        j=int(rng.integers(16))
        if a[j]!=6: a[j]=int(rng.integers(0,6))
    return fix(a)
def evaluate(a,seed,G=8,noise=20.0):
    w=l=d=0; ln=0; cp=0
    for g in range(G):
        r,n,c=game_variant(a,REF['cen'],REF['cen'],1,noise,seed*131+g,160)
        if r>0: w+=1
        elif r<0: l+=1
        else: d+=1
        ln+=n; cp+=c
    ws=(w+0.5*d)/G; dr=d/G; return ws,dr,ln/G,cp/max(1,ln)
def niche(st):
    ws,dr,ln,cr=st
    return (0 if ws<0.35 else 1 if ws<=0.65 else 2, 0 if dr<0.15 else 1 if dr<=0.4 else 2, 0 if ln<60 else 1 if ln<=100 else 2, 0 if cr<0.1 else 1 if cr<=0.2 else 2)
def fit(st):
    ws,dr,ln,cr=st; return (1-2*abs(ws-0.5))*(1-dr)
def sig(a): return tuple(sorted(a))
def run(seed,steps,shadow=False,N=30,E=200,burn=0.4,G=8,mut0=3):
    rng=np.random.default_rng(seed)
    pop=[]; 
    for i in range(N):
        a=list(STD)
        for _ in range(mut0): a=mutate(a,rng)
        pop.append(a)
    stats=[evaluate(a,seed*7+i,G) for i,a in enumerate(pop)]
    nic=[niche(s) for s in stats]; fs=[fit(s) for s in stats]
    seen_n=set(nic); seen_s=set(sig(a) for a in pop); seen_g=set(tuple(a) for a in pop)
    rec=[]; new_n=0; new_s=0; new_g=0
    for t in range(1,steps+1):
        a,b=rng.choice(N,2,replace=False)
        if shadow: w,l=(a,b) if rng.random()<0.5 else (b,a)
        else:
            if fs[a]==fs[b]: w,l=(a,b) if rng.random()<0.5 else (b,a)
            else: w,l=(a,b) if fs[a]>fs[b] else (b,a)
        child=mutate(pop[w],rng); st=evaluate(child,seed*100003+t,G)
        pop[l]=child; stats[l]=st; nic[l]=niche(st); fs[l]=fit(st)
        n=nic[l]; s=sig(child); g=tuple(child)
        if n not in seen_n:
            seen_n.add(n); 
            if t>burn*steps: new_n+=1
        if s not in seen_s:
            seen_s.add(s)
            if t>burn*steps: new_s+=1
        if g not in seen_g:
            seen_g.add(g)
            if t>burn*steps: new_g+=1
        if t%E==0:
            c={}
            for x in nic: c[x]=c.get(x,0)+1
            p=np.array(list(c.values()),float)/N
            rec.append(dict(t=t,fit=float(np.mean(fs)),ncell=len(c),H=float(-(p*np.log2(p)).sum()),cum_n=len(seen_n),cum_s=len(seen_s),cum_g=len(seen_g),
                            ws=float(np.mean([s[0] for s in stats])),dr=float(np.mean([s[1] for s in stats]))))
    return dict(seed=seed,shadow=shadow,new_n=new_n,new_s=new_s,new_g=new_g,fit_end=float(np.mean([r['fit'] for r in rec[-4:]])),
                cell_end=float(np.mean([r['ncell'] for r in rec[-4:]])),cum_n=len(seen_n),cum_s=len(seen_s),cum_g=len(seen_g),rec=rec,pop=pop)
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        a=run(s,steps); sh=run(s,steps,shadow=True)
        res.append(dict(seed=s,A=a,S=sh))
        print(s,'A fit',round(a['fit_end'],2),'cells',a['cell_end'],'cumN',a['cum_n'],'newN',a['new_n'],'cumS',a['cum_s'],'newS',a['new_s'],'| S fit',round(sh['fit_end'],2),'cells',sh['cell_end'],'cumN',sh['cum_n'],'newN',sh['new_n'],'cumS',sh['cum_s'],'newS',sh['new_s'],flush=True)
        json.dump(res,open(out,'w'))
