# E57 / M4: плоскі 3-многовиди (Moore-26): T3, half-turn G2, quarter-turn G4, K×S1 (неорієнтовний) — класи динаміки випадкових правил
import numpy as np,json,sys,itertools
D26=[d for d in itertools.product((-1,0,1),repeat=3) if d!=(0,0,0)]
def nbrs3(kind,W):
    n=W**3; nb=np.zeros((n,26),np.int64)
    for z in range(W):
        for y in range(W):
            for x in range(W):
                i=(z*W+y)*W+x
                for k,(dx,dy,dz) in enumerate(D26):
                    X,Y,Z=x+dx,y+dy,z+dz
                    if kind=='t3': pass
                    elif kind=='g2':       # перетин z: поворот на π навколо осі z
                        kz=Z//W; Z%=W
                        if kz%2: X=W-1-X; Y=W-1-Y
                    elif kind=='g4':       # перетин z: поворот на π/2
                        kz=Z//W; Z%=W
                        for _ in range(kz%4): X,Y=Y,W-1-X
                    elif kind=='ks1':      # перетин x: дзеркало по y (неорієнтовний)
                        kx=X//W; X%=W
                        if kx%2: Y=W-1-Y
                    nb[i,k]=((Z%W)*W+(Y%W))*W+(X%W)
    return nb
def classify(nb,B,S,seed,T=1200,dens=0.25):
    rng=np.random.default_rng(seed); n=len(nb); s=(rng.random(n)<dens).astype(np.int8); ring=[]
    for t in range(T):
        c=s[nb].sum(1); s=np.where(s==1,(S>>c)&1,(B>>c)&1).astype(np.int8)
        if s.sum()==0: return 0,s.mean()
        h=hash(s.tobytes())
        for j,hh in enumerate(reversed(ring[-64:])):
            if hh==h: return (1 if j==0 else 2),s.mean()
        ring.append(h)
    return 3,s.mean()
if __name__=='__main__':
    nr=int(sys.argv[1]); out=sys.argv[2]; W=16
    G={k:nbrs3(k,W) for k in ('t3','g2','g4','ks1')}
    # перевірка симетрії сусідства
    for k,g in G.items(): print(k,'symmetric',np.mean([(i in g[j]) for j in range(0,len(g),37) for i in g[j]]),flush=True)
    rng=np.random.default_rng(7); res=[]
    for ri in range(nr):
        B=int(sum((rng.random()<0.15)<<k for k in range(27))); S=int(sum((rng.random()<0.25)<<k for k in range(27))); r={'B':B,'S':S}
        for k,g in G.items(): r[k]=classify(g,B,S,100+ri)
        r['t3b']=classify(G['t3'],B,S,9000+ri); res.append(r)
        if ri%10==9: json.dump(res,open(out,'w')); print(ri+1,flush=True)
    json.dump(res,open(out,'w'))
