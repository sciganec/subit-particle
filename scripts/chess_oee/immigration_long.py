import sys,json,time
sys.path.insert(0,'.')
from imm import run, archive
steps=int(sys.argv[1]); seeds=[int(x) for x in sys.argv[2].split(',')]; out=sys.argv[3]; res=[]
for s in seeds:
    t0=time.time(); a=run(s,steps,E=250); sh=run(s,steps,shadow=True,rates=a['draw'],E=250)
    aa=archive(a['snaps']); sa=archive(sh['snaps'])
    res.append(dict(seed=s,A=a,S=sh,arA=aa,arS=sa))
    f=lambda d:'sk %.2f fnew %d pers %d ever %d newg %d H %.2f dens %.2f'%(d['sk_end'],d['fnew'],d['pers_end'],d['ever'],d['newg'],d['H_end'],d['dens_end'])
    print(s,'A',f(a),aa,'| S',f(sh),sa,round(time.time()-t0),flush=True); json.dump(res,open(out,'w'))
