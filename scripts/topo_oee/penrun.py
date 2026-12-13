# E33 (T5): Genelife-подібний CA на вершинному графі мозаїки Пенроуза (ромби) vs квадратна решітка; окіл = кульки радіуса 2; відкрита межа (диск)
import numpy as np,sys,json
from penrose import graph,disc,ball2
from surfrun import run
from dimrun import metrics
def csr(adj):
    n=len(adj); st=np.zeros(n+1,np.int32); lst=[]
    for i in range(n): lst+=sorted(adj[i]); st[i+1]=len(lst)
    return n,st,np.array(lst,np.int32),np.array([len(a) for a in adj])
def penrose_g():
    pos,E=graph(7,1,True); r=np.hypot(pos[:,0],pos[:,1]); R=np.sort(r)[2600]; keep,adj=disc(pos,E,R); return csr(ball2(adj))
def square_g():
    R=28.8; pts=[(x,y) for x in range(-30,31) for y in range(-30,31) if x*x+y*y<=R*R]; idx={p:i for i,p in enumerate(pts)}; adj=[set() for _ in pts]
    for (x,y),i in idx.items():
        for dx in range(-2,3):
            for dy in range(-2,3):
                if 0<abs(dx)+abs(dy)<=2 and (x+dx,y+dy) in idx: adj[i].add(idx[(x+dx,y+dy)])
    return csr(adj)
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; steps=int(sys.argv[2]); out=sys.argv[3]; G={'penrose':penrose_g(),'square':square_g()}
    for k,g in G.items(): assert g[3].min()>=1; print(k,'n',g[0],'deg mean %.1f min %d max %d'%(g[3].mean(),g[3].min(),g[3].max()),flush=True)
    res=[]
    for s in seeds:
        r={'seed':s}
        for k,g in G.items():
            ha,pa=run(g,s,1,steps); hs,ps=run(g,s,0,steps); r[k]={'A':metrics(ha,pa,0x1FF),'S':metrics(hs,ps,0x1FF)}
        res.append(r); json.dump(res,open(out,'w'))
        print(s,' '.join('%s fnew %d/%d newP %d/%d pop %.0f/%.0f'%(k,r[k]['A']['fnew'],r[k]['S']['fnew'],r[k]['A']['newP'],r[k]['S']['newP'],r[k]['A']['pop'],r[k]['S']['pop']) for k in G),flush=True)
