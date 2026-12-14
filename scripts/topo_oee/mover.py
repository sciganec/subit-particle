# E39: рухомі об'єкти (глайдери) у детермінованих правилах: відстеження компонент і типи рухомих орбіт
import numpy as np,sys,json,os
from scipy.sparse.csgraph import connected_components
from objnov import snaps,adjacency
from dimrun import lattice,offs
def comps(s,A,minsize=3,maxsize=40):
    idx=np.nonzero(s)[0]; lab=-np.ones(len(s),np.int64); info={}
    if len(idx)==0: return lab,info
    sub=A[idx][:,idx]; nc,l=connected_components(sub,directed=False); deg=np.asarray(sub.sum(1)).ravel()
    order=np.argsort(l,kind='stable'); ls=l[order]; groups=np.split(order,np.flatnonzero(np.diff(ls))+1)
    for g in groups:
        if minsize<=len(g)<=maxsize:
            cid=int(l[g[0]]); cells=idx[g]; lab[cells]=cid; info[cid]=(hash(tuple(np.sort(cells).tolist())),(len(g),tuple(sorted(deg[g].tolist()))),cells)
    return lab,info
def tracks(sn,A):
    """повертає список ланцюжків: [(хеш клітин, сигнатура)...] по кроках"""
    prev_lab,prev_info=comps(sn[0],A); chains={}; cur_chain={cid:[(v[0],v[1])] for cid,v in prev_info.items()}; done=[]
    for t in range(1,len(sn)):
        lab,info=comps(sn[t],A); preds={}; 
        for cid,v in info.items():
            cells=v[2]; nbr=np.unique(np.concatenate([A[cells].indices,cells])); p=np.unique(prev_lab[nbr]); p=p[p>=0]; preds[cid]=p
        used={}
        for cid,p in preds.items():
            if len(p)==1: used.setdefault(int(p[0]),[]).append(cid)
        new_chain={}
        for pc,succ in used.items():
            if len(succ)==1 and pc in cur_chain: new_chain[succ[0]]=cur_chain[pc]+[(info[succ[0]][0],info[succ[0]][1])]
        ended=[ch for pc,ch in cur_chain.items() if not any(pc==q and len(s)==1 for q,s in used.items())]
        done+=ended
        for cid,v in info.items():
            if cid not in new_chain: new_chain[cid]=[(v[0],v[1])]
        cur_chain=new_chain; prev_lab,prev_info=lab,info
    done+=list(cur_chain.values()); return done
def movers(chains,pmax=8,need=3):
    found={}  # тип -> індекс першого виявлення (довжина ланцюжка вимагає, час визначаємо окремо)
    out=[]
    for ch in chains:
        L=len(ch)
        for p in range(1,pmax+1):
            if L<need*p+1: continue
            w=ch[L-need*p-1:]
            if all(w[i][1]==w[i+p][1] for i in range(len(w)-p)) and len(set(c[0] for c in w))==len(w):
                sigs=tuple(c[1] for c in w[:p]); k=min(range(p),key=lambda r:str(sigs[r:]+sigs[:r])); sigs=sigs[k:]+sigs[:k]
                out.append((p,sigs)); break
    return out
def run_one(sn,A):
    ns=len(sn); res=[]
    for lo,hi in ((0,ns//3),(ns//3,2*ns//3),(2*ns//3,ns)):
        pass
    # новизна по третинах: типи рухомих орбіт, що вперше виявлені (по хвилі) у відповідному вікні
    seen={}; n_third=[0,0,0]
    for w,(lo,hi) in enumerate(((0,ns//3),(ns//3,2*ns//3),(2*ns//3,ns))):
        sub=sn[lo:hi]; mv=movers(tracks(sub,A))
        for p,sg in mv:
            if (p,sg) not in seen: seen[(p,sg)]=w; n_third[w]+=1
    return dict(types=len(seen),thirds=n_third,maxperiod=max([k[0] for k in seen],default=0))
if __name__=='__main__':
    from camap import graphs
    out=sys.argv[1]; per=int(sys.argv[2]); fam=json.load(open('/tmp/fam.json')); res=[]; G=graphs()
    for k,g in G.items():
        A=adjacency(g)
        cand=[x for x in fam if (x[k][0]==3 and 0.01<x[k][3]/1e4<0.25) or (x[k][0] in(1,2) and x[k][1]>=500 and 0.003<x[k][2]/1e4<0.25)][:per]
        cand=[{'rule':-1,'B':1<<3,'S':(1<<2)|(1<<3)}]+cand
        for x in cand:
            sn=snaps(g,3000+x['rule'] if x['rule']>=0 else 777,x['B'],x['S'],T=3000,every=1,dens=0.15)
            r=run_one(sn,A); r.update(rule=x['rule'],topo=k); res.append(r); json.dump(res,open(out,'w'))
        print(k,len(cand),flush=True)
