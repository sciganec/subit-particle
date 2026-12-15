# R7 / E53: гіперболічний випадковий граф (kNN у гіперболічній метриці, валентність 8) — екологія зі збереженням матерії
import numpy as np,sys,json
from ecomatter import run,desc
def hypgraph(n,seed=0,R=None,k=8):
    rng=np.random.default_rng(seed); R=R or 2*np.log(n)-1
    u=rng.random(n); r=np.arccosh(1+u*(np.cosh(R)-1)); th=rng.random(n)*2*np.pi
    nb=np.zeros((n,k),np.int32)
    for s in range(0,n,500):
        i=np.arange(s,min(n,s+500))
        dth=np.pi-np.abs(np.pi-np.abs(th[i,None]-th[None,:]))
        ch=np.cosh(r[i,None])*np.cosh(r[None,:])-np.sinh(r[i,None])*np.sinh(r[None,:])*np.cos(dth)
        ch[np.arange(len(i)),i]=np.inf
        nb[i]=np.argpartition(ch,k,axis=1)[:,:k]
    return nb
if __name__=='__main__':
    seeds=[int(x) for x in sys.argv[1].split(',')]; out=sys.argv[2]; res=[]; nb=hypgraph(6560)
    # доля взаємних ребер і ефективний діаметр для опису
    for M in (1.0,2.5):
        for s in seeds:
            ka,ta=run(nb,s,1,M); ks,ts=run(nb,s,0,M); r=dict(M=M,seed=s,A=desc(ka),S=desc(ks)); res.append(r); json.dump(res,open(out,'w'))
            print(M,s,'alive %.3f/%.3f'%(r['A']['alive'],r['S']['alive']),'L4 %d/%d L3 %d/%d L2 %d/%d novlr %.2f'%(r['A']['L4'],r['S']['L4'],r['A']['L3'],r['S']['L3'],r['A']['L2'],r['S']['L2'],r['A']['novlr']),flush=True)
