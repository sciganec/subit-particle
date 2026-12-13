import json,sys,numpy as np
sys.path.insert(0,'.')
import evog
R=json.load(open('c4.json')); G=evog.refs('gomoku'); n=evog.NF['gomoku']
def tr(w):
    W=np.zeros(n); w=np.array(w); W[162:168]=w[84:90]; return W
print('c4 hand pattern',evog.refs('c4')['hand'][84:90])
rows=[]
for r in R:
    for lab in('A','S'):
        W=tr(r[lab]['snaps'][-1]); sk={}
        for name in('zero','cen','win'):
            sk[name]=sum(evog.duel('gomoku',W,G[name],40+i,2,0.3) for i in range(4))/(4*4.0)+.5
        rows.append((r['seed'],lab,W[162:168].round(2).tolist(),{k:round(v,2) for k,v in sk.items()}))
        print(rows[-1],flush=True)
for lab in('A','S'):
    print(lab,{k:round(np.mean([x[3][k] for x in rows if x[1]==lab]),2) for k in('zero','cen','win')})
json.dump(rows,open('r_transfer.json','w'))
