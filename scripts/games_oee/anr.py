import json,sys,numpy as np
for m in sys.argv[1:]:
    R=json.load(open('r_rule_%s.json'%m)); print(m,len(R))
    for f in('sk','fnew','newR','newT','H','nr','nt'):
        a=[r['A'][f] for r in R];s=[r['S'][f] for r in R];print(' ',f,round(np.mean(a),2),round(np.mean(s),2),'A>S',sum(x>y for x,y in zip(a,s)),'A<S',sum(x<y for x,y in zip(a,s)))
    print('  win',[r['A']['win'] for r in R],'cap',[r['A']['cap'] for r in R],[r['S']['cap'] for r in R])
