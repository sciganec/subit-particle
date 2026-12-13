import sys, json, time, numpy as np
sys.path.insert(0,'.')
def run_any(game,seed,steps,shadow=False,rates=None):
    if game=='kuhn':
        import kuhn; return kuhn.run(seed,steps,shadow,rates)
    if game=='lewis':
        import lewis; return lewis.run(seed,steps,shadow,rates)
    import evog; return evog.run(game,seed,steps,shadow=shadow,rates=rates)
if __name__=='__main__':
    game=sys.argv[1]; steps=int(sys.argv[2]); seeds=[int(x) for x in sys.argv[3].split(',')]; out=sys.argv[4]; res=[]
    for s in seeds:
        t0=time.time(); a=run_any(game,s,steps); sh=run_any(game,s,steps,True,a['draw'])
        res.append(dict(seed=s,A=a['hist'],S=sh['hist'],drawA=a['draw'])); json.dump(res,open(out,'w')); print(game,s,round(time.time()-t0),flush=True)
