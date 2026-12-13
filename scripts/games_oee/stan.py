import json,sys,numpy as np
from scipy.optimize import brentq
def stats(hist,N=40):
    K=len(hist); seen=set(); C=[]; H=[]
    for c in hist:
        seen|=set(c); C.append(len(seen)); p=np.array(list(c.values()),float); p/=p.sum(); H.append(float(-(p*np.log2(p)).sum()))
    C=np.array(C,float); k=np.arange(1,K+1); h=K//2
    sl=np.polyfit(np.log(k[h:]),np.log(C[h:]),1)[0] if C[-1]>C[h-1] else 0.0
    n=N*k
    try: th=brentq(lambda t:t*np.log(1+n[h-1]/t)-C[h-1],1e-6,1e6)
    except Exception: th=np.nan
    pred=th*np.log(1+n[-1]/th) if th==th else np.nan
    obs=C[-1]-C[h-1]; exp=pred-C[h-1]
    R=obs/exp if exp>1e-9 else np.nan
    q=K*3//4; late=(C[-1]-C[q-1])/(K-q)
    hs=np.polyfit(k[h:],H[h:],1)[0]*100
    return dict(heaps=sl,R=R,late=late,hslope=hs,Cend=C[-1],Hend=float(np.mean(H[-4:])))
for g in sys.argv[1:]:
    R=json.load(open('st_%s.json'%g)); rows=[(stats(r['A']),stats(r['S'])) for r in R]
    print(g,len(R),'seeds, epochs',len(R[0]['A']))
    for f,lab in [('Cend','distinct total'),('heaps','Heaps beta (2nd half)'),('R','obs/Hoppe-pred new types 2nd half'),('late','new fp per epoch last quarter'),('hslope','entropy slope bits/100ep')]:
        a=np.array([x[0][f] for x in rows]);s=np.array([x[1][f] for x in rows])
        print('  %-36s A %.3f  S %.3f  A>S %d/%d'%(lab,np.nanmedian(a),np.nanmedian(s),np.sum(a>s),len(a)))
