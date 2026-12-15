# E54: клітинні автомати на сітчастих маніфольдах (Moore, валентність 8): тор, пляшка Клейна, RP2, стрічка Мебіуса*, циліндр*
# * з межею: сусіди поза межею вважаються мертвими (-1). Індекс клітинки i = y*W + x.
import numpy as np
D8=[(dx,dy) for dy in (-1,0,1) for dx in (-1,0,1) if (dx,dy)!=(0,0)]
def nbrs(kind,W,H):
    n=W*H; nb=np.full((n,8),-1,np.int64)
    for y in range(H):
        for x in range(W):
            for k,(dx,dy) in enumerate(D8):
                X,Y=x+dx,y+dy; ok=True
                if kind=='torus': X%=W; Y%=H
                elif kind=='klein':      # x: склейка з відображенням по y; y: звичайна
                    kx=X//W; X%=W
                    if kx%2: Y=H-1-Y
                    Y%=H
                elif kind=='rp2':        # обидві склейки з відображенням (потрібно W=H)
                    kx=X//W; X%=W
                    if kx%2: Y=H-1-Y
                    ky=Y//H; Y%=H
                    if ky%2: X=W-1-X
                elif kind=='mobius':     # x: склейка з відображенням; y: межа
                    kx=X//W; X%=W
                    if kx%2: Y=H-1-Y
                    if not(0<=Y<H): ok=False
                elif kind=='cylinder':
                    X%=W
                    if not(0<=Y<H): ok=False
                elif kind=='plane':
                    if not(0<=X<W and 0<=Y<H): ok=False
                if ok: nb[y*W+x,k]=Y*W+X
    return nb
def step(s,nb,B,S):
    cnt=np.where(nb>=0,s[np.maximum(nb,0)],0).sum(1)
    return np.where(s==1,(S>>cnt)&1,(B>>cnt)&1).astype(np.int8)
LIFE=(1<<3,(1<<2)|(1<<3))
GLIDER=[(1,0),(2,1),(0,2),(1,2),(2,2)]
def put(W,H,cells,ox,oy):
    s=np.zeros(W*H,np.int8)
    for dx,dy in cells: s[((oy+dy)%H)*W+(ox+dx)%W]=1
    return s
def recurrence(kind,W,H,maxT=None,cells=GLIDER):
    nb=nbrs(kind,W,H); s0=put(W,H,cells,5,5); s=s0.copy(); maxT=maxT or 16*W*H//4
    for t in range(1,maxT+1):
        s=step(s,nb,*LIFE)
        if s.sum()==0: return -t,int(s.sum())
        if (s==s0).all(): return t,int(s.sum())
    return None,int(s.sum())
if __name__=='__main__':
    for kind in ('torus','klein','rp2'):
        for W in (16,24):
            print(kind,W,recurrence(kind,W,W),flush=True)
