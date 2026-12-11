import random, itertools, sys, math
def mols(n):
    return [''.join(p) for L in range(1,n+1) for p in itertools.product('01',repeat=L)]
def pairs(n):
    M=mols(n); out=[]
    for a in M:
        for b in M:
            if len(a)+len(b)<=n: out.append((a,b,a+b))
    return M,out
def closure(food, rxns):
    have=set(food); changed=True
    # rxns: list of (reactants tuple, products tuple)
    pend=list(rxns)
    while changed:
        changed=False; nxt=[]
        for r in pend:
            if all(x in have for x in r[0]):
                for y in r[1]:
                    if y not in have: have.add(y); changed=True
            else: nxt.append(r)
        pend=nxt
    return have
def maxraf(food, rxns, cat):
    # rxns: list of idx -> (reactants, products); cat[idx]= set of catalysts
    R=set(range(len(rxns)))
    while True:
        cl=closure(food,[rxns[i] for i in R])
        R2={i for i in R if all(x in cl for x in rxns[i][0]) and any(c in cl for c in cat[i])}
        if R2==R: return R
        R=R2
def trial(n,mu,t,rng,M,P):
    food=[m for m in M if len(m)<=t]
    # build reactions: forward and reverse, same catalysts per pair
    k=len(P)
    cats=[set() for _ in range(k)]
    for m in M:
        c=rng.choices(range(k),k=1)[0] if False else None
    # Poisson(mu) reactions catalysed per molecule
    for m in M:
        # sample Poisson
        L=math.exp(-mu); kk=0; p=1.0
        while True:
            p*=rng.random()
            if p<L: break
            kk+=1
        for _ in range(kk): cats[rng.randrange(k)].add(m)
    rx=[];ct=[]
    for i,(a,b,c) in enumerate(P):
        if cats[i]:
            rx.append(((a,b),(c,))); ct.append(cats[i])
            rx.append(((c,),(a,b))); ct.append(cats[i])
    R=maxraf(food,rx,ct)
    return len(R)>0, len(R)
if __name__=='__main__':
    n=int(sys.argv[1]); t=2; trials=int(sys.argv[2]); rng=random.Random(1)
    M,P=pairs(n)
    print('n',n,'molecules',len(M),'forward reactions',len(P),'ratio',round(len(P)/len(M),2))
    for mu in [0.6,0.9,1.1,1.3,1.5,1.8,2.2]:
        ok=0;sz=[]
        for _ in range(trials):
            f,s=trial(n,mu,t,rng,M,P); ok+=f
            if f: sz.append(s)
        print('mu',mu,'P(RAF)',round(ok/trials,2),'mean|RAF|',round(sum(sz)/len(sz),1) if sz else 0)
