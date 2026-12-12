import sys, json, time, numpy as np
sys.path.insert(0,'.')
from cc import game_variant, game, NF
from evo import REF, score
from var import STD, mutate, niche, fit, sig
def ema(old,new,al=0.2): return tuple(o*(1-al)+n*al for o,n in zip(old,new))
def run(seed,steps,shadow=False,rates=None,N=40,M=30,E=250,burn=0.4,mut=8.0,bigp=0.1,big=30.0,init=30.0,pv=0.2):
    rng=np.random.default_rng(seed)
    P=rng.normal(0,init,(N,NF)).astype(np.float32)
    V=[]; 
    for i in range(M):
        a=list(STD)
        for _ in range(3): a=mutate(a,rng)
        V.append(a)
    st=[(0.5,0.3,80.0,0.15)]*M
    seen_n=set(); seen_s=set(sig(a) for a in V); rec=[]; new_n=0; new_s=0; draws=0; dec=0; epd=[]
    t0=time.time()
    for t in range(1,steps+1):
        v=int(rng.integers(M)); a,b=rng.choice(N,2,replace=False)
        r1,n1,c1=game_variant(V[v],P[a],P[b],1,5.0,seed*1000003+t*3,160)
        r2,n2,c2=game_variant(V[v],P[b],P[a],1,5.0,seed*1000003+t*3+1,160)
        # variant stats from these games (white results r1,r2)
        ws=((1+r1)/2+(1+r2)/2)/2; dr=((r1==0)+(r2==0))/2; ln=(n1+n2)/2; cr=(c1+c2)/max(1,n1+n2)
        st[v]=ema(st[v],(ws,dr,ln,cr))
        if not shadow: s=r1-r2   # a's score: white in game1, black in game2
        else:
            ph=min((t-1)//E,len(rates)-1); u=rng.random()
            s=0 if u<rates[ph] else (1 if rng.random()<0.5 else -1)
        if s==0: draws+=1
        else: dec+=1
        if s!=0:
            w,l=(a,b) if s>0 else (b,a)
            ch=P[w].copy(); ch+=rng.normal(0,big if rng.random()<bigp else mut,NF); P[l]=ch
        if rng.random()<pv:
            x,y=rng.choice(M,2,replace=False)
            if shadow: wv,lv=(x,y) if rng.random()<0.5 else (y,x)
            else: wv,lv=(x,y) if fit(st[x])>=fit(st[y]) else (y,x)
            V[lv]=mutate(V[wv],rng); st[lv]=st[wv]
            n=niche(st[lv])
            if n not in seen_n:
                seen_n.add(n)
                if t>burn*steps: new_n+=1
            sg=sig(V[lv])
            if sg not in seen_s:
                seen_s.add(sg)
                if t>burn*steps: new_s+=1
        if t%E==0:
            epd.append(draws/max(1,draws+dec)); draws=dec=0
            idx=rng.choice(N,6,replace=False); sc=0
            for i in idx: sc+=score(P[i],REF['mat'],seed*77+t+int(i),1)
            sk=sc/(6*4.0)+0.5
            cells=set(niche(x) for x in st)
            rec.append(dict(t=t,sk=sk,vfit=float(np.mean([fit(x) for x in st])),ncell=len(cells),cum_n=len(seen_n|cells),cum_s=len(seen_s)))
            seen_n|=cells
    return dict(seed=seed,shadow=shadow,sk_end=float(np.mean([r['sk'] for r in rec[-4:]])),vfit_end=float(np.mean([r['vfit'] for r in rec[-4:]])),
                cell_end=float(np.mean([r['ncell'] for r in rec[-4:]])),cum_n=len(seen_n),cum_s=len(seen_s),new_n=new_n,new_s=new_s,draw=epd,rec=rec,time=time.time()-t0)
if __name__=='__main__':
    steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    for s in seeds:
        a=run(s,steps); sh=run(s,steps,shadow=True,rates=a['draw'])
        res.append(dict(seed=s,A=a,S=sh))
        f=lambda d:'sk %.2f vfit %.2f cells %.1f cumN %d newN %d cumS %d newS %d'%(d['sk_end'],d['vfit_end'],d['cell_end'],d['cum_n'],d['new_n'],d['cum_s'],d['new_s'])
        print(s,'A',f(a),'| S',f(sh),flush=True); json.dump(res,open(out,'w'))
