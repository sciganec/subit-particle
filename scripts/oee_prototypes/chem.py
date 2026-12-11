import random, sys, math, json
BOOST=1500
from collections import Counter
def run(mu, L, M, T, seed, shadow=False, qlig=None, qcl=None, E=None, d=0.002, burn=0.3, eps=0.00005):
    rng=random.Random(seed)
    food=[a for a in ('0','1','00','01','10','11')]
    sid={}; names=[]
    def S(s):
        i=sid.get(s)
        if i is None:
            i=len(names); sid[s]=i; names.append(s)
            if not shadow:
                # draw catalysed reactions for this species (Poisson mu pairs), as strings
                k=0; p=1.0; Lp=math.exp(-mu)
                while True:
                    p*=rng.random()
                    if p<Lp: break
                    k+=1
                for _ in range(k):
                    # random ligation pair a,b with len sum<=L (sample total length then split)
                    tot=rng.randint(2,L)
                    # weight by number of strings: choose tot proportional (tot-1)*2^tot
                    w=[(t-1)*2**t for t in range(2,L+1)]
                    tot=rng.choices(range(2,L+1),weights=w)[0]
                    sp=rng.randint(1,tot-1)
                    a=''.join(rng.choice('01') for _ in range(sp)); b=''.join(rng.choice('01') for _ in range(tot-sp))
                    cat.setdefault((a,b),[]).append(i)
        return i
    cat={}
    fid=[S(f) for f in food]
    mol=[rng.choice(fid) for _ in range(M)]
    cnt=Counter(mol)
    def setm(i,s):
        old=mol[i]; cnt[old]-=1
        if cnt[old]==0: del cnt[old]
        mol[i]=s; cnt[s]+=1
    ever=set(); newpers=[]; snaps=[]; E=E or T//40
    acc_l=att_l=acc_c=att_c=0
    ea_l=ea_c=et_l=et_c=0; qlist_l=[]; qlist_c=[]
    ep=0
    maxlen=0
    for ev in range(1,T+1):
        if rng.random()<d:
            setm(rng.randrange(M),rng.choice(fid))
        if rng.random()<0.5:
            i=rng.randrange(M); j=rng.randrange(M)
            if i==j: continue
            a=names[mol[i]]; b=names[mol[j]]
            if len(a)+len(b)>L: continue
            att_l+=1; et_l+=1
            if shadow:
                ok=rng.random()<(qlig[min(ep,len(qlig)-1)] if isinstance(qlig,list) else qlig)
            else:
                cs=cat.get((a,b)); ok=rng.random()<eps
                if cs and not ok:
                    for x in cs:
                        if cnt.get(x,0)>0 and rng.random()<min(1.0,cnt[x]/M*BOOST): ok=True;break
            if ok:
                acc_l+=1; ea_l+=1
                c=S(a+b); setm(i,c); setm(j,rng.choice(fid))
                if len(a+b)>maxlen: maxlen=len(a+b)
        else:
            i=rng.randrange(M); c=names[mol[i]]
            if len(c)<2: continue
            att_c+=1; et_c+=1
            sp=rng.randint(1,len(c)-1); a=c[:sp]; b=c[sp:]
            if shadow: ok=rng.random()<(qcl[min(ep,len(qcl)-1)] if isinstance(qcl,list) else qcl)
            else:
                cs=cat.get((a,b)); ok=rng.random()<eps
                if cs and not ok:
                    for x in cs:
                        if cnt.get(x,0)>0 and rng.random()<min(1.0,cnt[x]/M*BOOST): ok=True;break
            if ok:
                acc_c+=1; ea_c+=1
                setm(i,S(a)); setm(rng.randrange(M),S(b))
        if ev%E==0:
            qlist_l.append(ea_l/max(et_l,1)); qlist_c.append(ea_c/max(et_c,1)); ea_l=ea_c=et_l=et_c=0; ep+=1
            pers={s for s,c in cnt.items() if c>=5}
            nn=0
            if ev>burn*T:
                for s in pers:
                    if s not in ever: ever.add(s); nn+=1
            else: ever|=pers
            newpers.append(nn); snaps.append((len(pers),len(cnt)))
    ql=acc_l/max(att_l,1); qc=acc_c/max(att_c,1)
    return dict(ql_t=qlist_l,qc_t=qlist_c,newpers=newpers,snaps=snaps,ql=ql,qc=qc,maxlen=maxlen,nspecies=len(names),ever=len(ever))
if __name__=='__main__':
    mu=float(sys.argv[1]); L=int(sys.argv[2]); M=int(sys.argv[3]); T=int(sys.argv[4]); seed=int(sys.argv[5])
    a=run(mu,L,M,T,seed)
    s=run(mu,L,M,T,seed,shadow=True,qlig=a['ql'],qcl=a['qc'])
    for nm,r in (('A',a),('shadow',s)):
        print(nm,'ql',round(r['ql'],5),'qc',round(r['qc'],5),'maxlen',r['maxlen'],'species',r['nspecies'],'pers(end)',r['snaps'][-1][0],'ever',r['ever'],'new/epoch',r['newpers'][len(r['newpers'])//3:])
