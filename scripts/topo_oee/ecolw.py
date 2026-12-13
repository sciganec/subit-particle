# E36: кумулятивний прогрес в екологічній моделі (later_wins) та чутливість до параметрів
import numpy as np,sys,json
from ecorun import run,topo,metrics,POP
rng=np.random.default_rng(0)
def sample(k,m=400):
    k=k[k>0]-1
    if len(k)==0: return None
    return k[rng.integers(0,len(k),m)]
def score(early,late,c=0.6):
    # частка перемог (з вагою вартості атаки) пізніших над ранішими серед усіх пар
    ae=early&15; ale=early>>4; al=late&15; all_=late>>4
    Le=(ale[:,None]>>al[None,:])&1; Ll=(all_[None,:]>>ae[:,None])&1  # раніший перемагає пізнішого / пізніший перемагає раннішого
    we=(Le&(1-Ll)); wl=(Ll&(1-Le))
    pe=(1-c*POP[ale]/16.0)[:,None]; pl=(1-c*POP[all_]/16.0)[None,:]
    E=(we*pe).mean(); Lv=(wl*pl).mean(); return Lv,E
def later_wins(keys,gap=10,c=0.6):
    ne=len(keys); snaps=[sample(keys[e]) for e in range(ne)]; res=[]; win=0; tot=0
    for e1 in range(ne//4,ne,5):
        for e2 in range(e1+gap,ne,5):
            if snaps[e1] is None or snaps[e2] is None: continue
            Lv,E=score(snaps[e1],snaps[e2],c); 
            if Lv!=E: tot+=1; win+= Lv>E
    return win/tot if tot else float('nan')
if __name__=='__main__':
    mode=sys.argv[1]; seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
    if mode=='topo':
        G={k:topo(k) for k in('ring','torus','sw05','sw30','random')}
        for s in seeds:
            r={'seed':s}
            for k,g in G.items():
                ka=run(g,s,1,20000); ks=run(g,s,0,20000); r[k]={'lwA':later_wins(ka),'lwS':later_wins(ks),'fnew':metrics(ka)['fnew']}
            res.append(r); json.dump(res,open(out,'w')); print(s,' '.join('%s lw %.2f/%.2f fnew %d'%(k,r[k]['lwA'],r[k]['lwS'],r[k]['fnew']) for k in G),flush=True)
    else:
        g=topo('torus'); cfgs=[dict(c=0.3),dict(c=0.9),dict(mu=0.005),dict(mu=0.02),dict(dm=0.01),dict(dm=0.04),dict()]
        for s in seeds:
            r={'seed':s}
            for cf in cfgs:
                key=','.join('%s=%g'%kv for kv in cf.items()) or 'base'; ka=run(g,s,1,20000,**cf); r[key]={'lw':later_wins(ka,c=cf.get('c',0.6)),'fnew':metrics(ka)['fnew'],'H':metrics(ka)['H']}
            res.append(r); json.dump(res,open(out,'w')); print(s,' '.join('%s lw %.2f fnew %d'%(k,r[k]['lw'],r[k]['fnew']) for k in r if k!='seed'),flush=True)
