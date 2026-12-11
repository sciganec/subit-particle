import sys, json
sys.path.insert(0,'.')
from evo import run
steps=int(sys.argv[1]); seeds=[int(s) for s in sys.argv[2].split(',')]; out=sys.argv[3]
kw={}
for kv in sys.argv[4:]:
    k,v=kv.split('='); kw[k]=float(v) if '.' in v or 'e' in v else int(v)
res=[]
for s in seeds:
    a=run(s,steps,**kw); sh=run(s,steps,shadow=True,rates=a['draw'],**kw)
    keep=lambda d:{k:v for k,v in d.items() if k!='P'}
    res.append(dict(seed=s,A=keep(a),S=keep(sh),PA=a['P']))
    print(s,'A fnew',a['fnew'],'pers',a['pers_end'],'ever',a['ever'],'sk',{k:round(v,2) for k,v in a['sk_end'].items()},'adopt',a['adopt_end'],'| S fnew',sh['fnew'],'pers',sh['pers_end'],'ever',sh['ever'],'sk',{k:round(v,2) for k,v in sh['sk_end'].items()},flush=True)
    json.dump(res,open(out,'w'))
