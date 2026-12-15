# E56 / M3: куб-сфера (6 граней W×W), сусіди = 8 найближчих центрів клітин у 3D; 8 кутів куба — сингулярності
import numpy as np
from scipy.spatial import cKDTree
from manifolds import step,LIFE,GLIDER
def cubesphere(W):
    pts=[];face=[]; c=np.arange(W)+0.5
    for f in range(6):
        a,b=np.meshgrid(c,c,indexing='ij'); a=a.ravel(); b=b.ravel(); z=np.zeros_like(a)
        P={0:(z,a,b),1:(z+W,a,b),2:(a,z,b),3:(a,z+W,b),4:(a,b,z),5:(a,b,z+W)}[f]
        pts.append(np.stack(P,1)); face+= [f]*len(a)
    pts=np.concatenate(pts); tree=cKDTree(pts); d,nb=tree.query(pts,k=9); return pts,nb[:,1:].astype(np.int64),np.array(face)
def corner_dist(pts,W):
    cs=np.array([[x,y,z] for x in (0,W) for y in (0,W) for z in (0,W)],float)
    return np.min(np.linalg.norm(pts[:,None,:]-cs[None],axis=2),axis=1)
def glider_cells(pts,nbidx,W,start):
    # орієнтація глайдера в локальній системі грані 0: клітини (i,j) на грані x=0: індекс i*W+j
    return [start+di*W+dj for di,dj in GLIDER]
if __name__=='__main__':
    W=32; pts,nb,face=cubesphere(W); n=len(pts); cd=corner_dist(pts,W)
    # діагностика: симетричність сусідства й розподіл взаємності
    mut=np.mean([(i in nb[j]) for j in range(0,n,7) for i in nb[j]]); print('n',n,'mutual %.3f'%mut)
    rng=np.random.default_rng(0); res=[]
    for trial in range(120):
        i0=rng.integers(2,W-6); j0=rng.integers(2,W-6); f=rng.integers(0,6)  # старт на випадковій грані; глайдер у локальних осях грані
        base=f*W*W+i0*W+j0; cells=[base+di*W+dj for di,dj in GLIDER]
        s=np.zeros(n,np.int8); s[cells]=1; d0=cd[cells].mean(); mind=d0
        for t in range(600):
            s=step(s,nb,*LIFE)
            if s.sum()==0: break
            if t%10==0: mind=min(mind,cd[s>0].min())
        res.append((d0,int(s.sum()),mind))
    res=np.array(res); alive=res[:,1]==5
    print('глайдер лишився з 5 клітин: %d/%d'%(alive.sum(),len(res)))
    for lo,hi in ((0,6),(6,12),(12,20),(20,60)):
        m=(res[:,0]>=lo)&(res[:,0]<hi); print('старт на відстані кута %d-%d: %d, вижили %d'%(lo,hi,m.sum(),alive[m].sum()))
    near=res[:,2]<4; print('траєкторія підійшла до кута <4: %d, з них вижили %d; не підійшла: %d, вижили %d'%(near.sum(),alive[near].sum(),(~near).sum(),alive[~near].sum()))
