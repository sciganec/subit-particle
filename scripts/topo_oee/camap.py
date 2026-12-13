# E37: класи динаміки outer-totalistic CA за фіксованих правил на різних топологіях (валентність 8, n≈2200-2600)
import ctypes as C,numpy as np,sys,json,os
from dimrun import lattice,offs
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ca.so')); ip=C.POINTER(C.c_int)
def graphs():
    G={}
    G['ring']=lattice((2601,),offs(1)); G['torus']=lattice((51,51),offs(2)); G['3d']=lattice((13,13,13),offs(3)); G['4d']=lattice((7,7,7,7),offs(4))
    rng=np.random.default_rng(0)
    for p,nm in((0.05,'sw05'),(0.3,'sw30'),(1.0,'random')):
        g=G['torus'].copy(); m=rng.random(g.shape)<p; g[m]=rng.integers(0,g.shape[0],m.sum()); G[nm]=g
    return G
def run(nb,seed,B,S,T=3000,dens=0.3):
    nb=np.ascontiguousarray(nb,dtype=np.int32); out=np.zeros(5,np.int32); L.run(nb.shape[0],T,C.c_uint64(seed),C.c_double(dens),B,S,nb.ctypes.data_as(ip),out.ctypes.data_as(ip)); return out.tolist()
if __name__=='__main__':
    nr=int(sys.argv[1]); out=sys.argv[2]; part=int(sys.argv[3]); nparts=int(sys.argv[4]); G=graphs(); rng=np.random.default_rng(42)
    rules=[(int(sum((rng.random()<0.3)<<k for k in range(9))),int(sum((rng.random()<0.3)<<k for k in range(9)))) for _ in range(nr)]
    rules.append((1<<3,(1<<2)|(1<<3)))  # Life B3/S23 (за k=8 сусідів)
    res=[]
    for ri,(B,S) in enumerate(rules):
        if ri%nparts!=part: continue
        r={'rule':ri,'B':B,'S':S}
        for k,g in G.items(): r[k]=run(g,1000+ri,B,S)
        res.append(r)
        if len(res)%20==0: json.dump(res,open(out,'w')); print(len(res),flush=True)
    json.dump(res,open(out,'w'))
