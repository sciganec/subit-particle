# E58 / M5: точна гіперболічна тесселяція {3,8} (вершини = клітини, валентність 8), скінченний шматок + контролі
import numpy as np,json,sys
from collections import deque
from manifolds import nbrs,step
A=np.pi/4; CH=np.cos(A)/(1-np.cos(A)); S_=np.arccosh(CH); R0=np.tanh(S_/2)   # довжина ребра, евклідів радіус сусіда в диску
def mob(a):   # перенос диска, що переводить 0 у a (комплексне)
    return lambda z:(z+a)/(1+np.conj(a)*z)
def build(N):
    base=[R0*np.exp(2j*np.pi*k/8) for k in range(8)]; base=np.array(base)
    # вершина: (позиція, сукупний поворот-переніс як функція); зберігаємо пару (a, phi): z -> mob(a)(e^{i phi} z)
    pos=[0j]; tf=[(0j,0.0)]; idx={(0,0):0}; key=lambda z:(int(round(z.real*1e7)),int(round(z.imag*1e7)))
    idx={key(0j):0}; nb=[[-1]*8]; q=deque([0]); 
    while q and len(pos)<N:
        u=q.popleft(); a,phi=tf[u]
        for k in range(8):
            z=mob(a)(np.exp(1j*phi)*base[k]); kz=key(z)
            if kz not in idx:
                # орієнтація нової вершини: повернути так, щоб напрям назад збігався з ребром до u
                idx[kz]=len(pos); pos.append(z)
                # локальна система v: перенос v-> 0; напрямок на u в системі v
                back=mob(-z)(a)  # позиція u у системі з центром у z (до повороту)
                ang=np.angle(back)  # напрямок на u
                # треба phi_v так, щоб e^{i phi_v}*base[k0] = back, де k0 — будь-яка вершина; оберемо k0=0
                tf.append((z,ang-0.0)); nb.append([-1]*8); q.append(idx[kz])
            nb[u][k]=idx[kz]
        pass
    return np.array(pos),tf,nb
if __name__=='__main__':
    pos,tf,nb=build(7000); n=len(pos)
    # взаємна коректність: для кожного ребра u->v має бути v->u
    nbA=np.array([r[:8] for r in nb]); 
    full=(nbA>=0).all(1); print('n',n,'вершин з повною валентністю',full.sum())

def full_graph(N):
    """симетричний шматок {3,8}: усі ребра між наявними вершинами (за точною гіперболічною відстанню), решта сусідів = -1"""
    from scipy.spatial import cKDTree
    pos,tf,nb=build(N); n=len(pos); P=np.stack([pos.real,pos.imag],1); tree=cKDTree(P)
    def hd(a,b): return np.arccosh(1+2*abs(a-b)**2/((1-abs(a)**2)*(1-abs(b)**2)))
    adj=[set() for _ in range(n)]
    for u in range(n):
        rho=abs(pos[u]); rad=2.0*(1-rho**2)+1e-9
        for v in tree.query_ball_point(P[u],rad):
            if v!=u and abs(hd(pos[u],pos[v])-S_)<1e-6: adj[u].add(v)
    H=np.full((n,8),-1,np.int64)
    for u in range(n):
        for k,v in enumerate(sorted(adj[u])[:8]): H[u,k]=v
    return pos,H,[len(a) for a in adj]
