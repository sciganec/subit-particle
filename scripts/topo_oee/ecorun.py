# E35: екологічна коеволюція (броня/атака, червона королева) на різних топологіях; еволюція vs тінь
import ctypes as C,numpy as np,sys,json,os
from dimrun import graph
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'eco.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
POP=np.array([bin(v).count('1') for v in range(65536)],np.int64)
def sw(p0,seed=0):
    g=graph(2).copy(); rng=np.random.default_rng(seed); m=rng.random(g.shape)<p0; g[m]=rng.integers(0,g.shape[0],m.sum()); return g
def sf(p0,seed=0):
    g=graph(2).copy(); rng=np.random.default_rng(seed); n=g.shape[0]; w=rng.pareto(1.5,n)+1; w/=w.sum(); m=rng.random(g.shape)<p0; g[m]=rng.choice(n,size=m.sum(),p=w); return g
def topo(name):
    if name=='sf05': return sf(0.05)
    if name=='sf30': return sf(0.3)
    if name=='sf100': return sf(1.0)
    if name=='ring': return graph(1)
    if name=='torus': return graph(2)
    if name=='3d': return graph(3)
    if name=='4d': return graph(4)
    if name=='sw05': return sw(0.05)
    if name=='sw30': return sw(0.3)
    if name=='random': return graph(0)
def run(nb,seed,mode,steps,E=200,mu=0.01,c=0.6,birth=0.5,dm=0.02):
    nb=np.ascontiguousarray(nb,dtype=np.int32); n=nb.shape[0]; ne=steps//E; keys=np.zeros((ne,n),np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(c),C.c_double(birth),C.c_double(dm),nb.ctypes.data_as(ip),keys.ctypes.data_as(ip)); return keys
def metrics(keys,burn=.4,thr=8,phen=lambda k:k):
    ne=len(keys); seen=set(); newP=0; ever=set(); newc=0; hist=[]; H=[]; pops=[]; types=[]
    for e in range(ne):
        k=keys[e]; k=k[k>0]-1; pops.append(len(k))
        if len(k)==0: hist.append({}); continue
        ph=phen(k); u,cn=np.unique(ph,return_counts=True); d=dict(zip(u.tolist(),cn.tolist())); hist.append(d)
        ps=set(d); nn=len(ps-seen); seen|=ps
        if e>burn*ne: newP+=nn
        p=cn/cn.sum(); H.append(float(-(p*np.log2(p)).sum())); types.append(len(np.unique(k&15)))
        rc=hist[-10:]; keys_=set().union(*[set(c) for c in rc]); pers=[x for x in keys_ if sum(1 for c in rc if c.get(x,0)>=thr)>=min(8,len(rc))]
        for x in pers:
            if x not in ever:
                ever.add(x)
                if e>burn*ne: newc+=1
    return dict(newP=newP,fnew=newc,pop=float(np.mean(pops[-10:])),H=float(np.mean(H[-10:])) if H else 0.0,types=float(np.mean(types[-10:])) if types else 0.0)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; names=sys.argv[4].split(',') if len(sys.argv)>4 else ['ring','torus','3d','sw05','sw30','random']
    G={k:topo(k) for k in names}; res=[]
    for s in seeds:
        r={'seed':s}
        for k,g in G.items():
            ka=run(g,s,1,steps); ks=run(g,s,0,steps); co=lambda x:(x&15)|(np.array([bin(int(v)).count('1') for v in (x>>4)])<<4) if False else (x&15)|(POP[(x>>4)]<<4)
            r[k]={'A':metrics(ka),'S':metrics(ks),'Ac':metrics(ka,phen=co),'Sc':metrics(ks,phen=co)}
        res.append(r); json.dump(res,open(out,'w'))
        print(s,' '.join('%s fnew %d/%d coarse %d/%d H %.1f/%.1f pop %.0f/%.0f ty %.1f'%(k,r[k]['A']['fnew'],r[k]['S']['fnew'],r[k]['Ac']['fnew'],r[k]['Sc']['fnew'],r[k]['A']['H'],r[k]['S']['H'],r[k]['A']['pop'],r[k]['S']['pop'],r[k]['A']['types']) for k in G),flush=True)
