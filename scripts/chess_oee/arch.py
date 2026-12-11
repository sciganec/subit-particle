import sys, json, numpy as np
sys.path.insert(0,'.')
from evo import score
def payoff(snaps,seed=5,games=2):
    n=len(snaps); M=np.zeros((n,n))
    for i in range(n):
        for j in range(i+1,n):
            s=0
            for g in range(games): s+=score(np.array(snaps[i]),np.array(snaps[j]),seed+g*31+i*101+j,1)
            M[i,j]=s/(2.0*games); M[j,i]=-M[i,j]
    return M
def analyse(M):
    n=len(M)
    # transitivity: fraction of pairs where later beats earlier (strictly) and mean margin by gap
    later=[M[j,i] for i in range(n) for j in range(i+1,n)]
    frac_pos=np.mean([x>0 for x in later]); frac_neg=np.mean([x<0 for x in later])
    # Hodge decomposition on complete graph: skew matrix M = grad part + cyclic part. potential s_i=mean_j M[i,j]
    s=M.mean(1); G=s[:,None]-s[None,:]
    cyc=M-G
    pg=(G**2).sum()/max((M**2).sum(),1e-12); pc=(cyc**2).sum()/max((M**2).sum(),1e-12)
    return dict(later_wins=float(frac_pos),later_loses=float(frac_neg),grad=float(pg),cyc=float(pc),rating=[round(float(x),2) for x in s])
if __name__=='__main__':
    R=json.load(open(sys.argv[1])); out=[]
    for r in R:
        for tag in('A','S'):
            sn=r[tag]['snaps']; M=payoff(sn); a=analyse(M); a.update(seed=r['seed'],tag=tag); out.append(a)
            print(r['seed'],tag,{k:v for k,v in a.items() if k!='rating'},a['rating'],flush=True)
    json.dump(out,open(sys.argv[2],'w'))
