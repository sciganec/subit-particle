# E32 (T4): Genelife-подібний CA на трикутних поверхнях: тор (рід 1), сфера (ікосфера), рід 2 (зв'язна сума двох торів)
import ctypes as C,numpy as np,sys,json,os
from dimrun import metrics
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'gl4.so')); L.run.restype=C.c_int; ip=C.POINTER(C.c_int)
def torus_faces(Lx):
    v=lambda i,j:(i%Lx)*Lx+(j%Lx); F=[]
    for i in range(Lx):
        for j in range(Lx): F.append((v(i,j),v(i+1,j),v(i,j+1))); F.append((v(i+1,j),v(i+1,j+1),v(i,j+1)))
    return Lx*Lx,F
def icosphere(level):
    t=(1+5**.5)/2; V=[(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),(0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)]
    F=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    for _ in range(level):
        mid={}; NF=[]
        def m(a,b):
            k=(min(a,b),max(a,b))
            if k not in mid: mid[k]=len(V); V.append(None)
            return mid[k]
        for a,b,c in F:
            ab,bc,ca=m(a,b),m(b,c),m(c,a); NF+= [(a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)]
        F=NF
    return len(V),F
def adj(n,F):
    s=[set() for _ in range(n)]
    for a,b,c in F:
        for x,y in((a,b),(b,c),(c,a)): s[x].add(y); s[y].add(x)
    return s
def genus2(Lx):
    n,F=torus_faces(Lx); n2=n
    # соединённая сумма: удалить грань (0,Lx*Lx? ) у кожного тора, склеїти межу A1~A2,B1~B2,C1~C2
    f0=F[0]; F1=[f for f in F if f!=f0]; F2=[tuple(x+n for x in f) for f in F if f!=f0]
    mp={f0[k]+n:f0[k] for k in range(3)}; F2=[tuple(mp.get(x,x) for x in f) for f in F2]
    allf=F1+F2; used=sorted(set(x for f in allf for x in f)); idx={v:i for i,v in enumerate(used)}
    allf=[tuple(idx[x] for x in f) for f in allf]; return len(used),allf
def graph(kind):
    if kind=='torus': n,F=torus_faces(51)
    elif kind=='sphere': n,F=icosphere(4)
    elif kind=='genus2': n,F=genus2(36)
    s=adj(n,F); st=np.zeros(n+1,np.int32); lst=[]
    for i in range(n): lst+=sorted(s[i]); st[i+1]=len(lst)
    return n,st,np.array(lst,np.int32),np.array([len(x) for x in s])
def run(g,seed,mode,steps,E=200,mu=0.002,cap=0.25,dens=0.15,dm=0.02):
    n,st,lst,_=g; ne=steps//E; hist=np.zeros((ne,65536),np.int32); pop=np.zeros(ne,np.int32)
    L.run(n,steps,E,C.c_uint64(seed),mode,C.c_double(mu),C.c_double(cap),C.c_double(dens),C.c_double(dm),st.ctypes.data_as(ip),lst.ctypes.data_as(ip),hist.ctypes.data_as(ip),pop.ctypes.data_as(ip)); return hist,pop
if __name__=='__main__':
    if sys.argv[1]=='check':
        for k in('torus','sphere','genus2'):
            n,st,lst,deg=graph(k); chi=None; print(k,'n',n,'deg hist',dict(zip(*np.unique(deg,return_counts=True))),'sum(6-deg)=',int((6-deg).sum()),'-> chi=',(6-deg).sum()/6)
        sys.exit()
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; res=[]; G={k:graph(k) for k in('torus','sphere','genus2')}
    for s in seeds:
        r={'seed':s}
        for k in G:
            ha,pa=run(G[k],s,1,steps); hs,ps=run(G[k],s,0,steps); r[k]={'A':metrics(ha,pa,0x1FF),'S':metrics(hs,ps,0x1FF)}
        res.append(r); json.dump(res,open(out,'w'))
        print(s,' '.join('%s fnew %d/%d newP %d/%d pop %.0f/%.0f'%(k,r[k]['A']['fnew'],r[k]['S']['fnew'],r[k]['A']['newP'],r[k]['S']['newP'],r[k]['A']['pop'],r[k]['S']['pop']) for k in G),flush=True)
