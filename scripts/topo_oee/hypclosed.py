# E59 / M5b: замкнена гіперболічна поверхня {3,8} як факторизація групи (2,3,8) на PSL(2,q): вершини = суміжні класи <xy>, валентність 8, без межі
import numpy as np,random
def mul(a,b,q): return ((a[0]*b[0]+a[1]*b[2])%q,(a[0]*b[1]+a[1]*b[3])%q,(a[2]*b[0]+a[3]*b[2])%q,(a[2]*b[1]+a[3]*b[3])%q)
def neg(a,q): return tuple((-v)%q for v in a)
def norm(a,q): b=neg(a,q); return min(a,b)
def power(a,k,q):
    r=(1,0,0,1)
    for _ in range(k): r=mul(r,a,q)
    return r
def order_psl(a,q):
    r=a; k=1; I=(1,0,0,1)
    while norm(r,q)!=I: r=mul(r,a,q); k+=1
    return k
def find(q,seed=0):
    rnd=random.Random(seed)
    while True:
        # x: слід 0; y: слід 1; xy: порядок 8 у PSL
        a,b,c=rnd.randrange(q),rnd.randrange(q),rnd.randrange(q)
        # x=[[a,b],[c,-a]] з det=-a^2-bc=1
        if (-a*a-b*c)%q!=1: continue
        x=(a,b,c,(-a)%q)
        d,e,f=rnd.randrange(q),rnd.randrange(q),rnd.randrange(q)
        # y=[[d,e],[f,1-d]] з det d(1-d)-ef=1
        if (d*(1-d)-e*f)%q!=1: continue
        y=(d,e,f,(1-d)%q)
        if order_psl(x,q)!=2 or order_psl(y,q)!=3: continue
        z=mul(x,y,q)
        if order_psl(z,q)==8: return x,y,z
def surface(q,seed=0):
    x,y,z=find(q,seed); I=(1,0,0,1); zp=[power(z,k,q) for k in range(8)]
    def canon(g): return min(norm(mul(g,zk,q),q) for zk in zp)
    start=canon(I); idx={start:0}; reps=[I]; nb=[]; i=0
    while i<len(reps):
        g=reps[i]; row=[]
        for k in range(8):
            h=mul(mul(g,zp[k],q),x,q); c=canon(h)
            if c not in idx: idx[c]=len(reps); reps.append(h)
            row.append(idx[c])
        nb.append(row); i+=1
    return np.array(nb,np.int64)
if __name__=='__main__':
    import sys; q=int(sys.argv[1]); nb=surface(q); n=len(nb); print('q',q,'вершин',n,'очікувано',q*(q*q-1)//2//8)
    sym=np.mean([(u in nb[v]) for u in range(n) for v in nb[u]]); print('symmetric',sym,'унікальних сусідів у середньому',np.mean([len(set(r)) for r in nb]))
    print('g=',n//6+1,'F=8V/3',8*n/3)
    # зростання кулі
    from collections import deque
    d=-np.ones(n,int); d[0]=0; qd=deque([0])
    while qd:
        u=qd.popleft()
        for v in nb[u]:
            if d[v]<0: d[v]=d[u]+1; qd.append(v)
    print('ball sizes',np.bincount(d)[:9],'діаметр',d.max())
