import sys, json
from nsim import run
steps=int(sys.argv[1]); seeds=[int(s) for s in sys.argv[2].split(',')]; out=sys.argv[3]
kw={}
for kv in sys.argv[4:]:
    k,v=kv.split('='); kw[k]=float(v) if '.' in v or 'e' in v else int(v)
res=[]
for s in seeds:
    a=run(s,steps,**kw); sh=run(s,steps,shadow=True,rates=dict(b=a['b'],d=a['d'],E=100),**kw)
    res.append(dict(seed=s,A={k:v for k,v in a.items() if k not in('rec','b','d')},S={k:v for k,v in sh.items() if k not in('rec','b','d')},
                    recA=a['rec'][::10],recS=sh['rec'][::10]))
    print(s,'A fnew',a['fnew'],'pers',a['pers_end'],'ever',a['pers_ever'],'pop',a['pop_end'],'| S fnew',sh['fnew'],'pers',sh['pers_end'],'ever',sh['pers_ever'],'pop',sh['pop_end'],flush=True)
    json.dump(res,open(out,'w'))
