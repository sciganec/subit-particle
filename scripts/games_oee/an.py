import json,sys,numpy as np
for g in sys.argv[1:]:
    R=json.load(open('r_%s.json'%g)); print(g,len(R),'seeds')
    keys=list(R[0]['A']['sk_end'])
    for k in keys: print(' sk',k,round(np.mean([r['A']['sk_end'][k] for r in R]),2),round(np.mean([r['S']['sk_end'][k] for r in R]),2))
    for f in('fnew','newp','H_end','ever'): 
        a=[r['A'][f] for r in R];s=[r['S'][f] for r in R]; print(' ',f,round(np.mean(a),2),round(np.mean(s),2),'A>S in',sum(x>y for x,y in zip(a,s)),'S>A in',sum(x<y for x,y in zip(a,s)))
    a=[r['arA']['later_wins'] for r in R];s=[r['arS']['later_wins'] for r in R]; print('  later_wins',round(np.mean(a),2),round(np.mean(s),2),'A>S',sum(x>y for x,y in zip(a,s)),'A>.5',sum(x>.5 for x in a),'S>.5',sum(x>.5 for x in s))
    print('  draw rate',round(np.mean([np.mean(r['A']['draw']) for r in R]),2))
