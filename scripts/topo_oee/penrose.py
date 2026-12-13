import numpy as np,cmath,math
phi=(1+5**.5)/2
def tri(n):
    T=[]
    for i in range(10):
        B=cmath.rect(1,(2*i-1)*math.pi/10); C=cmath.rect(1,(2*i+1)*math.pi/10)
        if i%2==0: B,C=C,B
        T.append((0,0j,B,C))
    for _ in range(n):
        R=[]
        for c,A,B,C in T:
            if c==0:
                P=A+(B-A)/phi; R+=[(0,C,P,B),(1,P,C,A)]
            else:
                Q=B+(A-B)/phi; Rr=B+(C-B)/phi; R+=[(1,Rr,C,A),(1,Q,Rr,B),(0,Rr,Q,A)]
        T=R
    return T
def graph(n,radius,skipbase=True):
    T=tri(n); idx={}; E=set()
    def vid(z):
        k=(round(z.real,5),round(z.imag,5)); 
        if k not in idx: idx[k]=len(idx)
        return idx[k]
    for c,A,B,C in T:
        a,b,cc=vid(A),vid(B),vid(C)
        for x,y in((a,b),(a,cc)) if skipbase else((a,b),(a,cc),(b,cc)):
            E.add((min(x,y),max(x,y)))
    pos=np.zeros((len(idx),2))
    for k,i in idx.items(): pos[i]=k
    return pos,E
def disc(pos,E,radius):
    keep=np.where(np.hypot(pos[:,0],pos[:,1])<=radius)[0]; m={int(v):i for i,v in enumerate(keep)}
    adj=[set() for _ in keep]
    for x,y in E:
        if x in m and y in m: adj[m[x]].add(m[y]); adj[m[y]].add(m[x])
    return keep,adj
def ball2(adj):
    out=[]
    for i,s in enumerate(adj):
        t=set(s)
        for j in s: t|=adj[j]
        t.discard(i); out.append(t)
    return out
if __name__=='__main__':
    for skip in(True,False):
        pos,E=graph(7,1,skip); r=np.hypot(pos[:,0],pos[:,1]); R=np.sort(r)[min(len(r)-1,2600)]
        keep,adj=disc(pos,E,R); d=np.array([len(s) for s in adj]); print('skipbase',skip,'n',len(keep),'R',round(R,2),'mean deg',d.mean().round(2),'range',d.min(),d.max(),'ball2 mean',np.mean([len(s) for s in ball2(adj)]).round(1))
