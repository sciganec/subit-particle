import sys
from chem import run
L=int(sys.argv[1]); mu=float(sys.argv[2]); seeds=range(int(sys.argv[3])); M=int(sys.argv[4]); T=int(sys.argv[5])
rows=[]
for s in seeds:
    a=run(mu,L,M,T,s); b=run(mu,L,M,T,s,shadow=True,qlig=a['ql_t'],qcl=a['qc_t'])
    half=len(a['newpers'])//2
    f=lambda r:(r['ever'],sum(r['newpers'][half:]),r['snaps'][-1][0],r['maxlen'],round(r['ql'],3))
    rows.append((f(a),f(b))); print('seed',s,'A(ever,late_new,pers,maxlen,q)',f(a),'shadow',f(b),flush=True)
import statistics as st
for k,nm in enumerate(('ever','late_new','pers')):
    print(nm,'A',round(st.mean(r[0][k] for r in rows),1),'shadow',round(st.mean(r[1][k] for r in rows),1),'A>shadow in',sum(r[0][k]>r[1][k] for r in rows),'of',len(rows))
